import { cellId } from '../../model/BoardState';
import type { CellId } from '../../model/BoardState';
import type { BrookIrrigationDefinition } from './BrookIrrigationTypes';
import { waterwayDirection } from '../WaterwayDirection';
import type { WaterwayDirection } from '../WaterwayDirection';

export type BrookWaterShape = 'straight' | 'curve' | 'fork' | 'tee' | 'cross';
export type BrookTileDirection = Omit<WaterwayDirection, 'curve'> & { shape: BrookWaterShape };

export function brookNeighbors(id: CellId): CellId[] {
    const [row, col] = id.slice(1).split('c').map(Number);
    return [cellId(row - 1, col), cellId(row + 1, col), cellId(row, col - 1), cellId(row, col + 1)];
}

export function brookWaterRoutes(source: CellId, opened: readonly CellId[]): Map<CellId, { from: CellId | null; distance: number }> {
    const allowed = new Set(opened);
    const routes = new Map<CellId, { from: CellId | null; distance: number }>([[source, { from: null, distance: 0 }]]);
    for (const [id, step] of routes) for (const near of brookNeighbors(id)) {
        if (allowed.has(near) && !routes.has(near)) routes.set(near, { from: id, distance: step.distance + 1 });
    }
    return routes;
}

export function brookWater(source: CellId, opened: readonly CellId[]): Set<CellId> {
    return new Set(brookWaterRoutes(source, opened).keys());
}

export function wateredTrees(definition: BrookIrrigationDefinition, wet: Pick<ReadonlySet<CellId>, 'has'>): CellId[] {
    return definition.trees.filter(tree => brookNeighbors(tree).some(id => wet.has(id)));
}

/** Use the first wet inlet in breadth-first order when a tree touches multiple channels. */
export function brookTreeInlets(definition: BrookIrrigationDefinition, routes: ReadonlyMap<CellId, unknown>): Map<CellId, CellId> {
    const inlets = new Map<CellId, CellId>();
    const treeEdges = definition.trees.map(id => ({ id, neighbors: brookNeighbors(id) }));
    for (const id of routes.keys()) for (const tree of treeEdges) {
        if (!inlets.has(tree.id) && tree.neighbors.includes(id)) inlets.set(tree.id, id);
    }
    return inlets;
}

export function brookTileDirections(
    routes: ReturnType<typeof brookWaterRoutes>, inlets: ReadonlyMap<CellId, CellId>,
): Map<CellId, BrookTileDirection> {
    const exits = new Map<CellId, CellId[]>();
    const add = (from: CellId, to: CellId): void => {
        const neighbors = exits.get(from) || [];
        neighbors.push(to);
        exits.set(from, neighbors);
    };
    for (const [tree, inlet] of inlets) add(inlet, tree);
    for (const [id, { from }] of routes) if (from) add(from, id);
    const directions = new Map<CellId, BrookTileDirection>();
    for (const [id, { from }] of routes) {
        if (!from) continue;
        const outlets = (exits.get(id) || [id]).map(to => waterwayDirection(from, id, to));
        const straight = outlets.some(outlet => !outlet.curve);
        const left = outlets.some(outlet => outlet.curve && outlet.mirrorX);
        const right = outlets.some(outlet => outlet.curve && !outlet.mirrorX);
        const shape = left && right ? straight ? 'cross' : 'tee'
            : straight ? left || right ? 'fork' : 'straight' : 'curve';
        directions.set(id, { angle: outlets[0].angle, mirrorX: left && !right, shape });
    }
    return directions;
}
