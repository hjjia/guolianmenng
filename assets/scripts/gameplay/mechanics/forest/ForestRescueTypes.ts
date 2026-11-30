import type { CellId, PieceKind } from '../../model/BoardState';
export type ForestFeature = 'mushroom' | 'gates' | 'log' | 'treasure';
export interface ForestDevices {
    mushroom?: { id: string; cell: CellId; landing: CellId; required: number };
    gates?: { button: CellId; doors: [CellId, CellId]; initial?: 0 | 1 };
    log?: { id: string; cell: CellId; supports: CellId[]; bridge: CellId[]; span?: 3; vacatedCells?: CellId[] };
    treasure?: { id: string; cell: CellId; mode?: 'adjacent'; required?: 2 };
}
export interface ForestDeviceProgress {
    charge: number; gate: 0 | 1; toggles: number; supports: CellId[]; logFallen: boolean; treasureFound: boolean;
    rescuedGates: Record<string, 0 | 1>;
    treasureHits?: number; finished?: boolean;
}

export interface ForestRescueDefinition {
    kind: 'forest-rescue';
    camp: CellId;
    clearTrails?: true;
    guide?: CellId[];
    devices?: ForestDevices;
    /** Only marked trail tiles count as rescue routes. Connectivity uses four directions. */
    trails: CellId[];
    animals: Array<{ id: string; cell: CellId; appearance: PieceKind;
        /** Surrounding barriers identify an enclosed friend; only a route home must be opened. */
        enclosure?: CellId[];
        /** Independent vine layers, removed by clearing a four-neighbor cell. */
        vines?: 1 | 2 }>;
}
export interface ForestRescueState extends ForestRescueDefinition {
    rescued: string[]; deviceProgress?: ForestDeviceProgress;
    /** Remaining layers keyed by friend ID; absent in historical route-only boards. */
    vines?: Record<string, number>;
}
