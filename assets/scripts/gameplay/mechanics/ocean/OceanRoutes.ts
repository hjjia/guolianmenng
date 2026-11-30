import type { BoardState, CellId, CellState, LevelDefinition } from '../../model/BoardState';
import type { OceanDeliveryDefinition, OceanDeliveryState } from './OceanDeliveryTypes';

export function pearlRoute(d: OceanDeliveryDefinition, pearl: string): CellId[] {
    if (d.routes) return d.routes.find(r => r.pearl === pearl)?.cells || [];
    const start = d.pearls.find(p => p.id === pearl)?.cell;
    if (!start) return [];
    const [row, col] = start.slice(1).split('c').map(Number);
    return Array.from({ length: row + 1 }, (_, i) => `r${row - i}c${col}`);
}

/** Returns the real motion, including corners and bubble jumps, for animation. */
export function pearlMotion(d: OceanDeliveryDefinition, pearl: string, from: CellId, to: CellId): CellId[] {
    const path = pearlRoute(d, pearl), a = path.indexOf(from), b = path.indexOf(to);
    return a >= 0 && b >= a ? path.slice(a, b + 1) : [];
}

/** The hint and the moving pearl use exactly the same blockage and bubble-charge conditions. */
export function oceanRouteStepOpen(state: OceanDeliveryState, from: CellId, next: CellState): boolean {
    const lift=state.bubbles?.find(b=>b.cell===from&&b.landing===next.id);
    return next.active&&!next.obstacle&&!next.cover&&!next.fixture&&!next.cargo&&!next.piece
        &&(!lift||(state.charges?.[lift.id]||0)>=lift.required);
}

export function validateOceanRoutes(level: LevelDefinition, d: OceanDeliveryDefinition): void {
    if (!d.routes) {
        if (d.bubbles !== undefined) throw new Error('Bubble lifts require routed currents.');
        return;
    }
    const gates = new Set([...d.tides.flatMap(t => t.cells), ...(d.corals || []).flatMap(c => c.opens)]), occupied = new Set<string>();
    const lifts = d.bubbles || [];
    if (!Array.isArray(d.routes) || d.routes.length !== d.pearls.length
        || new Set(d.routes.map(r => r.pearl)).size !== d.routes.length || !Array.isArray(lifts)
        || lifts.length > 2 || new Set(lifts.map(b => b.id)).size !== lifts.length
        || new Set(lifts.map(b => b.cell)).size !== lifts.length
        || lifts.some(b => !/^[a-z][a-z0-9.-]{0,63}$/.test(b.id) || d.pearls.some(p => p.id === b.id)
            || d.tides.some(t => t.id === b.id) || ![2, 3].includes(b.required))) throw new Error('Invalid ocean routes or lifts.');
    for (const r of d.routes) {
        const pearl = d.pearls.find(p => p.id === r.pearl);
        if (!pearl || !Array.isArray(r.cells) || r.cells.length < 2 || r.cells[0] !== pearl.cell
            || !d.exits.includes(r.cells[r.cells.length - 1])) throw new Error('Route must join its pearl to an exit.');
        for (let i = 0; i < r.cells.length; i++) {
            const id = r.cells[i], match = /^r([0-9]+)c([0-9]+)$/.exec(id);
            if (!match || Number(match[1]) >= level.rows || Number(match[2]) >= level.cols || occupied.has(id)
                || level.inactiveCells.includes(id) && !gates.has(id)
                || i < r.cells.length - 1 && d.exits.includes(id)) throw new Error('Blocked, repeated or crossing ocean route.');
            occupied.add(id);
            if (!i) continue;
            const [row, col] = id.slice(1).split('c').map(Number), [prevRow, prevCol] = r.cells[i - 1].slice(1).split('c').map(Number);
            const lift = lifts.find(b => b.cell === r.cells[i - 1] && b.landing === id);
            if (lift) {
                if (row !== prevRow + 2 || col !== prevCol || !level.inactiveCells.includes(`r${prevRow + 1}c${col}`))
                    throw new Error('A bubble lift rises across one water gap.');
            } else if (!(row === prevRow - 1 && col === prevCol || row === prevRow && Math.abs(col - prevCol) === 1))
                throw new Error('Currents only move down or sideways; rising needs a lift.');
        }
    }
    if (lifts.some(b => !d.routes!.some(r => r.cells.some((id, i) => id === b.cell && r.cells[i + 1] === b.landing))))
        throw new Error('Lift is not part of a pearl route.');
}

export function advanceRoutedPearls(board: BoardState): void {
    if (board.mechanic?.kind !== 'ocean-delivery' || !board.mechanic.routes) return;
    const s = board.mechanic;
    for (const route of s.routes!) {
        let current = board.cells.find(c => c.cargo === route.pearl);
        if (!current) continue;
        const start = route.cells.indexOf(current.id);
        for (let i = start + 1; i < route.cells.length; i++) {
            const next = board.cells.find(c => c.id === route.cells[i])!;
            if (!oceanRouteStepOpen(s,current.id,next)) break;
            delete current.cargo; next.cargo = route.pearl; current = next;
        }
    }
}
