import type { BoardState, CellState, LevelDefinition } from '../../model/BoardState';
import type { MechanicProgress } from '../MechanicTypes';
import type { OceanDeliveryDefinition } from './OceanDeliveryTypes';

export function validateOceanCorals(level: LevelDefinition, d: OceanDeliveryDefinition): void {
    if (d.corals === undefined) return;
    if (!d.routes || !Array.isArray(d.corals) || !d.corals.length || d.corals.length > 2) throw new Error('Corals require routed currents.');
    const inside = new Set(Array.from({ length: level.rows * level.cols }, (_, n) => `r${Math.floor(n / level.cols)}c${n % level.cols}`));
    const ids = new Set([...d.pearls.map(p => p.id), ...d.tides.map(t => t.id), ...(d.bubbles || []).map(b => b.id)]);
    const anchors = new Set<string>(), segments = new Set<string>();
    for (const c of d.corals) {
        if (!c || !/^[a-z][a-z0-9.-]{0,63}$/.test(c.id) || ids.has(c.id) || !inside.has(c.cell) || anchors.has(c.cell)
            || level.inactiveCells.includes(c.cell) || level.obstacles?.some(o => o.cell === c.cell) || level.covers?.some(o => o.cell === c.cell)
            || d.routes.some(r => r.cells.includes(c.cell)) || !level.kinds.includes(c.nutrient)
            || !Array.isArray(c.opens) || c.opens.length < 2 || c.opens.length > 3
            || c.opens.some(id => !inside.has(id) || !level.inactiveCells.includes(id) || level.bridgeCells.includes(id) || segments.has(id)
                || d.tides.some(t => t.cells.includes(id)) || d.exits.includes(id)) || new Set(c.opens).size !== c.opens.length
            || !d.routes.some(r => { const first = r.cells.indexOf(c.opens[0]); return first >= 0 && c.opens.every((id, i) => r.cells[first + i] === id); }))
            throw new Error('Invalid coral or ordered waterway segments.');
        ids.add(c.id); anchors.add(c.cell); c.opens.forEach(id => segments.add(id));
    }
    for (const c of d.corals) {
        const [row, col] = c.cell.slice(1).split('c').map(Number);
        const candidates = [[row-1,col],[row+1,col],[row,col-1],[row,col+1]].map(([r,k]) => `r${r}c${k}`);
        if (!candidates.some(id => inside.has(id) && !level.inactiveCells.includes(id) && !anchors.has(id)
            && !level.obstacles?.some(o => o.cell === id) && !d.pearls.some(p => p.cell === id))) throw new Error('Coral has no feeding neighbor.');
    }
}

/** Feed once per accepted link, even if several matching neighbors or chained effects touch it. */
export function feedOceanCorals(board: BoardState, cleared: readonly CellState[]): MechanicProgress[] {
    if (board.mechanic?.kind !== 'ocean-delivery') return [];
    const s = board.mechanic, changes: MechanicProgress[] = [];
    for (const coral of s.corals || []) {
        const from = s.coralProgress![coral.id]; if (from >= coral.opens.length) continue;
        const anchor = board.cells.find(c => c.id === coral.cell)!;
        if (!cleared.some(c => c.piece?.kind === coral.nutrient && Math.abs(c.row-anchor.row)+Math.abs(c.col-anchor.col) === 1)) continue;
        const to = from + 1; s.coralProgress![coral.id] = to;
        changes.push({ id: coral.id, from, to, required: coral.opens.length, completed: to === coral.opens.length });
    }
    return changes;
}
