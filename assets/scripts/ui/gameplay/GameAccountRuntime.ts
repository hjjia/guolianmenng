import { installGameAdAnalytics, stopGameAdAnalytics } from './GameAdAnalyticsRuntime';
import { game, Game, settings, sys } from 'cc';
import { DEBUG } from 'cc/env';
import { installLaunchAccountProvider, LaunchAccountIdentity, LaunchLoginMethod } from '../../gameplay/application/LaunchAccount';
import { WechatAccount, WechatAPI, wechatEdition } from '../../gameplay/platform/gameapi/wechat';
import { AccountConfig, AccountError, configured } from '../../gameplay/platform/gameapi/types';
import { loadAssetBundle } from './AssetBundleLoader';
import { DevelopmentAccount, DevelopmentSettings } from '../../gameplay/platform/gameapi/browser-preview';
import { CloudPlayTransactions } from '../../gameplay/application/CloudPlayTransactions';
import type { PlaySyncStatus } from '../../gameplay/application/CloudPlayTransactions';
import type { LocalStoragePort } from '../../gameplay/application/LocalPlaySession';
import { loadPreferences, portraitChoiceKey, savePreferences } from './controllers/AdventurePreferences';
import { installGameActivity, recordGameplayScene, stopGameActivity } from './GameActivityRuntime';

export type GameAccount = WechatAccount | DevelopmentAccount;
export const PLAYER_IDENTITY_CHANGED = 'player-identity-changed';
interface AccountConfiguration { account?: AccountConfig; developmentAccount?: DevelopmentSettings; showAccountEntry?: boolean; }
export function gameAccountConfiguration<T extends AccountConfiguration>(source: T): T {
    const environment = settings.querySettings<AccountConfiguration>('gameEnvironment', 'configuration');
    return environment ? { ...source, ...environment } : source;
}
let account: GameAccount | null = null;
let installationError: unknown;
let developmentSettings: DevelopmentSettings | undefined;
let transactions: CloudPlayTransactions | undefined;
let ensureFlight: Promise<GameAccount> | undefined;
let authenticationFlight: Promise<GameAccount> | undefined;
let authenticatedThisRun = false;
let connectionFailure: string | undefined;
let refreshRequested = true;
let restoreBeforePlay = true;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryDelay = 2000;
let backgroundStarted = false;
let hidden = false;
const observers = new Set<(status: PlaySyncStatus) => void>();
interface NetworkEvents {
    wx?: { onNetworkStatusChange?(callback: (value: { isConnected: boolean }) => void): void; offNetworkStatusChange?(callback: (value: { isConnected: boolean }) => void): void };
    addEventListener?(name: string, callback: () => void): void;
    removeEventListener?(name: string, callback: () => void): void;
}
const connectivity = globalThis as unknown as NetworkEvents;
function connectivityRestored(): void { refreshRequested = true; requestGameSync(true); }
function networkChanged(value: { isConnected: boolean }): void { if (value.isConnected) connectivityRestored(); }

