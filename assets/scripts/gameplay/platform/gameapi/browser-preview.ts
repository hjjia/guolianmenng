import { AccountClient } from './client';
import { ROUTES } from './endpoints';
import { AccountConfig, AccountError, AccountSnapshot, StoragePort, Transport, loopbackHTTP } from './types';

export interface DevelopmentSettings { enabled: boolean; environment: 'development'; baseUrl: string; gameCode: string; identity: string; }
interface Manifest extends AccountConfig { mode: string; game_code: string; }

/** Browser networking is independent of the WeChat credential provider. */
export class BrowserTransport implements Transport {
    constructor(private readonly fetcher: typeof fetch = fetch) { }
    async request(method: 'GET' | 'POST' | 'PUT', url: string, data: unknown, token?: string): Promise<unknown> {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 8000);
        try {
            const send = this.fetcher;
            const response = await send(url, { method, credentials: 'omit', signal: controller.signal,
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
                ...(method !== 'GET' && data !== undefined ? { body: JSON.stringify(data) } : {}) });
            let envelope: { data?: unknown; error?: { code?: string } };
            try { envelope = await response.json(); } catch { throw new AccountError('invalid_response'); }
            if (!response.ok) throw new AccountError(envelope?.error?.code || 'request_failed', response.status);
            if (!envelope || !Object.prototype.hasOwnProperty.call(envelope, 'data')) throw new AccountError('invalid_response');
            return envelope.data;
        } catch (error) { if (error instanceof AccountError) throw error; throw new AccountError('network_unavailable'); }
        finally { clearTimeout(timer); }
    }
}

/** Only credential acquisition differs; every business call uses AccountClient. */
export class DevelopmentAccount {
    readonly mode = 'development' as const;
    readonly client: AccountClient;
    private constructor(config: AccountConfig, storage: StoragePort, transport: Transport, private readonly identity: string) {
        this.client = new AccountClient(config, storage, transport);
    }
    static async connect(settings: DevelopmentSettings, storage: StoragePort, transport: Transport = new BrowserTransport()): Promise<DevelopmentAccount> {
        if (!settings.enabled || settings.environment !== 'development' || !loopbackHTTP(settings.baseUrl) || !/^[a-z][a-z0-9_-]{2,63}$/.test(settings.gameCode)
            || !/^[a-z0-9_-]{1,48}$/.test(settings.identity)) throw new AccountError('development_configuration_invalid');
        const base = settings.baseUrl.replace(/\/+$/, '');
        const key = 'gameapi.development.config:' + encodeURIComponent(base) + ':' + settings.gameCode;
        let manifest: Manifest;
        try { manifest = await transport.request('POST', base + ROUTES.developmentLogin, { game_code: settings.gameCode }) as Manifest; }
        catch (error) {
            if (!(error instanceof AccountError) || error.code !== 'network_unavailable') throw error;
            const cached = storage.getItem(key); if (!cached) throw error;
            try { manifest = JSON.parse(cached); } catch { throw new AccountError('development_configuration_invalid'); }
        }
        if (!manifest || manifest.mode !== 'development' || manifest.game_code !== settings.gameCode || manifest.environment !== 'development'
            || typeof manifest.baseUrl !== 'string' || !loopbackHTTP(manifest.baseUrl) || !manifest.enabled) throw new AccountError('development_server_mismatch');
        storage.setItem(key, JSON.stringify(manifest));
        return new DevelopmentAccount({ ...manifest, baseUrl: base }, storage, transport, settings.identity);
    }
    signIn(): Promise<AccountSnapshot> { return this.client.login('dev:' + this.identity); }
}
