export interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void; }
export interface AccountConfig { enabled: boolean; baseUrl: string; gameId: string; applicationId: string; environment: 'development' | 'test' | 'production'; clientVersion?: string; }
export interface Player { id: string; game_id: string; status: string; }
export interface DisplayProfile { player_id: string; game_id: string; display_name: string; avatar_url: string; source: 'default' | 'wechat'; version: number; updated_at: string | null; }
export interface Credentials { access_token: string; refresh_token: string; expires_in: number; player: Player; }
export interface AccountSnapshot { player: Player; profile: DisplayProfile; profileLoaded: boolean; expiresAt: number; }
export interface Transport { request(method: 'GET' | 'POST' | 'PUT', url: string, data: unknown, token?: string): Promise<unknown>; }
export class AccountError extends Error {
    constructor(readonly code: string, readonly status = 0) { super(code); this.name = 'AccountError'; }
}
export function configured(config: AccountConfig): boolean {
    return config.enabled && (/^https:\/\/[^/?#]+(?:\/[^?#]*)?$/.test(config.baseUrl) || config.environment === 'development' && loopbackHTTP(config.baseUrl))
        && /^game_[a-zA-Z0-9_-]+$/.test(config.gameId) && /^app_[a-zA-Z0-9_-]+$/.test(config.applicationId)
        && ['development', 'test', 'production'].includes(config.environment);
}
export function loopbackHTTP(value: string): boolean {
    const match = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::([0-9]{1,5}))?\/?$/.exec(value);
    return !!match && (!match[1] || Number(match[1]) >= 1 && Number(match[1]) <= 65535);
}
