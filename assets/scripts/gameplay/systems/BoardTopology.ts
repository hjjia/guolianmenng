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

/** Every piece in the gesture must match the starting kind, including specials. */
export function canAppendLink(board: BoardState, path: readonly CellId[], id: CellId): boolean {
    const cell = getCell(board, id);
    if (!cell?.active || !cell.piece || cell.obstacle || cell.fixture || cell.cargo || isFrozen(board, cell) || path.includes(id)) return false;
    if (!path.length) return true;
    return cell.piece.kind === getCell(board, path[0])?.piece?.kind && areAdjacent(board, path[path.length - 1], id);
}

/** Find a legal path, not merely a connected set; hints and deadlock checks share this rule. */
export function findConnection(board: BoardState, minimum = 3): CellId[] | null {
    if (minimum < 1) return null;
    const walk = (path: CellId[]): CellId[] | null => {
        if (path.length >= minimum) return path;
        for (const next of neighbors(board, path[path.length - 1])) {
            if (!canAppendLink(board, path, next.id)) continue;
            const result = walk([...path, next.id]);
            if (result) return result;
        }
        return null;
    };
    for (const cell of board.cells) {
        if (canAppendLink(board, [], cell.id)) {
            const path = walk([cell.id]);
            if (path) return path;
        }
    }
    return null;
}

/** Samples a legal three-piece gesture without consuming the board's refill RNG. */
export function idleConnection(board: BoardState, mechanicPath: readonly CellId[] = [], random = Math.random): CellId[] | null {
    if (board.status !== 'ready') return null;
    const targets = board.objectives.filter(goal => goal.remaining > 0).map(goal => goal.kind);
    const obstacles = board.cells.filter(cell => cell.obstacle || isFrozen(board, cell));
    const weights = new Map<CellId, number>();
    for (const cell of board.cells) {
        const nearObstacle = obstacles.some(other => Math.abs(cell.row - other.row) + Math.abs(cell.col - other.col) === 1);
        weights.set(cell.id, Number(!!cell.piece && targets.includes(cell.piece.kind)) + Number(nearObstacle || !!cell.cover)
            + Number(mechanicPath.includes(cell.id)) + Number(!!cell.piece?.effect));
    }
    let best = -1;
    let choices: CellId[][] = [];
    for (const middle of board.cells) {
        if (!canAppendLink(board, [], middle.id)) continue;
        const adjacent = neighbors(board, middle.id).filter(cell => canAppendLink(board, [middle.id], cell.id));
        for (let i = 0; i < adjacent.length; i++) {
            const first = adjacent[i].id;
            for (let j = i + 1; j < adjacent.length; j++) {
                const end = adjacent[j].id;
                const path = [first, middle.id, end];
                const priority = path.reduce((sum, id) => sum + weights.get(id)!, 0);
                if (priority > best) { choices = []; best = priority; }
                if (priority === best) choices.push(path);
            }
        }
    }
    return choices.length ? choices[Math.floor(random() * choices.length)] : null;
}
