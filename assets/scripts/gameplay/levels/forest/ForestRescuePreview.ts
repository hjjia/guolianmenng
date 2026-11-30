import type { LocalLevel } from '../LocalLevelCatalog';
import type { LevelDefinition } from '../../model/BoardState';
import { generateGardenLevel } from '../InfiniteGardenLevels';
import type { LocalPlayProfile } from '../../application/LocalPlaySession';
import type { BoardState } from '../../model/BoardState';
import { validateSnapshot } from '../../LevelSession';

/** The earlier all-anchors experiment remains archived under its own key. */
export const FOREST_RESCUE_PREVIEW_SAVE_KEY = 'guolianmeng.forest-rescue-route-preview.v1';

/** Hand-authored trial boards. Published campaign candidates and their retry definitions stay immutable. */
export function forestRescuePreviewLevel(id: string): LocalLevel | undefined {
    const match = /^pet\.intro\.00([123])$/.exec(id);
    if (!match) return;
    const stage = Number(match[1]), base = generateGardenLevel('chapter.pet.intro', stage);
    const animals = stage === 3
        ? [{ id: 'friend.left', cell: 'r5c1', appearance: 'red' as const, enclosure: ['r6c1', 'r5c0', 'r5c2', 'r4c1'] },
            { id: 'friend.right', cell: 'r5c5', appearance: 'yellow' as const, enclosure: ['r6c5', 'r5c4', 'r5c6', 'r4c5'] }]
        : [{ id: 'friend', cell: 'r5c3', appearance: 'red' as const, enclosure: ['r6c3', 'r5c2', 'r5c4', 'r4c3'] }];
    const trails = stage === 3
        ? ['r5c1', 'r4c1', 'r3c1', 'r2c1', 'r1c1', 'r1c2', 'r1c3', 'r1c4', 'r1c5', 'r2c5', 'r3c5', 'r4c5', 'r5c5', 'r0c3']
        : ['r5c3', 'r4c3', 'r3c3', 'r2c3', 'r1c3', 'r0c3'];
    const board: LevelDefinition = { id, rulesVersion: 'local-v7', rows: 8, cols: 7, steps: stage === 3 ? 20 : 14,
        kinds: ['red', 'yellow', 'pink', 'green', 'purple'], objectives: [], targetAssist: 0,
        inactiveCells: ['r0c0', 'r0c6', 'r7c0', 'r7c6', ...(stage === 2 ? ['r3c3'] : [])],
        bridgeCells: stage === 2 ? ['r3c3'] : [], bridgeThreshold: stage === 2 ? 4 : 99,
        energyMode: 'connection-bands',
        obstacles: [...animals.flatMap(animal => animal.enclosure.map(cell => ({ cell, kind: 'fence' as const, hp: 1 as const }))),
            { cell: stage === 3 ? 'r1c3' : 'r2c3', kind: 'rock', hp: 1 }],
        ...(stage === 1 ? { openingPieces: ['r4c4', 'r3c4', 'r3c5'].map(cell => ({cell,kind:'red' as const})) } : {}),
        mechanic: { kind: 'forest-rescue', clearTrails: true, camp: 'r0c3', trails, animals: animals.map(animal => ({...animal,vines:1 as const})),
            ...(stage === 1 ? { guide: ['r4c4', 'r3c4', 'r3c5'] } : {}) },
    };
    return { ...base, seed: 2026112500 + stage, prerequisiteLevelId: stage > 1 ? 'pet.intro.00' + (stage - 1) : undefined,
        title: { zh: stage === 1 ? '清路接伙伴' : stage === 2 ? '搭桥接伙伴' : '两位伙伴回家',
            en: stage === 1 ? 'Open a way home' : stage === 2 ? 'Bridge the way home' : 'Two friends need help' },
        fixedOpening: true, rewards: { firstClearCoins: 0, replayCoins: 0, firstClearExperience: 0 }, board };
}

/** Completed attempts keep their original route-only definition until explicitly replayed. */
export function legacyForestRescuePreviewLevel(id: string): LocalLevel | undefined {
    const level = forestRescuePreviewLevel(id);
    if (level?.board.mechanic?.kind === 'forest-rescue') for (const animal of level.board.mechanic.animals) delete animal.vines;
    return level;
}

/** Add real vine state to unfinished trials without changing their board, moves, seed or inventory. */
export function migrateForestRescuePreview(profile: LocalPlayProfile): string | undefined {
    if (!profile || profile.schemaVersion !== 1) return;
    const upgrade = (board: BoardState | undefined): boolean => {
        if (!board || board.status !== 'ready' || board.mechanic?.kind !== 'forest-rescue' || board.mechanic.vines !== undefined) return false;
        const current = forestRescuePreviewLevel(board.levelId), legacy = legacyForestRescuePreviewLevel(board.levelId);
        if (!current || !legacy || !validateSnapshot(board, legacy.board) || current.board.mechanic?.kind !== 'forest-rescue') return false;
        const state = board.mechanic;
        state.animals = JSON.parse(JSON.stringify(current.board.mechanic.animals));
        state.vines = Object.fromEntries(state.animals.map(animal => [animal.id, state.rescued.includes(animal.id) ? 0 : animal.vines!]));
        return true;
    };
    let changed = upgrade(profile.activeRun?.board);
    for (const run of Object.values(profile.suspendedRuns || {})) if (upgrade(run?.board)) changed = true;
    const opening = profile.initialBoard;
    if (opening && upgrade(opening.board)) {
        opening.definition = JSON.parse(JSON.stringify(forestRescuePreviewLevel(opening.levelId)!.board)); changed = true;
    }
    return changed ? 'before-independent-vines' : undefined;
}
