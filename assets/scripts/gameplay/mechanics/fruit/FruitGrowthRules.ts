import type { BoardState, LevelDefinition } from '../../model/BoardState';
import type { GardenMechanicRules } from '../MechanicTypes';
import type { FruitGrowthDefinition, FruitGrowthState } from './FruitGrowthTypes';

/** Fruit-only decisions live here; no Cocos, storage, rewards or theme switching. */
export const fruitGrowthRules: GardenMechanicRules<FruitGrowthDefinition, FruitGrowthState> = {
    validateDefinition(level: LevelDefinition): void {
        const definition = level.mechanic as FruitGrowthDefinition;
        if (definition.feeding !== undefined && definition.feeding !== 'per-move'
            || !Array.isArray(definition.plants) || definition.plants.length < 1 || definition.plants.length > 2)
            throw new Error('Fruit growth requires one or two plants.');
        const cells = new Set(Array.from({ length: level.rows }, (_, row) =>
            Array.from({ length: level.cols }, (_, col) => `r${row}c${col}`)).reduce((all, row) => all.concat(row), [] as string[]));
        const ids = new Set<string>(), anchors = new Set<string>(), opened = new Set<string>();
        for (const plant of definition.plants) {
            if (!plant || typeof plant.id !== 'string' || !/^[a-z][a-z0-9.-]{0,63}$/.test(plant.id)
                || ids.has(plant.id) || !cells.has(plant.cell) || anchors.has(plant.cell)
                || level.covers?.some(item => item.cell === plant.cell)
                || level.inactiveCells.includes(plant.cell) || level.obstacles?.some(item => item.cell === plant.cell)
                || !level.kinds.includes(plant.nutrient) || !Number.isInteger(plant.required) || plant.required < 1 || plant.required > 99
                || !Array.isArray(plant.opens) || plant.opens.length < 1
                || plant.opens.some(id => !level.inactiveCells.includes(id) || level.bridgeCells.includes(id) || opened.has(id))
                || new Set(plant.opens).size !== plant.opens.length) throw new Error('Invalid fruit plant or growth region.');
            ids.add(plant.id); anchors.add(plant.cell); plant.opens.forEach(id => opened.add(id));
        }
    },
    create(definition: FruitGrowthDefinition): FruitGrowthState {
        return { kind: 'fruit-growth', ...(definition.feeding ? { feeding: definition.feeding } : {}),
            plants: definition.plants.map(plant => ({ ...plant, opens: [...plant.opens], progress: 0, mature: false })) };
    },
    validateState(value: unknown, definition: FruitGrowthDefinition): value is FruitGrowthState {
        const state = value as FruitGrowthState;
        return !!state && state.kind === 'fruit-growth' && state.feeding === definition.feeding && Array.isArray(state.plants)
            && state.plants.length === definition.plants.length && state.plants.every((plant, index) => {
                const original = definition.plants[index];
                return !!plant && plant.id === original.id && plant.cell === original.cell && plant.nutrient === original.nutrient
                    && plant.required === original.required && JSON.stringify(plant.opens) === JSON.stringify(original.opens)
                    && Number.isInteger(plant.progress) && plant.progress >= 0 && plant.progress <= plant.required
                    && plant.mature === (plant.progress === plant.required);
            });
    },
    placements: definition => definition.plants.map(plant => ({ id: plant.id, cell: plant.cell })),
    openedCells: state => state.plants.filter(plant => plant.mature).reduce((all, plant) => all.concat(plant.opens), [] as string[]),
    advance(board: BoardState, cleared, context) {
        const progress = [] as ReturnType<GardenMechanicRules['advance']>;
        if (board.mechanic?.kind !== 'fruit-growth') throw new Error('Fruit growth received a different garden state.');
        if (board.mechanic.feeding === 'per-move' && !context.spendMove) return progress;
        for (const plant of board.mechanic.plants) {
            if (plant.mature) continue;
            const anchor = board.cells.find(cell => cell.id === plant.cell)!;
            // Actual cleared pieces are already deduplicated by the shared special-effect resolver.
            const nutrients = cleared.filter(cell => cell.piece?.kind === plant.nutrient
                && Math.abs(cell.row - anchor.row) + Math.abs(cell.col - anchor.col) === 1).length;
            if (!nutrients) continue;
            const from = plant.progress;
            plant.progress = Math.min(plant.required, from + (board.mechanic.feeding === 'per-move' ? 1 : nutrients)); plant.mature = plant.progress === plant.required;
            progress.push({ id: plant.id, from, to: plant.progress, required: plant.required, completed: plant.mature });
        }
        return progress;
    },
    complete: state => state.plants.every(plant => plant.mature),
};
