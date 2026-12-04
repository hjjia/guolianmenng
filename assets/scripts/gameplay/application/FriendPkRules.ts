import { LevelSession } from '../LevelSession';
import type { PiecePalette } from '../../themes/ThemeCatalog';
import { LevelDefinition } from '../model/BoardState';
import { BOOSTER_OFFERS, LocalPlayProfile } from './LocalPlaySession';
import { localLevel } from '../levels/LocalLevelCatalog';
import { STAMINA } from './Stamina';

export type PkTool = 'hint' | 'hammer' | 'shuffle';
export type PkMove = { kind: 'link' | 'hammer' | 'hint' | 'shuffle' | 'extra' | 'explore'; cells?: string[] };
export interface PkOpening {
    level: string;
    seed: number;
    definition: LevelDefinition;
    palette?: PiecePalette;
}
export interface PkScore {
    won: boolean;
    score: number;
    steps: number;
    extra: number;
    extraUsed: number;
    tools: Record<PkTool, number>;
}

export function playPkMove(game: LevelSession, move: PkMove): boolean {
    if (!move || typeof move !== 'object') return false;
    const cells = move.cells || [];
    if (
        !Array.isArray(cells) ||
        cells.length > 128 ||
        !cells.every((id) => typeof id === 'string' && /^r\d{1,2}c\d{1,2}$/.test(id))
    )
        return false;
    switch (move.kind) {
        case 'link':
            return game.submit(cells).accepted;
        case 'hint':
            return cells.length === 2 && game.swapPieces(cells[0], cells[1]).accepted;
        case 'hammer':
            return cells.length === 1 && game.hammer(cells[0]).accepted;
        case 'shuffle':
            return !cells.length && game.shuffle();
        case 'extra':
            if (cells.length) return false;
            game.continueWithAd(STAMINA.continueSteps);
            return true;
        case 'explore':
            return !cells.length && game.finishExploration().accepted;
        default:
            return false;
    }
}

/** Used by the client on resume and by the server before accepting a result. */
export function replayPk(opening: PkOpening, moves: PkMove[]) {
    const game = new LevelSession(opening.definition, opening.seed);
    const tools = { hint: 0, hammer: 0, shuffle: 0 };
    for (const move of moves) {
        if (!playPkMove(game, move)) throw Error('挑战操作和棋盘不匹配');
        if (move.kind === 'hint' || move.kind === 'hammer' || move.kind === 'shuffle') tools[move.kind]++;
    }
    return { game, tools };
}

// Entry point of the separately versioned PK verifier. No economic rules or player archive writes.
export function evaluateJSON(raw: string): string {
    const input = JSON.parse(raw);
    if (input.mode === 'opening') {
        if (!/^(fruit|pet|ocean)\.intro\.\d{3,8}$/.test(input.level)) throw Error('仅支持园区主线关卡');
        const level = localLevel(input.level, input.profile as LocalPlayProfile | undefined);
        if (!level) throw Error('该关卡无法挑战');
        return JSON.stringify({ level: level.id, seed: level.seed, definition: level.board, palette: level.piecePalette });
    }
    if (input.mode === 'offers') return JSON.stringify(BOOSTER_OFFERS);
    if (input.mode !== 'finish' || !Array.isArray(input.moves)) throw Error('挑战请求无效');
    const { game, tools } = replayPk(input.opening, input.moves);
    if (game.snapshot().status === 'ready') throw Error('本局尚未完成');
    game.finishVictory();
    const board = game.snapshot();
    const summary: PkScore = {
        won: board.status === 'won',
        score: board.score,
        steps: board.turn,
        extra: board.adSteps || 0,
        extraUsed: Math.max(0, board.turn - input.opening.definition.steps),
        tools
    };
    return JSON.stringify(summary);
}
