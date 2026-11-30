import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { oceanLevelV1 } from './OceanCampaignV1';
import { oceanLevelV2 } from './OceanCampaignV2';
import { oceanLevelV3 } from './OceanCampaignV3';
import { oceanLevelV4 } from './OceanCampaignV4';
import { oceanLevelV5 } from './OceanCampaignV5';
import { oceanLevelV6 } from './OceanCampaignV6';
import { oceanLevelV7 } from './OceanCampaignV7';
import { oceanLevelV8 } from './OceanCampaignV8';
import { oceanLevelV9 } from './OceanCampaignV9';
import { challengeCandidate, expandChallengeCandidate } from '../ChallengeCandidates';
import { companionLevel } from '../CompanionCampaign';

export const CURRENT_OCEAN_RECIPE = 9;

/** Recipe dispatcher. Each version stays isolated so saved levels remain reproducible. */
export function oceanLevel(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    if(ref.companion)return companionLevel(base,ref);
    if (ref.version === 9 && ref.candidate) return expandChallengeCandidate(base, challengeCandidate(ref.candidate)!, ref);
    if (ref.version === 1) return oceanLevelV1(base, ref);
    if (ref.version === 2) return oceanLevelV2(base, ref);
    if (ref.version === 3) return oceanLevelV3(base, ref);
    if (ref.version === 4) return oceanLevelV4(base, ref);
    if (ref.version === 5) return oceanLevelV5(base, ref);
    if (ref.version === 6) return oceanLevelV6(base, ref);
    if (ref.version === 7) return oceanLevelV7(base, ref);
    if (ref.version === 8) return oceanLevelV8(base, ref);
    return oceanLevelV9(base, ref);
}
