import { SeededRandom } from '../../../shared/random/SeededRandom';
import type { FruitDifficulty, FruitLesson, FruitRecipeRef } from './FruitCampaign';
import { knowsFruit } from './FruitCampaign';
import type { LevelDefinition } from '../../model/BoardState';

export const FRUIT_FAMILIES = ['collect', 'crate', 'bridge', 'plant', 'ice', 'crate-bridge', 'crate-plant', 'ice-plant', 'ice-crate'] as const;
export type LegacyFruitFamily = typeof FRUIT_FAMILIES[number];
export const FRUIT_FAMILIES_V10 = [...FRUIT_FAMILIES, 'bridge-plant', 'ice-bridge', 'crate-bridge-plant', 'ice-crate-bridge', 'ice-crate-plant', 'ice-bridge-plant'] as const;
export type FruitFamily = typeof FRUIT_FAMILIES_V10[number] | import('./FruitIrrigationCampaign').IrrigationFamily;
export interface FruitStagePlan { family: FruitFamily; difficulty: FruitDifficulty; shape: number; pressure: number; }
export interface FruitRecentStage extends FruitStagePlan { ordinal: number; }
export const fruitLessonFamily = (lesson: FruitLesson): FruitFamily => lesson === 'dual' ? 'plant'
    : lesson === 'reinforced' ? 'crate' : lesson === 'double-ice' ? 'ice' : lesson;
