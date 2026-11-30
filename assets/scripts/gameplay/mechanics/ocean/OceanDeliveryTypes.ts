import type { CellId, PieceKind } from '../../model/BoardState';

export interface OceanCoralDefinition {
    id: string; cell: CellId; nutrient: PieceKind;
    /** Each valid feeding action revives the next waterway segment. */
    opens: CellId[];
}

export interface OceanDeliveryDefinition {
    kind: 'ocean-delivery';
    pearls: Array<{ id: string; cell: CellId }>;
    exits: CellId[];
    tides: Array<{ id: string; turn: number; cells: CellId[] }>;
    /** Absent in frozen V1–V4 recipes, which retain straight vertical gravity. */
    routes?: Array<{ pearl: string; cells: CellId[] }>;
    bubbles?: Array<{ id: string; cell: CellId; landing: CellId; required: 2 | 3 }>;
    corals?: OceanCoralDefinition[];
}
export interface OceanDeliveryState extends OceanDeliveryDefinition {
    elapsed: number; delivered: string[]; charges?: Record<string, number>;
    coralProgress?: Record<string, number>;
}
