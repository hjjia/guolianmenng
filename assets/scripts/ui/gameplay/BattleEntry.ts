import { inlineAppleLesson } from '../../gameplay/levels/fruit/OrchardOpening';
import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { parseGardenLevelId } from '../../gameplay/levels/WorldCatalog';
import { worldReadyBattle } from '../../gameplay/levels/WorldRoutes';
import { currentRunInfo } from '../../gameplay/application/DeferredBattle';
import { sys } from 'cc';
import type { LocalPlaySession, LocalPlayProfile, PlayLevel } from '../../gameplay/application/LocalPlaySession';
import { shouldExplainBattle } from '../../gameplay/application/BattleLessons';
import { markGardenBattle } from './GardenMapModel';
import { loadAdventureScene, preloadAdventureScene, prepareBattle } from './SceneNavigation';
import { AdventurePreferences, rememberGarden, savePreferences } from './controllers/AdventurePreferences';

/** Only unfamiliar rules get an introduction; practice and appearance changes play normally. */
export function needsBattleIntro(level: PlayLevel, profile: LocalPlayProfile, preferences?: AdventurePreferences): boolean {
    return !inlineAppleLesson(level) && shouldExplainBattle(level,profile,preferences?.seenBattleLessons,preferences?.battleGuideSeen);
}

/** Shared explicit start/resume path for map buttons. Preload before changing the attempt. */
export async function enterBattle(app: LocalPlaySession, preferences: AdventurePreferences, levelId: string,
    directPlay: boolean, isCurrent: () => boolean): Promise<void> {
    if (!app.canEnter(levelId)) throw new Error('关卡尚未开放。');
    const before = app.snapshot(), garden = parseGardenLevelId(levelId);
    const current = garden ? worldReadyBattle(garden.gardenId,before) : currentRunInfo(before);
    const resuming = current?.board.status === 'ready' && current.context.levelId === levelId;
    const preview = resuming ? app.level(levelId) : app.previewLevel(levelId);
    const dialogs: string[] = [];
    if (!preferences.battleGuideSeen && preview && !inlineAppleLesson(preview)) dialogs.push('BattleGuide');
    if (preview && (!resuming || preferences.introRunId !== current.context.runId)
        && needsBattleIntro(preview, before,preferences)) dialogs.push('Intro');
    await Promise.all([preloadAdventureScene('Battle'), prepareBattle(levelId, preview, dialogs)]);
    if (!isCurrent()) return;
    const context = await gameTransaction(app, () => app.resumeOrStart(levelId));
    const profile = app.snapshot();
    markGardenBattle(sys.localStorage, profile);
    preferences.location = 'game';
    if (garden && !context.side) rememberGarden(preferences, context.worldId, context.chapterId);
    // A map session defers the board even after a cloud-confirmed start. The
    // command result is the confirmed run identity for both start and resume.
    if (!needsBattleIntro(app.level(levelId)!, profile,preferences)) preferences.introRunId = context.runId;
    savePreferences(sys.localStorage, preferences);
    await loadAdventureScene('Battle');
}

/** Optional orchard modes preserve the unfinished main board in the same archive transaction. */
export async function enterOrchardBattle(app: LocalPlaySession, preferences: AdventurePreferences,
    mode: 'harvest' | 'daily', isCurrent: () => boolean): Promise<void> {
    await preloadAdventureScene('Battle'); if (!isCurrent()) return;
    await gameTransaction(app, () => app.startOrchardChallenge(mode)); markGardenBattle(sys.localStorage, app.snapshot());
    preferences.location = 'game'; savePreferences(sys.localStorage, preferences); await loadAdventureScene('Battle');
}
