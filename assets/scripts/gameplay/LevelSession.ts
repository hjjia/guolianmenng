import {
    BoardState, CellId, CollectObjective, MoveResult, PieceKind, PieceMove,
    LevelDefinition, SpecialEffect, VictoryBonusPlan, bridgeOpenCount, cellId, copyBoard,
} from './model/BoardState';
import { areAdjacent, canAppendLink, findConnection, getCell, gravitySegments, isFrozen, isGravityPinned, neighbors } from './systems/BoardTopology';
import { SeededRandom } from '../shared/random/SeededRandom';
import { generatedEffect, planSpecialClear, SPECIAL_EFFECTS, specialLinkIndices } from './systems/SpecialPieces';
import { gardenMechanic } from './mechanics/GardenMechanics';
import type { GardenMechanicRules } from './mechanics/MechanicTypes';

const INVALID_RESULT = (reason: string): MoveResult => ({
    accepted: false, reason, cleared: [], activated: [], moves: [], reshuffled: false, score: 0,
});

function validateLevel(level: LevelDefinition): void {
    if (level.freezeIce !== undefined && (level.freezeIce !== true || level.rulesVersion !== 'local-v7')) throw new Error('Invalid frozen ice policy.');
    if (level.pinNets !== undefined && (level.pinNets !== true || level.rulesVersion !== 'local-v7' || level.mechanic?.kind !== 'forest-rescue')) throw new Error('Invalid pinned net policy.');
    if (!Number.isInteger(level.rows) || !Number.isInteger(level.cols)
        || level.rows < 1 || level.cols < 1 || level.rows > 12 || level.cols > 12
        || !Number.isInteger(level.steps) || level.steps < 1 || level.kinds.length < 1
        || (level.targetAssist !== undefined && (!Number.isFinite(level.targetAssist) || level.targetAssist < 0 || level.targetAssist > 1))
        || (level.rulesVersion !== undefined && !['local-v2', 'local-v3', 'local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion))
        || (level.energyMode !== undefined && (!['connection-bands', 'target-pieces'].includes(level.energyMode) || !level.rulesVersion))
        || (level.energyMode === 'target-pieces' ? !level.bridgeTarget || !level.kinds.includes(level.bridgeTarget) || !level.objectives.some(o => o.kind === level.bridgeTarget && o.count === level.bridgeThreshold) : level.bridgeTarget !== undefined)
        || (level.bridgeChargeThreshold !== undefined && (!Number.isInteger(level.bridgeChargeThreshold) || level.bridgeChargeThreshold < 1))
        || (level.requireBridge !== undefined && typeof level.requireBridge !== 'boolean')
        || (level.requireBridge && level.bridgeCells.length === 0)
        || new Set(level.kinds).size !== level.kinds.length
        || !Number.isInteger(level.bridgeThreshold) || level.bridgeThreshold < 1) {
        throw new Error('Invalid prototype level configuration.');
    }
    const ids = new Set<string>();
    for (let row = 0; row < level.rows; row++) {
        for (let col = 0; col < level.cols; col++) ids.add(cellId(row, col));
    }
    const inactive = new Set(level.inactiveCells);
    if (inactive.size !== level.inactiveCells.length || level.inactiveCells.some(id => !ids.has(id))
        || new Set(level.bridgeCells).size !== level.bridgeCells.length
        || level.bridgeCells.some(id => !inactive.has(id))) {
        throw new Error('Bridge cells must be unique inactive cells inside the board.');
    }
    if (level.objectives.length < 1 && !(level.rulesVersion === 'local-v7' && (level.mechanic || level.requireBridge)) || new Set(level.objectives.map(item => item.kind)).size !== level.objectives.length
        || level.objectives.some(item => !level.kinds.includes(item.kind) || !Number.isInteger(item.count) || item.count < 1)) {
        throw new Error('Every collect objective must use an available piece kind.');
    }
    if ((level.obstacles !== undefined && (!Array.isArray(level.obstacles) || !['local-v3', 'local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion || '')
        || new Set(level.obstacles.map(item => item.cell)).size !== level.obstacles.length
        || level.obstacles.some(item => !ids.has(item.cell) || inactive.has(item.cell)
            || ![1, 2].includes(item.hp) && !(item.hp === 3 && level.mechanic?.kind === 'ocean-delivery' && item.kind !== 'fence')
            || item.kind !== undefined && (!['local-v6', 'local-v7'].includes(level.rulesVersion || '') || !['crate', 'fence', 'rock'].includes(item.kind))
            || item.kind === 'rock' && (level.rulesVersion !== 'local-v7' || level.mechanic?.kind !== 'forest-rescue'))))
        || (level.clearCrates !== undefined && (typeof level.clearCrates !== 'boolean' || !['local-v3', 'local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion || '')))
        || (level.clearCrates && !level.obstacles?.length)) throw new Error('Invalid crate configuration.');
    if (level.covers !== undefined && (!Array.isArray(level.covers) || !['local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion || '')
        || new Set(level.covers.map(item => item.cell)).size !== level.covers.length
        || level.covers.some(item => !ids.has(item.cell) || inactive.has(item.cell) || ![1, 2].includes(item.hp)
            || level.obstacles?.some(crate => crate.cell === item.cell) || item.kind !== undefined && (!['local-v6', 'local-v7'].includes(level.rulesVersion || '') || !['ice', 'shell', 'bramble'].includes(item.kind) || item.kind === 'bramble' && level.rulesVersion !== 'local-v7')))) throw new Error('Invalid ice configuration.');
    if (level.clearIce !== undefined && (typeof level.clearIce !== 'boolean' || !['local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion || '')
        || level.clearIce && !level.covers?.length)) throw new Error('Invalid ice objective.');
    if (level.openingPieces !== undefined && (!['local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion || '') || !Array.isArray(level.openingPieces)
        || new Set(level.openingPieces.map(item => item.cell)).size !== level.openingPieces.length
        || level.openingPieces.some(item => !ids.has(item.cell) || inactive.has(item.cell) || !level.kinds.includes(item.kind)
            || level.obstacles?.some(crate => crate.cell === item.cell)))) throw new Error('Invalid teaching opening.');
    if (level.mechanic !== undefined || level.rulesVersion === 'local-v4') {
        const rules = gardenMechanic(level.mechanic?.kind);
        if (!['local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion || '') || !rules) throw new Error('Invalid garden mechanic.');
        rules.validateDefinition(level);
    }
}

function validSnapshotState(value: unknown, level: LevelDefinition): value is BoardState {
    if (!value || typeof value !== 'object') return false;
    const state = value as BoardState;
    if (state.freezeIce !== level.freezeIce) return false;
    if (state.pinNets !== level.pinNets) return false;
    if (state.schemaVersion !== 1 || !['prototype-v1', 'local-v2', 'local-v3', 'local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(state.rulesVersion)
        || ((['local-v3', 'local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(state.rulesVersion) || ['local-v3', 'local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(level.rulesVersion || '')) && state.rulesVersion !== level.rulesVersion)
        || (state.rulesVersion === 'local-v2' && level.rulesVersion !== 'local-v2') || state.levelId !== level.id
        || state.rows !== level.rows || state.cols !== level.cols || !Array.isArray(state.cells)
        || state.cells.length !== level.rows * level.cols || !Array.isArray(state.kinds)
        || JSON.stringify(state.kinds) !== JSON.stringify(level.kinds)
        || !['ready', 'won', 'lost'].includes(state.status)
        || (state.adSteps !== undefined && state.adSteps !== 3)
        || (state.discardedSteps !== undefined && (state.status === 'ready' || !Number.isInteger(state.discardedSteps) || state.discardedSteps < 0 || state.discardedSteps > level.steps + (state.adSteps || 0)))
        || !Number.isInteger(state.steps) || state.steps < 0 || state.steps > level.steps + (state.adSteps || 0)
        || !Number.isInteger(state.score) || state.score < 0 || !Number.isInteger(state.turn) || state.turn < 0
        || state.steps + state.turn + (state.discardedSteps || 0) + (state.victoryBonus?.spentSteps || 0) !== level.steps + (state.adSteps || 0)
        || !Number.isInteger(state.randomState) || state.randomState < 0 || state.randomState > 0xFFFFFFFF
        || !Number.isInteger(state.nextPieceId) || state.nextPieceId < 1) return false;
    if (state.targetAssist !== level.targetAssist || (state.targetAssist !== undefined
        && (!Number.isFinite(state.targetAssist) || state.targetAssist < 0 || state.targetAssist > 1))) return false;
    if (state.victoryBonus !== undefined && (!state.victoryBonus || state.status !== 'won'
        || state.rulesVersion === 'prototype-v1' || state.steps !== 0
        || !Number.isInteger(state.victoryBonus.spentSteps) || state.victoryBonus.spentSteps < 0
        || !Number.isInteger(state.victoryBonus.score) || state.victoryBonus.score < 0
        || state.victoryBonus.score > state.score)) return false;
    if (state.bridgeRequired !== undefined && (typeof state.bridgeRequired !== 'boolean'
        || state.bridgeRequired !== Boolean(level.requireBridge))) return false;
    const bridge = state.bridge;
    if (!bridge || bridge.id !== 'bridge.center' || bridge.threshold !== (bridge.energyMode === 'connection-bands' ? (level.bridgeChargeThreshold || 6) : level.bridgeThreshold)
        || (bridge.energyMode !== undefined && (state.rulesVersion === 'prototype-v1' || bridge.energyMode !== level.energyMode)) || (level.energyMode === 'target-pieces' && bridge.energyMode !== 'target-pieces') || bridge.bridgeTarget !== level.bridgeTarget
        || !Number.isInteger(bridge.energy) || bridge.energy < 0 || bridge.energy > bridge.threshold
        || typeof bridge.activated !== 'boolean' || bridge.activated !== (bridge.energy >= bridge.threshold)
        || (state.rulesVersion !== 'prototype-v1' ? bridge.mode !== 'progressive' : bridge.mode !== undefined)
        || JSON.stringify(bridge.cells) !== JSON.stringify(level.bridgeCells)) return false;
    const ids = new Set<string>();
    const pieceIds = new Set<number>();
    const inactive = new Set(level.inactiveCells);
    const rules = gardenMechanic(level.mechanic?.kind);
    if (level.mechanic ? !rules || !rules.validateState(state.mechanic, level.mechanic) : state.mechanic !== undefined) return false;
    const fixtures = new Map(state.mechanic ? rules!.placements(state.mechanic).map(item => [item.cell, item.id]) : []);
    const opened = new Set(state.mechanic ? rules!.openedCells(state.mechanic) : []);
    let crates = 0, ice = 0;
    for (const cell of state.cells) {
        if (!cell || !Number.isInteger(cell.row) || !Number.isInteger(cell.col)
            || cell.row < 0 || cell.col < 0 || cell.row >= state.rows || cell.col >= state.cols
            || cell.id !== cellId(cell.row, cell.col) || ids.has(cell.id)) return false;
        ids.add(cell.id);
        const active = !inactive.has(cell.id) || opened.has(cell.id) || bridge.cells.slice(0, bridgeOpenCount(bridge)).includes(cell.id);
        if (cell.active !== active || (!active && cell.piece !== null)) return false;
        if (cell.fixture !== fixtures.get(cell.id) || cell.cargo !== undefined && (!active || cell.fixture || cell.obstacle)) return false;
        if (cell.cover !== undefined) {
            const original = level.covers?.find(item => item.cell === cell.id);
            if (!['local-v5', 'local-v6', 'local-v7'].includes(state.rulesVersion) || !original || !active || !cell.cover || cell.fixture || cell.obstacle
                || cell.cover.kind !== (original.kind || 'ice') || ![1, 2].includes(cell.cover.hp) || cell.cover.hp > original.hp) return false;
            ice++;
        }
        if (cell.obstacle !== undefined) {
            const original = level.obstacles?.find(item => item.cell === cell.id);
            if (!['local-v3', 'local-v4', 'local-v5', 'local-v6', 'local-v7'].includes(state.rulesVersion) || !original || !active || !cell.obstacle || cell.fixture
                || cell.obstacle.kind !== (original.kind || 'crate') || ![1, 2, 3].includes(cell.obstacle.hp)
                || cell.obstacle.hp > original.hp || cell.piece !== null) return false;
            crates++;
        } else if (cell.fixture) {
            if (!active || cell.piece !== null) return false;
        } else if (cell.cargo !== undefined) {
            if (!active || cell.piece !== null || typeof cell.cargo !== 'string' || !rules?.cargoPlacements) return false;
        } else if (active) {
            const piece = cell.piece;
            if (!piece || !Number.isInteger(piece.id) || piece.id < 1 || piece.id >= state.nextPieceId
                || pieceIds.has(piece.id) || !level.kinds.includes(piece.kind)
                || (piece.effect !== undefined && (state.rulesVersion === 'prototype-v1' || !SPECIAL_EFFECTS.includes(piece.effect)))) return false;
            pieceIds.add(piece.id);
        }
    }
    if (!Array.isArray(state.objectives) || state.objectives.length !== level.objectives.length) return false;
    for (let index = 0; index < level.objectives.length; index++) {
        const expected = level.objectives[index];
        const objective = state.objectives[index];
        if (!objective || objective.kind !== expected.kind || objective.required !== expected.count
            || !Number.isInteger(objective.remaining) || objective.remaining < 0
            || objective.remaining > objective.required) return false;
    }
    if (level.clearCrates ? !state.crateObjective || state.crateObjective.required !== level.obstacles!.length
        || state.crateObjective.remaining !== crates : state.crateObjective !== undefined) return false;
    if (level.clearIce ? !state.iceObjective || state.iceObjective.required !== level.covers!.length
        || state.iceObjective.remaining !== ice : state.iceObjective !== undefined) return false;
    if (rules?.validateBoard && !rules.validateBoard(state)) return false;
    const won = state.objectives.every(item => item.remaining === 0) && (!state.bridgeRequired || bridge.activated)
        && (!state.crateObjective || state.crateObjective.remaining === 0) && (!state.iceObjective || state.iceObjective.remaining === 0) && (!state.mechanic || rules!.complete(state.mechanic, state));
    const expectedStatus = won ? 'won' : state.steps === 0 ? 'lost' : 'ready';
    return state.status === expectedStatus;
}

export function validateSnapshot(value: unknown, level: LevelDefinition): value is BoardState {
    return validSnapshotState(value, level) && (value.status !== 'ready' || findConnection(value) !== null);
}

function ensurePlayable(board: BoardState, random: SeededRandom): boolean {
    if (findConnection(board)) return false;
    const cells = board.cells.filter(cell => cell.active && cell.piece && !isGravityPinned(board, cell));
    const pieces = cells.map(cell => cell.piece!);
    for (let attempt = 0; attempt < 12; attempt++) {
        random.shuffle(pieces);
        cells.forEach((cell, index) => cell.piece = pieces[index]);
        if (findConnection(board)) return true;
    }
    // Find three cells that really form a path; never manufacture a hint through a hole.
    const eligible = new Set(cells.map(cell => cell.id));
    for (const middle of cells) {
        const around = neighbors(board, middle.id).filter(cell => eligible.has(cell.id));
        if (around.length < 2) continue;
        const kind = board.objectives.find(item => item.remaining > 0)?.kind || board.kinds[0];
        for (const cell of [around[0], middle, around[1]]) cell.piece!.kind = kind;
        return true;
    }
    throw new Error('This board has no traversable three-cell path.');
}

/** Older glove moves could leave a ready board with only a mixed-colour link. */
export function recoverGloveDeadlock(saved: BoardState, level: LevelDefinition): BoardState | undefined {
    if (!validSnapshotState(saved, level) || saved.status !== 'ready'
        || !saved.cells.some(cell => cell.piece?.effect) || findConnection(saved)) return;
    const board = copyBoard(saved), random = new SeededRandom(board.randomState);
    ensurePlayable(board, random);
    board.randomState = random.getState();
    return board;
}

export class LevelSession {
    private state: BoardState;
    private random: SeededRandom;
    private readonly mechanicRules?: GardenMechanicRules;

    constructor(level: LevelDefinition, seed: number, saved?: unknown) {
        validateLevel(level);
        this.mechanicRules = gardenMechanic(level.mechanic?.kind);
        if (saved !== undefined) {
            if (!validateSnapshot(saved, level)) throw new Error('Invalid or incompatible prototype save.');
            this.state = copyBoard(saved);
            this.random = new SeededRandom(this.state.randomState);
            return;
        }
        this.random = new SeededRandom(seed);
        const inactive = new Set(level.inactiveCells);
        this.state = {
            schemaVersion: 1, rulesVersion: level.rulesVersion || 'prototype-v1', levelId: level.id,
            rows: level.rows, cols: level.cols, kinds: [...level.kinds], cells: [],
            objectives: level.objectives.map(item => ({ kind: item.kind, required: item.count, remaining: item.count })),
            bridge: { id: 'bridge.center', energy: 0, threshold: level.energyMode === 'connection-bands' ? (level.bridgeChargeThreshold || 6) : level.bridgeThreshold, activated: false, cells: [...level.bridgeCells],
                ...(level.rulesVersion ? { mode: 'progressive' as const } : {}),
                ...(level.energyMode ? {energyMode:level.energyMode} : {}), ...(level.bridgeTarget ? {bridgeTarget:level.bridgeTarget} : {}) },
            steps: level.steps, score: 0, turn: 0, nextPieceId: 1, randomState: seed >>> 0, status: 'ready',
            ...(level.requireBridge ? { bridgeRequired: true } : {}),
            ...(level.clearCrates ? { crateObjective: { required: level.obstacles!.length, remaining: level.obstacles!.length } } : {}),
            ...(level.clearIce ? { iceObjective: { required: level.covers!.length, remaining: level.covers!.length } } : {}),
            ...(level.mechanic ? { mechanic: this.mechanicRules!.create(level.mechanic) } : {}),
            ...(level.targetAssist !== undefined ? { targetAssist: level.targetAssist } : {}),
            ...(level.freezeIce ? { freezeIce: true as const } : {}),
            ...(level.pinNets ? { pinNets: true as const } : {}),
        };
        const fixtures = new Map(level.mechanic ? this.mechanicRules!.placements(level.mechanic).map(item => [item.cell, item.id]) : []);
        for (let row = 0; row < level.rows; row++) {
            for (let col = 0; col < level.cols; col++) {
                const id = cellId(row, col);
                const crate = level.obstacles?.find(item => item.cell === id);
                const cover = level.covers?.find(item => item.cell === id);
                this.state.cells.push({ id, row, col, active: !inactive.has(id), piece: null,
                    ...(cover ? { cover: { kind: cover.kind || 'ice' as const, hp: cover.hp } } : {}),
                    ...(fixtures.has(id) ? { fixture: fixtures.get(id) } : {}),
                    ...(crate ? { obstacle: { kind: crate.kind || 'crate' as const, hp: crate.hp } } : {}) });
            }
        }
        this.fill();
        for (const cargo of level.mechanic ? this.mechanicRules?.cargoPlacements?.(level.mechanic) || [] : []) {
            const cell = getCell(this.state, cargo.cell)!; cell.piece = null; cell.cargo = cargo.id;
        }
        if (this.mechanicRules?.afterRefill) this.mechanicRules.afterRefill(this.state);
        for (const item of level.openingPieces || []) {
            const cell = getCell(this.state, item.cell);
            if (!cell?.piece) throw new Error('Teaching opening must use fruit terrain.');
            cell.piece.kind = item.kind;
        }
        // A guaranteed legal opening uses the same topology rules as input and deadlock detection.
        ensurePlayable(this.state, this.random);
        this.saveRandomState();
    }

    snapshot(): BoardState {
        return copyBoard(this.state);
    }

    continueWithAd(steps: 3): void {
        if (steps !== 3 || this.state.status !== 'lost' || this.state.adSteps || this.state.discardedSteps) throw new Error('本局不能再次续玩。');
        this.state.adSteps = steps; this.state.steps = steps; this.state.status = 'ready';
        // Terminal boards skip deadlock repair. A paid continuation must become a valid playable save.
        ensurePlayable(this.state, this.random);
        this.saveRandomState();
    }
    abandon(): void {
        if (this.state.status !== 'ready') return;
        this.state.discardedSteps = this.state.steps; this.state.steps = 0; this.state.status = 'lost';
    }

    /** Preserve the authored finale: reserve ordinary targets, spend every spare step, trigger once, refill once. */
    finishVictory(): VictoryBonusPlan | null {
        if (this.state.rulesVersion === 'prototype-v1' || this.state.status !== 'won' || this.state.victoryBonus) return null;
        const opening = this.snapshot(), conversions: VictoryBonusPlan['conversions'] = [];
        if (this.state.adSteps) {
            this.state.discardedSteps = this.state.steps; this.state.steps = 0;
        }
        while (this.state.steps > 0) {
            const effect: SpecialEffect = this.random.index(2) ? 'horizontal' : 'vertical';
            const candidates = this.state.cells.filter(cell => cell.active && cell.piece && !cell.piece.effect && !isFrozen(this.state, cell));
            const target = candidates.length ? candidates[this.random.index(candidates.length)] : null;
            if (target) target.piece!.effect = effect;
            this.state.steps--;
            conversions.push({ remaining: this.state.steps, target: target?.id || null, effect });
        }
        const waves: VictoryBonusPlan['waves'] = [];
        const scheduled = this.state.cells.filter(cell => cell.active && cell.piece?.effect && !isFrozen(this.state, cell)).map(cell => cell.id);
        scheduled.forEach((id, index) => {
            if (!getCell(this.state, id)?.piece?.effect) {
                waves.push({ delay: index * 0.2, cleared: [], triggered: [], pieceScores: [], score: 0 }); return;
            }
            const wave = planSpecialClear(this.state, [id], []);
            for (const cleared of wave.cleared) getCell(this.state, cleared)!.piece = null;
            this.state.score += wave.score;
            waves.push({ delay: index * 0.2, ...wave });
        });
        this.fill();
        const score = this.state.score - opening.score;
        this.state.victoryBonus = { spentSteps: this.state.adSteps ? 0 : opening.steps, score };
        this.saveRandomState();
        return { opening, conversions, waves, score };
    }

    /** One-time active-run upgrade; keeps moves, goals, score, identities and rewards, filling only new terrain. */
    static upgrade(level: LevelDefinition, saved: BoardState): BoardState {
        if (saved.rulesVersion !== 'prototype-v1' || level.rulesVersion !== 'local-v2' || saved.status !== 'ready') return copyBoard(saved);
        const session = new LevelSession(level, 0, saved);
        session.state.rulesVersion = 'local-v2'; session.state.bridge.mode = 'progressive';
        session.openBridge(); session.fill(); session.saveRandomState();
        return session.snapshot();
    }

    hint(): CellId[] | null {
        if (this.state.bridge.energyMode === 'target-pieces' && !this.state.mechanic) {
            const target = { ...this.state, cells: this.state.cells.map(c => ({ ...c, piece: c.piece?.kind === this.state.bridge.bridgeTarget ? c.piece : null })) };
            const path = findConnection(target); if (path) return path;
        }
        return this.mechanicRules?.hint?.(this.state) || findConnection(this.state);
    }

    canFinishExploration(): boolean {
        return this.state.status === 'ready' && this.state.objectives.every(o => o.remaining === 0)
            && (!this.state.bridgeRequired || this.state.bridge.activated)
            && (!this.state.crateObjective || this.state.crateObjective.remaining === 0)
            && (!this.state.iceObjective || this.state.iceObjective.remaining === 0)
            && !!this.state.mechanic && !!this.mechanicRules?.canFinish?.(this.state.mechanic);
    }
    finishExploration(): MoveResult {
        if (!this.canFinishExploration()) return INVALID_RESULT('请先救回所有伙伴');
        this.mechanicRules!.finish!(this.state.mechanic!); this.state.status = 'won';
        return { accepted: true, cleared: [], activated: [], moves: [], reshuffled: false, score: 0 };
    }

    submit(path: CellId[]): MoveResult {
        if (this.state.status !== 'ready') return INVALID_RESULT('本局已经结束');
        if (path.length < 3 || new Set(path).size !== path.length) return INVALID_RESULT('至少连接三个不同位置的同类棋子');
        if (path.some((id, index) => !canAppendLink(this.state, path.slice(0, index), id))) {
            return INVALID_RESULT('只能连接相邻的同类棋子');
        }
        return this.clearPieces(path, true, this.state.bridge.energyMode === 'connection-bands' ? (path.length >= 10 ? 3 : path.length >= 6 ? 2 : 1) : path.length);
    }

    swapPieces(first: CellId, second: CellId): MoveResult {
        const a = getCell(this.state, first), b = getCell(this.state, second);
        if (this.state.status !== 'ready' || !a?.piece || !b?.piece || !areAdjacent(this.state, first, second)
            || isGravityPinned(this.state, a) || isGravityPinned(this.state, b)) return INVALID_RESULT('请选择两颗相邻且可移动的棋子');
        if (a.piece.kind === b.piece.kind && a.piece.effect === b.piece.effect) return INVALID_RESULT('这两颗棋子相同，请换一颗');
        const left = a.piece, right = b.piece;
        a.piece = right; b.piece = left;
        if (!findConnection(this.state)) {
            a.piece = left; b.piece = right;
            return INVALID_RESULT('换位后没有可连路线，请换一颗');
        }
        return { accepted: true, cleared: [], activated: [], score: 0, reshuffled: false, moves: [
            { pieceId: left.id, kind: left.kind, from: first, to: second },
            { pieceId: right.id, kind: right.kind, from: second, to: first },
        ] };
    }

    /** A hammer clears a piece or removes one crate layer without spending a move or charging a device. */
    hammer(id: CellId): MoveResult {
        const cell = getCell(this.state, id);
        if (this.state.status !== 'ready' || !cell?.active || (!cell.piece && !cell.obstacle)) return INVALID_RESULT('需要选择有效棋子或木箱');
        return this.clearPieces(cell.obstacle || isFrozen(this.state, cell) ? [] : [id], false, 0, cell.obstacle || isFrozen(this.state, cell) ? [id] : []);
    }

    private clearPieces(path: CellId[], spendMove: boolean, charge: number, directHits: CellId[] = []): MoveResult {
        const modern = this.state.rulesVersion !== 'prototype-v1';
        const awards: Array<{ source: CellId; effect: SpecialEffect }> = modern && spendMove
            ? specialLinkIndices(path.length).map(index => ({ source: path[index], effect: generatedEffect(index, index === 5 && this.random.index(2) === 1) })) : [];
        const plan = modern ? planSpecialClear(this.state, path, awards) : null;
        const cleared = plan?.cleared || path;
        const cells = cleared.map(id => getCell(this.state, id)!);
        const targetEnergySources = cells.filter(c => c.piece?.kind === this.state.bridge.bridgeTarget).map(c => c.id);
        const counts = new Map<PieceKind, number>();
        for (const cell of cells) counts.set(cell.piece!.kind, (counts.get(cell.piece!.kind) || 0) + 1);
        const mechanicProgress = this.mechanicRules?.advance(this.state, cells, { spendMove }) || [];
        // Resolve against the original board. Adjacent clears and all effect chains share one hit set.
        const hits = new Set([...directHits, ...(plan?.obstacleHits || [])]);
        for (const obstacle of this.state.cells.filter(cell => cell.obstacle)) {
            if (cells.some(cell => Math.abs(cell.row - obstacle.row) + Math.abs(cell.col - obstacle.col) === 1)) hits.add(obstacle.id);
        }
        const damagedObstacles: NonNullable<MoveResult['damagedObstacles']> = [];
        for (const id of hits) {
            const cell = getCell(this.state, id);
            if (!cell?.obstacle) continue;
            const before = cell.obstacle.hp, remaining = (before - 1) as 0 | 1 | 2;
            damagedObstacles.push({ cell: id, before, remaining });
            if (remaining) cell.obstacle.hp = remaining;
            else { delete cell.obstacle; if (this.state.crateObjective) this.state.crateObjective.remaining--; }
        }
        const damagedCovers: NonNullable<MoveResult['damagedCovers']> = [];
        const coverHits = new Set([...cells.filter(cell => cell.cover).map(cell => cell.id), ...(plan?.coverHits || []),
            ...directHits.filter(id => { const cell = getCell(this.state, id); return !!cell && isFrozen(this.state, cell); })]);
        if (this.state.freezeIce) for (const cell of this.state.cells) if (isFrozen(this.state, cell)
            && cells.some(clear => Math.abs(clear.row - cell.row) + Math.abs(clear.col - cell.col) === 1)) coverHits.add(cell.id);
        for (const id of coverHits) {
            const cell = getCell(this.state, id)!;
            if (!cell.cover) continue;
            const before = cell.cover.hp, remaining = (before - 1) as 0 | 1;
            damagedCovers.push({ cell: cell.id, before, remaining });
            if (remaining) cell.cover.hp = remaining;
            else { delete cell.cover; if (this.state.iceObjective) this.state.iceObjective.remaining--; }
        }
        for (const cell of cells) if (cell) cell.piece = null;
        if (spendMove) { this.state.steps--; this.state.turn++; }
        const score = plan?.score ?? path.length * 50;
        this.state.score += score;
        for (const objective of this.state.objectives) {
            objective.remaining = Math.max(0, objective.remaining - (counts.get(objective.kind) || 0));
        }
        const bridge = this.state.bridge;
        if (bridge.energyMode === 'target-pieces') charge = counts.get(bridge.bridgeTarget!) || 0;
        bridge.energy = Math.min(bridge.threshold, bridge.energy + charge);
        bridge.activated = bridge.energy >= bridge.threshold;
        const activated = this.openBridge();
        this.mechanicRules?.beforeRefill?.(this.state);
        const moves = this.fill();
        if (this.mechanicRules?.afterRefill) {
            // Delivery removes cargo at exits. Refill those vacancies in the same saved transaction.
            for (let pass = 0; pass <= this.state.cells.length; pass++) {
                mechanicProgress.push(...this.mechanicRules.afterRefill(this.state));
                if (!this.state.cells.some(cell => cell.active && !cell.obstacle && !cell.fixture && !cell.piece && !cell.cargo)) break;
                if (pass === this.state.cells.length) throw new Error('Garden settlement did not stabilize.');
                moves.push(...this.fill());
            }
        }
        const completed = this.state.objectives.every(item => item.remaining === 0) && (!this.state.bridgeRequired || bridge.activated)
            && (!this.state.crateObjective || this.state.crateObjective.remaining === 0)
            && (!this.state.iceObjective || this.state.iceObjective.remaining === 0)
            && (!this.state.mechanic || this.mechanicRules!.complete(this.state.mechanic, this.state));
        this.state.status = completed ? 'won' : this.state.steps === 0 ? 'lost' : 'ready';
        const reshuffled = this.state.status === 'ready' ? ensurePlayable(this.state, this.random) : false;
        const generated: NonNullable<MoveResult['generated']> = [];
        for (const award of awards) {
            const candidates = this.state.cells.filter(cell => cell.active && cell.piece && !cell.piece.effect && !isFrozen(this.state, cell));
            if (!candidates.length) break;
            const target = candidates[this.random.index(candidates.length)];
            target.piece!.effect = award.effect;
            generated.push({ ...award, target: target.id, pieceId: target.piece!.id });
        }
        this.saveRandomState();
        return { accepted: true, cleared: [...cleared], activated, moves, reshuffled, score,
            ...(damagedCovers.length ? { damagedCovers } : {}),
            ...(damagedObstacles.length ? { damagedObstacles } : {}),
            ...(mechanicProgress.length ? { mechanicProgress } : {}),
            ...(plan ? { generated, triggered: plan.triggered, pieceScores: plan.pieceScores,
                energySources: spendMove && (!['local-v5', 'local-v6', 'local-v7'].includes(this.state.rulesVersion) || this.state.bridge.cells.length > 0) ? (bridge.energyMode === 'target-pieces' ? targetEnergySources : [...path]) : [] } : {}) };
    }

    private openBridge(): CellId[] {
        const activated: CellId[] = [];
        const opened = this.state.bridge.cells.slice(0, bridgeOpenCount(this.state.bridge));
        if (this.state.mechanic) opened.push(...this.mechanicRules!.openedCells(this.state.mechanic));
        for (const id of opened) {
            const cell = getCell(this.state, id);
            if (cell && !cell.active) { cell.active = true; activated.push(id); }
        }
        return activated;
    }

    /** A preview convenience, deliberately separate from a paid/consumable item. */
    shuffle(): boolean {
        if (this.state.status !== 'ready') return false;
        const cells = this.state.cells.filter(cell => cell.active && cell.piece && !isGravityPinned(this.state, cell));
        const pieces = cells.map(cell => cell.piece);
        this.random.shuffle(pieces);
        cells.forEach((cell, index) => cell.piece = pieces[index]);
        ensurePlayable(this.state, this.random);
        this.saveRandomState();
        return true;
    }

    private newKind(): PieceKind {
        // Small, explicit target assistance; it consumes the same deterministic random stream.
        const pending: CollectObjective[] = this.state.objectives.filter(item => item.remaining > 0);
        if (pending.length > 0 && this.random.next() < (this.state.targetAssist ?? 0.35)) {
            return pending[this.random.index(pending.length)].kind;
        }
        return this.state.kinds[this.random.index(this.state.kinds.length)];
    }

    private fill(): PieceMove[] {
        const moves: PieceMove[] = [];
        // Stationary cells divide the column. Replacements under a remaining net appear in place.
        for (const cell of this.state.cells) if (cell.active && isGravityPinned(this.state, cell) && !cell.piece)
            cell.piece = { id: this.state.nextPieceId++, kind: this.newKind() };
        for (const segment of gravitySegments(this.state)) {
            const survivors = segment.filter(cell => cell.piece || cell.cargo).map(cell => ({ piece: cell.piece, cargo: cell.cargo, from: cell.id }));
            segment.forEach(cell => { cell.piece = null; delete cell.cargo; });
            for (let index = 0; index < segment.length; index++) {
                const cell = segment[index];
                const survivor = survivors[index];
                if (survivor?.cargo) { cell.cargo = survivor.cargo; continue; }
                cell.piece = survivor?.piece || { id: this.state.nextPieceId++, kind: this.newKind() };
                if (!survivor || survivor.from !== cell.id) {
                    moves.push({ pieceId: cell.piece.id, from: survivor?.from || null, to: cell.id, kind: cell.piece.kind });
                }
            }
        }
        return moves;
    }

    private saveRandomState(): void {
        this.state.randomState = this.random.getState();
    }
}
