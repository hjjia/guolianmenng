import type { GardenMechanicDefinition, GardenMechanicState, MechanicProgress } from '../mechanics/MechanicTypes';

/** Pure gameplay data. Row zero is the bottom row; no Cocos nodes are stored here. */
export type CellId = string;
export type PieceKind = 'red' | 'yellow' | 'orange' | 'pink' | 'purple' | 'green' | 'blue';
export type SessionStatus = 'ready' | 'won' | 'lost';
export type SpecialEffect = 'horizontal' | 'vertical' | 'cross' | 'burst';

export interface PieceState {
    id: number;
    kind: PieceKind;
    effect?: SpecialEffect;
}

export interface CellState {
    id: CellId;
    row: number;
    col: number;
    active: boolean;
    piece: PieceState | null;
    /** Blocking objects occupy terrain without becoming connectable pieces. */
    obstacle?: { kind: 'crate' | 'fence' | 'rock'; hp: 1 | 2 | 3 };
    /** Cover semantics are versioned separately; freezeIce pins ice pieces until thawed. */
    cover?: { kind: 'ice' | 'shell' | 'bramble'; hp: 1 | 2 };
    /** A stationary garden fixture occupies terrain independently of pieces and destructible obstacles. */
    fixture?: string;
    /** Colorless delivery cargo shares gravity with pieces, but cannot be selected or cleared. */
    cargo?: string;
}

export interface BridgeState {
    id: string;
    threshold: number;
    energy: number;
    activated: boolean;
    cells: CellId[];
    mode?: 'progressive';
    energyMode?: 'connection-bands' | 'target-pieces';
    bridgeTarget?: PieceKind;
}

export interface CollectObjective {
    kind: PieceKind;
    required: number;
    remaining: number;
}

export interface BoardState {
    schemaVersion: 1;
    rulesVersion: 'prototype-v1' | 'local-v2' | 'local-v3' | 'local-v4' | 'local-v5' | 'local-v6' | 'local-v7';
    levelId: string;
    rows: number;
    cols: number;
    cells: CellState[];
    kinds: PieceKind[];
    objectives: CollectObjective[];
    crateObjective?: { required: number; remaining: number };
    iceObjective?: { required: number; remaining: number };
    mechanic?: GardenMechanicState;
    bridge: BridgeState;
    steps: number;
    score: number;
    turn: number;
    nextPieceId: number;
    randomState: number;
    /** Explicit per-attempt refill policy; absence preserves the historical 35% assistance. */
    targetAssist?: number;
    freezeIce?: true;
    /** Netted animals remain selectable, but stay in their cell until its net is removed. */
    pinNets?: true;
    status: SessionStatus;
    bridgeRequired?: boolean;
    /** Completed harvest conversion; actual player turns remain separate from bonus steps. */
    victoryBonus?: { spentSteps: number; score: number };
    /** One rewarded continuation. Unused gifted steps never generate victory bonus points. */
    adSteps?: 3;
    discardedSteps?: number;
}

export interface LevelDefinition {
    rulesVersion?: 'local-v2' | 'local-v3' | 'local-v4' | 'local-v5' | 'local-v6' | 'local-v7';
    id: string;
    rows: number;
    cols: number;
    steps: number;
    kinds: PieceKind[];
    inactiveCells: CellId[];
    bridgeCells: CellId[];
    bridgeThreshold: number;
    energyMode?: 'connection-bands' | 'target-pieces';
    bridgeTarget?: PieceKind;
    bridgeChargeThreshold?: number;
    requireBridge?: boolean;
    objectives: Array<{ kind: PieceKind; count: number }>;
    obstacles?: Array<{ kind?: 'crate' | 'fence' | 'rock'; cell: CellId; hp: 1 | 2 | 3 }>;
    clearCrates?: boolean;
    covers?: Array<{ kind?: 'ice' | 'shell' | 'bramble'; cell: CellId; hp: 1 | 2 }>;
    clearIce?: boolean;
    openingPieces?: Array<{ cell: CellId; kind: PieceKind }>;
    mechanic?: GardenMechanicDefinition;
    targetAssist?: number;
    /** New orchard ice blocks input and gravity; absent in historical levels and other covers. */
    freezeIce?: true;
    /** Explicit new-forest policy; absence preserves historical bramble gravity. */
    pinNets?: true;
}

/** Compatibility for the historical rules preview. Active gameplay uses LevelDefinition. */
export type PrototypeLevelDefinition = LevelDefinition;

export interface PieceMove {
    pieceId: number;
    from: CellId | null;
    to: CellId;
    kind: PieceKind;
}

export interface MoveResult {
    accepted: boolean;
    reason?: string;
    cleared: CellId[];
    activated: CellId[];
    moves: PieceMove[];
    reshuffled: boolean;
    score: number;
    generated?: Array<{ source: CellId; target: CellId; pieceId: number; effect: SpecialEffect }>;
    triggered?: Array<{ cell: CellId; effect: SpecialEffect }>;
    pieceScores?: Array<{ cell: CellId; value: number }>;
    energySources?: CellId[];
    damagedObstacles?: Array<{ cell: CellId; before: 1 | 2 | 3; remaining: 0 | 1 | 2 }>;
    damagedCovers?: Array<{ cell: CellId; before: 1 | 2; remaining: 0 | 1 }>;
    mechanicProgress?: MechanicProgress[];
    victory?: VictoryBonusPlan;
}

/** Presentation instructions from one deterministic transaction; playback never awards points. */
export interface VictoryBonusPlan {
    opening: BoardState;
    conversions: Array<{ remaining: number; target: CellId | null; effect: SpecialEffect }>;
    waves: Array<{ delay: number; cleared: CellId[]; triggered: NonNullable<MoveResult['triggered']>;
        pieceScores: NonNullable<MoveResult['pieceScores']>; score: number }>;
    score: number;
}

/** Legacy runs open all at once; local-v2 grows a deterministic prefix of the configured path. */
export function bridgeOpenCount(bridge: BridgeState): number {
    return bridge.mode === 'progressive' ? Math.floor(bridge.energy * bridge.cells.length / bridge.threshold)
        : bridge.activated ? bridge.cells.length : 0;
}

export function cellId(row: number, col: number): CellId {
    return `r${row}c${col}`;
}

export function copyBoard(state: BoardState): BoardState {
    return JSON.parse(JSON.stringify(state)) as BoardState;
}
