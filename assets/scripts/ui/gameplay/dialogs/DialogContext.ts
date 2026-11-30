import type { Node } from 'cc';
import type { LocalPlaySession, RunSettlement } from '../../../gameplay/application/LocalPlaySession';
import type { InventoryId } from '../../../gameplay/application/FeatureEconomy';
import type { LocalLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import type { AdventurePreferences } from '../controllers/AdventurePreferences';
import type { GameDialogs, DialogKind, DialogVariant } from '../GameDialogs';
import type { GameplayTheme, GameplayUIArt } from '../GameplayAssets';
import type { GameplayHud } from '../GameplayHud';
import type { GameTextKey } from '../GameText';
/** Dialogs receive data and explicit page actions, never an untyped bag of controller fields. */
export interface SceneDialogContext {
    readonly node: Node;
    readonly app: LocalPlaySession;
    readonly art: GameplayUIArt;
    readonly currentArt: GameplayUIArt;
    readonly dialogs: GameDialogs;
    readonly preferences: AdventurePreferences;
    readonly level: LocalLevel;
    readonly location: 'game' | 'map';
    readonly alive: boolean;
    readonly busy: boolean;
    readonly modalVersion: number;
    readonly battle: BattleDialogContext | null;
    t(key: GameTextKey, values?: Record<string, string | number>): string;
    openDialog(kind: DialogKind, height: number, variant?: DialogVariant): Node;
    closeDialog(): void;
    openPause(): void;
    showProfile(back?: () => void): void;
    savePreferences(): boolean;
    setSound(enabled: boolean): void;
    refreshView(): void;
    message(value: string): void;
    resetLocalProgress(): Promise<void>;
    startLevel(levelId: string, directPlay?: boolean): Promise<void>;
    returnToMap(worldId?: string | null): Promise<void>;
}
/** Common information panels need no battle-start command or scene resource controller. */
export type CommonDialogContext = Pick<SceneDialogContext, 'app' | 'currentArt'
    | 'dialogs' | 'preferences' | 'level' | 'location' | 'alive' | 'busy' | 'modalVersion' | 'battle'
    | 't' | 'openDialog' | 'closeDialog' | 'openPause' | 'showProfile' | 'savePreferences' | 'setSound'
    | 'refreshView' | 'resetLocalProgress' | 'returnToMap' | 'message'>;
export interface BattleDialogContext extends SceneDialogContext {
    returnToLevelMap(): Promise<void>;
    readonly theme: GameplayTheme;
    readonly hud: GameplayHud;
    showResult(): void;
    offerWorldExperience(continueAdventure:()=>void):void;
    openCampFromResult(): Promise<void>;
    showIntro(): void;
    showChapterComplete(): void;
    confirmRestart(): void;
    showShop(id: InventoryId): void;
    goalIcons(parent: Node, y: number): void;
    rewardAnimation(result: RunSettlement): void;
    watchRewardedAd(placement: 'continue' | 'stamina'): Promise<void>;
    showContinuationConfirmation(cancelled?: boolean): void;
}
