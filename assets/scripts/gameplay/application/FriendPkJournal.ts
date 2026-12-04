import { LevelSession } from '../LevelSession';
import { PkMove, PkOpening, playPkMove, replayPk } from './FriendPkRules';
import type { LocalStoragePort } from './LocalPlaySession';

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
    private candidate(move: PkMove): LevelSession {
        const candidate = new LevelSession(this.opening.definition, this.opening.seed, this.game.snapshot());
        if (!playPkMove(candidate, move)) throw Error('请在棋盘上选择有效目标');
        return candidate;
    }
    move(move: PkMove): void {
        if (this.pending) throw Error('请先同步上一项操作');
        const game = this.candidate(move);
        this.save({ ...this.state, moves: [...this.state.moves, move] });
        this.game = game;
    }
    begin(action: PkAction['action'], item: string, move?: PkMove): void {
        if (this.pending) throw Error('请先同步上一项操作');
        if (move) this.candidate(move);
        const sequence = this.state.sequence + 1;
        this.save({ ...this.state, sequence, pending: { action: { sequence, action, item }, move } });
    }
    complete(): void {
        const move = this.pending?.move;
        const game = move ? this.candidate(move) : this.game;
        this.save({ sequence: this.state.sequence, moves: move ? [...this.state.moves, move] : this.state.moves });
        this.game = game;
    }
    reject(): void {
        this.save({ sequence: this.state.sequence, moves: this.state.moves });
    }
}
