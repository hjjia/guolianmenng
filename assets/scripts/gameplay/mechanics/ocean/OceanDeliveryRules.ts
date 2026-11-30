import type { GardenMechanicRules } from '../MechanicTypes';
import type { OceanDeliveryDefinition, OceanDeliveryState } from './OceanDeliveryTypes';
import { advanceRoutedPearls, pearlRoute, validateOceanRoutes } from './OceanRoutes';
import { oceanDeliveryHint } from './OceanDeliveryHints';
import { feedOceanCorals, validateOceanCorals } from './OceanCoralRules';

/** Pearls are gravity cargo. They have no color and are never cleared by links, hammers or effects. */
export const oceanDeliveryRules: GardenMechanicRules<OceanDeliveryDefinition, OceanDeliveryState> = {
    hint: oceanDeliveryHint,
    validateDefinition(level) {
        const d = level.mechanic as OceanDeliveryDefinition;
        const inside = new Set(Array.from({ length: level.rows * level.cols }, (_, n) => `r${Math.floor(n / level.cols)}c${n % level.cols}`));
        const gates = new Set<string>();
        if (!Array.isArray(d.pearls) || d.pearls.length < 1 || d.pearls.length > 4
            || new Set(d.pearls.map(p => p.id)).size !== d.pearls.length || new Set(d.pearls.map(p => p.cell)).size !== d.pearls.length
            || !Array.isArray(d.exits) || !d.exits.length || new Set(d.exits).size !== d.exits.length
            || d.exits.some(id => !inside.has(id) || !id.startsWith('r0c') || level.inactiveCells.includes(id) || level.obstacles?.some(o => o.cell === id))
            || !Array.isArray(d.tides) || d.tides.length > 3 || new Set(d.tides.map(t => t.id)).size !== d.tides.length
            || d.tides.some(t => d.pearls.some(p => p.id === t.id) || !/^[a-z][a-z0-9.-]{0,63}$/.test(t.id) || !Number.isInteger(t.turn) || t.turn < 1 || t.turn > 12
                || !Array.isArray(t.cells) || !t.cells.length || t.cells.some(id => {
                    const duplicate = gates.has(id); gates.add(id);
                    return duplicate || !inside.has(id) || !level.inactiveCells.includes(id) || level.bridgeCells.includes(id);
                }))) throw new Error('Invalid ocean delivery or tide configuration.');
        if (d.pearls.some(p => !/^[a-z][a-z0-9.-]{0,63}$/.test(p.id) || !inside.has(p.cell) || d.exits.includes(p.cell)
            || level.inactiveCells.includes(p.cell) || level.obstacles?.some(o => o.cell === p.cell) || level.covers?.some(c => c.cell === p.cell)
            || !d.routes && (!d.exits.some(id => id.split('c')[1] === p.cell.split('c')[1])
                || Array.from({ length: Number(p.cell.slice(1).split('c')[0]) }, (_, row) => `r${row}c${p.cell.split('c')[1]}`)
                    .some(id => level.inactiveCells.includes(id) && !gates.has(id))))) throw new Error('Pearl has no downward route to an exit.');
        validateOceanCorals(level, d); validateOceanRoutes(level, d);
    },
    create: d => ({ kind: d.kind, pearls: d.pearls.map(p => ({ ...p })), exits: [...d.exits],
        tides: d.tides.map(t => ({ ...t, cells: [...t.cells] })), elapsed: 0, delivered: [],
        ...(d.routes ? { routes: d.routes.map(r => ({ pearl: r.pearl, cells: [...r.cells] })) } : {}),
        ...(d.bubbles ? { bubbles: d.bubbles.map(b => ({ ...b })), charges: Object.fromEntries(d.bubbles.map(b => [b.id, 0])) } : {}),
        ...(d.corals ? { corals: d.corals.map(c => ({ ...c, opens: [...c.opens] })), coralProgress: Object.fromEntries(d.corals.map(c => [c.id, 0])) } : {}) }),
    validateState(value, d): value is OceanDeliveryState {
        const s = value as OceanDeliveryState;
        return !!s && s.kind === d.kind && JSON.stringify(s.pearls) === JSON.stringify(d.pearls)
            && JSON.stringify(s.exits) === JSON.stringify(d.exits) && JSON.stringify(s.tides) === JSON.stringify(d.tides)
            && JSON.stringify(s.routes) === JSON.stringify(d.routes) && JSON.stringify(s.bubbles) === JSON.stringify(d.bubbles)
            && JSON.stringify(s.corals) === JSON.stringify(d.corals)
            && (d.corals ? !!s.coralProgress && Object.keys(s.coralProgress).length === d.corals.length
                && d.corals.every(c => Number.isInteger(s.coralProgress![c.id]) && s.coralProgress![c.id] >= 0 && s.coralProgress![c.id] <= c.opens.length)
                : s.coralProgress === undefined)
            && (d.bubbles ? !!s.charges && Object.keys(s.charges).length === d.bubbles.length
                && d.bubbles.every(b => Number.isInteger(s.charges![b.id]) && s.charges![b.id] >= 0 && s.charges![b.id] <= b.required) : s.charges === undefined)
            && Number.isSafeInteger(s.elapsed) && s.elapsed >= 0 && Array.isArray(s.delivered)
            && new Set(s.delivered).size === s.delivered.length && s.delivered.every(id => d.pearls.some(p => p.id === id));
    },
    validateBoard(board) {
        if (board.mechanic?.kind !== 'ocean-delivery') return false;
        const s = board.mechanic, cargo = board.cells.filter(c => c.cargo);
        return s.elapsed === board.turn && cargo.every(c => pearlRoute(s, c.cargo!).includes(c.id) && !s.delivered.includes(c.cargo!) && !s.exits.includes(c.id))
            && s.pearls.every(p => cargo.filter(c => c.cargo === p.id).length === (s.delivered.includes(p.id) ? 0 : 1));
    },
    placements: d => (d.corals || []).map(c => ({ id: c.id, cell: c.cell })),
    cargoPlacements: d => d.pearls,
    openedCells: s => [...s.tides.filter(t => s.elapsed >= t.turn).flatMap(t => t.cells),
        ...(s.corals || []).flatMap(c => c.opens.slice(0, s.coralProgress![c.id]))],
    advance(board, cleared, context) {
        if (board.mechanic?.kind !== 'ocean-delivery') throw new Error('Invalid ocean state.');
        const s = board.mechanic;
        if (!context.spendMove) return [];
        s.elapsed++;
        const changes = [...s.tides.filter(t => t.turn === s.elapsed).map(t => ({ id: t.id, from: 0, to: 1, required: 1, completed: true })),
            ...feedOceanCorals(board, cleared)];
        if (cleared.length >= 4) for (const lift of s.bubbles || []) {
            const from = s.charges![lift.id], to = Math.min(lift.required, from + 1);
            if (to !== from) { s.charges![lift.id] = to; changes.push({ id: lift.id, from, to, required: lift.required, completed: to === lift.required }); }
        }
        return changes;
    },
    beforeRefill: advanceRoutedPearls,
    afterRefill(board) {
        if (board.mechanic?.kind !== 'ocean-delivery') throw new Error('Invalid ocean state.');
        const s = board.mechanic, changes = [];
        for (const cell of board.cells) if (cell.cargo && s.exits.includes(cell.id)) {
            s.delivered.push(cell.cargo);
            changes.push({ id: cell.cargo, from: 0, to: 1, required: 1, completed: true });
            delete cell.cargo;
        }
        return changes;
    },
    complete: s => s.delivered.length === s.pearls.length && (s.corals || []).every(c => s.coralProgress![c.id] === c.opens.length),
};
