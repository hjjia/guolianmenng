import { JsonAsset } from 'cc';
import { RewardedAdService } from '../../gameplay/application/RewardedAds';
import type { AdPlacement, RewardedAdProvider } from '../../gameplay/application/RewardedAds';
import { WechatRewardedAds } from '../../gameplay/platform/WechatRewardedAds';
import type { WechatAdApi } from '../../gameplay/platform/WechatRewardedAds';
import { gameAdAnalytics } from './GameAdAnalyticsRuntime';
import { AdventureMusic } from './AdventureMusic';
import { loadAssetBundle } from './AssetBundleLoader';
let pkProvider: RewardedAdProvider | null = null;
let installed: RewardedAdService | null = null;
let pending: Promise<RewardedAdService> | null = null;
/** A ByteDance or native host registers its adapter here; game UI and rewards stay unchanged. */
function service(provider: RewardedAdProvider): RewardedAdService {
    const focused: RewardedAdProvider = { platform: provider.platform, available: placement => provider.available(placement),
        show: async (placement, branchDim, onShown) => {
            const release = AdventureMusic.suspendForAd();
            try { return await provider.show(placement, branchDim, onShown); } finally { release(); }
        } };
    if (provider.prepare) focused.prepare = placement => provider.prepare!(placement);
    if (provider.reportScene) focused.reportScene = (placement, dimension, eventType) => provider.reportScene!(placement, dimension, eventType);
    pkProvider = focused;
    return new RewardedAdService(focused, gameAdAnalytics);
}
export function installRewardedAdProvider(provider: RewardedAdProvider): void { installed = service(provider); }
export async function platformAds(): Promise<RewardedAdService> {
    if (installed) return installed;
    if (!pending) pending = loadAssetBundle('gameplay-ui').then(bundle => new Promise<RewardedAdService>((resolve, reject) => {
        bundle.load('configs/advertising', JsonAsset, (error, value) => {
            if (error || !value) { reject(error || new Error('广告配置未加载。')); return; }
            const host = globalThis as unknown as { wx?: WechatAdApi; tt?: unknown };
            const provider: RewardedAdProvider = host.wx?.createRewardedVideoAd && !host.tt
                ? new WechatRewardedAds(host.wx, value.json?.wechat?.rewarded || {}, 8000, value.json?.wechat?.rewardedBranches || {})
                : { platform: 'unavailable', available: () => false, show: async () => 'unavailable' };
            if (!installed) installed = service(provider); resolve(installed);
        });
    }));
    try { return installed || await pending; } catch (error) { pending = null; throw error; }
}
export const adNotice = (outcome: string): string => outcome === 'granted' ? '奖励已领取'
    : outcome === 'cancelled' ? '完整观看后才能领取奖励'
    : outcome === 'save-failed' ? '奖励尚未保存，点击重试即可，无需再次观看'
    : outcome === 'busy' ? '请先完成当前广告操作' : '广告暂时不可用，请稍后再试';
export async function adAvailable(placement: AdPlacement): Promise<boolean> { try { return (await platformAds()).available(placement); } catch { return false; } }

export async function watchPkExtra(): Promise<boolean> {
    const ads = await platformAds();
    if (!await ads.prepare('continue') || !pkProvider) return false;
    return await pkProvider.show('continue') === 'completed';
}
