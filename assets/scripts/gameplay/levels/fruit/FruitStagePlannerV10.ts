import { SeededRandom } from '../../../shared/random/SeededRandom';
import { knowsFruit } from './FruitCampaign';
import type { FruitLesson, FruitRecipeRef } from './FruitCampaign';
import { FRUIT_FAMILIES_V10 } from './FruitStagePlanner';
import type { FruitRecentStage, FruitStagePlan } from './FruitStagePlanner';
import { planFruitStageV9 } from './FruitStagePlannerV9';

export function planFruitStageV10(ref: FruitRecipeRef, seed: number, recent: readonly FruitRecentStage[] = [], tier = 0, stage = ref.ordinal): FruitStagePlan {
    const plan = planFruitStageV9(ref, seed, recent, tier);
    if (ref.lesson || ref.practice || ref.ordinal <= 8) return plan;
    const high = plan.difficulty === 'hard' || plan.difficulty === 'trial';
    const mature = ref.ordinal >= 46 && (tier === 0 ? high && stage >= 61 : tier === 1 ? stage >= 16 : stage >= 8);
    const maximum = mature && plan.difficulty !== 'rest' ? 3 : 2;
    const tripleRecently = recent.slice(-2).length === 2 && recent.slice(-2).every(item => item.family.split('-').length === 3);
    const desired = maximum === 3 && !tripleRecently && (high || tier === 2 || ref.ordinal % 4 === 2) ? 3
        : plan.difficulty === 'rest' ? 1 : tier > 0 || high ? 2 : ref.ordinal % 3 === 0 ? 2 : 1;
    const random = new SeededRandom((seed ^ Math.imul(ref.ordinal, 131) ^ 0xF010) >>> 0);
    let families = FRUIT_FAMILIES_V10.filter(family => family.split('-').length <= maximum
        && (family === 'collect' || family.split('-').every(part => knowsFruit(ref.learned, part as FruitLesson))));
    if (recent.slice(-4).some(item => item.family === 'collect') && families.length > 1) families = families.filter(family => family !== 'collect');
    const distance = Math.min(...families.map(family => Math.abs((family === 'collect' ? 1 : family.split('-').length) - desired)));
    families = families.filter(family => Math.abs((family === 'collect' ? 1 : family.split('-').length) - desired) === distance);
    const ranked = families.map(family => {
        const parts = family === 'collect' ? ['collect'] : family.split('-');
        const age = parts.reduce((total, part) => {
            const last = recent.map(item => item.family.split('-').includes(part)).lastIndexOf(true);
            return total + (last < 0 ? 8 : recent.length - last);
        }, 0) / parts.length;
        const count = recent.filter(item => item.family === family).length;
        return { family, score: age * 5 - count * 4 - Number(recent[recent.length - 1]?.family === family) * 12 + random.next() };
    }).sort((first, second) => second.score - first.score);
    return { ...plan, family: ranked[0].family };
}
