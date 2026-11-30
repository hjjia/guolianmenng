import { AccountClient } from './client';
import { AccountError, StoragePort } from './types';
import { operationID } from './state';

export type DeviceOS = 'unknown' | 'ios' | 'android' | 'windows' | 'macos' | 'linux';
export interface ActivityDevice { os: DeviceOS; clientVersion: string; }
interface Entry { id: string; kind?: 'enter' | 'active'; os: DeviceOS; client_version: string; client_at: number; }
interface Pending { version: 1; events: Entry[]; }
const systems: DeviceOS[] = ['unknown', 'ios', 'android', 'windows', 'macos', 'linux'];

export function deviceOS(value: string): DeviceOS {
    const text = value.toLowerCase();
    if (/ios|iphone|ipad/.test(text)) return 'ios';
    if (text.includes('android')) return 'android';
    if (/mac|os x/.test(text)) return 'macos';
    if (text.includes('win')) return 'windows';
    if (text.includes('linux')) return 'linux';
    return 'unknown';
}

/** Actual gameplay entry and foreground midnight continuation are reported; login/profile refresh is not activity.
 * Analytics has its own bounded journal and never touches economic operations. */
export class ActivityClient {
    private flight?: Promise<void>;
    private receiptPlayer?: string;
    private nextDayAt?: number;
    private currentDayRecorded = true;
    constructor(private readonly account: AccountClient, private readonly storage: StoragePort,
        private readonly device: ActivityDevice, private readonly now: () => number = Date.now) {
        if (!systems.includes(device.os) || !/^[A-Za-z0-9._+-]{1,40}$/.test(device.clientVersion)) throw new AccountError('invalid_activity_device');
    }
    private key(): string {
        const player = this.account.current()?.player.id;
        if (!player) throw new AccountError('reauth_required');
        const config = this.account.config;
        return 'gameapi.activity.v1:' + [config.environment, config.baseUrl.replace(/\/+$/, ''), config.gameId, config.applicationId, player].map(encodeURIComponent).join(':');
    }
    private read(key: string): Pending {
        const raw = this.storage.getItem(key);
        if (!raw) return { version: 1, events: [] };
        let value: Pending;
        try { value = JSON.parse(raw); } catch { throw new AccountError('activity_cache_invalid'); }
        if (!value || value.version !== 1 || !Array.isArray(value.events) || value.events.length > 128 || value.events.some(event =>
            !event || (event.kind !== undefined && event.kind !== 'enter' && event.kind !== 'active')
            || !/^[A-Za-z0-9_-]{12,96}$/.test(event.id) || !systems.includes(event.os) || !/^[A-Za-z0-9._+-]{1,40}$/.test(event.client_version)
            || !Number.isSafeInteger(event.client_at) || event.client_at < 0)) throw new AccountError('activity_cache_invalid');
        return value;
    }
    /** Capture once per foreground gameplay entry, after an account is known. */
    enter(): void { this.capture('enter'); }
    /** Continue an existing foreground session across the server's business midnight. */
    active(): void { this.capture('active'); }
    private capture(kind: 'enter' | 'active'): void {
        const key = this.key(), pending = this.read(key), now = this.now();
        pending.events = pending.events.filter(event => now - event.client_at <= 7 * 86400000).slice(-127);
        pending.events.push({ id: operationID(), kind, os: this.device.os, client_version: this.device.clientVersion, client_at: now });
        this.storage.setItem(key, JSON.stringify(pending));
    }
    flush(): Promise<void> {
        if (!this.flight) this.flight = this.performFlush().finally(() => { this.flight = undefined; });
        return this.flight;
    }
    private async performFlush(): Promise<void> {
        const player = this.account.current()?.player.id, key = this.key(), batch = this.read(key).events.slice(0, 32);
        if (!batch.length) return;
        const result = await this.account.request('POST', '/analytics/entries', { events: batch }) as {
            accepted: number; server_time?: number; next_day_at?: number; current_day_recorded?: boolean;
        };
        if (this.account.current()?.player.id !== player) throw new AccountError('account_changed');
        if (!result || result.accepted !== batch.length) throw new AccountError('invalid_activity_response');
        if (Number.isSafeInteger(result.server_time) && Number.isSafeInteger(result.next_day_at) && typeof result.current_day_recorded === 'boolean') {
            const wait = result.next_day_at! - result.server_time!;
            if (wait > 0 && wait <= 26 * 3600000) {
                this.receiptPlayer = player;
                this.nextDayAt = this.now() + wait;
                this.currentDayRecorded = result.current_day_recorded;
            }
        }
        const acknowledged = new Set(batch.map(event => event.id)), pending = this.read(key);
        pending.events = pending.events.filter(event => !acknowledged.has(event.id));
        this.storage.setItem(key, JSON.stringify(pending));
    }
    pending(): number { return this.read(this.key()).events.length; }
    nextBusinessDayDelay(): number | undefined {
        return this.receiptPlayer === this.account.current()?.player.id && this.nextDayAt !== undefined
            ? Math.max(0, this.nextDayAt - this.now()) : undefined;
    }
    needsDayActivity(): boolean { return this.receiptPlayer === this.account.current()?.player.id && !this.currentDayRecorded; }
}
