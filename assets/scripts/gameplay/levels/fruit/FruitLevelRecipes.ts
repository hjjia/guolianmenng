import type { LocalLevel } from '../LocalLevelCatalog';
import type { FruitGrowthDefinition } from '../../mechanics/fruit/FruitGrowthTypes';

/** Historical authored recipes remain available for exact restoration of existing attempts. */
function authoredFruitLevelRecipe(level: LocalLevel): LocalLevel {
    if (level.chapterId !== 'chapter.fruit.intro') return level;
    if (level.stage === 7) return {
        ...level, title: { zh: '木箱清理', en: 'Crate Clearing' },
        board: { ...level.board, rulesVersion: 'local-v3', rows: 7, cols: 7, steps: 10,
            inactiveCells: ['r0c0', 'r0c6', 'r6c0', 'r6c6'], bridgeCells: [], requireBridge: false,
            objectives: [{ kind: 'red', count: 18 }, { kind: 'pink', count: 18 }], clearCrates: true,
            obstacles: [{ cell: 'r2c2', hp: 1 }, { cell: 'r2c4', hp: 2 }, { cell: 'r3c1', hp: 1 },
                { cell: 'r3c5', hp: 1 }, { cell: 'r4c2', hp: 2 }, { cell: 'r4c4', hp: 1 }] },
    };
    if (level.stage < 8 || level.stage > 10) return level;
    const east = ['r4c4', 'r4c5', 'r5c4', 'r5c5'], west = ['r4c1', 'r4c2', 'r5c1', 'r5c2'];
    const center = ['r4c2', 'r4c3', 'r4c4', 'r5c2', 'r5c3', 'r5c4'];
    const dual = level.stage === 10, blocked = level.stage === 9;
    const mechanic: FruitGrowthDefinition = { kind: 'fruit-growth', plants: dual ? [
        { id: 'apple', cell: 'r2c2', nutrient: 'red', required: 4, opens: west },
        { id: 'berry', cell: 'r2c4', nutrient: 'pink', required: 4, opens: east },
    ] : [{ id: 'apple', cell: blocked ? 'r3c3' : 'r2c3', nutrient: 'red', required: 4, opens: center }] };
    const titles = { 8: ['萌芽初试', 'First Seedling'], 9: ['木箱育苗', 'Roots Beyond Crates'], 10: ['双株争春', 'Two Growing Gardens'] };
    const title = titles[level.stage as 8 | 9 | 10];
    return { ...level, title: { zh: title[0], en: title[1] }, board: {
        ...level.board, rulesVersion: 'local-v4', rows: 7, cols: 7, steps: blocked ? 14 : 12,
        bridgeCells: [], requireBridge: false,
        inactiveCells: ['r0c0', 'r0c6', 'r6c0', 'r6c6', ...mechanic.plants.reduce((all, plant) => all.concat(plant.opens), [] as string[])],
        objectives: dual ? [{ kind: 'red', count: 12 }, { kind: 'pink', count: 12 }] : [{ kind: 'red', count: blocked ? 14 : 12 }],
        ...(blocked ? { clearCrates: true, obstacles: [{ cell: 'r2c3', hp: 1 as const }, { cell: 'r3c2', hp: 2 as const }, { cell: 'r3c4', hp: 1 as const }] } : {}),
        mechanic,
    } };
}

/** Authored fruit recipes and tuning stay in the fruit module, independently of other gardens. */
export function fruitLevelRecipe(level: LocalLevel): LocalLevel {
    const recipe = authoredFruitLevelRecipe(level);
    return { ...recipe, board: { ...recipe.board, targetAssist: 0.25 } };
}

/** Published rates are retained when later tuning changes the current rate. Undefined is legacy 35%. */
export function legacyFruitLevelRecipe(level: LocalLevel, targetAssist?: number): LocalLevel | undefined {
    if (targetAssist !== undefined && ![0.25].includes(targetAssist)) return;
    const recipe = authoredFruitLevelRecipe(level);
    return targetAssist === undefined ? recipe : { ...recipe, board: { ...recipe.board, targetAssist } };
}
