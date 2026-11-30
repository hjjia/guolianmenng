import type { CellId, PieceKind } from '../../model/BoardState';

export interface FruitPlantDefinition {
    id: string;
    cell: CellId;
    nutrient: PieceKind;
    required: number;
    opens: CellId[];
}
export interface FruitPlantState extends FruitPlantDefinition {
    progress: number;
    mature: boolean;
}
export interface FruitGrowthDefinition { kind: 'fruit-growth'; feeding?: 'per-move'; plants: FruitPlantDefinition[]; }
export interface FruitGrowthState { kind: 'fruit-growth'; feeding?: 'per-move'; plants: FruitPlantState[]; }
