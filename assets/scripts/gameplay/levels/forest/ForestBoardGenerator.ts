import type { LocalLevel } from '../LocalLevelCatalog';
import type { ForestStagePlan } from './ForestStagePlanner';
import type { ForestDevices, ForestRescueDefinition } from '../../mechanics/forest/ForestRescueTypes';
import type { CellId, LevelDefinition } from '../../model/BoardState';
import { cellId } from '../../model/BoardState';
import { SeededRandom } from '../../../shared/random/SeededRandom';

export const FOREST_BOARD_SHAPES = 6;
export interface ForestGeometry { rows: number; cols: number; inactive: CellId[]; }

/** Geometry precedes paths/devices; later stages cannot fill an excluded floor cell. */
export function forestBoardGeometry(shape: number): ForestGeometry {
    const sizes = [[7, 7], [8, 7], [7, 8], [8, 8], [9, 7], [7, 9]];
    if (!Number.isInteger(shape) || shape < 0 || shape >= sizes.length) throw Error('Unknown forest board shape.');
    const [rows, cols] = sizes[shape], inactive: CellId[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const corner = (r === 0 || r === rows - 1) && (c === 0 || c === cols - 1);
        const excluded = shape === 0 ? corner
            : shape === 1 ? corner || r >= 2 && r <= 4 && (c === 0 || c === cols - 1)
            : shape === 2 ? r < 2 && c < 2 || r >= rows - 2 && c === cols - 1
            : shape === 3 ? corner || (r === 3 || r === 4) && (c === 0 || c === cols - 1)
            : shape === 4 ? corner || r === 4 && (c === 0 || c === cols - 1)
            : (r < 2 || r >= rows - 2) && (c === 0 || c === cols - 1);
        if (excluded) inactive.push(cellId(r, c));
    }
    return { rows, cols, inactive };
}

