import type { ActiveRun, LocalPlayProfile, RunContext } from './LocalPlaySession';
import { validFruitCampaign } from '../levels/fruit/FruitCampaign';
import { validOtherGardens } from '../levels/OtherGardenCampaign';
import { validOrchardChallengeConfig } from './OrchardEconomy';

/** Map navigation needs identity and status, never a playable board. */
export interface BattleResumeInfo {
    context: Pick<RunContext, 'runId' | 'levelId' | 'worldId' | 'chapterId' | 'side'>;
    board: { status: 'ready' | 'won' | 'lost' };
}
export function currentRunInfo(profile: LocalPlayProfile): BattleResumeInfo | null {
    return profile.activeRun || profile.pendingBattle || null;
}
const object = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const safe = (check: () => boolean): boolean => { try { return check(); } catch { return false; } };

/** Park transient payloads while core transactions keep using one atomic archive write. */
export class DeferredBattle {
    private readonly active: unknown;
    private readonly opening: unknown;
    private readonly suspended: unknown;
    private readonly badRecipes: Partial<Record<'fruitCampaign' | 'otherGardens', unknown>> = {};
    private readonly challengeConfigs = new Map<string, Record<string, unknown>>();
    readonly issues: string[] = [];
    constructor(profile: LocalPlayProfile) {
        this.active = profile.activeRun; this.opening = profile.initialBoard; this.suspended = profile.suspendedRuns;
        profile.activeRun = null; delete profile.initialBoard; delete profile.suspendedRuns;
        for (const key of ['fruitCampaign', 'otherGardens'] as const) {
            const state = profile[key];
            if (!object(state)) continue; // Permanent campaign state still has to pass core validation.
            const check = key === 'fruitCampaign' ? validFruitCampaign : validOtherGardens;
            if (!safe(() => check({ ...state, recipes: {} } as any))) continue;
            const recipes = state.recipes;
            const valid: Record<string, any> = Object.create(null), invalid: Record<string, unknown> = Object.create(null);
            if (object(recipes)) {
                for (const [id, recipe] of Object.entries(recipes)) {
                    if (safe(() => check({ ...state, recipes: { [id]: recipe } } as any))) valid[id] = recipe;
                    else invalid[id] = recipe;
                }
                if (Object.keys(invalid).length) this.badRecipes[key] = invalid;
            } else this.badRecipes[key] = recipes;
            if (Object.prototype.hasOwnProperty.call(this.badRecipes, key)) this.issues.push(key + '.recipes');
            state.recipes = valid;
        }
        // Challenge recipes/geometry are caches; claimed flags and payout rules stay authoritative.
        const challenges = profile.orchardRewards?.challenges;
        if (object(challenges)) for (const [id, challenge] of Object.entries(challenges)) {
            if (!object(challenge)) continue;
            if (validOrchardChallengeConfig(challenge)) continue;
            this.challengeConfigs.set(id, { recipe: challenge.recipe, seed: challenge.seed, layout: challenge.layout });
            let seed = 20261113; for (const c of id) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
            challenge.seed = seed; challenge.layout = 2;
            challenge.recipe = { version: 4, ordinal: Math.max(1, Object.keys(profile.levels || {}).length + 1), learned: (profile.fruitCampaign?.learned || 0) & 127 };
            this.issues.push('orchardRewards.challenges.' + id);
        }
    }
    /** Only small, checked identity fields are exposed to the map. */
    summary(value: unknown = this.active): BattleResumeInfo | null {
        if (!object(value) || !object(value.context)) return null;
        const c = value.context, b = object(value.board) ? value.board : undefined;
        if (![c.runId, c.levelId, c.worldId, c.chapterId].every(s => typeof s === 'string' && s.length > 0 && s.length <= 100)) return null;
        const side = object(c.side) && ['daily', 'harvest'].includes(c.side.mode) && typeof c.side.key === 'string'
            && c.side.key.length <= 100 && Number.isSafeInteger(c.side.reward) && c.side.reward >= 0 ? { mode: c.side.mode, key: c.side.key, reward: c.side.reward } as RunContext['side'] : undefined;
        return { context: { runId: c.runId, levelId: c.levelId, worldId: c.worldId, chapterId: c.chapterId, ...(side ? { side } : {}) },
            board: { status: b && ['ready', 'won', 'lost'].includes(b.status) ? b.status : 'ready' } };
    }
    heldGrowthDays(): string[] {
        return [this.active, ...this.suspendedEntries().map(([, run]) => run)].flatMap(run => {
            if (!object(run) || !object(run.context) || !object(run.board) || run.board.status !== 'ready') return [];
            const day = run.context.growthRun?.day;
            return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? [day] : [];
        });
    }
    dailyRun(): BattleResumeInfo | undefined {
        return [this.active, ...this.suspendedEntries().map(([, run]) => run)].map(run => this.summary(run))
            .find(run => run?.board.status === 'ready' && run.context.side?.mode === 'daily') || undefined;
    }
    gardenRuns(): BattleResumeInfo[] {
        return this.suspendedEntries().filter(([key]) => key.startsWith('world.'))
            .map(([, run]) => this.summary(run)).filter((run): run is BattleResumeInfo => !!run && !run.context.side && run.board.status === 'ready');
    }
    mainRun(): BattleResumeInfo | null {
        const stored = this.suspendedEntries().find(([key]) => key === 'main');
        return stored ? this.summary(stored[1]) : null;
    }
    private suspendedEntries(): [string, unknown][] { return object(this.suspended) ? Object.entries(this.suspended) : []; }
    /** A shop/stamina write preserves the values of parked payloads, including malformed data. */
    merge(profile: LocalPlayProfile, preserveBadRecipes = true): LocalPlayProfile {
        const merged = { ...profile, activeRun: this.active as ActiveRun | null };
        if (this.opening !== undefined) merged.initialBoard = this.opening as LocalPlayProfile['initialBoard'];
        if (this.suspended !== undefined) merged.suspendedRuns = this.suspended as LocalPlayProfile['suspendedRuns'];
        if (preserveBadRecipes) for (const key of ['fruitCampaign', 'otherGardens'] as const) {
            if (!Object.prototype.hasOwnProperty.call(this.badRecipes, key) || !merged[key]) continue;
            const bad = this.badRecipes[key];
            merged[key] = { ...merged[key], recipes: object(bad) ? { ...merged[key]!.recipes, ...bad } : bad } as any;
        }
        if (preserveBadRecipes && this.challengeConfigs.size && merged.orchardRewards) {
            const challenges = { ...merged.orchardRewards.challenges };
            for (const [id, config] of this.challengeConfigs) if (challenges[id]) challenges[id] = { ...challenges[id], ...config } as typeof challenges[string];
            merged.orchardRewards = { ...merged.orchardRewards, challenges };
        }
        return merged;
    }
}
