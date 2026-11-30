import type { BoardState, CellState } from '../../model/BoardState';
import type { MechanicProgress } from '../MechanicTypes';
import type { ForestRescueDefinition, ForestRescueState } from './ForestRescueTypes';

export function forestVinesRemaining(state: ForestRescueState, animalId: string): number {
    return state.vines?.[animalId] || 0;
}

export function validForestVines(state: ForestRescueState, definition: ForestRescueDefinition): boolean {
    const animals = definition.animals.filter(animal => animal.vines !== undefined);
    if (!animals.length) return state.vines === undefined;
    const vines = state.vines;
    return !!vines && !Array.isArray(vines) && Object.keys(vines).length === animals.length
        && animals.every(animal => Number.isInteger(vines[animal.id]) && vines[animal.id] >= 0 && vines[animal.id] <= animal.vines!);
}

/** Only an actual adjacent clear hits vines. Opening a fence or a bridge does not count. */
export function advanceForestVines(board: BoardState, cleared: readonly CellState[]): MechanicProgress[] {
    if (board.mechanic?.kind !== 'forest-rescue' || !board.mechanic.vines) return [];
    const state = board.mechanic, changes: MechanicProgress[] = [];
    for (const animal of state.animals) {
        const before = forestVinesRemaining(state, animal.id);
        if (!before) continue;
        const at = board.cells.find(cell => cell.id === animal.cell)!;
        if (!cleared.some(cell => Math.abs(cell.row - at.row) + Math.abs(cell.col - at.col) === 1)) continue;
        state.vines![animal.id] = before - 1;
        changes.push({ id: 'vines.' + animal.id, from: animal.vines! - before, to: animal.vines! - before + 1,
            required: animal.vines!, completed: before === 1 });
    }
    return changes;
}
