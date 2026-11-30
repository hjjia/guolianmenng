import type { CellId } from '../../model/BoardState';

export interface BrookIrrigationDefinition {
    kind: 'brook-irrigation';
    source: CellId;
    channels: CellId[];
    trees: CellId[];
    rocks?: CellId[];
}

export interface BrookIrrigationState extends BrookIrrigationDefinition {
    opened: CellId[];
}
