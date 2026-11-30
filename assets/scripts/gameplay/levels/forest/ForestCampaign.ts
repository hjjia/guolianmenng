import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { forestLevelV5 } from './ForestCampaignV5';
import { forestLevelV8 } from './ForestCampaignV8';
import { forestLevelV9 } from './ForestCampaignV9';
import { forestLevelV10 } from './ForestCampaignV10';
import { challengeCandidate, expandChallengeCandidate } from '../ChallengeCandidates';
import { companionLevel } from '../CompanionCampaign';
/** Old generators remain frozen so an in-progress board always restores exactly. */
export function forestLevel(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    if(ref.companion)return companionLevel(base,ref);
    if (ref.version === 10 && ref.candidate) return expandChallengeCandidate(base, challengeCandidate(ref.candidate)!, ref);
    const current = ref.version >= 8;
    if (!current && ref.version < 6) return forestLevelV5(base, ref);
    const level = ref.version >= 10 ? forestLevelV10(base, ref) : ref.version >= 9 ? forestLevelV9(base, ref) : current ? forestLevelV8(base, ref) : forestLevelV5(base, { ...ref, version: 5 });
    if (level.board.bridgeCells.length) {
        level.board = { ...level.board, objectives: [], energyMode: 'connection-bands',
            bridgeChargeThreshold: current ? level.board.bridgeChargeThreshold : base.board.bridgeChargeThreshold || 6,
            bridgeThreshold: base.board.bridgeThreshold };
        delete level.board.bridgeTarget;
    }
    const log = level.board.mechanic?.kind === 'forest-rescue' && level.board.mechanic.devices?.log;
    if (ref.version >= 7 && log) {
        const [row, col] = log.cell.slice(1).split('c').map(Number);
        log.vacatedCells = [-1, 0, 1].map(offset => `r${row}c${col + offset}`);
    }
    const mechanic = level.board.mechanic;
    if (ref.version >= 7 && ref.treasureClaimed && mechanic?.kind === 'forest-rescue' && mechanic.devices?.treasure) {
        delete mechanic.devices.treasure;
        if (!Object.keys(mechanic.devices).length) {
            delete mechanic.devices;
            level.title = { zh: '森林救援', en: 'Forest Rescue' };
        }
        if (level.forestLesson === 'treasure') delete level.forestLesson;
    }
    return level;
}
