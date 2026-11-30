import { reachableTrailCells, reachableAnimals } from './ForestTrailGraph';
export { reachableTrailCells, reachableAnimals, rescuePath } from './ForestTrailGraph';
import { createForest, forestPlacements, forestNeighbors, closedForestGate, validateForestDevices, validForestProgress, advanceForestDevices } from './ForestDevices';
import { forestRescueHint } from './ForestRescueHints';
import { advanceForestVines, validForestVines } from './ForestRescueVines';
import type { BoardState } from '../../model/BoardState';
import type { GardenMechanicRules } from '../MechanicTypes';
import type { ForestRescueDefinition, ForestRescueState } from './ForestRescueTypes';

export const forestRescueRules: GardenMechanicRules<ForestRescueDefinition, ForestRescueState> = {
    hint: forestRescueHint,
    validateDefinition(level) {
        const d = level.mechanic as ForestRescueDefinition;
        const inside = new Set(Array.from({ length: level.rows * level.cols }, (_, n) => `r${Math.floor(n / level.cols)}c${n % level.cols}`));
        if (!Array.isArray(d.trails) || d.trails.length < 3 || new Set(d.trails).size !== d.trails.length
            || d.trails.some(id => !inside.has(id)) || !d.trails.includes(d.camp)
            || !Array.isArray(d.animals) || d.animals.length < 1 || d.animals.length > 2
            || new Set(d.animals.map(a => a.id)).size !== d.animals.length
            || new Set([d.camp, ...d.animals.map(a => a.cell)]).size !== d.animals.length + 1
            || d.animals.some(a => !/^[a-z][a-z0-9.-]{0,63}$/.test(a.id) || a.id === 'camp' || !d.trails.includes(a.cell) || !level.kinds.includes(a.appearance))
            || [d.camp, ...d.animals.map(a => a.cell)].some(id => level.inactiveCells.includes(id)
                || level.obstacles?.some(o => o.cell === id) || level.covers?.some(o => o.cell === id))) throw new Error('Invalid forest rescue route.');
        if (d.clearTrails !== undefined && d.clearTrails !== true || level.covers?.some(c => c.kind === 'bramble' && (!d.clearTrails || !d.trails.includes(c.cell)))) throw new Error('Invalid rescue trail cover.');
        if (d.guide !== undefined && (!Array.isArray(d.guide) || d.guide.length < 3 || d.guide.some(id => !inside.has(id) || !level.openingPieces?.some(p => p.cell === id)))) throw new Error('Invalid rescue guide.');
        for (const animal of d.animals) if (animal.enclosure !== undefined) {
            const [row, col] = animal.cell.slice(1).split('c').map(Number);
            if (!Array.isArray(animal.enclosure) || animal.enclosure.length < 1 || animal.enclosure.length > 4
                || new Set(animal.enclosure).size !== animal.enclosure.length
                || animal.enclosure.some(id => {
                    const [r, c] = id.slice(1).split('c').map(Number);
                    return Math.abs(row - r) + Math.abs(col - c) !== 1
                        || !level.obstacles?.some(obstacle => obstacle.cell === id && ['fence', 'rock'].includes(obstacle.kind || ''));
                })) throw new Error('Invalid forest enclosure.');
        }
        if (d.animals.some(animal => animal.vines !== undefined && ![1, 2].includes(animal.vines)))
            throw new Error('Invalid forest vine layers.');
        validateForestDevices(level, d, inside);
        // Every animal must be reachable once all authored gates have opened and fences are removed.
        const mock = { cells: Array.from(inside, id => { const [row, col] = id.slice(1).split('c').map(Number); return { id, row, col, active: !level.inactiveCells.includes(id) || level.bridgeCells.includes(id) || !!d.devices?.log?.bridge.includes(id) }; }) } as BoardState;
        const opened = createForest(d);
        if (opened.vines) for (const id of Object.keys(opened.vines)) opened.vines[id] = 0;
        if (opened.devices) { if (opened.devices.mushroom) opened.deviceProgress!.charge = opened.devices.mushroom.required; delete opened.devices.gates; }
        if (reachableAnimals(mock, opened).length !== d.animals.length) throw new Error('Forest rescue has an unreachable animal.');
    },
    create: createForest,
    validateState(value, d): value is ForestRescueState {
        const s = value as ForestRescueState;
        return !!s && s.kind === d.kind && s.camp === d.camp && JSON.stringify(s.trails) === JSON.stringify(d.trails)
            && validForestProgress(s, d) && validForestVines(s, d) && s.clearTrails === d.clearTrails && JSON.stringify(s.guide) === JSON.stringify(d.guide)
            && JSON.stringify(s.animals) === JSON.stringify(d.animals) && Array.isArray(s.rescued)
            && new Set(s.rescued).size === s.rescued.length && s.rescued.every(id => d.animals.some(a => a.id === id));
    },
    validateBoard(board) {
        if (board.mechanic?.kind !== 'forest-rescue') return false;
        const s = board.mechanic, p = s.deviceProgress;
        if (s.devices?.treasure && !s.devices.treasure.mode && s.deviceProgress!.treasureFound !== reachableTrailCells(board, s).includes(s.devices.treasure.cell)) return false;
        if (s.devices?.treasure?.mode === 'adjacent' && s.deviceProgress!.treasureHits! > board.turn) return false;
        if (s.devices?.mushroom && s.deviceProgress!.charge > Math.min(board.turn, s.devices.mushroom.required)) return false;
        if (!s.devices?.gates) return JSON.stringify(s.rescued) === JSON.stringify(reachableAnimals(board, s));
        return reachableAnimals(board, s).every(id => s.rescued.includes(id)) && s.rescued.every(id => {
            const proof = { ...s, deviceProgress: { ...p!, gate: p!.rescuedGates[id] } };
            return reachableAnimals(board, proof).includes(id);
        });
    },
    placements: forestPlacements,
    openedCells: s => s.deviceProgress?.logFallen ? [...s.devices!.log!.bridge, ...(s.devices!.log!.vacatedCells || [])] : [],
    advance: (board, cleared, context) => [...advanceForestDevices(board, cleared, context.spendMove), ...advanceForestVines(board, cleared)],
    afterRefill(board) {
        if (board.mechanic?.kind !== 'forest-rescue') throw new Error('Invalid forest state.');
        const state = board.mechanic, reached = reachableAnimals(board, state);
        const changes = reached.filter(id => !state.rescued.includes(id)).map(id => ({ id, from: 0, to: 1, required: 1, completed: true }));
        if (state.devices?.gates) {
            for (const id of reached) if (!state.rescued.includes(id)) { state.rescued.push(id); state.deviceProgress!.rescuedGates[id] = state.deviceProgress!.gate; }
        } else state.rescued = reached;
        if (state.devices?.treasure && !state.devices.treasure.mode && !state.deviceProgress!.treasureFound && reachableTrailCells(board, state).includes(state.devices.treasure.cell)) {
            state.deviceProgress!.treasureFound = true;
            changes.push({ id: state.devices.treasure.id, from: 0, to: 1, required: 1, completed: true });
        }
        return changes;
    },
    canFinish: s => s.devices?.treasure?.mode === 'adjacent' && s.rescued.length === s.animals.length,
    finish: s => { s.deviceProgress!.finished = true; },
    complete: (s, board) => s.rescued.length === s.animals.length && (s.devices?.treasure?.mode !== 'adjacent' || s.deviceProgress!.treasureFound || s.deviceProgress!.finished || board?.steps === 0),
};
