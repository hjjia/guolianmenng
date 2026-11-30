import type { BoardState, CellState } from '../../model/BoardState';
import type { ForestRescueState } from './ForestRescueTypes';
import { forestNeighbors, closedForestGate } from './ForestDevices';
import { forestVinesRemaining } from './ForestRescueVines';

/** Shared by actual connectivity and the directional route preview. */
export function forestTrailOpen(state: ForestRescueState, cell: CellState | undefined): boolean {
    return !!cell?.active && !cell.obstacle && cell.cover?.kind !== 'bramble' && !closedForestGate(state, cell.id);
}

/** Rescue is a graph query on marked trails, independent of ordinary piece colors. */
export function reachableTrailCells(board: BoardState, state: ForestRescueState): string[] {
    const allowed = new Set(state.trails), reached = new Set<string>(), queue = [state.camp];
    const cells = new Map(board.cells.map(cell => [cell.id, cell]));
    for (let index = 0; index < queue.length; index++) {
        const id = queue[index], cell = cells.get(id);
        if (reached.has(id) || !allowed.has(id) || !forestTrailOpen(state, cell)) continue;
        reached.add(id);
        queue.push(...forestNeighbors(state, cell!));
    }
    return Array.from(reached);
}
export function reachableAnimals(board: BoardState, state: ForestRescueState): string[] {
    const reached = new Set(reachableTrailCells(board, state));
    return state.animals.filter(animal => reached.has(animal.cell) && forestVinesRemaining(state, animal.id) === 0).map(animal => animal.id);
}
/** Exit topology is independent of the friend's vine durability. */
export function forestRescueExitOpen(board: BoardState, animalId: string): boolean {
    if (board.mechanic?.kind !== 'forest-rescue') return false;
    const state = board.mechanic, animal = state.animals.find(item => item.id === animalId);
    const cell = board.cells.find(cell => cell.id === animal?.cell);
    return !!cell && forestNeighbors(state, cell).some(id => state.trails.includes(id)
        && forestTrailOpen(state, board.cells.find(next => next.id === id)));
}
/** The completion animation follows a real open path from the companion to camp. */
export function rescuePath(board: BoardState, animalId: string): string[] | null {
    if (board.mechanic?.kind !== 'forest-rescue') return null;
    const state = board.mechanic, animal = state.animals.find(a => a.id === animalId);
    if (!animal || forestVinesRemaining(state, animalId) > 0) return null;
    const open = new Set(reachableTrailCells(board, state));
    if (!open.has(animal.cell)) return null;
    const byId = new Map(board.cells.map(c => [c.id, c])), parents = new Map<string, string | null>([[animal.cell, null]]), queue = [animal.cell];
    for (let i = 0; i < queue.length; i++) {
        const id = queue[i];
        if (id === state.camp) {
            const path = [id]; while (parents.get(path[path.length - 1])) path.push(parents.get(path[path.length - 1])!);
            return path.reverse();
        }
        const c = byId.get(id)!;
        for (const next of forestNeighbors(state, c)) {
            if (open.has(next) && !parents.has(next)) { parents.set(next, id); queue.push(next); }
        }
    }
    return null;
}
