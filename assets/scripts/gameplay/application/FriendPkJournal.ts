import type { CellId, MoveResult } from '../model/BoardState';
import { LevelSession } from '../LevelSession';
import { PkMove, PkOpening, playPkMove, replayPk } from './FriendPkRules';
import type { LocalStoragePort } from './LocalPlaySession';

export class InvalidPkMoveError extends Error {
    constructor() { super('请在棋盘上选择有效目标'); }
}

/** Capture the engine's animation data while the published verifier applies the move. */
class JournalBoard extends LevelSession {
    result?: MoveResult;
    submit(path: CellId[]): MoveResult { return this.result = super.submit(path); }
    hammer(id: CellId): MoveResult { return this.result = super.hammer(id); }
    swapPieces(a: CellId, b: CellId): MoveResult { return this.result = super.swapPieces(a, b); }
    finishExploration(): MoveResult { return this.result = super.finishExploration(); }
}

export interface PkAction {
    sequence: number;
    action: 'use' | 'buy' | 'extra';
    item: string;
}
interface Pending {
    action: PkAction;
    move?: PkMove;
}
interface Journal {
    moves: PkMove[];
    sequence: number;
    pending?: Pending;
    finishing?: boolean;
}

/** Commit the intent before spending. Retrying sends the same receipt and appends its move just once. */
export class FriendPkJournal {
    static storageKey(player: string, match: string): string {
        return 'friend-pk.v1.' + player + '.' + match;
    }
    readonly key: string;
    private state: Journal;
    game: LevelSession;
    constructor(
        private storage: LocalStoragePort,
        player: string,
        match: string,
        private opening: PkOpening
    ) {
        this.key = FriendPkJournal.storageKey(player, match);
        const raw = storage.getItem(this.key);
        this.state = raw ? JSON.parse(raw) : { moves: [], sequence: 0 };
        this.game = replayPk(opening, this.state.moves).game;
    }
    get moves(): readonly PkMove[] {
        return this.state.moves;
    }
    get pending(): Readonly<Pending> | undefined {
        return this.state.pending;
    }
    get finishing(): boolean {
        return !!this.state.finishing;
    }
    finish(): void {
        if (this.pending || this.game.snapshot().status === 'ready') throw Error('请先完成本局');
        this.save({ ...this.state, finishing: true });
    }
    private save(next: Journal): void {
        this.storage.setItem(this.key, JSON.stringify(next));
        this.state = next;
    }
    private candidate(move: PkMove): JournalBoard {
        const candidate = new JournalBoard(this.opening.definition, this.opening.seed, this.game.snapshot());
        if (!playPkMove(candidate, move)) throw new InvalidPkMoveError();
        return candidate;
    }
    move(move: PkMove): MoveResult | undefined {
        if (this.pending) throw Error('请先同步上一项操作');
        const game = this.candidate(move);
        this.save({ ...this.state, moves: [...this.state.moves, move] });
        this.game = game;
        return game.result;
    }
    begin(action: PkAction['action'], item: string, move?: PkMove): void {
        if (this.pending) throw Error('请先同步上一项操作');
        if (move) this.candidate(move);
        const sequence = this.state.sequence + 1;
        this.save({ ...this.state, sequence, pending: { action: { sequence, action, item }, move } });
    }
    complete(): MoveResult | undefined {
        const move = this.pending?.move;
        const game = move ? this.candidate(move) : undefined;
        this.save({ sequence: this.state.sequence, moves: move ? [...this.state.moves, move] : this.state.moves });
        if (game) this.game = game;
        return game?.result;
    }
    reject(): void {
        this.save({ sequence: this.state.sequence, moves: this.state.moves });
    }
}
