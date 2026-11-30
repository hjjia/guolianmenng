import type { CellId } from '../model/BoardState';

export interface WaterwayDirection {
    angle: number;
    mirrorX: boolean;
    curve: boolean;
}

/** The source material enters from the top and turns to the right when curved. */
export function waterwayDirection(previous: CellId, at: CellId, next: CellId): WaterwayDirection {
    const coordinate = (id: CellId) => id.slice(1).split('c').map(Number);
    const [row, col] = coordinate(at);
    const [beforeRow, beforeCol] = coordinate(previous);
    const [afterRow, afterCol] = coordinate(next);
    const rowDelta = Math.sign(row - beforeRow), colDelta = Math.sign(col - beforeCol);
    const cross = colDelta * Math.sign(afterRow - row) - rowDelta * Math.sign(afterCol - col);
    return {
        angle: rowDelta < 0 ? 0 : colDelta > 0 ? 90 : rowDelta > 0 ? 180 : 270,
        mirrorX: cross < 0,
        curve: cross !== 0,
    };
}
