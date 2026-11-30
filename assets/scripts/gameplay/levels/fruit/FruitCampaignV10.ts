import { SeededRandom } from '../../../shared/random/SeededRandom';
import { FRUIT_APPEARANCES, FRUIT_APPEARANCE_CATALOG } from '../../../themes/FruitAppearances';
import type { CellId, PieceKind } from '../../model/BoardState';
import { cellId } from '../../model/BoardState';
import type { LocalLevel } from '../LocalLevelCatalog';
import { formalFruitRecipe, knowsFruit } from './FruitCampaign';
import type { FruitDifficulty, FruitRecipeRef } from './FruitCampaign';
import { FRUIT_FAMILIES_V10 } from './FruitStagePlanner';
type FruitFamily = typeof FRUIT_FAMILIES_V10[number];
import { planFruitStageV10 } from './FruitStagePlannerV10';
import { selectFruitVariety } from './FruitVariety';

// BEGIN CALIBRATED MOVES
export const FRUIT_V10_NORMAL_MOVES: Record<FruitFamily, readonly number[]> = {
    'collect': [14, 19, 20],
    'crate': [15, 18, 18],
    'bridge': [14, 19, 19],
    'plant': [25, 17, 17],
    'ice': [11, 16, 16],
    'crate-bridge': [8, 11, 11],
    'crate-plant': [24, 25, 20],
    'ice-plant': [26, 19, 21],
    'ice-crate': [17, 18, 19],
    'bridge-plant': [19, 17, 17],
    'ice-bridge': [12, 15, 13],
    'crate-bridge-plant': [16, 13, 13],
    'ice-crate-bridge': [11, 12, 12],
    'ice-crate-plant': [22, 20, 12],
    'ice-bridge-plant': [17, 12, 11],
};
export const FRUIT_V10_DIFFICULTY_MOVES: Partial<Record<FruitDifficulty, Partial<Record<FruitFamily, readonly number[]>>>> = {
    rest: {
        'collect': [13, 12, 14],
        'crate': [18, 21, 15],
        'bridge': [14, 13, 14],
        'plant': [23, 21, 18],
        'ice': [13, 13, 13],
        'crate-bridge': [11, 9, 11],
        'crate-plant': [25, 19, 22],
        'ice-plant': [25, 21, 20],
        'ice-crate': [20, 22, 18],
        'bridge-plant': [24, 15, 20],
        'ice-bridge': [15, 14, 12],
    },
    hard: {
        'collect': [17, 19, 20],
        'crate': [14, 13, 15],
        'bridge': [16, 16, 19],
        'plant': [17, 15, 15],
        'ice': [16, 20, 18],
        'crate-bridge': [9, 10, 12],
        'crate-plant': [25, 19, 19],
        'ice-plant': [20, 15, 17],
        'ice-crate': [21, 19, 20],
        'bridge-plant': [17, 14, 13],
        'ice-bridge': [15, 13, 15],
        'crate-bridge-plant': [15, 14, 13],
        'ice-crate-bridge': [17, 14, 14],
        'ice-crate-plant': [21, 16, 12],
        'ice-bridge-plant': [16, 15, 10],
    },
    trial: {
        'collect': [19, 18, 19],
        'crate': [17, 17, 15],
        'bridge': [18, 17, 19],
        'plant': [18, 14, 16],
        'ice': [15, 16, 17],
        'crate-bridge': [11, 12, 11],
        'crate-plant': [21, 16, 18],
        'ice-plant': [19, 16, 15],
        'ice-crate': [20, 20, 20],
        'bridge-plant': [14, 14, 13],
        'ice-bridge': [14, 14, 17],
        'crate-bridge-plant': [12, 12, 11],
        'ice-crate-bridge': [15, 15, 14],
        'ice-crate-plant': [24, 17, 14],
        'ice-bridge-plant': [13, 14, 10],
    },
};
// END CALIBRATED MOVES
export const FRUIT_V10_ASSIST: Record<FruitDifficulty, readonly number[]> = {
    teaching: [.10, .10, .10], rest: [.12, .10, .08], normal: [.10, .08, .06], hard: [.08, .06, .04], trial: [.06, .04, .02],
};
const MOVE_OFFSETS = { teaching: 0, rest: 2, normal: 0, hard: 0, trial: 0 };
const TITLES: Record<FruitFamily, readonly [string, string]> = {
    collect: ['缤纷采收', 'Fruit Harvest'], crate: ['清箱开路', 'Crate Paths'], bridge: ['蓄能连岸', 'Growing Crossings'],
    plant: ['果地萌芽', 'Growing Orchard'], ice: ['融冰采果', 'Icy Harvest'], 'crate-bridge': ['开路连桥', 'Paths and Bridges'],
    'crate-plant': ['清箱育苗', 'Roots Beyond Crates'], 'ice-plant': ['霜地育苗', 'Frosty Seedlings'],
    'ice-crate': ['清箱破冰', 'Crates and Ice'], 'bridge-plant': ['育苗连岸', 'Seedlings and Crossings'],
    'ice-bridge': ['融冰连桥', 'Ice and Crossings'], 'crate-bridge-plant': ['清箱育苗连岸', 'Crates, Roots and Crossings'],
    'ice-crate-bridge': ['破冰开路连桥', 'Ice, Crates and Crossings'], 'ice-crate-plant': ['破冰清箱育苗', 'Ice, Crates and Roots'],
    'ice-bridge-plant': ['融冰育苗连岸', 'Ice, Roots and Crossings'],
};

