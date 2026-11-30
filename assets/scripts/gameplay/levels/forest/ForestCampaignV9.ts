import { SeededRandom } from '../../../shared/random/SeededRandom';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import type { ForestDevices, ForestRescueDefinition } from '../../mechanics/forest/ForestRescueTypes';
import type { PieceKind } from '../../model/BoardState';
import { cellId } from '../../model/BoardState';
import { PET_APPEARANCES } from '../../../themes/PetAppearances';
import { planForestStage } from './ForestStagePlanner';
import type { ForestStagePlan } from './ForestStagePlanner';

const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(n, high));
const NAMES = { bridge: '生长桥', mushroom: '蘑菇', gates: '双门', log: '滚木', treasure: '宝箱' };
// BEGIN CALIBRATED FOREST OFFSETS
export const FOREST_V9_MOVE_OFFSETS = {
    rest: [-5, -4, -4],
    normal: [1, -2, -3],
    hard: [-1, -4, -4],
    trial: [-6, -5, -4],
};
export const FOREST_V9_FAMILY_ALLOWANCES: Record<string, readonly number[]> = {
    "normal/short/bridge-mushroom-log": [
        2,
        6,
        8
    ],
    "normal/short/mushroom-gates-log": [
        13,
        17,
        19
    ],
    "normal/bend/bridge-mushroom-log": [
        3,
        7,
        9
    ],
    "normal/short/gates-log-treasure": [
        0,
        1,
        0
    ],
    "normal/bend/mushroom-log": [
        0,
        3,
        5
    ],
    "normal/bend/mushroom-gates-log": [
        0,
        3,
        13
    ],
    "normal/bend/mushroom-log-treasure": [
        0,
        5,
        4
    ],
    "normal/short/bridge-mushroom": [
        0,
        0,
        1
    ],
    "normal/short/bridge-mushroom-gates": [
        0,
        0,
        2
    ],
    "normal/short/gates-log": [
        0,
        0,
        2
    ],
    "normal/short/mushroom-gates-treasure": [
        0,
        0,
        5
    ],
    "normal/bend/gates-treasure": [
        0,
        0,
        5
    ],
    "normal/bend/gates-log-treasure": [
        0,
        0,
        3
    ],
    "hard/bend/mushroom-log": [
        2,
        2,
        0
    ],
    "hard/bend/bridge-mushroom-log": [
        8,
        10,
        10
    ],
    "hard/bend/mushroom-gates-log": [
        6,
        14,
        9
    ],
    "hard/bend/mushroom-log-treasure": [
        8,
        0,
        3
    ],
    "hard/long/mushroom-gates-log": [
        1,
        2,
        3
    ],
    "hard/bend/bridge-mushroom-gates": [
        0,
        1,
        6
    ],
    "hard/long/mushroom-log": [
        0,
        3,
        0
    ],
    "hard/bend/bridge-gates-log": [
        0,
        0,
        2
    ],
    "hard/bend/gates-treasure": [
        0,
        0,
        1
    ],
    "hard/bend/mushroom-gates-treasure": [
        0,
        0,
        2
    ],
    "hard/bend/gates-log-treasure": [
        0,
        0,
        2
    ],
    "hard/long/bridge-mushroom-gates": [
        0,
        0,
        1
    ],
    "trial/long/bridge-gates-log": [
        1,
        0,
        0
    ],
    "trial/long/mushroom-gates-log": [
        5,
        4,
        3
    ],
    "trial/long/mushroom-gates-treasure": [
        2,
        0,
        5
    ],
    "trial/long/gates-log-treasure": [
        1,
        0,
        0
    ],
    "trial/long/mushroom-log": [
        0,
        4,
        0
    ],
    "trial/long/mushroom-gates-log-treasure": [
        0,
        7,
        0
    ],
    "trial/long/bridge-mushroom-gates-treasure": [
        0,
        0,
        4
    ],
    "trial/long/mushroom-log-treasure": [
        0,
        0,
        3
    ],
    "trial/long/bridge-mushroom-log-treasure": [
        0,
        0,
        1
    ]
};
// END CALIBRATED FOREST OFFSETS

/** Route floors protect mandatory coordination even when a tier's fitted offset is negative. */
export function forestMoveBudget(base: number, plan: ForestStagePlan, tier: number,
    offset = FOREST_V9_MOVE_OFFSETS[plan.difficulty][tier],
    allowance = FOREST_V9_FAMILY_ALLOWANCES[`${plan.difficulty}/${plan.route}/${plan.mechanics.join('-')}`]?.[tier] || 0): number {
    const high = plan.difficulty === 'hard' || plan.difficulty === 'trial';
    const floor = high ? (plan.route === 'long' ? 17 : 15) + Number(plan.mechanics.includes('gates'))
        + Number(plan.mechanics.includes('mushroom') && plan.mechanics.includes('log')) : 12;
    return plan.practice ? clamp(base, 12, 28) : clamp(Math.max(floor, clamp(base + offset, 12, 28) + allowance), 12, 28);
}

