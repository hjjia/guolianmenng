import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { infiniteCampaignProgression } from '../InfiniteCampaignProgression';
import { oceanLevelV2 } from './OceanCampaignV2';

/** Ocean owns its board recipe; only its infinite pacing is shared with other gardens. */
export function oceanLevelV3(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const level = oceanLevelV2(base, { ...ref, version: 2 });
    const progress = infiniteCampaignProgression(ref.ordinal);
    if (ref.ordinal <= 7) return level;

    const board = level.board;
    // One small pressure increase per 20-level stair. The cap prevents a dead
    // end from endlessly shrinking move budgets; ocean-specific layouts keep
    // later stairs varied after that point.
    board.steps = Math.max(10, board.steps - progress.pressure - Number(progress.hard));
    if (progress.pressure >= 2 && !board.kinds.includes('orange')) board.kinds = [...board.kinds, 'orange'];
    if (progress.pressure >= 4) {
        for (const cover of board.covers || []) cover.hp = 2;
        for (const obstacle of board.obstacles || []) obstacle.hp = 2;
    }
    return level;
}
