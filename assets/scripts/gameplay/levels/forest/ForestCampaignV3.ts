import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { forestLevelV2 } from './ForestCampaignV2';

/** Teach bridge energy alone before mixing it with trail rescue. */
export function forestLevelV3(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    if (ref.version < 3) return forestLevelV2(base, ref);
    if (ref.lesson === 'bridge') {
        const bridgeCells = ['r3c2', 'r3c3', 'r3c4'];
        return { ...base, forestLesson: 'bridge', title: { zh: '让生长桥长出来', en: 'Grow Your First Bridge' },
            board: { id: base.id, rulesVersion: 'local-v7', rows: 7, cols: 7, steps: 8,
                kinds: ['red', 'pink', 'yellow', 'green', 'purple'], targetAssist: 0,
                inactiveCells: ['r0c0', 'r0c6', 'r6c0', 'r6c6', ...bridgeCells], bridgeCells,
                requireBridge: true, bridgeThreshold: 99, energyMode: 'connection-bands', bridgeChargeThreshold: 4,
                objectives: [], openingPieces: ['r1c1', 'r1c2', 'r1c3', 'r2c3', 'r2c4', 'r2c5'].map(cell => ({ cell, kind: 'red' })) } };
    }
    if (ref.lesson === 'bridge-rescue') {
        const level = forestLevelV2(base, { version: 2, ordinal: 9, layout: 6 });
        return { ...level, forestLesson: 'bridge-rescue', title: { zh: '架桥接伙伴', en: 'A Bridge Home' },
            board: { ...level.board, steps: 12, obstacles: [], bridgeChargeThreshold: 4,
                covers: level.board.covers!.filter(c => ['r1c3', 'r5c3'].includes(c.cell)),
                openingPieces: ['r1c1', 'r1c2', 'r1c3'].map(cell => ({ cell, kind: 'red' })) } };
    }
    // Freeze readiness in the reference so replays never read live lesson flags.
    return forestLevelV2(base, { ...ref, version: 2, layout: ref.bridgeReady ? ref.layout : (ref.layout || 0) % 6 });
}
