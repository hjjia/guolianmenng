import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { forestLevelV3 } from './ForestCampaignV3';
import { forestFeatureLevel } from './ForestFeatureCampaignV4';
export function forestLevelV4(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    if (ref.version < 4 || ref.ordinal <= 3 || ref.lesson === 'bridge' || ref.lesson === 'bridge-rescue') return forestLevelV3(base, ref);
    const feature = ref.lesson && ['mushroom', 'gates', 'log', 'treasure'].includes(ref.lesson) ? ref.lesson : undefined;
    if (feature) return forestFeatureLevel(base, ref, feature as 'mushroom' | 'gates' | 'log' | 'treasure');
    const known = (['mushroom', 'gates', 'log', 'treasure'] as const).filter((_, i) => (ref.featureReady || 0) & (1 << i));
    if (known.length && (ref.layout || 0) % 4 !== 3) return forestFeatureLevel(base, ref, known[(ref.layout || 0) % known.length]);
    return forestLevelV3(base, { ...ref, version: 3 });
}
