import type { BoardState, CellId } from '../../model/BoardState';
import { pearlRoute } from './OceanRoutes';
import { neighbors } from '../../systems/BoardTopology';
import { waterwayDirection } from '../WaterwayDirection';

/** Waterway artwork follows the exact simulation route, including corners. */
export function oceanRouteCells(board: BoardState): CellId[] {
    if (board.mechanic?.kind !== 'ocean-delivery') return [];
    const cells = new Set<CellId>();
    for (const pearl of board.mechanic.pearls) {
        for (const id of pearlRoute(board.mechanic, pearl.id)) cells.add(id);
    }
    return Array.from(cells);
}

/** The base texture flows downward. Corners use a quarter-circle UV warp. */
export function oceanTileFlow(board: BoardState, id: CellId): { angle: number; mirrorX: boolean; curve: boolean } {
    const straight = { angle: 0, mirrorX: false, curve: false };
    if (board.mechanic?.kind !== 'ocean-delivery' || !board.mechanic.routes) return straight;
    const route = board.mechanic.routes.find(r => r.cells.includes(id));
    if (!route) return straight;
    const i = route.cells.indexOf(id), previous = route.cells[i - 1], next = route.cells[i + 1];
    if (!previous && !next) return { angle: 270, mirrorX: false, curve: false };
    if (!previous) return waterwayDirection(id, next, next);
    return waterwayDirection(previous, id, next || id);
}

/** The frozen opening lesson provides three matching pieces below the pearl. */
export function oceanOpeningGuide(board: BoardState): CellId[] | null {
    if (board.mechanic?.kind !== 'ocean-delivery' || board.turn !== 0) return null;
    const coral = board.mechanic.corals?.[0];
    if (coral) {
        const anchor = board.cells.find(c => c.id === coral.cell)!;
        for (const first of board.cells.filter(c => c.piece?.kind === coral.nutrient && Math.abs(c.row-anchor.row)+Math.abs(c.col-anchor.col) === 1))
            for (const second of neighbors(board, first.id).filter(c => c.piece?.kind === coral.nutrient))
                for (const third of neighbors(board, second.id).filter(c => c.id !== first.id && c.piece?.kind === coral.nutrient))
                    return [first.id, second.id, third.id];
        return null;
    }
    const path = ['r1c2', 'r1c3', 'r1c4'], cells = path.map(id => board.cells.find(c => c.id === id));
    return cells.every(c => c?.active && c.piece && !c.obstacle && !c.cargo)
        && cells.every(c => c!.piece!.kind === cells[0]!.piece!.kind)
        && board.cells.some(c => c.cargo && c.col === 3 && c.row > 1) ? path : null;
}
