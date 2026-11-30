import { AccountClient } from './client';
import { AccountConfig, AccountError, AccountSnapshot, StoragePort, Transport } from './types';

interface Callback { success?: (value: any) => void; fail?: (value: any) => void; }
export interface UserInfo { nickName: string; avatarUrl: string; }
export interface ButtonRect { left: number; top: number; width: number; height: number; }
export interface NativeUserButton { onTap(callback: (value: { userInfo?: UserInfo; errMsg?: string }) => void): void; hide?(): void; destroy(): void; }
export interface WechatAPI {
    login(options: Callback & { timeout: number }): void;
    checkSession?(options: Callback): void;
    request(options: Callback & { url: string; method: string; data?: unknown; header: Record<string, string>; timeout: number }): void;
    requirePrivacyAuthorize?(options: Callback): void;
    openPrivacyContract?(options: Callback): void;
    getSetting(options: Callback): void;
    getUserInfo(options: Callback): void;
    createUserInfoButton(options: { type: 'text'; text: string; style: ButtonRect & Record<string, string | number>; lang: 'zh_CN'; withCredentials: false }): NativeUserButton;
}
function callback<T>(invoke: (options: Callback) => void, code: string, timeout = 10000): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new AccountError(code)), timeout);
        const finish = (action: () => void): void => { clearTimeout(timer); action(); };
        try { invoke({ success: value => finish(() => resolve(value)), fail: () => finish(() => reject(new AccountError(code))) }); }
        catch { finish(() => reject(new AccountError(code))); }
    });
}
export class WechatTransport implements Transport {
    constructor(private readonly wx: WechatAPI) { }
    async request(method: 'GET' | 'POST' | 'PUT', url: string, data: unknown, token?: string): Promise<unknown> {
        const response = await callback<{ statusCode: number; data: { data?: unknown; error?: { code?: string } } }>(options => this.wx.request({ ...options, url, method, data,
            timeout: 8000, header: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } }), 'network_unavailable');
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
    constructor(config: AccountConfig, storage: StoragePort, private readonly wx: WechatAPI) { this.client = new AccountClient(config, storage, new WechatTransport(wx)); }
    async privacy(): Promise<void> {
        if (!this.wx.requirePrivacyAuthorize) throw new AccountError('privacy_unavailable');
        await callback(options => this.wx.requirePrivacyAuthorize!(options), 'privacy_not_authorized', 120000);
    }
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
        const result = await callback<{ code: string }>(options => this.wx.login({ ...options, timeout: 8000 }), 'wechat_login_failed');
        if (!result.code) throw new AccountError('wechat_login_failed');
        return this.client.login(result.code);
    }
    private async save(info: UserInfo): Promise<void> {
        if (!info || typeof info.nickName !== 'string' || typeof info.avatarUrl !== 'string') throw new AccountError('invalid_user_info');
        await this.client.saveWechatProfile(info.nickName, info.avatarUrl.replace(/^http:\/\//, 'https://'));
    }
    async syncAuthorizedProfile(): Promise<boolean> {
        await this.privacy();
        const setting = await callback<{ authSetting: Record<string, boolean> }>(options => this.wx.getSetting(options), 'user_setting_failed');
        if (!setting.authSetting?.['scope.userInfo']) return false;
        const result = await callback<{ userInfo: UserInfo }>(options => this.wx.getUserInfo(options), 'user_info_failed');
        await this.save(result.userInfo); return true;
    }
    createProfileButton(rect: ButtonRect, result: (status: 'saved' | 'denied' | 'failed') => void, started: () => void = () => {}): NativeUserButton {
        const player = this.client.current()?.player.id;
        const button = this.wx.createUserInfoButton({ type: 'text', text: '', withCredentials: false, lang: 'zh_CN',
            style: { ...rect, backgroundColor: 'transparent', color: 'transparent', borderWidth: 0, fontSize: 1 } });
        let active = true, busy = false;
        const destroy = button.destroy.bind(button);
        button.destroy = () => { active = false; destroy(); };
        button.onTap(value => {
            if (!active || busy) return;
            if (!player || this.client.current()?.player.id !== player) { result('failed'); return; }
            if (!value.userInfo) { result('denied'); return; }
            busy = true;
            started();
            void this.save(value.userInfo).then(() => { if (active) result('saved'); }, () => { if (active) result('failed'); }).finally(() => { busy = false; });
        });
        return button;
    }
    openPrivacy(): void { this.wx.openPrivacyContract?.({ fail: () => {} }); }
}
