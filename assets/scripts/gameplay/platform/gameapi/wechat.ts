import { AccountClient } from './client';
import { AccountConfig, AccountError, AccountSnapshot, StoragePort, Transport } from './types';

interface Callback { success?: (value: any) => void; fail?: (value: any) => void; }
export interface UserInfo { nickName: string; avatarUrl: string; }
export interface ButtonRect { left: number; top: number; width: number; height: number; }
export interface NativeUserButton { onTap(callback: (value: { userInfo?: UserInfo; errMsg?: string; errno?: number }) => void): void; hide?(): void; destroy(): void; }
export interface WechatAPI {
    getLaunchOptionsSync?(): { scene?: number };
    getAccountInfoSync?(): { miniProgram?: { envVersion?: string } };
    login(options: Callback & { timeout: number }): void;
    checkSession?(options: Callback): void;
    request(options: Callback & { url: string; method: string; data?: unknown; header: Record<string, string>; timeout: number }): void;
    requirePrivacyAuthorize?(options: Callback): void;
    getPrivacySetting?(options: Callback): void;
    openSetting?(options: Callback): void;
    openPrivacyContract?(options: Callback): void;
    showToast?(options: { title: string; icon: 'success'; duration: number }): void;
    getSetting(options: Callback): void;
    getUserInfo(options: Callback): void;
    createUserInfoButton(options: { type: 'text'; text: string; style: ButtonRect & Record<string, string | number>; lang: 'zh_CN'; withCredentials: false }): NativeUserButton;
}
export function wechatEdition(wx?: Pick<WechatAPI, 'getAccountInfoSync'>): 'develop' | 'trial' | 'release' | 'unknown' {
    try {
        const value = wx?.getAccountInfoSync?.().miniProgram?.envVersion;
        if (value === 'trial' || value === 'release' || value === 'develop') return value;
    } catch { /* older hosts may not expose their edition */ }
    return 'unknown';
}
class WechatFailure extends AccountError {
    constructor(code: string, readonly reason: string, readonly errno: number) { super(code); }
}
function profileSetupMissing(value?: { errMsg?: string; errno?: number }): boolean {
    return [112, 1025, 1026].includes(value?.errno || 0) || /not declared|announce your privacy usage|implement the privacy pop-up/i.test(value?.errMsg || '');
}
function loginFailure(code: string, value?: { errMsg?: string; errno?: number }): WechatFailure {
    const message = typeof value?.errMsg === 'string' ? value.errMsg : '';
    const errno = value?.errno;
    if (['privacy_not_authorized', 'user_info_failed'].includes(code) && profileSetupMissing(value)) code = 'profile_setup_missing';
    let reason = 'unknown';
    if (errno === 5 || /time(?:d)?\s*out/i.test(message)) reason = 'timeout';
    else if (/domain list|合法域名/i.test(message)) reason = 'domain';
    else if (/ssl|tls|certificat/i.test(message)) reason = 'tls';
    else if (/dns|resolve host/i.test(message)) reason = 'dns';
    else if (/offline|unreachable|not connected/i.test(message)) reason = 'offline';
    else if (/interrupted|abort|cancel/i.test(message)) reason = 'interrupted';
    return new WechatFailure(code === 'network_unavailable' && ['domain', 'tls', 'dns', 'timeout'].includes(reason) ? 'wechat_request_' + reason : code,
        reason, typeof errno === 'number' && Number.isInteger(errno) && Math.abs(errno) <= 999999 ? errno : 0);
}
function callback<T>(invoke: (options: Callback) => void, code: string, timeout = 10000): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(loginFailure(code, { errMsg: 'timeout' })), timeout);
        const finish = (action: () => void): void => { clearTimeout(timer); action(); };
        try { invoke({ success: value => finish(() => resolve(value)), fail: value => finish(() => reject(loginFailure(code, value))) }); }
        catch { finish(() => reject(new WechatFailure(code, 'exception', 0))); }
    });
}
export class WechatTransport implements Transport {
    constructor(private readonly wx: WechatAPI, private readonly loginHeaders?: () => Record<string, string>) { }
    async request(method: 'GET' | 'POST' | 'PUT', url: string, data: unknown, token?: string): Promise<unknown> {
        const login = url.endsWith('/auth/login');
        // The server's login deadline includes the WeChat credential exchange (15s total).
        const timeout = login ? 20000 : 8000;
        const response = await callback<{ statusCode: number; data: { data?: unknown; error?: { code?: string } } }>(options => this.wx.request({ ...options, url, method, data,
            timeout, header: { 'Content-Type': 'application/json', ...(login && this.loginHeaders ? this.loginHeaders() : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) } }), 'network_unavailable', timeout + 2000);
        if (!response || !response.data || typeof response.statusCode !== 'number') throw new AccountError('invalid_response');
        if (response.statusCode < 200 || response.statusCode >= 300) throw new AccountError(response.data.error?.code || 'request_failed', response.statusCode);
        if (!Object.prototype.hasOwnProperty.call(response.data, 'data')) throw new AccountError('invalid_response');
        return response.data.data;
    }
}
/** Privacy consent, credential login and optional user information are separate calls. */
export class WechatAccount {
    readonly mode = 'wechat' as const;
    readonly client: AccountClient;
    private loginFlight?: Promise<AccountSnapshot>;
    private readonly failureKey: string;
    constructor(config: AccountConfig, private readonly storage: StoragePort, private readonly wx: WechatAPI,
        private readonly profileSaved?: () => void) {
        this.failureKey = 'gameapi.login-failure:' + [config.environment, config.baseUrl, config.gameId, config.applicationId].join(':');
        this.client = new AccountClient(config, storage, new WechatTransport(wx, () => this.diagnosticHeaders()));
    }
    private scene(): number {
        try { const value = this.wx.getLaunchOptionsSync?.().scene; if (typeof value === 'number' && Number.isInteger(value) && value >= 1000 && value <= 9999) return value; } catch {}
        return 0;
    }
    private diagnosticHeaders(): Record<string, string> {
        const headers: Record<string, string> = { 'X-Wechat-Scene': String(this.scene()), 'X-Wechat-Edition': wechatEdition(this.wx) };
        try {
            const prior = this.storage.getItem(this.failureKey);
            if (prior && /^\d{10}\.(?:0|\d{4})\.(trial|release|develop|unknown)\.(login|request)\.(unknown|domain|tls|dns|timeout|offline|interrupted|exception)\.-?\d{1,6}$/.test(prior)) headers['X-Wechat-Last-Login-Failure'] = prior;
        } catch { /* Diagnostics must never prevent login. */ }
        return headers;
    }
    async privacy(): Promise<void> {
        if (!this.wx.requirePrivacyAuthorize) throw new AccountError('privacy_unavailable');
        await callback(options => this.wx.requirePrivacyAuthorize!(options), 'privacy_not_authorized', 120000);
    }
    async profilePrivacyReady(): Promise<boolean> {
        if (!this.wx.getPrivacySetting) return false;
        try {
            const result = await callback<{ needAuthorization: boolean }>(options => this.wx.getPrivacySetting!(options), 'privacy_unavailable');
            return result?.needAuthorization === false;
        } catch { return false; } // An explicit tap can still request privacy consent.
    }
    get canOpenProfileSettings(): boolean { return !!this.wx.openSetting; }
    signIn(): Promise<AccountSnapshot> {
        if (!this.loginFlight) this.loginFlight = this.performLogin().finally(() => { this.loginFlight = undefined; });
        return this.loginFlight;
    }
    /** Validate a cached session, using AccountClient's normal token rotation.
     * Transient read/check errors remain retryable and never force a new login.
     */
    ensureSession(): Promise<AccountSnapshot> {
        if (!this.loginFlight) this.loginFlight = this.resumeOrLogin().finally(() => { this.loginFlight = undefined; });
        return this.loginFlight;
    }
    private async resumeOrLogin(): Promise<AccountSnapshot> {
        if (!this.client.hasCredentials() || !this.wx.checkSession) return this.performLogin();
        // Native failure means the WeChat session expired. A missing callback
        // or thrown API error instead rejects, preserving cached credentials.
        const valid = await callback<boolean>(options => this.wx.checkSession!({
            success: () => options.success?.(true), fail: () => options.success?.(false),
        }), 'wechat_session_check_failed', 8000);
        if (!valid) return this.performLogin();
        try {
            await this.client.readProfile();
            return this.client.current()!;
        } catch (error) {
            if (error instanceof AccountError && (error.status === 401 || error.code === 'reauth_required')) return this.performLogin();
            throw error;
        }
    }
    private async performLogin(): Promise<AccountSnapshot> {
        let stage = 'login';
        try {
            const result = await callback<{ code: string }>(options => this.wx.login({ ...options, timeout: 8000 }), 'wechat_login_failed');
            if (!result?.code) throw new WechatFailure('wechat_login_failed', 'unknown', 0);
            stage = 'request';
            const account = await this.client.login(result.code);
            try { this.storage.setItem(this.failureKey, ''); } catch { /* best effort */ }
            return account;
        } catch (error) {
            if (error instanceof WechatFailure) {
                const previous = [Math.floor(Date.now() / 1000), this.scene(), wechatEdition(this.wx), stage, error.reason, error.errno].join('.');
                try { this.storage.setItem(this.failureKey, previous); } catch { /* the game still works offline */ }
            }
            throw error;
        }
    }
    private async save(info: UserInfo): Promise<void> {
        if (!info || typeof info.nickName !== 'string' || typeof info.avatarUrl !== 'string') throw new AccountError('invalid_user_info');
        const saved = await this.client.saveWechatProfile(info.nickName, info.avatarUrl.replace(/^http:\/\//, 'https://'));
        if (saved.source !== 'wechat') throw new AccountError('invalid_user_info');
        try { this.profileSaved?.(); } catch { /* Presentation cannot change a confirmed save. */ }
    }
    async syncAuthorizedProfile(fromSettings = false): Promise<boolean> {
        const player = this.client.current()?.player.id;
        if (!fromSettings) await this.privacy();
        const setting = await callback<{ authSetting: Record<string, boolean> }>(options => fromSettings
            ? this.wx.openSetting!(options) : this.wx.getSetting(options), 'user_setting_failed');
        if (!setting.authSetting?.['scope.userInfo']) return false;
        const result = await callback<{ userInfo: UserInfo }>(options => this.wx.getUserInfo(options), 'user_info_failed');
        if (!player || this.client.current()?.player.id !== player) throw new AccountError('account_changed');
        await this.save(result.userInfo); return true;
    }
    createProfileButton(rect: ButtonRect, result: (status: 'saved' | 'denied' | 'privacy' | 'setup' | 'unavailable' | 'failed') => void, started: () => void = () => {}): NativeUserButton {
        const player = this.client.current()?.player.id;
        const button = this.wx.createUserInfoButton({ type: 'text', text: '', withCredentials: false, lang: 'zh_CN',
            style: { ...rect, backgroundColor: 'transparent', color: 'transparent', borderWidth: 0, fontSize: 1 } });
        let active = true, busy = false;
        const destroy = button.destroy.bind(button);
        button.destroy = () => { active = false; destroy(); };
        button.onTap(value => {
            if (!active || busy) return;
            if (!player || this.client.current()?.player.id !== player) { result('failed'); return; }
            if (!value?.userInfo || (value.errMsg && !/:ok\b/i.test(value.errMsg))) {
                const reason = value?.errMsg || '';
                if (profileSetupMissing(value)) result('setup');
                else if (value?.errno === 104 || /privacy/i.test(reason)) result('privacy');
                else if (/(?:auth|user)\s*deny|cancel/i.test(reason)) result('denied');
                else result('unavailable');
                return;
            }
            busy = true;
            started();
            void this.save(value.userInfo).then(() => { if (active) result('saved'); }, () => { if (active) result('failed'); }).finally(() => { busy = false; });
        });
        return button;
    }
    openPrivacy(): void { this.wx.openPrivacyContract?.({ fail: () => {} }); }
}
