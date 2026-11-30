import type { BoardState, CellId } from '../../model/BoardState';
import { neighbors } from '../../systems/BoardTopology';
import { pearlRoute } from './OceanRoutes';

/** Bounded search focuses on the next real route cell rather than the pearl's old column. */
export function oceanDeliveryHint(board: BoardState): CellId[] | null {
    if (board.mechanic?.kind !== 'ocean-delivery' || !board.mechanic.routes) return null;
    const s = board.mechanic, weights = new Map<CellId, number>();
    for (const cargo of board.cells.filter(c => c.cargo)) {
        const route = pearlRoute(s, cargo.cargo!), index = route.indexOf(cargo.id);
        for (const [offset, id] of route.slice(index + 1).entries()) weights.set(id, Math.max(weights.get(id) || 0, 55 / (offset + 1)));
    }
    const hungry = (s.corals || []).filter(c => s.coralProgress![c.id] < c.opens.length);
    for (const coral of hungry) {
        const anchor = board.cells.find(c => c.id === coral.cell)!;
        for (const c of board.cells) if (c.piece?.kind === coral.nutrient && Math.abs(c.row-anchor.row)+Math.abs(c.col-anchor.col) === 1)
            weights.set(c.id, (weights.get(c.id) || 0) + 85);
    }
    let best: CellId[] | null = null, bestScore = -Infinity, budget = 6000;
    const score = (path: CellId[]): number => {
        const hit = new Set<CellId>();
        let value = path.length;
        for (const id of path) {
            const c = board.cells.find(c => c.id === id)!;
            value += weights.get(id) || 0;
            if (c.cover) value += 12;
            for (const o of board.cells.filter(o => o.obstacle && Math.abs(o.row - c.row) + Math.abs(o.col - c.col) === 1)) hit.add(o.id);
        }
        for (const id of hit) value += (weights.get(id) || 0) + (board.crateObjective?.remaining ? 12 : 3);
        if (path.length >= 4 && s.bubbles?.some(b => (s.charges?.[b.id] || 0) < b.required)) value += 65;
        if (hungry.some(c => c.nutrient === board.cells.find(cell => cell.id === path[0])?.piece?.kind)) value += path.length * 2;
        return value;
    };
    const walk = (path: CellId[], kind: string): void => {
        if (--budget < 0) return;
        if (path.length >= 3) { const value = score(path); if (value > bestScore) { best = [...path]; bestScore = value; } }
        if (path.length >= 10) return;
        const next = neighbors(board, path[path.length - 1]).filter(c => c.piece?.kind === kind && !path.includes(c.id))
            .sort((a, b) => (weights.get(b.id) || 0) - (weights.get(a.id) || 0));
        for (const cell of next) walk([...path, cell.id], kind);
    };
    const starts = board.cells.filter(c => c.active && c.piece).sort((a, b) => (weights.get(b.id) || 0) - (weights.get(a.id) || 0));
    for (const c of starts) { if (budget < 0) break; walk([c.id], c.piece!.kind); }
    return best;
}
