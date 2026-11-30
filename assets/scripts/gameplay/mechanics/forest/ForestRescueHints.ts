import { reachableTrailCells } from './ForestTrailGraph';
import type { BoardState, CellId } from '../../model/BoardState';
import { areAdjacent } from '../../systems/BoardTopology';
import { planSpecialClear } from '../../systems/SpecialPieces';
import { forestVinesRemaining } from './ForestRescueVines';

/** The hint points at useful grass or fences instead of the first arbitrary same-color group. */
export function forestRescueHint(board: BoardState): CellId[] | null {
    if (board.mechanic?.kind !== 'forest-rescue' || !board.mechanic.clearTrails) return null;
    const byId = new Map(board.cells.map(c => [c.id, c])), guide = board.mechanic.guide;
    if (board.turn === 0 && guide && guide.every(id => byId.get(id)?.piece?.kind === byId.get(guide[0])?.piece?.kind)) return [...guide];
    const s = board.mechanic, v = s.devices, p = s.deviceProgress;
    const potential = v?.gates ? reachableTrailCells({ ...board, cells: board.cells.map(c => ({ ...c, cover: undefined, obstacle: undefined })) }, s) : [];
    const switchNeeded = !!v?.gates && !s.animals.some(animal => potential.includes(animal.cell) && !s.rescued.includes(animal.id));
    const cells = board.cells.filter(c => c.piece), edges = new Map(cells.map(c => [c.id,
        cells.filter(n => n.piece!.kind === c.piece!.kind && areAdjacent(board, c.id, n.id)).map(n => n.id)]));
    let budget = 2400, best: CellId[] | null = null, bestValue = -1;
    function visit(path: CellId[]): void {
        if (--budget < 0) return;
        if (path.length >= 3) {
            const plan = planSpecialClear(board, path, []), cleared = plan.cleared.map(id => byId.get(id)!);
            const brush = cleared.filter(c => c.cover?.kind === 'bramble');
            const fences = board.cells.filter(c => c.obstacle && s.trails.includes(c.id) && (plan.obstacleHits.includes(c.id)
                || cleared.some(n => Math.abs(n.row - c.row) + Math.abs(n.col - c.col) === 1)));
            let deviceValue = 0;
            for (const animal of s.animals) if (forestVinesRemaining(s, animal.id) > 0) {
                const at = byId.get(animal.cell)!;
                if (cleared.some(cell => Math.abs(cell.row - at.row) + Math.abs(cell.col - at.col) === 1)) deviceValue += 80;
            }
            if (v?.mushroom && p!.charge < v.mushroom.required) {
                const at = byId.get(v.mushroom.cell)!;
                if (cleared.some(c => Math.abs(c.row - at.row) + Math.abs(c.col - at.col) === 1)) deviceValue += 55;
            }
            if (v?.log && !p!.logFallen) deviceValue += cleared.filter(c => v.log!.supports.includes(c.id) && !p!.supports.includes(c.id)).length * 45;
            if (v?.gates && cleared.some(c => c.id === v.gates!.button)) deviceValue += switchNeeded ? 90 : -120;
            if (board.bridge.energyMode === 'target-pieces' && !board.bridge.activated) deviceValue += cleared.filter(c => c.piece?.kind === board.bridge.bridgeTarget).length * 45;
            if (v?.treasure?.mode === 'adjacent' && !p!.treasureFound) {
                const chest=byId.get(v.treasure.cell)!;
                if (cleared.some(c=>Math.abs(c.row-chest.row)+Math.abs(c.col-chest.col)===1)) deviceValue += s.rescued.length===s.animals.length?200:15;
            }
            const value = deviceValue + brush.length * 30 + fences.length * 22 + plan.cleared.length + (path.length >= 6 ? 5 : 0);
            if (value > bestValue) { bestValue = value; best = [...path]; }
        }
        if (path.length === 7) return;
        for (const id of edges.get(path[path.length - 1])!) if (!path.includes(id)) visit([...path, id]);
    }
    for (const c of cells) visit([c.id]);
    return best;
}
