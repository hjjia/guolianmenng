import type { BoardState, CellId, CellState, LevelDefinition } from '../../model/BoardState';
import type { ForestRescueDefinition, ForestRescueState } from './ForestRescueTypes';
import type { MechanicProgress } from '../MechanicTypes';

export function forestPlacements(d: ForestRescueDefinition): Array<{ id: string; cell: CellId }> {
    const v = d.devices;
    const logVacated = !!v?.log?.vacatedCells && (d as ForestRescueState).deviceProgress?.logFallen;
    return [{ id: 'camp', cell: d.camp }, ...d.animals.map(a => ({ id: a.id, cell: a.cell })),
        ...(v?.mushroom ? [{ id: v.mushroom.id, cell: v.mushroom.cell }] : []),
        ...(v?.log && !logVacated ? [{ id: v.log.id, cell: v.log.cell }] : []),
        ...(v?.treasure ? [{ id: v.treasure.id, cell: v.treasure.cell }] : []),
        ...(v?.gates ? v.gates.doors.map((cell, i) => ({ id: 'gate.' + i, cell })) : [])];
}
export function createForest(d: ForestRescueDefinition): ForestRescueState {
    const bound = d.animals.filter(animal => animal.vines !== undefined);
    return { ...JSON.parse(JSON.stringify(d)), rescued: [],
        ...(bound.length ? {vines: Object.fromEntries(bound.map(animal => [animal.id, animal.vines!]))} : {}),
        ...(d.devices ? { deviceProgress: {
        charge: 0, gate: d.devices.gates?.initial || 0, ...(d.devices.treasure?.mode ? {treasureHits: 0, finished: false} : {}), toggles: 0, supports: [], logFallen: false, treasureFound: false, rescuedGates: {},
    } } : {}) };
}
export function forestNeighbors(s: ForestRescueState, cell: CellState): CellId[] {
    const result = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([r, c]) => `r${cell.row + r}c${cell.col + c}`);
    const m = s.devices?.mushroom;
    if (m && s.deviceProgress!.charge === m.required) {
        if (cell.id === m.cell) result.push(m.landing);
        if (cell.id === m.landing) result.push(m.cell);
    }
    return result;
}
export function closedForestGate(s: ForestRescueState, id: CellId): boolean {
    return !!s.devices?.gates && s.devices.gates.doors[1 - s.deviceProgress!.gate] === id;
}
export function validateForestDevices(level: LevelDefinition, d: ForestRescueDefinition, inside: Set<string>): void {
    const v = d.devices; if (!v) return;
    const fixtures = forestPlacements(d), unique = new Set(fixtures.map(f => f.cell));
    const ordinary = (id: CellId) => inside.has(id) && !unique.has(id) && !level.inactiveCells.includes(id) && !level.obstacles?.some(o => o.cell === id);
    if (!v || !Object.keys(v).length || Object.keys(v).some(k => !['mushroom', 'gates', 'log', 'treasure'].includes(k))
        || new Set(fixtures.map(f => f.id)).size !== fixtures.length || unique.size !== fixtures.length
        || fixtures.some(f => !inside.has(f.cell) || !d.trails.includes(f.cell) || level.inactiveCells.includes(f.cell)
            || level.obstacles?.some(o => o.cell === f.cell) || level.covers?.some(o => o.cell === f.cell))) throw Error('Invalid forest device placement.');
    if (v.mushroom && (!ordinary(v.mushroom.landing) || !d.trails.includes(v.mushroom.landing)
        || !Number.isInteger(v.mushroom.required) || v.mushroom.required < 1 || v.mushroom.required > 3)) throw Error('Invalid mushroom landing.');
    if (v.gates && (v.gates.initial !== undefined && ![0, 1].includes(v.gates.initial) || !Array.isArray(v.gates.doors) || v.gates.doors.length !== 2 || !ordinary(v.gates.button)
        || level.covers?.some(cover => cover.cell === v.gates!.button))) throw Error('Invalid forest gates.');
    if (v.log && (v.log.span !== undefined && v.log.span !== 3 || !Array.isArray(v.log.supports) || v.log.supports.length !== 3 || new Set(v.log.supports).size !== 3
        || v.log.supports.some(id => !ordinary(id)) || !v.log.bridge.length || new Set(v.log.bridge).size !== v.log.bridge.length
        || v.log.bridge.some(id => !inside.has(id) || !d.trails.includes(id) || !level.inactiveCells.includes(id) || level.bridgeCells.includes(id)))) throw Error('Invalid rolling log.');
    if (v.log?.vacatedCells !== undefined) {
        const [row, col] = v.log.cell.slice(1).split('c').map(Number);
        const footprint = [-1, 0, 1].map(offset => `r${row}c${col + offset}`);
        if (v.log.span !== 3 || !Array.isArray(v.log.vacatedCells) || v.log.vacatedCells.length !== 3
            || new Set(v.log.vacatedCells).size !== 3 || footprint.some(id => !inside.has(id) || !v.log!.vacatedCells!.includes(id)
                || id !== v.log!.cell && (!level.inactiveCells.includes(id) || unique.has(id)
                    || level.bridgeCells.includes(id) || v.log!.bridge.includes(id)
                    || level.covers?.some(c => c.cell === id) || level.obstacles?.some(o => o.cell === id)))) throw Error('Invalid rolling log footprint.');
    }
    if (v.treasure && (v.treasure.mode !== undefined && v.treasure.mode !== 'adjacent' || (v.treasure.mode === 'adjacent' ? v.treasure.required !== 2 : v.treasure.required !== undefined))) throw Error('Invalid treasure rule.');
    for (const item of [v.mushroom, v.log, v.treasure]) if (item && !/^[a-z][a-z0-9.-]{0,63}$/.test(item.id)) throw Error('Invalid forest device id.');
}
export function validForestProgress(s: ForestRescueState, d: ForestRescueDefinition): boolean {
    if (!Array.isArray(s.rescued)) return false;
    if (JSON.stringify(s.devices) !== JSON.stringify(d.devices)) return false;
    const p = s.deviceProgress, v = d.devices;
    if (!v) return p === undefined;
    return !!p && Number.isInteger(p.charge) && p.charge >= 0 && p.charge <= (v.mushroom?.required || 0)
        && [0, 1].includes(p.gate) && Number.isSafeInteger(p.toggles) && p.toggles >= 0 && p.gate === ((v.gates?.initial || 0) + p.toggles) % 2
        && (!!v.gates || p.toggles === 0) && Array.isArray(p.supports) && new Set(p.supports).size === p.supports.length
        && p.supports.every(id => v.log?.supports.includes(id)) && typeof p.logFallen === 'boolean'
        && p.logFallen === (!!v.log && p.supports.length === v.log.supports.length)
        && (v.treasure?.mode === 'adjacent' ? Number.isInteger(p.treasureHits) && p.treasureHits! >= 0 && p.treasureHits! <= 2 && p.treasureFound === (p.treasureHits === 2) && typeof p.finished === 'boolean' && (!p.finished || s.rescued.length === s.animals.length) : p.treasureHits === undefined && p.finished === undefined)
        && typeof p.treasureFound === 'boolean' && (!!v.treasure || !p.treasureFound)
        && !!p.rescuedGates && !Array.isArray(p.rescuedGates) && Object.entries(p.rescuedGates).every(([id, gate]) => s.rescued.includes(id) && [0, 1].includes(gate))
        && s.rescued.every(id => !v.gates || [0, 1].includes(p.rescuedGates[id]));
}
export function advanceForestDevices(board: BoardState, cleared: readonly CellState[], spendMove: boolean): MechanicProgress[] {
    const s = board.mechanic as ForestRescueState, v = s.devices, p = s.deviceProgress;
    if (!v || !p) return [];
    const changes: MechanicProgress[] = [], ids = new Set(cleared.map(c => c.id));
    const event = (id: string, from: number, to: number, required: number) => changes.push({ id, from, to, required, completed: to === required });
    if (v.mushroom && spendMove && p.charge < v.mushroom.required) {
        const m = board.cells.find(c => c.id === v.mushroom!.cell)!;
        if (cleared.some(c => Math.abs(c.row - m.row) + Math.abs(c.col - m.col) === 1)) { const from = p.charge; p.charge++; event(v.mushroom.id, from, p.charge, v.mushroom.required); }
    }
    if (v.gates && ids.has(v.gates.button)) { const from = p.toggles; p.toggles++; p.gate = (((v.gates.initial || 0) + p.toggles) % 2) as 0 | 1; event('gate.switch', from, p.toggles, p.toggles + 1); }
    if (v.log && !p.logFallen) {
        const before = p.supports.length;
        for (const id of v.log.supports) if (ids.has(id) && !p.supports.includes(id) && board.cells.find(c => c.id === id)?.cover?.hp !== 2) p.supports.push(id);
        p.logFallen = p.supports.length === v.log.supports.length;
        if (p.logFallen && v.log.vacatedCells) delete board.cells.find(c => c.id === v.log!.cell)!.fixture;
        if (before !== p.supports.length) event(v.log.id, before, p.supports.length, v.log.supports.length);
    }
    if (v.treasure?.mode === 'adjacent' && spendMove && !p.treasureFound) {
        const chest = board.cells.find(c => c.id === v.treasure!.cell)!;
        if (cleared.some(c => Math.abs(c.row - chest.row) + Math.abs(c.col - chest.col) === 1)) {
            const before = p.treasureHits!; p.treasureHits = Math.min(v.treasure.required!, before + 1);
            p.treasureFound = p.treasureHits === v.treasure.required;
            event(v.treasure.id, before, p.treasureHits, v.treasure.required!);
        }
    }
    return changes;
}
