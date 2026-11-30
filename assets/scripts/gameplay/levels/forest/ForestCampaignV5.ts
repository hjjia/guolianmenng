import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { forestLevelV4 } from './ForestCampaignV4';
import { forestFeatureLevel } from './ForestFeatureCampaign';

/** Frozen target-collection recipes for V5 saves; new attempts use ForestCampaign. */
export function forestLevelV5(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    if (ref.version < 5) return forestLevelV4(base, ref);
    const feature = ref.lesson && ['mushroom', 'gates', 'log', 'treasure'].includes(ref.lesson) ? ref.lesson : undefined;
    const known = (['mushroom', 'gates', 'log', 'treasure'] as const).filter((_, i) => (ref.featureReady || 0) & (1 << i));
    const chosen = feature || (ref.ordinal > 3 && !ref.lesson && known.length && (ref.layout || 0) % 4 !== 3 ? known[(ref.layout || 0) % known.length] : undefined);
    const level = chosen ? forestFeatureLevel(base, ref, chosen as 'mushroom' | 'gates' | 'log' | 'treasure') : forestLevelV4(base, { ...ref, version: 4 });
    if (level.board.bridgeCells.length) {
        level.board = { ...level.board, steps: Math.max(level.board.steps, ref.lesson === 'bridge' ? 14 : 18),
            objectives: [{ kind: 'red', count: 12 }], energyMode: 'target-pieces', bridgeTarget: 'red', bridgeThreshold: 12 };
        delete level.board.bridgeChargeThreshold;
    }
    return level;
}