export function fruitLevelV10(base: LocalLevel, ref: FruitRecipeRef): LocalLevel {
    const tier = ['intro', 'advanced', 'master'].indexOf(base.tier);
    const plan = ref.plan || planFruitStageV10(ref, base.seed, [], tier, base.stage);
    const family = plan.family as FruitFamily, parts = family === 'collect' ? [] : family.split('-');
    const plant = parts.includes('plant'), bridge = parts.includes('bridge'), crate = parts.includes('crate'), ice = parts.includes('ice');
    const triple = parts.length === 3, teaching = !!ref.lesson;
    const difficulty = plan.difficulty, high = difficulty === 'hard' || difficulty === 'trial';
    const learned = ref.learned | (ref.lesson ? 1 << ['crate', 'bridge', 'plant', 'dual', 'reinforced', 'ice', 'double-ice'].indexOf(ref.lesson) : 0);
    const variety = ref.variety || { state: selectFruitVariety(undefined, ref.ordinal, { familiar: ref.ordinal >= 27, plant }).state };
    const level = formalFruitRecipe(base, { ...ref, version: 8, variety, plan: { ...plan, family: 'collect' } });
    const board = level.board;
    if (ref.ordinal <= 3 && !teaching) {
        board.steps = [8, 10, 9][ref.ordinal - 1]; board.targetAssist = .08;
        board.objectives[0].count = [12, 14, 18][ref.ordinal - 1];
        level.fruit = { ...level.fruit!, recipe: ref }; return level;
    }
    const random = new SeededRandom((base.seed ^ Math.imul(ref.ordinal, 131) ^ 0xA10) >>> 0);
    const phase = Math.floor((base.stage - 1) / 30) % 6;
    const spare = FRUIT_APPEARANCES.slice(0, variety.state.unlocked).find(item => !Object.values(variety.state.palette).includes(item.id));
    const seven = !!spare && ref.ordinal >= 27 && !teaching && !plant && difficulty !== 'rest'
        && (!ref.practice || (ref.practiceIndex || 4) >= 3) && (high || tier === 2 || tier === 1 && base.stage > 5);
    const count = teaching ? 4 : ref.ordinal <= 8 || ref.practice && ref.practiceIndex === 1 ? 5 : seven ? 7 : 6;
    board.kinds = (['red', 'pink', 'yellow', 'green', 'purple', 'orange', 'blue'] as PieceKind[]).slice(0, count);
    level.piecePalette = { ...variety.state.palette, ...(seven ? { blue: spare!.id } : {}) };
    board.rulesVersion = 'local-v7'; board.targetAssist = FRUIT_V10_ASSIST[difficulty][tier];
    const protectedCells = ['r1c1', 'r1c2', 'r1c3', 'r1c4', 'r2c4'];
    const bridgeCells = bridge ? ['r2c3', 'r3c3', 'r4c3'] : [];
    const dual = plant && (ref.lesson === 'dual' || ref.practice === 'dual' || !teaching && knowsFruit(learned, 'dual') && phase % 3 === 2);
    const required = teaching || difficulty === 'rest' || ref.practiceIndex === 1 || triple || dual ? 2 : 3;
    const plants = plant ? (dual ? [
        { id: 'apple', cell: 'r2c2', nutrient: 'red' as PieceKind, required, opens: ['r5c0', 'r5c1', 'r6c0', 'r6c1'] },
        { id: 'berry', cell: 'r3c4', nutrient: 'pink' as PieceKind, required, opens: ['r5c5', 'r5c6', 'r6c5', 'r6c6'] },
    ] : [{ id: 'apple', cell: 'r2c2', nutrient: 'red' as PieceKind, required, opens: ['r5c2', 'r5c3', 'r5c4', 'r6c2', 'r6c3', 'r6c4'] }]) : [];
    const anchors = plants.map(item => item.cell), opened = plants.flatMap(item => item.opens);
    const nextToPlant = (id: string): boolean => plants.some(item => {
        const [row, col] = id.slice(1).split('c').map(Number), [plantRow, plantCol] = item.cell.slice(1).split('c').map(Number);
        return Math.abs(row - plantRow) + Math.abs(col - plantCol) === 1;
    });
    const accents = [[], ['r0c2', 'r6c4'], ['r3c1', 'r3c5'], ['r1c5', 'r5c1'], ['r0c4', 'r6c2'], ['r2c0', 'r4c6']][phase];
    board.inactiveCells = Array.from(new Set([...board.inactiveCells, ...accents].filter(id => !protectedCells.includes(id)
        && !anchors.includes(id) && !nextToPlant(id)).concat(bridgeCells, opened)));
    if (ref.lesson === 'crate' || ref.lesson === 'reinforced') board.inactiveCells = board.inactiveCells.filter(id => id !== 'r2c2');
    board.bridgeCells = bridgeCells; board.requireBridge = bridge;
    board.bridgeChargeThreshold = teaching ? 4 : difficulty === 'rest' ? 5 : difficulty === 'normal' ? 6 : 7;
    if (plants.length) board.mechanic = { kind: 'fruit-growth', feeding: 'per-move', plants };
    else delete board.mechanic;
    const free: string[] = [];
    for (let row = 0; row < board.rows; row++) for (let col = 0; col < board.cols; col++) {
        const id = cellId(row, col);
        if (!board.inactiveCells.includes(id) && !anchors.includes(id) && !protectedCells.includes(id) && !nextToPlant(id)) free.push(id);
    }
    random.shuffle(free);
    const edgeOfGate = (id: string): boolean => [...opened, ...bridgeCells].some(gate => {
        const [row, col] = id.slice(1).split('c').map(Number), [gateRow, gateCol] = gate.slice(1).split('c').map(Number);
        return Math.abs(row - gateRow) + Math.abs(col - gateCol) === 1;
    });
    free.sort((first, second) => Number(edgeOfGate(second)) - Number(edgeOfGate(first)));
    if (ref.lesson === 'crate' || ref.lesson === 'reinforced') free.sort((first, second) => Number(second === 'r2c2') - Number(first === 'r2c2'));
    const amount = teaching ? 3 : difficulty === 'rest' ? 3 : difficulty === 'trial' ? 5 : 4;
    if (crate) {
        board.obstacles = free.splice(0, Math.min(amount, free.length)).map((cell, index) => ({ cell,
            hp: (knowsFruit(learned, 'reinforced') && ((ref.lesson === 'reinforced' || ref.practice === 'reinforced') && index === 0
                || high && index < (difficulty === 'trial' ? 2 : 1) || !teaching && phase % 2 === 1 && index === 0) ? 2 : 1) as 1 | 2 }));
        board.clearCrates = true;
    } else { delete board.obstacles; delete board.clearCrates; }
    if (ice) {
        const blocked = new Set([...board.inactiveCells, ...anchors, ...(board.obstacles || []).map(item => item.cell)]);
        const accessible = Array.from(new Set([...protectedCells, ...free])).filter(id => !blocked.has(id)).filter(id => {
            const [row, col] = id.slice(1).split('c').map(Number);
            let neighbors = 0;
            for (let rowDelta = -1; rowDelta <= 1; rowDelta++) for (let colDelta = -1; colDelta <= 1; colDelta++) {
                const nextRow = row + rowDelta, nextCol = col + colDelta;
                if ((!rowDelta && !colDelta) || nextRow < 0 || nextRow >= 7 || nextCol < 0 || nextCol >= 7) continue;
                if (!blocked.has(cellId(nextRow, nextCol))) neighbors++;
            }
            return neighbors >= 4;
        });
        if (ref.lesson === 'ice' || ref.lesson === 'double-ice') accessible.sort((first, second) => Number(second === 'r1c2') - Number(first === 'r1c2'));
        board.covers = accessible.slice(0, amount + Number(!crate)).map((cell, index) => ({ cell,
            hp: (knowsFruit(learned, 'double-ice') && ((ref.lesson === 'double-ice' || ref.practice === 'double-ice') && index < 2
                || high && index < (difficulty === 'trial' ? 2 : 1)) ? 2 : 1) as 1 | 2 }));
        board.clearIce = true;
    } else { delete board.covers; delete board.clearIce; }
    const targetKinds = board.kinds.filter(kind => !plants.some(item => item.nutrient === kind)); random.shuffle(targetKinds);
    const targetCount = (parts.length > 1 ? [8, 10, 11][tier] : plant ? [10, 12, 13][tier]
        : family === 'crate' || family === 'ice' ? [10, 10, 11][tier] : [12, 12, 13][tier])
        + (difficulty === 'rest' ? -2 : difficulty === 'trial' ? 1 : 0);
    board.objectives = triple ? [] : targetKinds.slice(0, parts.length === 0 || family === 'bridge' ? 2 : 1)
        .map(kind => ({ kind, count: teaching ? 12 : ref.ordinal <= 8 ? 14 : targetCount }));
    if (variety.discovery && board.objectives.length && !board.objectives.some(goal => goal.kind === variety.discovery!.slot)) board.objectives[0].kind = variety.discovery.slot;
    board.openingPieces = teaching ? ['r1c2', 'r1c3', 'r2c4'].map(cell => ({ cell, kind: 'red' as PieceKind })) : undefined;
    if (plants.length) {
        const unavailable = new Set([...board.inactiveCells, ...anchors, ...(board.obstacles || []).map(item => item.cell)]);
        const opening = [...board.openingPieces || []], used = new Set(opening.map(item => item.cell));
        for (const item of plants) {
            const [plantRow, plantCol] = item.cell.slice(1).split('c').map(Number);
            const walk = (path: string[]): string[] | null => {
                if (path.length === 3) return path;
                const [row, col] = path[path.length - 1].slice(1).split('c').map(Number);
                for (let rowDelta = -1; rowDelta <= 1; rowDelta++) for (let colDelta = -1; colDelta <= 1; colDelta++) {
                    const nextRow = row + rowDelta, nextCol = col + colDelta, next = cellId(nextRow, nextCol);
                    if (nextRow < 0 || nextRow >= 7 || nextCol < 0 || nextCol >= 7 || unavailable.has(next) || used.has(next) || path.includes(next)) continue;
                    const found = walk([...path, next]); if (found) return found;
                }
                return null;
            };
            for (const start of [cellId(plantRow - 1, plantCol), cellId(plantRow, plantCol - 1), cellId(plantRow + 1, plantCol), cellId(plantRow, plantCol + 1)]) {
                if (unavailable.has(start) || used.has(start)) continue;
                const path = walk([start]); if (!path) continue;
                for (const cell of path) { opening.push({ cell, kind: item.nutrient }); used.add(cell); }
                break;
            }
        }
        board.openingPieces = opening;
    }
    const budgetTier = ref.practice && (ref.practiceIndex || 4) <= 2 ? 0 : tier;
    const moves = FRUIT_V10_DIFFICULTY_MOVES[difficulty]?.[family]?.[budgetTier]
        ?? FRUIT_V10_NORMAL_MOVES[family][budgetTier] + MOVE_OFFSETS[difficulty];
    board.steps = teaching ? plant ? 12 : bridge ? 10 : 9 : Math.max(8, Math.min(26, moves + Number(base.stage <= 15)));
    if (ref.ordinal <= 8) board.steps = Math.min(board.steps, 12);
    const symmetry = (Math.floor((base.stage - 1) / 180) + plan.shape + tier * 3) % 8;
    const transform = (id: CellId): CellId => {
        let [row, col] = id.slice(1).split('c').map(Number);
        if (symmetry >= 4) col = 6 - col;
        for (let turn = 0; turn < symmetry % 4; turn++) [row, col] = [col, 6 - row];
        return cellId(row, col);
    };
    if (!teaching && !ref.practice) {
        board.inactiveCells = board.inactiveCells.map(transform); board.bridgeCells = board.bridgeCells.map(transform);
        for (const item of [...board.obstacles || [], ...board.covers || [], ...board.openingPieces || []]) item.cell = transform(item.cell);
        for (const item of plants) { item.cell = transform(item.cell); item.opens = item.opens.map(transform); }
    }
    level.title = { zh: TITLES[family][0], en: TITLES[family][1] };
    if (variety.discovery) {
        const species = FRUIT_APPEARANCE_CATALOG[variety.discovery.id];
        level.title = { zh: species.name + '初见', en: 'Meet ' + species.english };
    }
    level.fruit = { recipe: ref, family, difficulty, shape: plan.shape };
    return level;
}
