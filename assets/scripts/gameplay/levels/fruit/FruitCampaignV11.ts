import type { LocalLevel } from '../LocalLevelCatalog';
import type { FruitRecipeRef, FruitLesson } from './FruitCampaign';
import { knowsFruit } from './FruitCampaign';
import { fruitLevelV10 } from './FruitCampaignV10';
import { planFruitStageV10 } from './FruitStagePlannerV10';
import { FRUIT_FAMILIES_V10, FRUIT_PRESSURE } from './FruitStagePlanner';
import type { FruitRecentStage, FruitStagePlan } from './FruitStagePlanner';
import { challengeDifficulty } from '../CampaignRhythm';
import { SeededRandom } from '../../../shared/random/SeededRandom';

export function planFruitStageV11(ref: FruitRecipeRef, seed: number, recent: readonly FruitRecentStage[] = [], tier = 0, stage = ref.ordinal): FruitStagePlan {
    const previous = planFruitStageV10(ref, seed, recent, tier, stage);
    const difficulty = ref.lesson || ref.ordinal <= 3 ? 'teaching' : ref.practice || ref.ordinal <= 8 ? 'normal' : challengeDifficulty(stage);
    if (ref.lesson || ref.practice || ref.ordinal <= 8) return { ...previous, difficulty, pressure: FRUIT_PRESSURE[difficulty] };
    const high = difficulty !== 'normal';
    const desired = ref.ordinal >= 46 && high ? 3 : high || tier > 0 || stage % 3 === 0 ? 2 : 1;
    const random = new SeededRandom((seed ^ Math.imul(stage, 131) ^ 0xF011) >>> 0);
    const pool = FRUIT_FAMILIES_V10.filter(f => f === 'collect' || f.split('-').every(part => knowsFruit(ref.learned, part as FruitLesson)));
    const distance = Math.min(...pool.map(f => Math.abs((f === 'collect' ? 1 : f.split('-').length) - desired)));
    const family = pool.filter(f => Math.abs((f === 'collect' ? 1 : f.split('-').length) - desired) === distance)
        .map(f => ({ family: f, rank: recent.filter(p => p.family === f).length * 4
            + Number(recent[recent.length - 1]?.family === f) * 12 + random.next() })).sort((a, b) => a.rank - b.rank)[0].family;
    return { ...previous, family, difficulty, pressure: FRUIT_PRESSURE[difficulty] };
}

/** V10 remains immutable. Objectives and budgets no longer disappear when devices combine. */
export function fruitLevelV11(base: LocalLevel, ref: FruitRecipeRef): LocalLevel {
    const level = fruitLevelV10(base, { ...ref, version: 10 });
    level.fruit = { ...level.fruit!, recipe: ref };
    const b = level.board, plan = ref.plan!, teaching = !!ref.lesson || ref.ordinal <= 3;
    b.rulesVersion = 'local-v7'; b.freezeIce = true;
    if (ref.ordinal <= 3 && !ref.lesson) return level;
    // A first lesson may explicitly teach clearing an obstacle; ordinary combinations never require all-clear.
    b.clearCrates = ref.lesson === 'crate' || ref.lesson === 'reinforced';
    b.clearIce = ref.lesson === 'ice' || ref.lesson === 'double-ice';
    const high = plan.difficulty === 'hard' || plan.difficulty === 'trial';
    // Six colors is the mature baseline; seven is a deliberately occasional high-difficulty variant.
    if (b.kinds.length === 7 && (!high || base.stage % 3 !== 0)) b.kinds = b.kinds.filter(k => k !== 'blue');
    const plants = b.mechanic?.kind === 'fruit-growth' ? b.mechanic.plants : [];
    for (const p of plants) p.required = teaching ? 2 : 3;
    const kinds = b.kinds.filter(k => !plants.some(p => p.nutrient === k));
    new SeededRandom((base.seed ^ 0xF011) >>> 0).shuffle(kinds);
    if (teaching) kinds.sort((a, b) => Number(b === 'red') - Number(a === 'red'));
    const count = teaching ? 1 : high ? 3 : 2;
    const amount = teaching ? 12 : ref.ordinal <= 8 ? 14 : plan.difficulty === 'trial' ? 20 + (plan.shape % 4) * 2 : 16 + (plan.shape % 4) * 2;
    b.objectives = kinds.slice(0, count).map(kind => ({ kind, count: amount }));
    const discovery = ref.variety?.discovery;
    if (discovery && b.kinds.includes(discovery.slot) && !b.objectives.some(o => o.kind === discovery.slot)) b.objectives[0].kind = discovery.slot;
    b.targetAssist = teaching ? .08 : plan.difficulty === 'normal' ? .04 : plan.difficulty === 'hard' ? .02 : 0;
    // Harvest and device progress overlap. Charge is not added once per crate/ice/bridge family.
    const harvest = b.objectives.reduce((sum, o) => sum + o.count, 0) / 4.5;
    const feeding = plants.reduce((sum, p) => sum + p.required, 0) * 1.2;
    const margin = plan.difficulty === 'normal' ? 3 : plan.difficulty === 'hard' ? 1 : 0;
    b.steps = teaching ? (plants.length ? 13 : 10) : Math.min(28, Math.max(10, Math.ceil(harvest + feeding + 4 + margin)));
    if (ref.ordinal <= 8) b.steps = Math.min(b.steps, 12);
    // The frozen teaching tile is a target for neighboring clears, never an input path.
    if (b.openingPieces) b.openingPieces = b.openingPieces.filter(p => !b.covers?.some(c => c.cell === p.cell));
    return level;
}
