import { LevelDefinition, cellId } from '../model/BoardState';

/** A vertical slice: two islands, an inactive middle column, and a three-cell growing bridge. */
export const PROTOTYPE_LEVEL: LevelDefinition = {
    id: 'prototype.growing_bridge',
    rows: 6,
    cols: 6,
    steps: 18,
    kinds: ['red', 'yellow', 'orange', 'pink', 'purple', 'green'],
    inactiveCells: Array.from({ length: 6 }, (_, row) => cellId(row, 3)),
    bridgeCells: [cellId(1, 3), cellId(2, 3), cellId(3, 3)],
    bridgeThreshold: 6,
    objectives: [{ kind: 'red', count: 10 }, { kind: 'pink', count: 10 }],
};