/** Measured after all mandatory devices open; optional treasure trails are excluded from rescue distance. */
export function forestRouteMetrics(definition: ForestRescueDefinition): { longest: number; total: number; branches: number; cells: number } {
    const trails = new Set(definition.trails), distances = new Map([[definition.camp, 0]]), queue = [definition.camp];
    const neighbors = (id: string): string[] => {
        const [r, c] = id.slice(1).split('c').map(Number);
        const next = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].map(([row, col]) => cellId(row, col));
        const hop = definition.devices?.mushroom;
        if (id === hop?.cell) next.push(hop.landing);
        if (id === hop?.landing) next.push(hop.cell);
        return next.filter(cell => trails.has(cell));
    };
    // The mushroom's gap is not a marked path tile, so only its explicit jump crosses it.
    for (let i = 0; i < queue.length; i++) for (const next of neighbors(queue[i])) if (!distances.has(next)) {
        distances.set(next, distances.get(queue[i])! + 1); queue.push(next);
    }
    const lengths = definition.animals.map(animal => distances.get(animal.cell) ?? Infinity);
    return { longest: Math.max(...lengths), total: lengths.reduce((a, b) => a + b, 0),
        branches: definition.trails.filter(cell => neighbors(cell).length >= 3).length, cells: trails.size };
}

