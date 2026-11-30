import { AccountConfig, AccountError, AccountSnapshot, Credentials, DisplayProfile, StoragePort, Transport, configured } from './types';
import { ROUTES } from './endpoints';

interface StoredAccount extends AccountSnapshot { accessToken: string; refreshToken: string; prompted: boolean; refreshPending?: boolean; }
interface Archive { version: 1; active: string; accounts: Record<string, StoredAccount>; }
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function validProfile(value: DisplayProfile, game: string, player: string): boolean {
    return !!value && value.game_id === game && value.player_id === player && typeof value.display_name === 'string'
        && !!value.display_name.trim() && typeof value.avatar_url === 'string' && ['default', 'wechat'].includes(value.source)
        && Number.isSafeInteger(value.version) && value.version >= 0;
}
/** No engine imports or gameplay writes. One instance owns session rotation for one game/application. */
export class AccountClient {
    private archive: Archive = { version: 1, active: '', accounts: {} };
    private readonly key: string;
    private refreshFlight?: Promise<void>;
    private refreshBackoff?: { player: string; until: number };
    private loginFlight?: Promise<AccountSnapshot>;
    private readonly base: string;
    constructor(readonly config: AccountConfig, private readonly storage: StoragePort, private readonly transport: Transport, private readonly clock: () => number = Date.now) {
        if (!configured(config)) throw new AccountError('account_not_configured');
        this.base = config.baseUrl.replace(/\/+$/, '') + ROUTES.playerPrefix + encodeURIComponent(config.gameId);
        this.key = 'gameapi.account.v1:' + [config.environment, config.baseUrl.replace(/\/+$/, ''), config.gameId, config.applicationId].map(encodeURIComponent).join(':');
        const raw = storage.getItem(this.key);
        if (raw) {
            let saved: Archive;
            try { saved = JSON.parse(raw); } catch { throw new AccountError('account_cache_invalid'); }
            if (saved.version !== 1 || typeof saved.active !== 'string' || !saved.accounts || typeof saved.accounts !== 'object') throw new AccountError('account_cache_invalid');
            for (const id of Object.keys(saved.accounts)) {
                const value = saved.accounts[id];
                if (!value || value.player?.id !== id || value.player.game_id !== config.gameId || !validProfile(value.profile, config.gameId, id)
                    || typeof value.accessToken !== 'string' || typeof value.refreshToken !== 'string' || !Number.isFinite(value.expiresAt)
                    || typeof value.prompted !== 'boolean' || typeof value.profileLoaded !== 'boolean') throw new AccountError('account_cache_invalid');
                // A process may stop after the server consumes a rotating token.
                // Its persisted in-flight marker must survive failed local writes.
                if (value.refreshPending) { value.accessToken = ''; value.refreshToken = ''; }
            }
            if (saved.active && !Object.prototype.hasOwnProperty.call(saved.accounts, saved.active)) throw new AccountError('account_cache_invalid');
            this.archive = saved;
        }
    }
    private active(): StoredAccount | undefined { return this.archive.accounts[this.archive.active]; }
    current(): AccountSnapshot | null {
        const value = this.active();
        return value ? clone({ player: value.player, profile: value.profile, profileLoaded: value.profileLoaded, expiresAt: value.expiresAt }) : null;
    }
    hasCredentials(): boolean { return !!this.active()?.accessToken && !!this.active()?.refreshToken; }
    private commit(next: Archive): void { this.storage.setItem(this.key, JSON.stringify(next)); this.archive = next; }
    private credentials(value: Credentials): StoredAccount {
        if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value.access_token) || !/^[A-Za-z0-9_-]{43}$/.test(value.refresh_token)
            || !Number.isSafeInteger(value.expires_in) || value.expires_in <= 0 || !value.player?.id || value.player.game_id !== this.config.gameId || value.player.status !== 'active') throw new AccountError('invalid_account_response');
        const prior = this.archive.accounts[value.player.id];
        return { player: value.player, accessToken: value.access_token, refreshToken: value.refresh_token, expiresAt: this.clock() + value.expires_in * 1000,
            profile: prior?.profile || { player_id: value.player.id, game_id: value.player.game_id, display_name: '旅人' + value.player.id.slice(-6), avatar_url: '', source: 'default', version: 0, updated_at: null },
            profileLoaded: false, prompted: prior?.prompted || false };
    }
    login(code: string): Promise<AccountSnapshot> {
        if (!this.loginFlight) this.loginFlight = this.performLogin(code).finally(() => { this.loginFlight = undefined; });
        return this.loginFlight;
    }
    private async performLogin(code: string): Promise<AccountSnapshot> {
        const data = await this.transport.request('POST', this.base + '/auth/login', { application_id: this.config.applicationId, code }) as Credentials;
        const value = this.credentials(data), next = clone(this.archive);
        next.active = value.player.id; next.accounts[next.active] = value; this.commit(next);
        this.refreshBackoff = undefined;
        // Login remains successful if optional presentation data cannot be read.
        try { await this.readProfile(); } catch { /* profileLoaded remains false: do not mistake a read failure for a new profile. */ }
        return this.current()!;
    }
    private async refresh(): Promise<void> {
        if (!this.refreshFlight) this.refreshFlight = this.performRefresh().finally(() => { this.refreshFlight = undefined; });
        return this.refreshFlight;
    }
    private async performRefresh(): Promise<void> {
        const account = this.active();
        if (!account?.refreshToken) throw new AccountError('reauth_required', 401);
        const id = account.player.id;
        if (this.refreshBackoff?.player === id && this.refreshBackoff.until > this.clock()) throw new AccountError('refresh_limited', 429);
        const pending = clone(this.archive); pending.accounts[id].refreshPending = true; this.commit(pending);
        try {
            const data = await this.transport.request('POST', this.base + '/auth/refresh', { refresh_token: account.refreshToken }) as Credentials;
            const value = this.credentials(data);
            if (value.player.id !== id || this.archive.active !== id) throw new AccountError('account_changed');
            value.profileLoaded = account.profileLoaded;
            const next = clone(this.archive); next.accounts[id] = value; this.commit(next);
            this.refreshBackoff = undefined;
        } catch (error) {
            // A definite rate-limit refusal occurs before rotation. Preserve the
            // token for a later retry instead of forcing another WeChat login.
            if (error instanceof AccountError && error.status === 429 && ['login_limited', 'refresh_limited'].includes(error.code)) {
                this.refreshBackoff = { player: id, until: this.clock() + 60000 };
                const next = clone(this.archive);
                if (next.accounts[id] && next.accounts[id].refreshToken === account.refreshToken) {
                    delete next.accounts[id].refreshPending;
                    this.commit(next);
                }
                throw error;
            }
            // A rotating refresh token may already be consumed after an unknown
            // network result. Never replay it; retain display cache and re-login.
            const next = clone(this.archive);
            if (next.accounts[id]) {
                next.accounts[id].accessToken = ''; next.accounts[id].refreshToken = '';
                this.archive = next;
                try { this.storage.setItem(this.key, JSON.stringify(next)); } catch { /* Persisted refreshPending still prevents replay after restart. */ }
            }
            throw error;
        }
    }
    async request(method: 'GET' | 'POST' | 'PUT', path: string, data?: unknown): Promise<unknown> {
        if (!path.startsWith('/') || path.startsWith('//') || path.includes('?') || path.includes('#')) throw new AccountError('invalid_api_path');
        const id = this.archive.active;
        if (!this.active()?.accessToken) throw new AccountError('reauth_required', 401);
        if (this.active()!.expiresAt <= this.clock() + 30000) await this.refresh();
        if (this.archive.active !== id) throw new AccountError('account_changed');
        const token = this.active()!.accessToken;
        try { return await this.transport.request(method, this.base + path, data, token); }
        catch (error) {
            if (!(error instanceof AccountError) || error.status !== 401) throw error;
            if (this.active()?.accessToken === token) await this.refresh();
            if (this.archive.active !== id) throw new AccountError('account_changed');
            return this.transport.request(method, this.base + path, data, this.active()!.accessToken);
        }
    }
    private acceptProfile(profile: DisplayProfile, id: string): DisplayProfile {
        if (this.archive.active !== id || !validProfile(profile, this.config.gameId, id)) throw new AccountError('invalid_profile_response');
        const confirmed = this.archive.accounts[id].profile;
        if (profile.version < confirmed.version) return clone(confirmed);
        const next = clone(this.archive); next.accounts[id].profile = profile; next.accounts[id].profileLoaded = true;
        if (profile.source === 'wechat') next.accounts[id].prompted = true;
        this.commit(next); return clone(profile);
    }
    async readProfile(): Promise<DisplayProfile> {
        const id = this.archive.active;
        return this.acceptProfile(await this.request('GET', '/display-profile') as DisplayProfile, id);
    }
    async saveWechatProfile(displayName: string, avatarURL: string): Promise<DisplayProfile> {
        const id = this.archive.active, current = await this.readProfile();
        if (this.archive.active !== id) throw new AccountError('account_changed');
        const value = await this.request('PUT', '/display-profile', { version: current.version, source: 'wechat', display_name: displayName, avatar_url: avatarURL });
        return this.acceptProfile(value as DisplayProfile, id);
    }
    needsProfilePrompt(): boolean { const value = this.active(); return !!value && value.profileLoaded && value.profile.source === 'default' && !value.prompted; }
    skipProfilePrompt(): void { if (!this.active()) return; const next = clone(this.archive); next.accounts[next.active].prompted = true; this.commit(next); }
}
