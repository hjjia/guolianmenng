import type { LocalPlayProfile } from './LocalPlaySession';
import type { LocalLevel } from '../levels/LocalLevelCatalog';
import type { BoardState, LevelDefinition } from '../model/BoardState';
import { validateSnapshot } from '../LevelSession';
import { companionLevel } from '../levels/CompanionCampaign';
import { generateGardenLevel } from '../levels/InfiniteGardenLevels';
import { migrateIntroWorldRoutes } from './IntroWorldRouteMigration';

/** Retain the V13 geometry and paid run identity while teaching its new independent rescue condition. */
export function upgradeForestRescueDefinition(definition: LevelDefinition): LevelDefinition {
    const next = JSON.parse(JSON.stringify(definition)) as LevelDefinition;
    if (next.mechanic?.kind !== 'forest-rescue' || next.mechanic.animals.some(animal => animal.vines !== undefined)) return next;
    for (const animal of next.mechanic.animals) animal.vines = 1;
    // Existing attempts receive a small buffer for the newly required adjacent clear and its setup.
    next.steps += next.mechanic.animals.length * 2;
    return next;
}

function frozenV13Level(id: string, profile: LocalPlayProfile): LocalLevel | undefined {
    const ref = profile.otherGardens?.recipes[id];
    if (ref?.version !== 13 || !ref.companion || !/^pet\.intro\.[0-9]+$/.test(id)) return;
    return companionLevel(generateGardenLevel('chapter.pet.intro', Number(id.split('.').pop())), ref);
}

/** Restoration adapter only; new attempts use the current production candidate family. */
export function restoredForestRescueLevel(id: string, board: BoardState, profile?: LocalPlayProfile): LocalLevel | undefined {
    if (!profile || board.mechanic?.kind !== 'forest-rescue' || !board.mechanic.vines) return;
    const level = frozenV13Level(id, profile);
    return level && {...level,board:upgradeForestRescueDefinition(level.board)};
}

export function migrateForestRescue(profile: LocalPlayProfile): string | undefined {
    if (!profile || profile.schemaVersion !== 1) return;
    let changed = false;
    const upgrade = (board: BoardState | undefined): void => {
        if (!board || board.status !== 'ready' || board.mechanic?.kind !== 'forest-rescue' || board.mechanic.vines !== undefined) return;
        const level = frozenV13Level(board.levelId, profile);
        if (!level || !validateSnapshot(board,level.board)) return;
        const definition = upgradeForestRescueDefinition(level.board), state = board.mechanic;
        if (definition.mechanic?.kind !== 'forest-rescue') return;
        state.animals = JSON.parse(JSON.stringify(definition.mechanic.animals));
        state.vines = Object.fromEntries(state.animals.map(animal => [animal.id,state.rescued.includes(animal.id)?0:animal.vines!]));
        board.steps += definition.steps - level.board.steps;
        if (!validateSnapshot(board,definition)) throw Error('森林救援存档升级后未通过验证，请保留原存档。');
        changed = true;
    };
    upgrade(profile.activeRun?.board);
    for (const run of Object.values(profile.suspendedRuns || {})) upgrade(run?.board);
    const opening = profile.initialBoard;
    if (opening && profile.otherGardens?.recipes[opening.levelId]?.version === 13
        && opening.definition?.mechanic?.kind === 'forest-rescue' && !opening.definition.mechanic.animals.some(animal=>animal.vines!==undefined)) {
        const before = JSON.parse(JSON.stringify(opening.board)) as BoardState;
        upgrade(opening.board);
        if (opening.board.mechanic?.kind === 'forest-rescue' && opening.board.mechanic.vines) opening.definition = upgradeForestRescueDefinition(opening.definition);
        else opening.board = before;
    }
    return changed ? 'before-forest-rescue-v14' : undefined;
}

export function migrateCurrentWorldRoutes(profile: LocalPlayProfile): string | undefined {
    const previous = migrateIntroWorldRoutes(profile), rescue = migrateForestRescue(profile);
    return previous || rescue;
}
