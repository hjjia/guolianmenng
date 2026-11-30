import type { BoardState, CellId, CellState, LevelDefinition } from '../model/BoardState';
import type { ForestRescueDefinition, ForestRescueState } from './forest/ForestRescueTypes';
import type { OceanDeliveryDefinition, OceanDeliveryState } from './ocean/OceanDeliveryTypes';
import type { FruitGrowthDefinition, FruitGrowthState } from './fruit/FruitGrowthTypes';
import type { BrookIrrigationDefinition, BrookIrrigationState } from './fruit/BrookIrrigationTypes';

/** Extend these unions and the registry when another garden introduces its own rules. */
export type GardenMechanicDefinition = FruitGrowthDefinition | ForestRescueDefinition | OceanDeliveryDefinition | BrookIrrigationDefinition;
export type GardenMechanicState = FruitGrowthState | ForestRescueState | OceanDeliveryState | BrookIrrigationState;
export interface MechanicProgress { id: string; from: number; to: number; required: number; completed: boolean; }

/** Pure garden rules. The session owns turns, randomness, refill, persistence and settlement. */
export interface GardenMechanicRules<Definition extends GardenMechanicDefinition = GardenMechanicDefinition,
    State extends GardenMechanicState = GardenMechanicState> {
    hint?(board: BoardState): CellId[] | null;
    validateDefinition(level: LevelDefinition): void;
    create(definition: Definition): State;
    validateState(value: unknown, definition: Definition): value is State;
    /** A state may release a fixture; definitions describe the initial placements. */
    placements(definition: Definition): Array<{ id: string; cell: CellId }>;
    cargoPlacements?(definition: Definition): Array<{ id: string; cell: CellId }>;
    validateBoard?(board: BoardState): boolean;
    openedCells(state: State): CellId[];
    advance(board: BoardState, cleared: readonly CellState[], context: { spendMove: boolean }): MechanicProgress[];
    /** Route cargo through newly cleared terrain before ordinary pieces refill it. */
    beforeRefill?(board: BoardState): void;
    /** Observe settled topology for goals such as connectivity or delivery. Terrain opens during advance. */
    afterRefill?(board: BoardState): MechanicProgress[];
    canFinish?(state: State): boolean;
    finish?(state: State): void;
    complete(state: State, board?: BoardState): boolean;
}