export async function refreshGameAccountAfterPk(): Promise<void> {
    if (authenticationFlight) await authenticationFlight;
    refreshRequested = true;
    await authenticateGameAccount();
    reconcileIdleMapProgress();
}
export function gameStorage(): LocalStoragePort { return transactions?.storage || sys.localStorage; }
export function gameSyncStatus(): PlaySyncStatus {
    const status: PlaySyncStatus = transactions?.syncStatus() || { state: 'local', pending: 0, conflicts: 0 };
    return connectionFailure ? { ...status, state: 'offline', code: connectionFailure } : status;
}
export function observeGameSync(observer: (status: PlaySyncStatus) => void): () => void {
    observers.add(observer); observer(gameSyncStatus()); return () => observers.delete(observer);
}
function publish(status: PlaySyncStatus): void {
    // Creator's loose ES5 spread transform treats a Set as one array element.
    for (const observer of Array.from(observers)) {
        try { observer(status); } catch (error) { console.warn('[GameSync] 状态视图更新失败', error); }
    }
}
function prepareTransactions(config?: AccountConfig, development?: DevelopmentSettings): void {
    if (transactions || !(config?.enabled || development?.enabled)) return;
    const scope = config?.enabled ? [config.environment, config.baseUrl, config.gameId].join(':') : ['development', development!.baseUrl, development!.gameCode].join(':');
    transactions = new CloudPlayTransactions(null, sys.localStorage, () => {
        const preferences = loadPreferences(sys.localStorage);
        return { avatar: preferences.avatar, ...(preferences.avatarFrame ? { avatarFrame: preferences.avatarFrame } : {}), ...(preferences.profileBackground ? { profileBackground: preferences.profileBackground } : {}) };
    }, equipment => {
        const preferences = loadPreferences(sys.localStorage);
        preferences.avatar = equipment?.avatar || 'boy'; preferences.avatarFrame = equipment?.avatarFrame; preferences.profileBackground = equipment?.profileBackground;
        savePreferences(sys.localStorage, preferences);
    }, { scope, canReconcile: () => restoreBeforePlay, canUpload: () => !hidden, onQueued: () => requestGameSync(), onStatus: publish });
}
export function holdGameSyncRestore(): void { restoreBeforePlay = false; }
/** The atlas calls this only while idle. An unacknowledged in-flight spend must not be replayed on its own receipt. */
export function reconcileIdleMapProgress(): boolean {
    const status = transactions?.syncStatus();
    if (!transactions || !status || (status.state !== 'ready' && status.state !== 'conflict')) return false;
    if (status.code && status.code !== 'rules_version_conflict') return false;
    return transactions.reconcile(true);
}
/** SceneNavigation calls this before constructing the destination's views. */
export function reconcileGameAccount(scene: string): void {
    recordGameplayScene(scene);
    if (scene !== 'Battle') transactions?.reconcile(true);
    restoreBeforePlay = scene === 'Launch';
    requestGameSync();
}
export function startGameAccountSync(): void {
    if (!transactions || backgroundStarted) return;
    backgroundStarted = true;
    hidden = false;
    game.on(Game.EVENT_HIDE, pauseSync);
    game.on(Game.EVENT_SHOW, resumeSync);
    connectivity.addEventListener?.('online', connectivityRestored);
    connectivity.wx?.onNetworkStatusChange?.(networkChanged);
    requestGameSync(true);
}
function pauseSync(): void { hidden = true; if (retryTimer !== undefined) clearTimeout(retryTimer); retryTimer = undefined; }
function resumeSync(): void { hidden = false; refreshRequested = true; requestGameSync(true); }
export function stopGameAccountSync(): void {
    stopGameActivity(); stopGameAdAnalytics();
    backgroundStarted = false; pauseSync();
    game.off(Game.EVENT_HIDE, pauseSync); game.off(Game.EVENT_SHOW, resumeSync);
    connectivity.removeEventListener?.('online', connectivityRestored);
    connectivity.wx?.offNetworkStatusChange?.(networkChanged);
}
export function requestGameSync(immediate = false): void {
    if (!backgroundStarted || hidden || authenticationFlight) return;
    if (retryTimer !== undefined) { if (!immediate) return; clearTimeout(retryTimer); }
    retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void authenticateGameAccount().then(() => {
            retryDelay = 2000;
            if (gameSyncStatus().pending) requestGameSync();
        }, () => {
            if (!backgroundStarted || hidden) return;
            // Retry state is internal. Network outages never turn into a launch modal.
            retryTimer = setTimeout(() => { retryTimer = undefined; requestGameSync(true); }, retryDelay);
            retryDelay = Math.min(retryDelay * 2, 60000);
        });
    }, immediate ? 0 : 150);
}
export async function authenticateGameAccount(): Promise<GameAccount> {
    if (!authenticationFlight) authenticationFlight = (async () => {
        const value = await ensureGameAccount();
        if (!authenticatedThisRun || !value.client.hasCredentials()) {
            if (value.mode === 'wechat') await value.ensureSession();
            else await value.signIn();
            authenticatedThisRun = true;
            game.emit(PLAYER_IDENTITY_CHANGED);
        }
        installGameActivity(value.client, !hidden); installGameAdAnalytics(value.client, !hidden);
        transactions!.attachAccount(value.client);
        connectionFailure = undefined;
        if (refreshRequested) { refreshRequested = false; await transactions!.connect(); }
        else await transactions!.flush();
        return value;
    })().catch(error => {
        if (error instanceof AccountError && ['reauth_required', 'account_changed', 'invalid_refresh_response'].includes(error.code)) authenticatedThisRun = false;
        const code = error instanceof AccountError ? error.code : 'account_connection_failed';
        if (!gameAccountAuthenticated() || transactions?.syncStatus().code !== code) {
            connectionFailure = code;
            publish(gameSyncStatus());
        }
        throw error;
    }).finally(() => { authenticationFlight = undefined; });
    return authenticationFlight;
}
export function gameAccount(): GameAccount | null { return account; }
/** A cached session must be checked this run before it can authorize a native profile prompt. */
export function gameAccountAuthenticated(): boolean { return authenticatedThisRun && !!account?.client.hasCredentials(); }
export function usesWechatCloud(config?: AccountConfig): boolean {
    return !!config?.enabled && (sys.platform === sys.Platform.WECHAT_GAME || account?.mode === 'wechat');
}
export function showAccountDiagnostics(): boolean {
    const wx = (globalThis as unknown as { wx?: WechatAPI }).wx;
    if (sys.platform !== sys.Platform.WECHAT_GAME && !wx?.login) return true;
    const edition = wechatEdition(wx);
    return edition === 'develop' || edition === 'trial';
}
export function developmentLoginAvailable(): boolean {
    const host = globalThis as unknown as { wx?: WechatAPI; tt?: unknown; location?: { hostname: string } };
    return DEBUG && sys.isBrowser && !!developmentSettings?.enabled && developmentSettings.environment === 'development' && !host.wx?.login && !host.tt
        && ['localhost', '127.0.0.1', '[::1]'].includes(host.location?.hostname || '');
}
function register(value: GameAccount): void {
    account = value;
    const methods: LaunchLoginMethod[] = value.mode === 'development' ? ['development'] : ['wechat'];
    installLaunchAccountProvider({ methods,
        currentAccount: () => { const current = value.client.current(); return current ? { id: current.player.id, displayName: current.profile.display_name } : null; },
        signIn: async (method): Promise<LaunchAccountIdentity> => {
            if (!methods.includes(method)) throw new AccountError('login_method_unavailable');
            await authenticateGameAccount(); const current = value.client.current()!; return { id: current.player.id, displayName: current.profile.display_name };
        } });
}
export function installGameAccount(config?: AccountConfig, development?: DevelopmentSettings): void {
    const environment = gameAccountConfiguration({ account: config, developmentAccount: development });
    config = environment.account; development = environment.developmentAccount;
    if (development) developmentSettings = development;
    try {
        prepareTransactions(config, development);
        const host = globalThis as unknown as { wx?: WechatAPI; tt?: unknown };
        if (!account && config && configured(config) && !host.tt && host.wx?.login) {
            const wx = host.wx;
            register(new WechatAccount(config, sys.localStorage, wx, () => {
                const profile = account?.client.current()?.profile;
                if (profile?.source === 'wechat') sys.localStorage.setItem(portraitChoiceKey(profile), 'wechat');
                // The player may have returned to the map while the profile was being saved.
                game.emit(PLAYER_IDENTITY_CHANGED);
                wx.showToast?.({ title: '微信头像已同步', icon: 'success', duration: 2200 });
            }));
        }
    } catch (error) { installationError = error; }
}
export async function ensureGameAccount(): Promise<GameAccount> {
    if (account) return account;
    if (installationError) throw installationError;
    if (!ensureFlight) ensureFlight = (async () => {
        const bundle = await loadAssetBundle('launch-ui');
        const config = await new Promise<AccountConfiguration>((resolve, reject) => {
            bundle.load('configs/launch', (error, asset) => error || !asset ? reject(new AccountError('account_configuration_failed')) : resolve((asset as unknown as { json: AccountConfiguration }).json));
        });
        installGameAccount(config.account, developmentSettings || config.developmentAccount);
        if (!account && developmentLoginAvailable()) register(await DevelopmentAccount.connect(developmentSettings!, sys.localStorage));
        if (!account) throw installationError || new AccountError('account_not_configured');
        return account;
    })().finally(() => { ensureFlight = undefined; });
    return ensureFlight;
}
export function accountMessage(error: unknown): string {
    const code = typeof error === 'string' ? error : error instanceof AccountError ? error.code : '';
    if (code === 'development_server_mismatch') return '开发登录配置不匹配，请核对后端环境和游戏编码';
    if (code === 'development_configuration_invalid') return '开发登录配置无效，请核对地址和开发者账号';
    if (code === 'login_limited') return '连接过于频繁，请稍后重试';
    if (code === 'account_not_configured') return '账号服务未就绪，请重新打开游戏';
    if (code === 'account_cache_invalid') return '账号缓存读取失败，游戏存档已保留';
    if (code === 'rules_version_conflict') return '可以继续游戏，待兼容版本就绪后会自动同步';
    if (code === 'wechat_login_failed') return '微信登录未完成，请检查网络后重试';
    if (code === 'wechat_request_domain') return '微信未放行账号服务域名，可先开始冒险';
    if (code === 'wechat_request_tls') return '账号服务安全连接失败，可先开始冒险';
    if (code === 'wechat_request_dns') return '账号服务域名解析失败，正在重试';
    if (code === 'wechat_request_timeout') return '账号连接超时，正在重试，可先开始冒险';
    if (code === 'network_unavailable') return '暂时无法连接账号服务，请检查网络后重试';
    if (code === 'state_cache_invalid') return '同步记录读取失败，原始数据已保留';
    if (code === 'account_changed') return '微信账号已变化，请重新打开游戏以切换存档';
    if (code === 'privacy_not_authorized') return '头像昵称未授权，继续使用默认资料';
    if (code === 'privacy_unavailable') return '当前微信版本暂不支持资料授权';
    if (code === 'version_conflict') return '头像昵称已更新，请重试';
    return '账号或云存档暂未就绪，请稍后重试';
}