export function forestLevelV9(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const learned = [ ...(ref.bridgeReady ? ['bridge' as const] : []),
        ...(['mushroom', 'gates', 'log', 'treasure'] as const).filter((_, index) => (ref.featureReady || 0) & (1 << index)) ];
    const plan: ForestStagePlan = ref.forestPlan || planForestStage(ref.ordinal, base.seed, learned);
    const has = (feature: keyof typeof NAMES): boolean => plan.mechanics.includes(feature);
    const high = plan.difficulty === 'hard' || plan.difficulty === 'trial', rest = plan.difficulty === 'rest';
    const tier = ['intro', 'advanced', 'master'].indexOf(base.tier);
    const trails = new Set<string>(), inactive = new Set<string>(), devices: ForestDevices = {};
    const add = (row: number, col: number): void => { trails.add(cellId(row, col)); };
    for (let row = 0; row <= 6; row++) add(row, 3);
    const end = plan.route === 'short' ? 5 : plan.route === 'bend' ? 3 : 1;
    const tail = (col: number, lastRow: number): string => {
        for (let c = Math.min(col, 3); c <= Math.max(col, 3); c++) add(6, c);
        for (let row = lastRow; row <= 6; row++) add(row, col);
        return cellId(lastRow, col);
    };
    const animals: ForestRescueDefinition['animals'] = has('gates') ? [
        { id: 'fox', cell: tail(1, end), appearance: 'red' },
        { id: 'rabbit', cell: tail(5, end), appearance: 'pink' },
    ] : [{ id: 'fox', cell: has('bridge') || plan.route !== 'short' ? tail(5, end) : 'r6c3', appearance: 'red' }];
    const bridgeCells = has('bridge') ? ['r6c4'] : [];
    bridgeCells.forEach(cell => inactive.add(cell));
    if (has('mushroom')) {
        trails.delete('r2c3'); inactive.add('r2c3');
        devices.mushroom = { id: 'mushroom', cell: 'r1c3', landing: 'r3c3', required: plan.difficulty === 'trial' ? 3 : 2 };
    }
    if (has('log')) {
        inactive.add('r4c3'); inactive.add('r5c2'); inactive.add('r5c4');
        devices.log = { id: 'log', cell: 'r5c3', span: 3, supports: ['r3c2', 'r3c3', 'r3c4'], bridge: ['r4c3'],
            vacatedCells: ['r5c2', 'r5c3', 'r5c4'] };
    }
    if (has('gates')) devices.gates = { button: 'r1c2', doors: ['r6c1', 'r6c5'], initial: 0 };
    if (has('treasure')) {
        const cell = has('gates') ? cellId(end, 0) : tail(1, 4);
        trails.add(cell);
        devices.treasure = { id: 'treasure', cell, mode: 'adjacent', required: 2 };
    }
    const mechanic: ForestRescueDefinition = { kind: 'forest-rescue', clearTrails: true, camp: 'r0c3', trails: Array.from(trails), animals,
        ...(Object.keys(devices).length ? { devices } : {}) };
    const metrics = forestRouteMetrics(mechanic);
    const protectedCells = new Set([mechanic.camp, ...animals.map(animal => animal.cell), ...bridgeCells,
        ...(devices.mushroom ? [devices.mushroom.cell, devices.mushroom.landing] : []),
        ...(devices.log ? [devices.log.cell, ...devices.log.supports, ...devices.log.bridge, ...devices.log.vacatedCells!] : []),
        ...(devices.gates ? [devices.gates.button, ...devices.gates.doors] : []),
        ...(devices.treasure ? [devices.treasure.cell] : [])]);
    const candidates = mechanic.trails.filter(cell => !protectedCells.has(cell) && !inactive.has(cell));
    const random = new SeededRandom((base.seed ^ Math.imul(ref.ordinal, 104729) ^ 0xF091) >>> 0);
    random.shuffle(candidates);
    const extraDistance = Math.max(0, metrics.longest - 6);
    const coverCount = Math.min(candidates.length, (rest ? 2 : high ? 4 : 3) + Math.floor(extraDistance / 4)
        + Math.floor(plan.pressure / 3) + Number(tier === 2 && !plan.practice));
    const covers = candidates.splice(0, coverCount).map((cell, index) => ({ cell, kind: 'bramble' as const,
        hp: (high && !plan.practice && plan.pressure >= 2 && index % 3 === 0 ? 2 : 1) as 1 | 2 }));
    const fenceCount = Math.min(candidates.length, rest || plan.practice ? 0 : Number(high) + Number(plan.pressure >= 4));
    const obstacles = candidates.slice(0, fenceCount).map((cell, index) => ({ cell, kind: 'fence' as const,
        hp: (plan.difficulty === 'trial' && plan.pressure >= 4 && index === 0 ? 2 : 1) as 1 | 2 }));
    const workload = covers.reduce((sum, cover) => sum + cover.hp, 0) + obstacles.reduce((sum, obstacle) => sum + obstacle.hp * 2, 0);
    const baseSteps = clamp(Math.round(11 + plan.mechanics.length * 2 + (animals.length - 1) * 2 + extraDistance / 3 + workload / 3
        + (rest ? 3 : plan.difficulty === 'trial' ? -2 : high ? -1 : 1) - tier - Math.min(2, Math.floor(plan.pressure / 4))), 12, 28);
    const steps = forestMoveBudget(baseSteps, plan, tier);
    // Horizontal and vertical reflection preserve the rolling log's horizontal footprint.
    const transform = (id: string): string => {
        let [row, col] = id.slice(1).split('c').map(Number);
        if (plan.symmetry & 1) col = 6 - col;
        if (plan.symmetry & 2) row = 6 - row;
        return cellId(row, col);
    };
    const mappedDevices: ForestDevices = {};
    if (devices.mushroom) mappedDevices.mushroom = { ...devices.mushroom, cell: transform(devices.mushroom.cell), landing: transform(devices.mushroom.landing) };
    if (devices.gates) mappedDevices.gates = { ...devices.gates, button: transform(devices.gates.button), doors: devices.gates.doors.map(transform) as [string, string] };
    if (devices.log) mappedDevices.log = { ...devices.log, cell: transform(devices.log.cell), supports: devices.log.supports.map(transform),
        bridge: devices.log.bridge.map(transform), vacatedCells: devices.log.vacatedCells!.map(transform) };
    if (devices.treasure) mappedDevices.treasure = { ...devices.treasure, cell: transform(devices.treasure.cell) };
    const kinds: PieceKind[] = ['red', 'pink', 'yellow', 'green', 'purple'];
    if (!plan.practice && !rest && (tier > 0 || plan.pressure > 0)) kinds.push('orange');
    if (ref.variety?.discovery && !kinds.includes(ref.variety.discovery.slot)) kinds.push(ref.variety.discovery.slot);
    const discovered = ref.variety?.discovery && PET_APPEARANCES.find(pet => pet.id === ref.variety!.discovery!.id);
    return { ...base, title: { zh: discovered ? discovered.name + '初见' : plan.mechanics.length ? plan.mechanics.map(feature => NAMES[feature]).join('、') + '救援' : '林间营救',
        en: discovered ? 'Meet ' + discovered.english : 'Forest Rescue' },
        ...(ref.variety ? { piecePalette: { ...ref.variety.state.palette } } : {}),
        board: { id: base.id, rulesVersion: 'local-v7', rows: 7, cols: 7, steps, kinds,
            inactiveCells: Array.from(inactive, transform), bridgeCells: bridgeCells.map(transform), requireBridge: has('bridge') || undefined,
            bridgeThreshold: base.board.bridgeThreshold, bridgeChargeThreshold: high ? 6 : 4, energyMode: 'connection-bands', targetAssist: 0,
            objectives: [], covers: covers.map(cover => ({ ...cover, cell: transform(cover.cell) })),
            obstacles: obstacles.map(obstacle => ({ ...obstacle, cell: transform(obstacle.cell) })),
            mechanic: { ...mechanic, camp: transform(mechanic.camp), trails: mechanic.trails.map(transform),
                animals: animals.map(animal => ({ ...animal, cell: transform(animal.cell) })),
                ...(Object.keys(mappedDevices).length ? { devices: mappedDevices } : {}) } } };
}
