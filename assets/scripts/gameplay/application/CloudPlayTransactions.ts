import { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } from './LocalPlaySession';
import type { LocalStoragePort, LocalPlayProfile } from './LocalPlaySession';
import { durableProfile, mergeCloudProfile, runSummary } from './GameTransactions';
import type { CloudRun, GameCommand, GameTransactionPort } from './GameTransactions';
import { LOCAL_CAMPAIGN } from '../levels/LocalLevelCatalog';
import { ProfileReadError } from './ProfileRepository';
import { GameStateClient, operationID } from '../platform/gameapi/state';
import type { StateOpen, StateOperation } from '../platform/gameapi/state';
import { AccountClient } from '../platform/gameapi/client';
import { AccountError } from '../platform/gameapi/types';
import { CLOUD_COMMAND_CONTRACT, CLOUD_RULES_VERSION } from './CloudRulesVersion';
import { projectCampGarden } from './CampGarden';
import { CAMP_GARDEN_PRODUCTS, campCrop } from './CampGardenCatalog';
import { evaluate } from './CloudEconomyRules';
import { GameSyncJournal } from './GameSyncJournal';
import type { PlaySnapshot, SyncEntry } from './GameSyncJournal';

export interface PlaySyncStatus { state: 'local' | 'syncing' | 'ready' | 'offline' | 'conflict'; pending: number; conflicts: number; code?: string; }
interface SyncOptions {
    scope?: string; clock?: () => number; random?: () => number;
    canReconcile?: () => boolean; canUpload?: () => boolean; onQueued?: () => void; onStatus?: (status: PlaySyncStatus) => void;
}
const operationsPerRound = 20;
// Older bundles differ in two independent rules: crop unlocks and purchase quantities.
const orderBasedSinglePurchase = 'd066fac898ef8d549309a78e79eae51deffe475a6cf0a65035250af7caa1da25';
const orderBasedBulkPurchase = '129122c93fa81dac045116aaaa1a395468462aadb9dfbb9d6bbaf9b37866bca5';
const milestoneSinglePurchase = 'd1aa7420b0959f911333a1db44d19fb3fcab712eb46a9dd13ef8e64c228b39d9';
const orderBasedGardenRules = new Set([orderBasedSinglePurchase, orderBasedBulkPurchase]);
function supportsCommands(snapshot: PlaySnapshot): boolean {
    if (snapshot.exists && snapshot.profile?.schemaVersion !== 1) return false;
    if (snapshot.command_contract !== undefined) return snapshot.command_contract === CLOUD_COMMAND_CONTRACT;
    return snapshot.rules_version === CLOUD_RULES_VERSION
        || (CLOUD_COMMAND_CONTRACT === 'guolianmeng.commands.v1' && orderBasedGardenRules.has(snapshot.rules_version));
}
function requiresNewerRules(command: GameCommand, snapshot: PlaySnapshot): boolean {
    // These deployed revisions share the v1 envelope but predate the swap command.
    if (command.name === 'swapPieces') return orderBasedGardenRules.has(snapshot.rules_version)
        || snapshot.rules_version === milestoneSinglePurchase
        || snapshot.rules_version === '5221a22ed6a6bb27d618ae696668028669ba838a7fd947be0da1cdc19e1737be'
        || snapshot.rules_version === 'ea94ea2943e92d94bd6974c16d2fd9a1aa733cd1e15e8ecff968a1d637a63741';
    const singlePurchaseOnly = snapshot.rules_version === orderBasedSinglePurchase || snapshot.rules_version === milestoneSinglePurchase;
    if (command.name === 'purchaseOffer') {
        const quantity = command.args[3];
        return singlePurchaseOnly && typeof quantity === 'number' && quantity > 1;
    }
    if (command.name !== 'campGardenCommand') return false;
    const action = command.args[0] as { type: string; cropId?: string; productId?: string; quantity?: number };
    if (singlePurchaseOnly && action.type === 'buy' && (action.quantity ?? 1) > 1) return true;
    if (!orderBasedGardenRules.has(snapshot.rules_version)) return false;
    const crop = action.type === 'buy' ? CAMP_GARDEN_PRODUCTS.find(product => product.id === action.productId)?.cropId
        : action.type === 'plant' ? action.cropId : undefined;
    if (crop !== 'daisy' && crop !== 'bell') return false;
    const garden = snapshot.profile?.campGarden;
    return !garden || !projectCampGarden(garden).completedOrders[campCrop(crop).prerequisite!];
}
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const parse = (raw: string | null): LocalPlayProfile | undefined => raw ? JSON.parse(raw) : undefined;
function validatedProfile(profile: LocalPlayProfile): string {
    let raw = JSON.stringify(profile);
    LocalPlaySession.browse({ getItem: () => raw, setItem: (_key, value) => { raw = value; } }, LOCAL_CAMPAIGN);
    return raw;
}
const boardCommands = new Set(['submit', 'useBooster', 'useHint', 'swapPieces', 'finishExploration', 'finalizeLoss', 'switchTheme', 'leaveOrchardChallenge']);
function critical(profile: LocalPlayProfile): string {
    const value = durableProfile(profile); value.features.daily.connections = 0;
    if (value.tutorial) value.tutorial.firstConnectionComplete = false;
    return JSON.stringify(value);
}
function accountOwner(account: AccountClient): string {
    const player = account.current()?.player; if (!player) throw new AccountError('reauth_required');
    return 'gameapi.state.v1:' + [account.config.environment, account.config.baseUrl, player.game_id, player.id].map(encodeURIComponent).join(':');
}

