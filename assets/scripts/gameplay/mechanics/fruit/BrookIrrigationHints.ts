import type { BoardState, CellId, CellState } from '../../model/BoardState';
import { areAdjacent, isFrozen } from '../../systems/BoardTopology';
import { planSpecialClear } from '../../systems/SpecialPieces';
import { brookNeighbors, brookWater, wateredTrees } from './BrookWater';

/** Prefer opening marked cells and removing blockers on the route. */
export function brookIrrigationHint(board: BoardState): CellId[] | null {
    const state = board.mechanic;
    if (state?.kind !== 'brook-irrigation') return null;
    const remaining = state.channels.filter(id => !state.opened.includes(id));
    const targets = new Set(remaining);
    const byId = new Map(board.cells.map(cell => [cell.id, cell]));
    const harvest=board.objectives.length>0,wet=brookWater(state.source,state.opened);
    const needsWater=wateredTrees(state,wet).length<state.trees.length;
    const frontier=new Set(remaining.filter(id=>brookNeighbors(id).some(near=>wet.has(near))));
    const blockers = new Set(remaining.filter(id => {
        const cell = byId.get(id)!;
        return !!cell.obstacle || isFrozen(board, cell);
    }));
    const cells = board.cells.filter(c => c.piece && !isFrozen(board, c));
    const edges = new Map(cells.map(c => [c.id, cells.filter(n => n.piece!.kind === c.piece!.kind && areAdjacent(board, c.id, n.id))]));
    const nearBlockers = new Map(cells.map(c => [c.id, brookNeighbors(c.id).filter(id => blockers.has(id))]));
    let best: CellId[] | null = null, bestScore = -1;
    const search = (first: CellState): void => {
        let budget = 100;
        const path = [first.id], chosen = new Set(path);
        const visit = (cell: CellState, hasEffect: boolean): void => {
            if (--budget < 0) return;
            if (path.length >= 3) {
                const plan = hasEffect ? planSpecialClear(board, path, []) : undefined;
                const cleared = plan?.cleared ?? path;
                const hits = new Set([...(plan?.coverHits || []), ...(plan?.obstacleHits || [])]);
                let opens = 0;
                for (const id of cleared) {
                    if (targets.has(id)) opens++;
                    for (const blocked of nearBlockers.get(id) || []) hits.add(blocked);
                }
                let removedLayers = 0;
                for (const id of hits) if (blockers.has(id)) removedLayers++;
                const collected=board.objectives.reduce((sum,goal)=>sum+Math.min(goal.remaining,cleared.filter(id=>byId.get(id)?.piece?.kind===goal.kind&&!isFrozen(board,byId.get(id)!)).length),0);
                const connected=cleared.filter(id=>frontier.has(id)).length;
                const score = harvest ? collected*13+(needsWater?opens*18+connected*22+removedLayers*23:0)+cleared.length+(path.length>=6?5:0)
                    : opens * 40 + removedLayers * 27 + cleared.length + (path.length >= 6 ? 5 : 0);
                if (score > bestScore) { bestScore = score; best = [...path]; }
            }
            if (path.length === (harvest?12:8)) return;
            for (const next of edges.get(cell.id)!) if (!chosen.has(next.id)) {
                chosen.add(next.id); path.push(next.id);
                visit(next, hasEffect || !!next.piece?.effect);
                path.pop(); chosen.delete(next.id);
                if (budget <= 0) break;
            }
        };
        visit(first, !!first.piece?.effect);
    };
    cells.forEach(search);
    return best;
}
