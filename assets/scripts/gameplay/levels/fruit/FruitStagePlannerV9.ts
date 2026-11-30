import { campaignRhythm as fruitRhythmV9 } from '../CampaignRhythm';
import type { FruitDifficulty, FruitRecipeRef } from './FruitCampaign';
import { FRUIT_PRESSURE, planFruitStage } from './FruitStagePlanner';
import type { FruitRecentStage, FruitStagePlan } from './FruitStagePlanner';

export { campaignRhythm as fruitRhythmV9 } from '../CampaignRhythm';

export function planFruitStageV9(ref: FruitRecipeRef, seed: number, recent: readonly FruitRecentStage[] = [], tier = 0): FruitStagePlan {
    const plan = planFruitStage({ ...ref, version: 8 }, seed, recent, tier);
    let difficulty = fruitRhythmV9(Math.floor((ref.ordinal - 1) / 10))[(ref.ordinal - 1) % 10];
    if (ref.lesson || ref.ordinal <= 3) difficulty = 'teaching';
    else if (ref.practice) difficulty = ref.practiceIndex === 1 ? 'rest' : 'normal';
    else if (ref.ordinal <= 8 || ref.ordinal < 14 && difficulty === 'hard' || ref.ordinal < 30 && difficulty === 'trial') difficulty = 'normal';
    else {
        const previous = recent[recent.length - 1]?.difficulty;
        if (previous === 'trial') difficulty = 'rest';
        else if (previous === 'hard' && (difficulty === 'hard' || difficulty === 'trial')) difficulty = 'normal';
        else if (previous === 'rest' && difficulty === 'rest') difficulty = 'normal';
    }
    return { ...plan, difficulty, pressure: FRUIT_PRESSURE[difficulty] };
}