/** Persist the playable projection and its outbox together before resolving a command.
 * A serialized worker delivers intents through server rules and receipts. Apply
 * reconciled projections only at a safe scene boundary, never over a live board.
 */
export class CloudPlayTransactions implements GameTransactionPort {
    readonly storage: LocalStoragePort;
    private readonly journal: GameSyncJournal;
    private client?: GameStateClient<ReturnType<typeof durableProfile>, CloudRun>;
    private connected = false;
    private flight?: Promise<void>;
    private status: PlaySyncStatus = { state: 'local', pending: 0, conflicts: 0 };
    private readonly clock: () => number;
    private readonly random: () => number;
    constructor(account: AccountClient | null, private readonly base: LocalStoragePort,
        private readonly legacyEquipment?: () => NonNullable<LocalPlayProfile['equipment']>,
        private readonly restoredEquipment?: (value: LocalPlayProfile['equipment']) => void,
        private readonly options: SyncOptions = {}) {
        this.clock = options.clock || Date.now; this.random = options.random || Math.random;
        const scope = options.scope || (account ? [account.config.environment, account.config.baseUrl, account.config.gameId].join(':') : 'guest');
        this.journal = new GameSyncJournal(base, scope);
        const owner = this.journal.value.owner;
        if (owner && /^(development|test|production):/.test(scope)) {
            let parts: string[];
            try { parts = owner.slice('gameapi.state.v1:'.length).split(':').map(decodeURIComponent); }
            catch { throw new AccountError('state_cache_invalid'); }
            if (!owner.startsWith('gameapi.state.v1:') || parts.length !== 4 || parts.some(part => !part)) throw new AccountError('state_cache_invalid');
            const prefix = parts[0] + ':' + parts[1] + ':';
            if (!scope.startsWith(prefix) || scope.slice(prefix.length).startsWith('game_') && scope.slice(prefix.length) !== parts[2]) {
                this.journal.archive('foreign-scope', this.journal.value);
                this.journal.commit({ schema: 2, owner: '', profile: null, baseline: null, nextSequence: 1, entries: [], conflicts: [], aliases: {}, needsReconcile: false });
            }
        }
        this.storage = {
            getItem: key => key === LOCAL_PLAY_SAVE_KEY ? this.journal.value.profile : base.getItem(key),
            setItem: (key, value) => key === LOCAL_PLAY_SAVE_KEY ? this.journal.localProfile(value) : base.setItem(key, value), gameTransactions: this,
        };
        if (this.journal.value.owner) this.importLegacy(this.journal.value.owner);
        if (account?.current()) this.attachAccount(account);
    }
    syncStatus(): PlaySyncStatus { return { ...this.status, pending: this.journal.value.entries.length, conflicts: this.journal.value.conflicts.length }; }
    private notify(state: PlaySyncStatus['state'], code?: string): void {
        this.status = { state, pending: this.journal.value.entries.length, conflicts: this.journal.value.conflicts.length, ...(code ? { code } : {}) };
        try { this.options.onStatus?.(this.syncStatus()); }
        catch (error) { console.warn('[PlaySync] 状态观察者更新失败', error); }
    }
    attachAccount(account: AccountClient): void {
        const owner = accountOwner(account), value = this.journal.value;
        if (value.owner && value.owner !== owner) {
            if (!this.options.canReconcile?.()) throw new AccountError('account_changed');
            this.journal.archive('account:' + value.owner, value);
            const archived = this.base.getItem(this.journal.key + ':account:' + owner);
            if (archived) this.journal.commit(JSON.parse(archived));
            else this.journal.commit({ schema: 2, owner, profile: null, baseline: null, nextSequence: 1, entries: [], conflicts: [], aliases: {}, needsReconcile: true });
            this.connected = false;
        }
        if (!this.journal.value.owner) this.journal.update(next => { next.owner = owner; });
        this.client = new GameStateClient(account);
        this.importLegacy(owner);
    }
    private importLegacy(owner: string): void {
        if (this.journal.value.confirmed) return;
        const raw = this.base.getItem(owner + ':snapshot'), pending = this.base.getItem(owner + ':pending');
        if (!raw && !pending) return;
        let snapshot: PlaySnapshot | undefined, legacy: { request: StateOperation; raw: string; previous: string | null; result: unknown } | undefined;
        try {
            snapshot = raw ? JSON.parse(raw) : undefined; legacy = pending ? JSON.parse(pending) : undefined;
            if (snapshot && (!snapshot.exists || !snapshot.profile || !Number.isSafeInteger(snapshot.version))) throw Error();
            if (legacy && (!legacy.request?.operation_id || typeof legacy.raw !== 'string')) throw Error();
        } catch { throw new AccountError('state_cache_invalid'); }
        this.journal.update(next => {
            next.confirmed = snapshot;
            if (legacy) {
                next.entries.unshift({ id: legacy.request.operation_id, sequence: 1, occurredAt: this.clock(), random: .5,
                    command: legacy.request.command as GameCommand, request: legacy.request, localResult: legacy.result });
                for (let index = 0; index < next.entries.length; index++) next.entries[index].sequence = index + 1;
                next.nextSequence = next.entries.length + 1;
                if (next.entries.length === 1) { next.profile = legacy.raw; next.baseline = legacy.previous; }
            }
        });
        if (legacy) { this.journal.archive('legacy-pending', legacy); this.base.setItem(owner + ':pending', ''); }
    }
    async execute<T>(app: LocalPlaySession, action: () => T): Promise<T> {
        const timeline = { now: this.clock(), random: this.random() }, draft = app.draft(action, timeline);
        if (draft.raw === draft.previous || draft.raw === null) return draft.result;
        if (draft.previous !== this.journal.value.profile) throw new AccountError('state_local_write_conflict');
        const next = parse(draft.raw)!, before = parse(draft.previous), command = draft.commands[0];
        if (!draft.commands.length || command.name === 'submit' && !next.activeRun?.settlement && before && critical(before) === critical(next)) {
            if (draft.commands.length > 1 || !command && before && critical(before) !== critical(next)) throw new AccountError('invalid_game_transaction');
            this.journal.localProfile(draft.raw); return draft.result;
        }
        if (draft.commands.length !== 1 || command.name === 'resetProgress') throw new AccountError('invalid_game_transaction');
        const id = operationID(), starting = command.name === 'start' || command.name === 'startOrchardChallenge';
        const run = next.activeRun;
        if (starting && run && !run.context.syncId && (!before?.activeRun || run.context.runId !== before.activeRun.context.runId)) run.context.syncId = id;
        const intent: GameCommand = { name: command.name, args: ['submit', 'swapPieces', 'finishExploration'].includes(command.name) ? [] : command.name === 'useBooster' ? [command.args[0]] : clone(command.args) };
        const summary = runSummary(next), previous = before && runSummary(before);
        if (summary) intent.summary = summary;
        if (previous) intent.before = previous;
        if ((starting || boardCommands.has(command.name) || command.name === 'prepareAdReward' || command.name === 'redeemAdReward') && run?.context.syncId) intent.attemptId = run.context.syncId;
        if (before?.activeRun?.context.syncId) intent.beforeAttemptId = before.activeRun.context.syncId;
        const entry: SyncEntry = { id, sequence: this.journal.value.nextSequence, occurredAt: timeline.now, random: timeline.random, command: intent, localResult: clone(draft.result ?? null) };
        if (command.name === 'campGardenCommand') {
            const plot = (command.args[0] as { plot?: number })?.plot;
            if (typeof plot === 'number') entry.garden = { plot, before: clone(before?.campGarden?.plots[plot] ?? null), after: clone(next.campGarden?.plots[plot] ?? null) };
        }
        this.journal.update(value => { value.entries.push(entry); value.nextSequence++; value.profile = JSON.stringify(next); value.needsReconcile = true; });
        this.notify(this.client ? 'syncing' : 'local');
        if (this.options.onQueued) this.options.onQueued();
        else if (this.client) void this.flush().catch(() => {});
        if (starting && run && draft.result && typeof draft.result === 'object') return { ...draft.result, syncId: run.context.syncId } as T;
        return draft.result;
    }
    async connect(): Promise<void> { this.connected = false; await this.flush(); }
    /** An owning runtime schedules each bounded round. Standalone callers retain
     * the drain contract, yielding to the event loop between rounds. */
    flush(): Promise<void> {
        if (!this.flight) this.flight = (async () => {
            do {
                await this.synchronize();
                if (this.options.onQueued || !this.client || !this.journal.value.entries.length || this.options.canUpload?.() === false) return;
                await new Promise<void>(resolve => setTimeout(resolve, 0));
            } while (true);
        })().finally(() => { this.flight = undefined; });
        return this.flight;
    }
    private async open(): Promise<void> {
        if (!this.client) throw new AccountError('reauth_required');
        const remote = await this.client.read();
        if (!supportsCommands(remote)) {
            // A readable save can still be restored without claiming the writer or replaying an uncertain spend.
            if (remote.profile?.schemaVersion === 1 && remote.exists && !this.journal.value.entries.length) {
                validatedProfile(mergeCloudProfile(remote.profile));
                this.journal.update(next => { next.confirmed = remote; next.needsReconcile = true; });
                this.reconcile();
            }
            throw new AccountError('rules_version_conflict');
        }
        const state = this.journal.value;
        let migration: StateOpen['migration'] = { operation_id: operationID(), source_version: 'guolianmeng.local.play.v1', checksum: '' };
        const prior = this.base.getItem(state.owner + ':open');
        if (!remote.exists && prior) {
            try { migration = JSON.parse(prior); } catch { throw new AccountError('state_cache_invalid'); }
        } else if (!remote.exists && state.baseline) {
            let raw = state.baseline;
            const profile = LocalPlaySession.browse({ getItem: () => raw, setItem: (_key, value) => { raw = value; } }, LOCAL_CAMPAIGN).snapshot();
            if (!profile.equipment && this.legacyEquipment) profile.equipment = this.legacyEquipment();
            migration.profile = durableProfile(profile);
            const runs: Record<string, CloudRun> = {};
            let battle: LocalPlayProfile | undefined;
            try { battle = new LocalPlaySession({ getItem: () => raw, setItem: (_key, value) => { raw = value; } }, LOCAL_CAMPAIGN).snapshot(); }
            catch (error) {
                if (!(error instanceof ProfileReadError) || !['S11', 'S12', 'S13', 'S14', 'S15', 'S16', 'S17'].includes(error.issue.code)) throw error;
                this.journal.archive('legacy-board-recovery', state.baseline);
            }
            for (const run of [battle?.activeRun, ...Object.values(battle?.suspendedRuns || {})]) if (run) runs[run.context.runId] = {
                context: run.context, summary: runSummary({ ...profile, activeRun: run })!, settlement: run.settlement,
                ...(run.lifeDebit !== undefined ? { lifeDebit: run.lifeDebit } : {}), ...(run.lifeRefunded ? { lifeRefunded: true } : {}), ...(run.continuationAd ? { continuationAd: run.continuationAd } : {}),
            };
            if (Object.keys(runs).length) { migration.runs = runs; migration.current_run = battle?.activeRun?.context.runId || ''; }
        }
        if (!remote.exists) this.base.setItem(state.owner + ':open', JSON.stringify(migration));
        let device = this.base.getItem('gameapi.device.v1');
        if (!device) { device = operationID(); this.base.setItem('gameapi.device.v1', device); }
        const opened = await this.client.open({ device_id: device, expected_generation: remote.write_generation, take_over: true, migration });
        if (!supportsCommands(opened)) throw new AccountError('rules_version_conflict');
        this.journal.update(next => { next.confirmed = opened; next.needsReconcile = true; });
        this.base.setItem(state.owner + ':open', ''); this.connected = true;
    }
    private command(entry: SyncEntry, snapshot: PlaySnapshot): GameCommand {
        const command = clone(entry.command), aliases = this.journal.value.aliases;
        if (command.name === 'redeemAdReward' || command.name === 'cancelAdReward') {
            const key = 'result:' + JSON.stringify(command.args[0]);
            if (Object.prototype.hasOwnProperty.call(aliases, key)) command.args[0] = clone(aliases[key]);
        }
        if (command.name === 'purchaseOffer' && typeof command.args[1] === 'number') command.args[1] = snapshot.profile!.features.purchaseSequence;
        if (command.name === 'campGardenCommand') {
            if (entry.garden) {
                const alias = 'plot:' + JSON.stringify(entry.garden.before);
                const expected = Object.prototype.hasOwnProperty.call(aliases, alias) ? aliases[alias] : entry.garden.before;
                if (JSON.stringify(snapshot.profile?.campGarden?.plots[entry.garden.plot] ?? null) !== JSON.stringify(expected)) throw new AccountError('garden_plot_conflict', 422);
            }
            const action = command.args[0] as { type: string; revision: number; quantity?: number };
            if (action.type === 'buy' && action.quantity === 1) delete action.quantity;
            action.revision = snapshot.profile?.campGarden?.revision || 0;
        }
        return command;
    }
    private acknowledge(entry: SyncEntry, snapshot: PlaySnapshot): void {
        if (this.journal.value.entries[0]?.id !== entry.id) throw new AccountError('state_local_write_conflict');
        this.journal.update(next => {
            next.confirmed = snapshot; next.entries.shift(); next.needsReconcile = true;
            if (entry.command.name === 'prepareAdReward' && entry.localResult && snapshot.result) next.aliases['result:' + JSON.stringify(entry.localResult)] = snapshot.result;
            if (entry.garden) next.aliases['plot:' + JSON.stringify(entry.garden.after)] = snapshot.profile?.campGarden?.plots[entry.garden.plot] ?? null;
            if (snapshot.result === false && entry.localResult !== false) next.conflicts.push({ entry, code: 'operation_not_applied' });
        });
    }
    private reject(entry: SyncEntry, code: string): void {
        this.journal.archive('rejected:' + entry.id, { entry, code });
        this.journal.update(next => { next.entries = next.entries.filter(value => value.id !== entry.id); next.conflicts.push({ entry, code }); next.needsReconcile = true; });
    }
    private async synchronize(): Promise<void> {
        if (!this.client || this.options.canUpload?.() === false) return;
        this.notify('syncing'); let conflicts = 0, processed = 0;
        try {
            if (!this.connected) await this.open();
            while (this.journal.value.entries.length && processed < operationsPerRound && this.options.canUpload?.() !== false) {
                processed++;
                const entry = this.journal.value.entries[0];
                if (entry.request) {
                    try { this.acknowledge(entry, await this.client.operation(entry.id)); continue; }
                    catch (error) { if (!(error instanceof AccountError) || error.status !== 404) throw error; }
                }
                const snapshot = this.journal.value.confirmed!;
                if (!supportsCommands(snapshot) || requiresNewerRules(entry.command, snapshot)) throw new AccountError('rules_version_conflict');
                if (!entry.request || entry.request.expected_version !== snapshot.version || entry.request.write_generation !== snapshot.write_generation
                    || entry.request.rules_version !== snapshot.rules_version) {
                    let command: GameCommand;
                    try { command = this.command(entry, snapshot); }
                    catch (error) { if (error instanceof AccountError && error.status === 422) { this.reject(entry, error.code); continue; } throw error; }
                    const request: StateOperation = { operation_id: entry.id, expected_version: snapshot.version, write_generation: snapshot.write_generation,
                        rules_version: snapshot.rules_version, command };
                    this.journal.update(next => { next.entries[0].request = request; });
                }
                const request = this.journal.value.entries[0].request!;
                try { this.acknowledge(entry, await this.client.execute(request)); conflicts = 0; }
                catch (error) {
                    if (error instanceof AccountError && ['state_version_conflict', 'write_session_changed', 'rules_version_conflict'].includes(error.code) && ++conflicts <= 3) {
                        this.connected = false; await this.open(); continue;
                    }
                    if (error instanceof AccountError && [400, 422].includes(error.status)) { this.reject(entry, error.code); continue; }
                    throw error;
                }
            }
            const reconciled = this.reconcile();
            if (reconciled || this.status.state !== 'conflict') this.notify(this.journal.value.entries.length ? 'syncing' : this.journal.value.conflicts.length ? 'conflict' : 'ready');
        } catch (error) {
            this.connected = false;
            const code = error instanceof AccountError ? error.code : 'sync_failed';
            this.notify(['rules_version_conflict', 'account_changed', 'state_cache_invalid'].includes(code) ? 'conflict' : 'offline', code);
            throw error;
        }
    }
    /** Call before activating a destination scene, never while mutating a live board. */
    reconcile(force = false): boolean {
        const state = this.journal.value;
        if (!state.confirmed?.profile || !state.needsReconcile || !force && this.options.canReconcile && !this.options.canReconcile()) return false;
        if (state.entries.some(entry => !!entry.request)) return false; // The fetched snapshot might already include this operation.
        let snapshot = clone(state.confirmed);
        try {
            for (const entry of state.entries) {
                const result = evaluate({ mode: 'command', profile: snapshot.profile!, runs: snapshot.runs, currentRun: snapshot.current_run,
                    command: this.command(entry, snapshot), now: entry.occurredAt, random: entry.random });
                snapshot = { ...snapshot, profile: result.profile, runs: result.runs, current_run: result.currentRun };
            }
            const local = parse(state.profile), run = snapshot.runs[snapshot.current_run];
            const invalidAttempts = new Set(state.conflicts.filter(value => boardCommands.has(value.entry.command.name))
                .map(value => value.entry.command.attemptId).filter(Boolean));
            if (local) {
                if (invalidAttempts.has(local.activeRun?.context.syncId)) local.activeRun = null;
                for (const [key, value] of Object.entries(local.suspendedRuns || {})) if (invalidAttempts.has(value.context.syncId)) delete local.suspendedRuns![key];
            }
            const profile = mergeCloudProfile(snapshot.profile!, local, run, snapshot.runs);
            const raw = validatedProfile(profile);
            this.journal.update(next => { next.profile = raw; next.needsReconcile = false; });
            this.base.setItem(state.owner + ':snapshot', JSON.stringify(state.confirmed));
            this.restoredEquipment?.(profile.equipment);
            return true;
        } catch (error) {
            this.notify('conflict', error instanceof AccountError ? error.code : error instanceof ProfileReadError ? error.issue.code : 'state_rebase_failed');
            return false;
        }
    }
    async clearCache(): Promise<void> {
        if (this.journal.value.entries.length) throw new AccountError('state_pending');
        const snapshot = this.journal.value.confirmed;
        if (snapshot?.profile) {
            this.journal.archive('before-cache-clear', this.journal.value.profile);
            this.journal.update(next => { next.profile = JSON.stringify(mergeCloudProfile(snapshot.profile!)); });
        } else {
            const profile = parse(this.journal.value.profile);
            if (profile) this.journal.localProfile(JSON.stringify({ ...durableProfile(profile), activeRun: null }));
        }
    }
}
