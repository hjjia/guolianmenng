import { BoardState, CellId, CellState, cellId } from '../model/BoardState';

export function getCell(board: BoardState, id: CellId): CellState | undefined {
    return board.cells.find(cell => cell.id === id);
}

export function isFrozen(board: BoardState, cell: CellState): boolean {
    return board.freezeIce === true && cell.cover?.kind === 'ice';
}

/** Gravity/shuffle locking is distinct from ice's input locking. Netted animals can still match. */
export function isGravityPinned(board: BoardState, cell: CellState): boolean {
    return isFrozen(board, cell) || board.pinNets === true && cell.cover?.kind === 'bramble';
}

export function getCellAt(board: BoardState, row: number, col: number): CellState | undefined {
    if (row < 0 || col < 0 || row >= board.rows || col >= board.cols) return undefined;
    return getCell(board, cellId(row, col));
}

export function areAdjacent(board: BoardState, first: CellId, second: CellId): boolean {
    const a = getCell(board, first);
    const b = getCell(board, second);
    if (!a?.active || !b?.active || a.obstacle || b.obstacle || a.fixture || b.fixture || a.cargo || b.cargo || isFrozen(board, a) || isFrozen(board, b) || first === second) return false;
    const dr = Math.abs(a.row - b.row);
    const dc = Math.abs(a.col - b.col);
    if (dr > 1 || dc > 1) return false;
    // Like the original game, all eight neighboring active cells can connect.
    // Holes cannot be selected; a missing orthogonal side does not block a diagonal.
    return true;
}

export function neighbors(board: BoardState, id: CellId): CellState[] {
    const origin = getCell(board, id);
    if (!origin?.active) return [];
    const result: CellState[] = [];
    for (let row = origin.row - 1; row <= origin.row + 1; row++) {
        for (let col = origin.col - 1; col <= origin.col + 1; col++) {
            const candidate = getCellAt(board, row, col);
            if (candidate && areAdjacent(board, id, candidate.id)) result.push(candidate);
        }
    }
    return result;
}

/** Segments are ordered bottom to top. A hole terminates, rather than joins, a segment. */
export function gravitySegments(board: BoardState): CellState[][] {
    const segments: CellState[][] = [];
    for (let col = 0; col < board.cols; col++) {
        let segment: CellState[] = [];
        for (let row = 0; row < board.rows; row++) {
            const cell = getCellAt(board, row, col);
            const routedCargo = !!cell?.cargo && board.mechanic?.kind === 'ocean-delivery' && !!board.mechanic.routes;
            if (cell?.active && !cell.obstacle && !cell.fixture && !routedCargo && !isGravityPinned(board, cell)) {
                segment.push(cell);
            } else if (segment.length > 0) {
                segments.push(segment);
                segment = [];
            }
        }
        if (segment.length > 0) segments.push(segment);
    }
    return segments;
}

/** Find a legal path, not merely a connected set; hints and deadlock checks share this rule. */
export function findConnection(board: BoardState, minimum = 3): CellId[] | null {
    if (minimum < 1) return null;
    const walk = (path: CellId[], kind: string): CellId[] | null => {
        if (path.length >= minimum) return path;
        for (const next of neighbors(board, path[path.length - 1])) {
            if (next.piece?.kind !== kind || path.includes(next.id)) continue;
            const result = walk([...path, next.id], kind);
            if (result) return result;
        }
        return null;
    };
    for (const cell of board.cells) {
        if (cell.active && cell.piece && !isFrozen(board, cell)) {
            const path = walk([cell.id], cell.piece.kind);
            if (path) return path;
        }
    }
    return null;
}
