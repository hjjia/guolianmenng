import { LOCAL_PLAY_SAVE_KEY } from './LocalPlaySession';
import type { LocalStoragePort } from './LocalPlaySession';
import type { CloudRun, DurableProfile, GameCommand } from './GameTransactions';
import { AccountError } from '../platform/gameapi/types';
import type { StateOperation, StateSnapshot } from '../platform/gameapi/state';
import { readStoredProfile } from './ProfileRepository';

export type PlaySnapshot = StateSnapshot<DurableProfile, CloudRun>;
export interface SyncEntry {
    id: string; sequence: number; occurredAt: number; random: number;
    command: GameCommand; localResult?: unknown; request?: StateOperation;
    garden?: { plot: number; before: unknown; after: unknown };
}
export interface SyncConflict { entry: SyncEntry; code: string; }
export interface PlayJournal {
    schema: 2; owner: string; profile: string | null; baseline: string | null;
    nextSequence: number; entries: SyncEntry[]; conflicts: SyncConflict[];
    confirmed?: PlaySnapshot; needsReconcile: boolean;
    aliases: Record<string, unknown>;
}
export const PLAY_OWNER_KEY = LOCAL_PLAY_SAVE_KEY + '.owner';
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** A single durable envelope commits both the playable projection and its outbox.
 * The old archive key is a compatibility mirror, never the only copy of queued work.
 */
export class GameSyncJournal {
    readonly key: string;
    value: PlayJournal;
    private raw: string | null;
    constructor(private readonly base: LocalStoragePort, scope: string) {
        this.key = 'gameapi.outbox.v2:' + encodeURIComponent(scope);
        this.raw = base.getItem(this.key) || null;
        if (this.raw) {
            try { this.value = JSON.parse(this.raw); } catch { throw new AccountError('state_cache_invalid'); }
            const value = this.value;
            if (value.schema !== 2 || typeof value.owner !== 'string' || !Array.isArray(value.entries) || !Array.isArray(value.conflicts)
                || !Number.isSafeInteger(value.nextSequence) || value.nextSequence < 1 || typeof value.needsReconcile !== 'boolean'
                || value.profile !== null && typeof value.profile !== 'string' || value.baseline !== null && typeof value.baseline !== 'string'
                || !value.aliases || typeof value.aliases !== 'object' || Array.isArray(value.aliases)) throw new AccountError('state_cache_invalid');
            let sequence = 0;
            for (const entry of value.entries) {
                if (!entry || !/^[A-Za-z0-9_-]{12,96}$/.test(entry.id) || !Number.isSafeInteger(entry.sequence) || entry.sequence <= sequence
                    || !entry.command || typeof entry.command.name !== 'string' || !Array.isArray(entry.command.args)
                    || !Number.isSafeInteger(entry.occurredAt) || !Number.isFinite(entry.random) || entry.random < 0 || entry.random >= 1)
                    throw new AccountError('state_cache_invalid');
                sequence = entry.sequence;
                const request = entry.request;
                if (request && (request.operation_id !== entry.id || !Number.isSafeInteger(request.expected_version) || request.expected_version < 1
                    || !Number.isSafeInteger(request.write_generation) || request.write_generation < 1 || !/^[a-f0-9]{64}$/.test(request.rules_version)
                    || request.command?.name !== entry.command.name)) throw new AccountError('state_cache_invalid');
            }
            if (sequence >= value.nextSequence || new Set(value.entries.map(entry => entry.id)).size !== value.entries.length) throw new AccountError('state_cache_invalid');
            if (value.conflicts.some(conflict => !conflict?.entry?.command || typeof conflict.code !== 'string')) throw new AccountError('state_cache_invalid');
            if (value.confirmed && (!value.confirmed.exists || !value.confirmed.profile || !Number.isSafeInteger(value.confirmed.version)
                || value.confirmed.version < 1 || typeof value.confirmed.game_id !== 'string' || typeof value.confirmed.player_id !== 'string')) throw new AccountError('state_cache_invalid');
            this.mirror();
        } else {
            const profile = readStoredProfile(base, LOCAL_PLAY_SAVE_KEY);
            this.value = { schema: 2, owner: base.getItem(PLAY_OWNER_KEY) || '', profile, baseline: profile,
                nextSequence: 1, entries: [], conflicts: [], aliases: {}, needsReconcile: false };
        }
    }
    commit(next: PlayJournal): void {
        if ((this.base.getItem(this.key) || null) !== this.raw) throw new AccountError('state_local_write_conflict');
        const raw = JSON.stringify(next);
        this.base.setItem(this.key, raw);
        this.value = next; this.raw = raw;
        this.mirror();
    }
    update(change: (next: PlayJournal) => void): void { const next = clone(this.value); change(next); this.commit(next); }
    localProfile(raw: string): void {
        this.update(next => {
            next.profile = raw;
            if (!next.confirmed && !next.entries.length && next.baseline === null) next.baseline = raw;
        });
    }
    archive(suffix: string, value: unknown): void { this.base.setItem(this.key + ':' + suffix, JSON.stringify(value)); }
    private mirror(): void {
        // A quota failure after the atomic envelope succeeds must not turn a
        // completed local transaction into a retry that spends assets twice.
        try {
            this.base.setItem(LOCAL_PLAY_SAVE_KEY, this.value.profile || '');
            if (this.value.owner) this.base.setItem(PLAY_OWNER_KEY, this.value.owner);
        } catch { /* Reads through this journal remain durable; repair the mirror on restart. */ }
    }
}