/** Version one stays immutable once its qualified candidate IDs ship. */
export function forestLayoutLevelV1(base: LocalLevel, plan: ForestStagePlan, shape: number): LocalLevel {
    const geometry = forestBoardGeometry(shape), { rows, cols } = geometry, floor = new Set<string>();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
        if (!geometry.inactive.includes(cellId(r, c))) floor.add(cellId(r, c));
    const middle = Math.floor(cols / 2), junction = rows - 1, left = 1, right = cols - 2;
    const trails = new Set<CellId>(), inactive = new Set(geometry.inactive), devices: ForestDevices = {};
    const add = (r: number, c: number) => {
        const id = cellId(r, c);
        if (!floor.has(id)) throw Error('Forest route leaves its board geometry: ' + id);
        trails.add(id); return id;
    };
    for (let r = 0; r <= junction; r++) add(r, middle);
    const desiredEnd = plan.route === 'short' ? junction - 1 : plan.route === 'bend' ? 3 : 1;
    const branch = (col: number): CellId => {
        let end = desiredEnd;
        while (end < junction && !floor.has(cellId(end, col))) end++;
        for (let c = Math.min(col, middle); c <= Math.max(col, middle); c++) add(junction, c);
        for (let r = end; r <= junction; r++) add(r, col);
        return cellId(end, col);
    };
    const has = (feature: string) => plan.mechanics.some(item => item === feature);
    const animals: ForestRescueDefinition['animals'] = [];
    if (has('gates') || plan.rescues === 2) animals.push({ id: 'rabbit', cell: branch(left), appearance: 'pink' });
    animals.push({ id: 'fox', cell: plan.route === 'short' && !plan.mechanics.length && !plan.rescues
        ? cellId(junction, middle) : branch(right), appearance: 'red' });
    const bridgeCells = has('bridge') ? [cellId(junction, middle + 1)] : [];
    bridgeCells.forEach(id => inactive.add(id));
    if (has('mushroom')) {
        const gap = cellId(2, middle); trails.delete(gap); inactive.add(gap);
        devices.mushroom = { id: 'mushroom', cell: cellId(1, middle), landing: cellId(3, middle), required: plan.difficulty === 'trial' ? 3 : 2 };
    }
    if (has('log')) {
        const row = rows - 2, vacatedCells = [-1, 0, 1].map(offset => cellId(row, middle + offset));
        const bridge = [cellId(row - 1, middle)];
        for (const id of [...bridge, vacatedCells[0], vacatedCells[2]]) inactive.add(id);
        devices.log = { id: 'log', cell: cellId(row, middle), span: 3, vacatedCells, bridge,
            supports: [-1, 0, 1].map(offset => cellId(row - 2, middle + offset)) };
    }
    if (has('gates')) devices.gates = { button: cellId(1, middle - 1), doors: [cellId(junction, left), cellId(junction, right)], initial: 0 };
    const camp = cellId(0, middle);
    const protectedCells = new Set([camp, ...animals.map(animal => animal.cell), ...bridgeCells,
        ...(devices.mushroom ? [devices.mushroom.cell, devices.mushroom.landing] : []),
        ...(devices.log ? [devices.log.cell, ...devices.log.supports, ...devices.log.bridge, ...devices.log.vacatedCells!] : []),
        ...(devices.gates ? [devices.gates.button, ...devices.gates.doors] : [])]);
    if (has('treasure')) {
        const options = Array.from(trails).flatMap(id => {
            const [r, c] = id.slice(1).split('c').map(Number);
            return [[r, c - 1], [r, c + 1], [r + 1, c], [r - 1, c]].map(([row, col]) => cellId(row, col));
        }).filter(id => floor.has(id) && !trails.has(id) && !inactive.has(id) && !protectedCells.has(id));
        new SeededRandom(base.seed ^ 0x4f24).shuffle(options);
        if (!options.length) throw Error('Forest geometry has no optional treasure location.');
        const cell = options[0]; trails.add(cell); protectedCells.add(cell);
        devices.treasure = { id: 'treasure', cell, mode: 'adjacent', required: 2 };
    }
    const available = Array.from(trails).filter(id => !inactive.has(id) && !protectedCells.has(id));
    new SeededRandom(base.seed ^ 0xf124).shuffle(available);
    const high = plan.difficulty === 'hard' || plan.difficulty === 'trial';
    const count = Math.min(available.length, (high ? 4 : 2) + Number(plan.route === 'long') + Math.floor(plan.pressure / 2));
    const covers: NonNullable<LevelDefinition['covers']> = available.splice(0, count).map((cell, index) => ({
        cell, kind: 'bramble', hp: high && plan.pressure >= 1 && index % 3 === 0 ? 2 : 1,
    }));
    const obstacles: NonNullable<LevelDefinition['obstacles']> = available.slice(0, high ? 1 : 0).map(cell => ({ cell, kind: 'fence', hp: 1 }));
    const transform = (id: CellId) => {
        let [r, c] = id.slice(1).split('c').map(Number);
        if (plan.symmetry & 1) c = cols - 1 - c;
        if (plan.symmetry & 2) r = rows - 1 - r;
        return cellId(r, c);
    };
    const mapped: ForestDevices = {};
    if (devices.mushroom) mapped.mushroom = { ...devices.mushroom, cell: transform(devices.mushroom.cell), landing: transform(devices.mushroom.landing) };
    if (devices.gates) mapped.gates = { ...devices.gates, button: transform(devices.gates.button), doors: devices.gates.doors.map(transform) as [string, string] };
    if (devices.log) mapped.log = { ...devices.log, cell: transform(devices.log.cell), supports: devices.log.supports.map(transform), bridge: devices.log.bridge.map(transform), vacatedCells: devices.log.vacatedCells!.map(transform) };
    if (devices.treasure) mapped.treasure = { ...devices.treasure, cell: transform(devices.treasure.cell) };
    return { ...base, title: { zh: '林间救援', en: 'Forest Rescue' }, board: {
        id: base.id, rulesVersion: 'local-v7', rows, cols, steps: 36,
        kinds: ['red', 'pink', 'yellow', 'green', 'purple'], inactiveCells: Array.from(inactive, transform),
        bridgeCells: bridgeCells.map(transform), bridgeThreshold: base.board.bridgeThreshold,
        bridgeChargeThreshold: high ? 6 : 4, energyMode: 'connection-bands', requireBridge: has('bridge') || undefined,
        objectives: [], targetAssist: 0, pinNets: true,
        covers: covers.map(item => ({ ...item, cell: transform(item.cell) })),
        obstacles: obstacles.map(item => ({ ...item, cell: transform(item.cell) })),
        mechanic: { kind: 'forest-rescue', clearTrails: true, camp: transform(camp), trails: Array.from(trails, transform),
            animals: animals.map(animal => ({ ...animal, cell: transform(animal.cell) })), ...(Object.keys(mapped).length ? { devices: mapped } : {}) },
    } };
}
