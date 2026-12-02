import type { LocalPlaySession, LocalPlayProfile, RunContext, RunSettlement } from './LocalPlaySession';

export interface GameCommand { name: string; args: unknown[]; summary?: RunSummary; before?: RunSummary; attemptId?: string; beforeAttemptId?: string; }
export interface RunSummary {
    runId: string; status: 'ready' | 'won' | 'lost'; score: number; turn: number; steps: number;
    validConnections: number; boardRevision: number; hintSequence: number;
    boostersUsed: { hammer: number; shuffle: number }; adSteps?: number; lossFinalized?: true;
}
export interface CloudRun { context: RunContext; summary: RunSummary; settlement: RunSettlement | null; lifeDebit?: 0 | 1; lifeRefunded?: true; continuationAd?: number; }
export interface GameDraft<T> { result: T; raw: string | null; previous: string | null; commands: GameCommand[]; }
export interface GameTransactionPort { execute<T>(session: LocalPlaySession, action: () => T): Promise<T>; clearCache(): Promise<void>; }

/** UI operations await durable local persistence; the owning transaction port schedules cloud delivery. */
export async function gameTransaction<T>(session: LocalPlaySession, action: () => T): Promise<T> {
    return session.transactionPort ? session.transactionPort.execute(session, action) : action();
}

const durableKeys: readonly (keyof LocalPlayProfile)[] = ['schemaVersion', 'wallet', 'character', 'tutorial', 'inventory', 'features', 'levels',
    'worldRoutes', 'albumLegacy', 'worldUnlocks', 'fruitCampaign', 'otherGardens', 'materials', 'growth', 'campHome', 'campGarden', 'forestRewards', 'oceanRewards',
    'workshop', 'orchardRewards', 'stamina', 'adRewards', 'discoveries', 'nextRunSequence', 'equipment'];
export type DurableProfile = Omit<LocalPlayProfile, 'activeRun' | 'initialBoard' | 'suspendedRuns' | 'pendingBattle' | 'pendingMainBattle' | 'pendingGardenBattles'>;
export function durableProfile(profile: LocalPlayProfile): DurableProfile {
    const result: Record<string, unknown> = {};
    for (const key of durableKeys) if (profile[key] !== undefined) result[key] = profile[key];
    return JSON.parse(JSON.stringify(result));
}
export function runSummary(profile: LocalPlayProfile): RunSummary | undefined {
    const run = profile.activeRun; if (!run) return;
    return { runId: run.context.runId, status: run.board.status, score: run.board.score, turn: run.board.turn, steps: run.board.steps,
        validConnections: run.validConnections, boardRevision: run.boardRevision, hintSequence: run.hintSequence,
        boostersUsed: { ...run.boostersUsed }, ...(run.board.adSteps ? { adSteps: run.board.adSteps } : {}), ...(run.lossFinalized ? { lossFinalized: true } : {}) };
}
export function mergeCloudProfile(durable: DurableProfile, local?: LocalPlayProfile, run?: CloudRun | null, runs: Record<string,CloudRun> = {}): LocalPlayProfile {
    const next: LocalPlayProfile = { ...JSON.parse(JSON.stringify(durable)), activeRun: null };
    const sameAttempt = (value: NonNullable<LocalPlayProfile['activeRun']>, remote: CloudRun): boolean =>
        value.context.syncId || remote.context.syncId ? !!value.context.syncId && value.context.syncId === remote.context.syncId : value.context.runId === remote.context.runId;
    const compatible=(value:NonNullable<LocalPlayProfile['activeRun']>,remote:CloudRun):boolean=>sameAttempt(value,remote)
        &&value.boardRevision>=remote.summary.boardRevision&&value.hintSequence>=remote.summary.hintSequence
        &&value.boostersUsed.hammer>=remote.summary.boostersUsed.hammer&&value.boostersUsed.shuffle>=remote.summary.boostersUsed.shuffle
        &&(remote.summary.status==='ready'?!value.settlement:value.board.status===remote.summary.status);
    if (local) {
        if (local.activeRun?.context.syncId) run = Object.values(runs).find(value => sameAttempt(local.activeRun!, value));
        if (local.activeRun && run && compatible(local.activeRun,run)) {
            next.activeRun = JSON.parse(JSON.stringify(local.activeRun));
            next.activeRun!.context = { ...JSON.parse(JSON.stringify(run.context)), runId: local.activeRun.context.runId,
                sequence: local.activeRun.context.sequence, seed: local.activeRun.context.seed };
            next.activeRun!.settlement = run.settlement && { ...JSON.parse(JSON.stringify(run.settlement)), runId: local.activeRun.context.runId };
            for (const field of ['lifeDebit', 'lifeRefunded', 'continuationAd'] as const) {
                if (run[field] !== undefined) (next.activeRun as any)[field] = run[field];
            }
        }
        if (local.suspendedRuns) {
            next.suspendedRuns={};
            for(const [key,value] of Object.entries(local.suspendedRuns)) {
                const remote = Object.values(runs).find(candidate => sameAttempt(value, candidate));
                if (remote && !remote.settlement && compatible(value, remote)) next.suspendedRuns[key]={...value,
                    context:{...JSON.parse(JSON.stringify(remote.context)),runId:value.context.runId,sequence:value.context.sequence,seed:value.context.seed}};
            }
        }
        if (local.initialBoard && (next.activeRun?.context.levelId === local.initialBoard.levelId
            || Object.values(next.suspendedRuns || {}).some(value => value.context.levelId === local.initialBoard!.levelId))) next.initialBoard = local.initialBoard;
    }
    next.nextRunSequence = Math.max(next.nextRunSequence, (next.activeRun?.context.sequence || 0) + 1,
        ...Object.values(next.suspendedRuns || {}).map(value => value.context.sequence + 1));
    return next;
}
