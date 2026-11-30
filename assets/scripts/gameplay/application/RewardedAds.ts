import { natural, STAMINA } from './Stamina';
import { AD_ENTRY_DIMENSIONS, adEntryScene } from './AdSceneAnalytics';
export type AdPlacement = 'stamina' | 'continue';
export type AdOutcome = 'completed' | 'cancelled' | 'unavailable' | 'failed' | 'busy';
export interface RewardedAdProvider {
    /** Stable advertising SDK identity, uploaded as provider; independent of login channel and device OS. */
    readonly platform: string;
    available(placement: AdPlacement): boolean;
    /** Optional SDK inventory/load check; adapters without preloading retain their availability contract. */
    prepare?(placement: AdPlacement): Promise<boolean>;
    show(placement: AdPlacement, branchDim?: string, onShown?: () => void): Promise<AdOutcome>;
    reportScene?(placement: AdPlacement, branchDim: string, eventType: 1 | 2): void;
}
export type AdObservationKind = 'exposure' | 'click' | 'show' | 'complete' | 'cancel' | 'error';
export interface AdAttemptObservation { record(kind: AdObservationKind, errorCode?: string): void; }
export interface RewardedAdAnalytics { start(placement: AdPlacement, entry: string, provider: string): AdAttemptObservation; }
export interface AdRewardToken { sequence: number; placement: AdPlacement; day: string; runId?: string; }
export interface AdRewardState { version: 1; nextSequence: number; pending?: AdRewardToken; staminaDay: string; staminaClaims: number; }
export interface AdRewardPort {
    transact?<T>(action: () => T): Promise<T>;
    snapshot(): { adRewards?: AdRewardState; activeRun?: { context: { runId: string } } | null };
    staminaStatus(): { enabled: boolean; lives: number; maximum: number; adRemaining: number };
    canContinueWithAd(): boolean;
    prepareAdReward(placement: AdPlacement): AdRewardToken;
    cancelAdReward(token: AdRewardToken): void;
    redeemAdReward(token: AdRewardToken): boolean;
}
export function validAdRewards(s: AdRewardState | undefined): boolean {
    if (s === undefined) return true;
    if (!s || s.version !== 1 || !natural(s.nextSequence) || !s.nextSequence || !natural(s.staminaClaims) || s.staminaClaims > STAMINA.dailyAds
        || !/^(|\d{4}-\d{2}-\d{2})$/.test(s.staminaDay)) return false;
    const p = s.pending;
    return p === undefined || !!p && natural(p.sequence) && p.sequence > 0 && p.sequence < s.nextSequence
        && ['stamina', 'continue'].includes(p.placement) && /^\d{4}-\d{2}-\d{2}$/.test(p.day)
        && (p.placement === 'continue' ? typeof p.runId === 'string' && /^(local|playtest)\.[1-9]\d*$/.test(p.runId) : p.runId === undefined);
}
/** One service per runtime. Keeps completion proof in memory so a failed save can be retried without another video. */
export class RewardedAdService {
    private busy = false;
    private earned: AdRewardToken | null = null;
    constructor(private readonly provider: RewardedAdProvider, private readonly analytics?: RewardedAdAnalytics) { }
    private observation(placement: AdPlacement, entry?: string): AdAttemptObservation | undefined {
        try { return this.analytics?.start(placement, entry || 'unknown', this.provider.platform); }
        catch { return undefined; }
    }
    private record(observation: AdAttemptObservation | undefined, kind: AdObservationKind, code?: string): void {
        try { observation?.record(kind, code); } catch { /* Analysis failure never affects ad or reward behavior. */ }
    }
    reportScene(placement: AdPlacement, entry: string, eventType: 1 | 2): void {
        entry = adEntryScene(entry);
        const dimension = AD_ENTRY_DIMENSIONS[entry];
        if (!dimension) return;
        if (eventType === 1) this.record(this.observation(placement, entry), 'exposure');
        try { this.provider.reportScene?.(placement, dimension, eventType); }
        catch { /* Analytics never blocks playing, ad display or rewards. */ }
    }
    available(placement: AdPlacement): boolean { return !!this.earned && this.earned.placement === placement || this.provider.available(placement); }
    hasEarnedReward(placement: AdPlacement, app?: AdRewardPort): boolean {
        if (this.earned?.placement !== placement) return false;
        if (!app) return true;
        const snapshot = app.snapshot();
        return JSON.stringify(snapshot.adRewards?.pending) === JSON.stringify(this.earned)
            && (placement !== 'continue' || app.canContinueWithAd() && snapshot.activeRun?.context.runId === this.earned.runId);
    }
    async prepare(placement: AdPlacement, app?: AdRewardPort): Promise<boolean> {
        if (this.hasEarnedReward(placement, app)) return true;
        if (placement === 'stamina' && app) {
            const s = app.staminaStatus();
            if (!s.enabled || s.lives >= s.maximum || s.adRemaining <= 0) return false;
        }
        if (!this.provider.available(placement)) return false;
        try { return this.provider.prepare ? await this.provider.prepare(placement) : true; }
        catch { return false; }
    }
    async watch(app: AdRewardPort, placement: AdPlacement, entry?: string): Promise<AdOutcome | 'granted' | 'save-failed'> {
        if (this.busy) return 'busy';
        if (entry) entry = adEntryScene(entry);
        this.busy = true;
        let observation: AdAttemptObservation | undefined, ended = false;
        const transact = <T>(action: () => T): Promise<T> => app.transact ? app.transact(action) : Promise.resolve(action());
        try {
            if (this.earned && (JSON.stringify(app.snapshot().adRewards?.pending) !== JSON.stringify(this.earned)
                || this.earned.placement === 'continue' && (!app.canContinueWithAd() || app.snapshot().activeRun?.context.runId !== this.earned.runId))) {
                await transact(() => app.cancelAdReward(this.earned!)); this.earned = null;
            }
            if (this.earned) {
                if (this.earned.placement !== placement) return 'busy';
                if (app.snapshot().adRewards?.pending?.sequence !== this.earned.sequence) { this.earned = null; return 'failed'; }
                const applied = await transact(() => app.redeemAdReward(this.earned!)); this.earned = null; if (!applied) return 'failed'; return 'granted';
            }
            observation = this.observation(placement, entry); this.record(observation, 'click');
            if (entry) this.reportScene(placement, entry, 2);
            if (!await this.prepare(placement, app)) { ended = true; this.record(observation, 'error', 'unavailable'); return 'unavailable'; }
            const token = await transact(() => app.prepareAdReward(placement));
            let outcome: AdOutcome;
            try {
                const dimension = entry ? AD_ENTRY_DIMENSIONS[entry] : undefined;
                outcome = this.analytics
                    ? await this.provider.show(placement, dimension, () => this.record(observation, 'show'))
                    : await this.provider.show(placement, dimension);
            } catch { outcome = 'failed'; }
            ended = true;
            this.record(observation, outcome === 'completed' ? 'complete' : outcome === 'cancelled' ? 'cancel' : 'error',
                outcome === 'completed' || outcome === 'cancelled' ? undefined : outcome);
            if (outcome !== 'completed') { await transact(() => app.cancelAdReward(token)); return outcome; }
            this.earned = token;
            const applied = await transact(() => app.redeemAdReward(token)); this.earned = null; return applied ? 'granted' : 'failed';
        } catch (error) {
            if (!ended) this.record(observation, 'error', 'reward_prepare_failed');
            console.warn('[AdReward] 广告奖励未提交，保留已完成凭据以便重试。', error);
            return this.earned ? 'save-failed' : 'failed';
        }
        finally { this.busy = false; }
    }
}
