import type { AdPlacement, RewardedAdService } from './RewardedAds';

/** Values match the backend's “入口位置” dimension (integer strings in [1, 100]). */
export const AD_ENTRY_DIMENSIONS: Readonly<Record<string, string>> = {
    AtlasMap: '1', GardenMap: '2', Battle: '3', Shop: '4', Camp: '5', Backpack: '6',
};

/** Physical scene variants share the same business entry dimension. */
export function adEntryScene(scene: string): string {
    if (scene === 'AtlasMapV4') return 'AtlasMap';
    if (['GardenMapOrchard', 'GardenMapForest', 'GardenMapOcean'].includes(scene)) return 'GardenMap';
    return scene;
}

/** One logical offer can survive UI refreshes without creating more impressions. */
export class AdSceneOffer {
    exposed = false;
    readonly entry: string;
    constructor(readonly placement: AdPlacement, entry: string) { this.entry = adEntryScene(entry); }
    expose(service: RewardedAdService): void {
        if (this.exposed) return;
        this.exposed = true;
        service.reportScene(this.placement, this.entry, 1);
    }
}
