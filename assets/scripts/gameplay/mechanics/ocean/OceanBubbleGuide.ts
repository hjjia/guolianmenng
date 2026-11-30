import type { BoardState, CellId } from '../../model/BoardState';

export type OceanBubblePhase = 'charging' | 'bring-pearl' | 'clear-fish' | 'clear-barrier' | 'wait-gate' | 'ready' | 'spent';
export interface OceanBubbleGuide {
    id: string; cell: CellId; landing: CellId; pearl: string;
    charge: number; required: number; phase: OceanBubblePhase;
}
/** Presentation-only diagnosis of what actually stops this lift. Never advances time or changes a board. */
export function oceanBubbleGuide(board: BoardState, id?: string): OceanBubbleGuide | undefined {
    if (board.mechanic?.kind !== 'ocean-delivery') return;
    const s = board.mechanic;
    const guides = (s.bubbles || []).filter(b => id === undefined || b.id === id).map(lift => {
        const route = s.routes?.find(r => r.cells.some((cell, i) => cell === lift.cell && r.cells[i + 1] === lift.landing));
        const cargo = route && board.cells.find(c => c.cargo === route.pearl), charge = s.charges?.[lift.id] || 0;
        const landing = board.cells.find(c => c.id === lift.landing);
        const passed = !!route && (s.delivered.includes(route.pearl)
            || !!cargo && route.cells.indexOf(cargo.id) > route.cells.indexOf(lift.cell));
        const phase: OceanBubblePhase = passed ? 'spent' : charge < lift.required ? 'charging'
            : cargo?.id !== lift.cell ? 'bring-pearl'
            : !landing?.active ? 'wait-gate'
            : landing.obstacle || landing.cover || landing.fixture || landing.cargo ? 'clear-barrier'
            : landing.piece ? 'clear-fish' : 'ready';
        return { ...lift, pearl: route?.pearl || '', charge, phase };
    });
    return guides.find(g => g.phase !== 'spent' && board.cells.some(c => c.id === g.cell && c.cargo === g.pearl))
        || guides.find(g => g.phase !== 'spent') || guides[0];
}
