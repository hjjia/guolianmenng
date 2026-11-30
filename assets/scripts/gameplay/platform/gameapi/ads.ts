import { AccountClient } from './client';
import { AccountError, StoragePort } from './types';
import type { ActivityDevice } from './activity';
import { operationID } from './state';

export type AdEventKind = 'exposure' | 'click' | 'show' | 'complete' | 'cancel' | 'error';
export interface AdObservation {
    attemptId: string; kind: AdEventKind; placement: string; entry: string; provider: string; errorCode?: string;
}
interface Event {
    id: string; attempt_id: string; kind: AdEventKind; placement: string; entry: string; provider: string;
    error_code?: string; os: string; client_version: string; client_at: number;
}
interface Journal { version: 1; events: Event[]; }
const kinds: AdEventKind[] = ['exposure', 'click', 'show', 'complete', 'cancel', 'error'];
const dimension = /^[a-z][a-z0-9_-]{1,31}$/;
const identifier = /^[A-Za-z0-9_-]{12,96}$/;
const version = /^[A-Za-z0-9._+-]{1,40}$/;
const systems = ['unknown', 'ios', 'android', 'windows', 'macos', 'linux'];
function valid(event: Event): boolean {
    return !!event && [event.id, event.attempt_id, event.placement, event.entry, event.provider, event.os, event.client_version].every(value => typeof value === "string")
        && (event.error_code === undefined || typeof event.error_code === "string") && identifier.test(event.id) && identifier.test(event.attempt_id) && kinds.includes(event.kind)
        && dimension.test(event.placement) && dimension.test(event.entry) && dimension.test(event.provider)
        && (!event.error_code || event.kind === 'error' && version.test(event.error_code))
        && systems.includes(event.os) && version.test(event.client_version)
        && Number.isSafeInteger(event.client_at) && event.client_at >= 0;
}
/** A separate, bounded analysis journal. Events cannot grant rewards or change cloud state. */
export class AdAnalyticsClient {
    private flight?: Promise<void>;
    constructor(private readonly account: AccountClient, private readonly storage: StoragePort,
        private readonly device: ActivityDevice, private readonly now: () => number = Date.now) {
        if (!systems.includes(device.os) || !version.test(device.clientVersion)) throw new AccountError('invalid_ad_device');
    }
    private key(): string {
        const player = this.account.current()?.player.id;
        if (!player) throw new AccountError('reauth_required');
        const config = this.account.config;
        return 'gameapi.ads.v1:' + [config.environment, config.baseUrl.replace(/\/+$/, ''), config.gameId, config.applicationId, player].map(encodeURIComponent).join(':');
    }
    private read(key: string): Journal {
        const raw = this.storage.getItem(key);
        if (!raw) return { version: 1, events: [] };
        let value: Journal;
        try { value = JSON.parse(raw); } catch { throw new AccountError('ad_cache_invalid'); }
        if (!value || value.version !== 1 || !Array.isArray(value.events) || value.events.length > 512 || value.events.some(event => !valid(event)))
            throw new AccountError('ad_cache_invalid');
        return value;
    }
    capture(observation: AdObservation): void {
        const event: Event = { id: operationID(), attempt_id: observation.attemptId, kind: observation.kind,
            placement: observation.placement, entry: observation.entry, provider: observation.provider,
            ...(observation.errorCode ? { error_code: observation.errorCode } : {}),
            os: this.device.os, client_version: this.device.clientVersion, client_at: this.now() };
        if (!valid(event)) throw new AccountError('invalid_ad_event');
        const key = this.key(), journal = this.read(key);
        // Eviction applies to analysis only. Financial outboxes are never touched.
        journal.events = journal.events.filter(value => event.client_at - value.client_at <= 7 * 86400000).slice(-511);
        if (journal.events.some(value => value.attempt_id === event.attempt_id && value.kind === event.kind)) return;
        journal.events.push(event);
        this.storage.setItem(key, JSON.stringify(journal));
    }
    pending(): number { return this.read(this.key()).events.length; }
    flush(): Promise<void> {
        if (!this.flight) this.flight = this.performFlush().finally(() => { this.flight = undefined; });
        return this.flight;
    }
    private async performFlush(): Promise<void> {
        const player = this.account.current()?.player.id, key = this.key(), journal = this.read(key), now = this.now();
        const events = journal.events.filter(event => now - event.client_at <= 7 * 86400000);
        if (events.length !== journal.events.length) this.storage.setItem(key, JSON.stringify({ version: 1, events }));
        const batch = events.slice(0, 32);
        if (!batch.length) return;
        const response = await this.account.request('POST', '/analytics/ads', { events: batch }) as { accepted: number };
        if (this.account.current()?.player.id !== player) throw new AccountError('account_changed');
        if (!response || response.accepted !== batch.length) throw new AccountError('invalid_ad_response');
        const acknowledged = new Set(batch.map(event => event.id)), pending = this.read(key);
        pending.events = pending.events.filter(event => !acknowledged.has(event.id));
        this.storage.setItem(key, JSON.stringify(pending));
    }
}