export const FRUIT_PRESSURE = { teaching: .98, rest: 1.28, normal: 1.13, hard: .98, trial: .87 };
/** v8: distinct garden pressure; curriculum and new-fruit introductions use the opening garden policy. */
export const FRUIT_GARDEN_DIFFICULTY = [
    { targetScale: 1, combinationWeight: 1 },
    { targetScale: 1.08, combinationWeight: 1.15 },
    { targetScale: 1.16, combinationWeight: 1.3 },
] as const;
export function validFruitStagePlan(p: FruitStagePlan): boolean {
    return !!p && [...FRUIT_FAMILIES_V10,'irrigation','irrigation-crate','irrigation-ice','irrigation-crate-ice'].includes(p.family) && Object.prototype.hasOwnProperty.call(FRUIT_PRESSURE, p.difficulty)
        && Number.isInteger(p.shape) && p.shape >= 0 && p.shape < 18 && p.pressure === FRUIT_PRESSURE[p.difficulty];
}
/** One planner jointly assigns pace, mechanic coverage and shape, before constructing any board. */
export function planFruitStage(ref: FruitRecipeRef, seed: number, recent: readonly FruitRecentStage[] = [], tier = 0): FruitStagePlan {
    const rng = new SeededRandom((seed ^ Math.imul(ref.ordinal, 131) ^ ref.learned * 577) >>> 0);
    const families = FRUIT_FAMILIES.filter(f => f === 'collect' || f.split('-').every(name => knowsFruit(ref.learned, name as FruitLesson)));
    let difficulty: FruitDifficulty = 'normal';
    if (ref.lesson || ref.ordinal <= 3) difficulty = 'teaching';
    else if (!ref.practice && ref.ordinal > 8) {
        // Progress within this world drives the pace even when switching districts.
        const rhythms: FruitDifficulty[][] = [
            ['normal', 'normal', 'hard', 'rest', 'normal', 'hard', 'normal', 'normal', 'trial', 'rest'],
            ['normal', 'hard', 'normal', 'rest', 'normal', 'normal', 'hard', 'normal', 'trial', 'rest'],
            ['normal', 'normal', 'hard', 'normal', 'rest', 'normal', 'hard', 'normal', 'trial', 'rest'],
        ];
        const block = new SeededRandom((Math.floor((ref.ordinal - 1) / 10) * 7919 + 20261113) >>> 0);
        difficulty = rhythms[block.index(rhythms.length)][(ref.ordinal - 1) % 10];
        if (ref.ordinal < 14 && difficulty === 'hard' || ref.ordinal < 30 && difficulty === 'trial') difficulty = 'normal';
        if (recent.length && ['hard', 'trial'].includes(recent[recent.length - 1].difficulty)) difficulty = 'rest';
        else if (recent.some((p, i) => i >= recent.length - 2 && p.difficulty === 'trial')) difficulty = 'normal';
    }
    let family: FruitFamily;
    if (ref.lesson || ref.practice) family = fruitLessonFamily((ref.lesson || ref.practice)!);
    else if (families.length === 1) family = 'collect';
    else {
        const previous = recent.slice(-4), last = recent[recent.length - 1];
        const candidates = families.filter(f => f !== 'collect' || !previous.some(p => p.family === 'collect'));
        const weights = candidates.map(f => {
            const parts = f.split('-'), age = parts.reduce((sum, name) => {
                const lastAt = recent.map(p => p.family.includes(name)).lastIndexOf(true);
                return sum + (lastAt < 0 ? 6 : recent.length - lastAt);
            }, 0) / parts.length;
            const repetition = last?.family === f ? 6 : 0;
            const count = recent.filter(p => p.family === f).length;
            const weight = age * 3 - count * 2 - repetition + rng.next() * 2;
            const bias = ref.version >= 8 && f.includes('-') ? FRUIT_GARDEN_DIFFICULTY[tier].combinationWeight : 1;
            return { f, weight: weight * bias };
        }).sort((a, b) => b.weight - a.weight);
        family = weights[0].f;
    }
    const usedShapes = new Set(recent.map(p => p.shape));
    const shapes = Array.from({ length: 18 }, (_, i) => i).filter(s => !usedShapes.has(s));
    return { family, difficulty, shape: shapes[rng.index(shapes.length)], pressure: FRUIT_PRESSURE[difficulty] };
}
/** Workload includes independent goals and access constraints; relaxations keep real mechanics. */
export function fruitMoveBudget(board: LevelDefinition, plan: FruitStagePlan, tier: number, recipeVersion = 5): number {
    const target = board.objectives.reduce((sum, goal) => sum + goal.count, 0);
    const crates = (board.obstacles || []).reduce((sum, c) => sum + c.hp, 0);
    const ice = (board.covers || []).reduce((sum, c) => sum + c.hp, 0);
    const plants = board.mechanic?.kind === 'fruit-growth' ? board.mechanic.plants : [];
    const plantWork = plants.reduce((sum, p) => {
        const [row, col] = p.cell.slice(1).split('c').map(Number);
        const opening = (board.openingPieces || []).some(piece => {
            const [r, c] = piece.cell.slice(1).split('c').map(Number);
            return piece.kind === p.nutrient && Math.abs(r - row) + Math.abs(c - col) === 1;
        });
        return sum + Math.max(0, p.required - Number(opening)) * 1.8 + 1.5;
    }, 0);
    const access = board.inactiveCells.length > 12 ? .8 : board.inactiveCells.length > 7 ? .4 : 0;
    // Objectives progress together. Combined boards should not receive the sum of independent budgets.
    const mechanicWork = Math.max(crates * .65, ice * .55, plantWork, board.requireBridge ? (board.bridgeChargeThreshold || 6) * .55 : 0)
        + Math.min(crates * .65 + ice * .55, plants.length || board.requireBridge ? 1.6 : 0);
    const estimate = target * (board.kinds.length <= 4 ? .16 : .19) + mechanicWork + access;
    // Six colors shorten useful paths and reduce access to adjacent nutrients and bridge charge.
    // Keep the published v5 estimate exact; paired legal simulations calibrate the v6 workload.
    const densityCost = recipeVersion >= 6 && board.kinds.length === 6 ? 1.4 : 1;
    const maximum = recipeVersion >= 6 && plan.difficulty === 'trial' ? 18 : 19;
    const collectionAdjustment = plan.family === 'collect' ? (plan.difficulty === 'hard' || plan.difficulty === 'trial' ? 1 : 2) : 0;
    return Math.max(plan.difficulty === 'teaching' ? 9 : 7, Math.min(maximum, Math.round(estimate * densityCost * plan.pressure) + collectionAdjustment + Number(plan.difficulty === 'rest') - (recipeVersion >= 8 ? tier : Number(tier > 0))));
}
