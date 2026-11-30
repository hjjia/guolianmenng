import type { AdOutcome, AdPlacement, RewardedAdProvider } from '../application/RewardedAds';
export interface WechatAdScene { branchId: string; branchDim: string; }
export interface WechatVideo {
    load(): Promise<unknown>; show(scene?: WechatAdScene): Promise<unknown>;
    onClose(fn: (result?: { isEnded?: boolean }) => void): void; offClose(fn: (result?: { isEnded?: boolean }) => void): void;
    onError(fn: (error: unknown) => void): void; offError(fn: (error: unknown) => void): void;
}
export interface WechatAdApi {
    createRewardedVideoAd(options: { adUnitId: string }): WechatVideo;
    reportUserBehaviorBranchAnalytics?(event: WechatAdScene & { eventType: 1 | 2 }): void;
}
/** No wallet, life count, Cocos node or game state in this adapter. ByteDance/native implement the same port. */
export class WechatRewardedAds implements RewardedAdProvider {
    readonly platform = 'wechat';
    private readonly videos = new Map<string, WechatVideo>();
    private readonly prepared = new Set<string>();
    private readonly preparing = new Map<string, Promise<boolean>>();
    private busy = false;
    constructor(private readonly api: WechatAdApi, private readonly units: Partial<Record<AdPlacement, string>>, private readonly prepareTimeoutMs = 8000,
        private readonly branches: Partial<Record<AdPlacement, string>> = {}) { }
    private video(id: string): WechatVideo {
        let video = this.videos.get(id);
        if (!video) { video = this.api.createRewardedVideoAd({ adUnitId: id }); this.videos.set(id, video); }
        return video;
    }
    available(placement: AdPlacement): boolean { return /^adunit-[a-zA-Z0-9]+$/.test(this.units[placement] || ''); }
    private scene(placement: AdPlacement, branchDim?: string): WechatAdScene | undefined {
        const branchId = this.branches[placement];
        return typeof branchId === 'string' && /^[a-zA-Z0-9_-]+$/.test(branchId) && branchDim && /^(?:[1-9]\d?|100)$/.test(branchDim)
            ? { branchId, branchDim } : undefined;
    }
    reportScene(placement: AdPlacement, branchDim: string, eventType: 1 | 2): void {
        const scene = this.scene(placement, branchDim);
        if (scene) this.api.reportUserBehaviorBranchAnalytics?.({ ...scene, eventType });
    }
    async prepare(placement: AdPlacement): Promise<boolean> {
        if (!this.available(placement)) return false;
        const id = this.units[placement]!;
        if (this.prepared.has(id)) return true;
        const pending = this.preparing.get(id); if (pending) return pending;
        const request = new Promise<boolean>(resolve => {
            let video: WechatVideo, finished = false;
            const finish = (ready: boolean): void => {
                if (finished) return; finished = true; clearTimeout(timer);
                if (video) video.offError(error);
                if (ready) this.prepared.add(id);
                resolve(ready);
            };
            const error = (): void => finish(false);
            const timer = setTimeout(error, this.prepareTimeoutMs);
            try { video = this.video(id); video.onError(error); void video.load().then(() => finish(true)).catch(error); }
            catch { finish(false); }
        });
        this.preparing.set(id, request);
        try { return await request; } finally { if (this.preparing.get(id) === request) this.preparing.delete(id); }
    }
    async show(placement: AdPlacement, branchDim?: string, onShown?: () => void): Promise<AdOutcome> {
        if (this.busy) return 'busy';
        if (!this.available(placement)) return 'unavailable';
        this.busy = true; this.prepared.delete(this.units[placement]!);
        const scene = this.scene(placement, branchDim);
        return new Promise<AdOutcome>(resolve => {
            let video: WechatVideo, finished = false, retried = false, shown = false;
            const reportShown = (): void => {
                if (shown) return; shown = true;
                try { onShown?.(); } catch { /* Observation cannot affect SDK completion. */ }
            };
            let phase: 'initial-show' | 'retry-load' | 'retry-show' | 'playing' = 'initial-show';
            const finish = (outcome: AdOutcome): void => {
                if (finished) return; finished = true; this.busy = false;
                if (video) { video.offClose(close); video.offError(error); }
                resolve(outcome);
            };
            // A show/load promise never grants rewards; only explicit completed-close can do so.
            const close = (result?: { isEnded?: boolean }): void => {
                if (finished) return;
                if (phase !== 'retry-load') reportShown();
                finish(phase !== 'retry-load' && result?.isEnded === true ? 'completed' : 'cancelled');
            };
            const retry = async (): Promise<void> => {
                if (finished || retried) return; retried = true; phase = 'retry-load';
                try {
                    await video.load(); if (finished) return;
                    phase = 'retry-show'; await video.show(scene); if (!finished) { phase = 'playing'; reportShown(); }
                } catch { finish('failed'); }
            };
            const error = (): void => { if (phase === 'initial-show') void retry(); else finish('failed'); };
            try {
                video = this.video(this.units[placement]!); video.onClose(close); video.onError(error);
                void video.show(scene).then(() => { if (!finished && phase === 'initial-show') { phase = 'playing'; reportShown(); } }).catch(() => { void retry(); });
            } catch { finish('failed'); }
        });
    }
}
