import { BoardState, CellId, LevelDefinition, PieceKind, cellId } from '../../model/BoardState';
import type { PlayLevel } from '../../application/LocalPlaySession';

const appleLesson = 'fruit.intro.001';
const crateLesson = 'fruit.intro.003';
const firstLink = [cellId(0, 1), cellId(0, 2), cellId(1, 2)];

export function orchardOpeningStage(id: string): 1 | 3 | undefined {
    return id === appleLesson ? 1 : id === crateLesson ? 3 : undefined;
}

export function inlineAppleLesson(level: PlayLevel): boolean {
    return level.id === appleLesson && level.fruit?.recipe.openingCourse === 1;
}

export function openingAppleLink(board: BoardState): CellId[] | null {
    return board.turn === 0 && firstLink.every(id => board.cells.find(c => c.id === id)?.piece?.kind === 'red')
        ? [...firstLink] : null;
}

export function applyOrchardOpening(board: LevelDefinition): void {
    if (board.id === crateLesson) {
        board.inactiveCells = [cellId(0, 0), cellId(0, 6), cellId(6, 0), cellId(6, 6)];
        board.obstacles = [{ cell: cellId(3, 3), hp: 1 }];
        board.clearCrates = true;
        board.objectives = [{ kind: 'red', count: 8 }];
        board.steps = 10;
        board.openingPieces = [
            ...Array.from({ length: 6 }, (_, x) => ({ cell: cellId(1, x), kind: 'yellow' as const })),
            ...[1, 2, 3].map(x => ({ cell: cellId(2, x), kind: 'red' as const })),
        ];
        return;
    }
    // Rows start at the foot of the board. The short teaching link and the
    // longer turning apple chain occupy different columns so both survive the opening.
    const rows = ['yaapgyp', 'pgaypgy', 'gyppgyg', 'yp...gp', 'pgygaap', 'g.ypyaa', 'pgygpaa'];
    const kinds: Record<string, PieceKind> = { a: 'red', p: 'pink', y: 'yellow', g: 'green' };
    board.inactiveCells = [];
    board.openingPieces = [];
    rows.forEach((row, y) => row.split('').forEach((symbol, x) => {
        const cell = cellId(y, x);
        if (symbol === '.') board.inactiveCells.push(cell);
        else board.openingPieces!.push({ cell, kind: kinds[symbol] });
    }));
    board.steps = 8;
    board.objectives = [{ kind: 'red', count: 12 }];
}
