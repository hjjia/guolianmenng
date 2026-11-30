import { BoardState, CellId, SpecialEffect } from '../model/BoardState';
import { getCell, isFrozen } from './BoardTopology';

export const SPECIAL_EFFECTS: SpecialEffect[] = ['horizontal', 'vertical', 'cross', 'burst'];

/** Original linkContent: positions 6, 10, 14, 18, 22 ...; line, cross, range, cross, range ... */
export function specialLinkIndices(length: number): number[] {
    const result: number[] = [];
    for (let index = 5; index < length; index += 4) result.push(index);
    return result;
}

export function generatedEffect(index: number, vertical: boolean): SpecialEffect {
    return index === 5 ? vertical ? 'vertical' : 'horizontal' : ((index - 5) / 4) % 2 ? 'cross' : 'burst';
}

export function generationBonus(effect: SpecialEffect): number {
    return effect === 'cross' ? 2000 : effect === 'burst' ? 3000 : 1000;
}

export function triggerBonus(effect: SpecialEffect): number {
    return effect === 'cross' ? 1000 : effect === 'burst' ? 1500 : 500;
}

/** Resolve against the immutable pre-move board. A queue/set prevents repeated targets and cyclic triggers. */
export function planSpecialClear(board: BoardState, path: CellId[], awards: Array<{ source: CellId; effect: SpecialEffect }>): {
    cleared: CellId[]; triggered: Array<{ cell: CellId; effect: SpecialEffect }>;
    pieceScores: Array<{ cell: CellId; value: number }>; score: number; obstacleHits: CellId[]; coverHits: CellId[];
} {
    const queue = [...path], seen = new Set<CellId>();
    const obstacleHits = new Set<CellId>();
    const coverHits = new Set<CellId>();
    const triggered: Array<{ cell: CellId; effect: SpecialEffect }> = [];
    const markers = new Map(awards.map(item => [item.source, item.effect]));
    const pieceScores: Array<{ cell: CellId; value: number }> = [];
    for (let cursor = 0; cursor < queue.length; cursor++) {
        const id = queue[cursor], cell = getCell(board, id);
        if (seen.has(id) || !cell?.active || !cell.piece) continue;
        if (isFrozen(board, cell)) { coverHits.add(id); continue; }
        seen.add(id);
        const effect = cell.piece.effect, marker = markers.get(id);
        pieceScores.push({ cell: id, value: (marker ? generationBonus(marker) : effect ? 0 : 50)
            + (effect ? triggerBonus(effect) : 0) });
        if (!effect) continue;
        triggered.push({ cell: id, effect });
        for (const other of board.cells) {
            if (!other.active || (!other.piece && !other.obstacle) || seen.has(other.id)) continue;
            const row = Math.abs(other.row - cell.row), col = Math.abs(other.col - cell.col);
            const hit = effect === 'horizontal' ? row === 0 : effect === 'vertical' ? col === 0
                : effect === 'cross' ? row === 0 || col === 0 : row + col <= 2;
            if (hit) {
                if (other.obstacle) obstacleHits.add(other.id);
                else queue.push(other.id);
            }
        }
    }
    return { cleared: Array.from(seen), triggered, pieceScores, score: pieceScores.reduce((sum, item) => sum + item.value, 0),
        obstacleHits: Array.from(obstacleHits), coverHits: Array.from(coverHits) };
}
