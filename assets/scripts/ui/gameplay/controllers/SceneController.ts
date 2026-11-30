import { gameTransaction } from '../../../gameplay/application/GameTransactions';
import { gameStorage } from '../GameAccountRuntime';
import { clearAtlasVisit } from '../AtlasMapModel';
import { AudioSource, game, Game, Label, Node, director, sys, view } from 'cc';
import { LocalPlaySession } from '../../../gameplay/application/LocalPlaySession';
import { activeCampaign, localLevel, LOCAL_LEVELS, LocalLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import { gardenWorld } from '../../../gameplay/levels/WorldCatalog';
import { GameDialogs, DialogKind, DialogVariant } from '../GameDialogs';
import { GameplayTheme, GameplayUIArt } from '../GameplayAssets';
import { gameText, GameTextKey } from '../GameText';
import { button, installGameSkin, text } from '../GameUI';
import { alignEditorUI, markEditorUI } from '../EditorUI';
import { adventureAssets, AdventureScene, loadAdventureScene, preloadAdventureScene } from '../SceneNavigation';
import { SettingsDialog } from '../dialogs/SettingsDialog';
import { JourneyDialog } from '../dialogs/JourneyDialog';
import { LockedGardenDialog } from '../dialogs/LockedGardenDialog';
import { showStaminaEmpty } from '../dialogs/StaminaEmptyDialog';
import type { BattleDialogContext, SceneDialogContext } from '../dialogs/DialogContext';
import { AdventurePreferences, loadPreferences, savePreferences } from './AdventurePreferences';
import { configureSceneEnvironment } from './SceneEnvironment';
import { AdventureMusic } from '../AdventureMusic';
/** Shared page lifetime and application commands. Map and battle views belong to subclasses. */
export abstract class SceneController implements SceneDialogContext {
    readonly assets = adventureAssets;
    app!: LocalPlaySession;
    dialogs!: GameDialogs;
    art!: GameplayUIArt;
    audio!: AudioSource;
    loading!: Label;
    preferences: AdventurePreferences = loadPreferences(sys.localStorage);
    busy = true;
    alive = true;
    modalVersion = 0;
    private dialogLoading=false;
    abstract readonly location: 'game' | 'map';
    get currentArt(): GameplayUIArt { return this.art; }
    get battle(): BattleDialogContext | null { return null; }
    get level(): LocalLevel { return this.app.level(this.app.snapshot().activeRun!.context.levelId)! as LocalLevel; }
    private readonly settingsDialog = new SettingsDialog(this);
    private readonly journeyDialog = new JourneyDialog(this);
    private readonly lockedDialog = new LockedGardenDialog(this);
    constructor(readonly node: Node, readonly sceneKind: AdventureScene) { }
    onLoad(): void {
        const authored = this.node.getChildByName(this.sceneKind === 'Battle' ? 'BattleHUD' : this.sceneKind + 'UI');
        if (authored)
            authored.name = this.sceneKind === 'Battle' ? 'GameplayHUD' : 'WorldNavigation';
        configureSceneEnvironment();
        markEditorUI(this.node);
        this.audio = this.node.addComponent(AudioSource);
        this.dialogs = new GameDialogs(this.node);
        this.loading = text('LoadingMessage', this.node, this.t('loading'), 0, 0, 24, 620);
        game.on(Game.EVENT_HIDE, this.onHide, this);
        game.on(Game.EVENT_SHOW, this.resize, this);
        view.on('canvas-resize', this.resize, this);
    }
    async start(): Promise<void> {
        this.modalVersion++;
        this.dialogLoading=false;
        this.busy = true;
        this.dialogs.close();
        this.loading.string = this.t('loading');
        this.loading.node.active = true;
        let archiveReady = false;
        try {
            this.app = this.browseSession();
            this.app.restoreBattle();
            archiveReady = true;
            if (!this.app.snapshot().activeRun)
                await gameTransaction(this.app, () => this.app.start(LOCAL_LEVELS[0].id));
            await this.initializeScene();
            if (!this.alive)
                return;
            this.loading.node.active = false;
            this.busy = false;
            await this.afterReady();
        }
        catch (error) {
            if (!this.alive)
                return;
            this.busy = false;
            this.loading.node.active = false;
            console.warn('[GameplayScreen] 初始化未完成，保留存档并提供重试。', error);
            const panel = this.dialogs.open('error', 390, 'load-error');
            const title = archiveReady ? this.t('loadArtError') : this.t('loadError');
            const note = this.t(archiveReady ? 'loadBattleRetryNote' : 'loadArchiveRetryNote');
            this.dialogs.title(panel, 'ErrorTitle', title, 26);
            if (this.dialogs.current) {
                this.dialogs.content.text('ErrorNote', note);
                this.dialogs.content.button('RetryLoad', this.t('tryAgain'), () => { if (!this.busy) void this.start(); });
            } else {
                this.dialogs.paragraph(panel, 'ErrorNote', note, 0);
                button('RetryLoad', panel, this.t('tryAgain'), 0, -107, 468, 92, () => { if (!this.busy) void this.start(); }, { primary: true });
            }
            this.dialogs.dismiss(panel, () => { void this.exitLoadError(archiveReady ? 'AtlasMap' : 'Launch'); });
        }
    }
    private async exitLoadError(target: 'AtlasMap' | 'Launch'): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        try {
            await preloadAdventureScene(target);
            if (!this.alive) return;
            await loadAdventureScene(target);
            if (target === 'AtlasMap') {
                this.preferences.location = 'map';
                this.savePreferences();
            }
        } catch (error) {
            if (!this.alive) return;
            this.busy = false;
            console.warn('[GameplayScreen] 未能退出加载失败界面', error);
        }
    }
    onDestroy(): void {
        this.alive = false;
        this.modalVersion++;
        game.off(Game.EVENT_HIDE, this.onHide, this);
        game.off(Game.EVENT_SHOW, this.resize, this);
        view.off('canvas-resize', this.resize, this);
        this.disposeScene();
    }
    protected browseSession():LocalPlaySession {return LocalPlaySession.browse(gameStorage(),activeCampaign());}
    protected abstract initializeScene(): Promise<void>;
    protected abstract afterReady(): Promise<void>;
    protected abstract activateLevel(theme: GameplayTheme, art: GameplayUIArt, directPlay?: boolean): Promise<void>;
    protected abstract disposeScene(): void;
    abstract refreshView(): void;
    abstract syncInput(): void;
    abstract message(value: string): void;
    cancelHammer(): void { }
    setSound(enabled: boolean): void { AdventureMusic.configure(enabled); }
    protected onHide(): void { }
    t(key: GameTextKey, values?: Record<string, string | number>): string { return gameText(this.preferences.language, key, values); }
    savePreferences(): boolean { return savePreferences(sys.localStorage, this.preferences); }
    openPause(): void { this.prepareDialog(['Settings'],()=>this.settingsDialog.show()); }
    showProfile(back?: () => void): void { this.prepareDialog(['Profile','Reset'],()=>this.journeyDialog.show(back)); }
    showLockedArea(id: string): void { this.prepareDialog(['Locked'],()=>this.lockedDialog.show(id)); }
    /** Cached dialogs open synchronously; a first visit loads only its own template. */
    protected prepareDialog(names:readonly string[],show:()=>void,fallback?:()=>void):void{
        if(!this.alive||this.busy)return;
        if(this.assets.dialogsReady(names)){show();return;}
        const version=++this.modalVersion;
        this.dialogLoading=true;this.busy=true;this.loading.node.active=true;this.syncInput();
        void this.assets.editorUI('battle',names).then(()=>{
            if(!this.alive||version!==this.modalVersion)return;
            this.dialogLoading=false;this.busy=false;this.loading.node.active=false;show();
        }).catch(error=>{
            if(!this.alive||version!==this.modalVersion)return;
            this.dialogLoading=false;this.busy=false;this.loading.node.active=false;this.syncInput();
            if(fallback)fallback();else this.message(this.t('loadArtError'));
            console.warn('[GameplayScreen] 弹框资源加载失败，可重试。',error);
        });
    }
    openDialog(kind: DialogKind, height: number, variant?: DialogVariant): Node {
        this.cancelHammer();
        this.modalVersion++;
        installGameSkin(this.currentArt);
        this.dialogs.skinOverride = null;
        const panel = this.dialogs.open(kind, height, variant);
        this.syncInput();
        return panel;
    }
    closeDialog(): void {
        this.modalVersion++;
        if(this.dialogLoading){this.dialogLoading=false;this.busy=false;this.loading.node.active=false;}
        this.dialogs.close();this.syncInput();
    }
    protected resize(): void {
        this.refreshView();
        if (this.dialogs.root.active) {
            this.dialogs.layout();
            this.dialogs.root.setSiblingIndex(this.node.children.length - 1);
        }
        alignEditorUI(this.node);
    }
    async navigateMap(worldId: string | null): Promise<void> {
        if (this.busy)
            return;
        this.busy = true;
        try {
            if (worldId) {
                const world = gardenWorld(worldId);
                await this.assets.skin(world.themeId);
            }
            if (!this.alive)
                return;
            this.preferences.location = 'map';
            this.preferences.mapWorldId = worldId || '';
            this.preferences.mapDistrictId = '';
            this.savePreferences();
            await loadAdventureScene('AtlasMap');
        }
        catch (error) {
            if (this.alive) {
                this.busy = false;
                this.message(this.t('loadArtError'));
                console.warn('[SceneNavigation] Map resources unavailable', error);
            }
        }
    }
    async returnToMap(worldId: string | null = this.level.worldId): Promise<void> {
        if (this.busy)
            return;
        this.cancelHammer();
        await this.navigateMap(worldId);
    }
    async startLevel(levelId: string, directPlay = false): Promise<void> {
        if (this.busy)
            return;
        this.busy = true;
        let artworkReady = false;
        try {
            const level = this.app.level(levelId);
            if (!level || !this.app.canEnter(levelId))
                throw new Error('Level is unavailable');
            const preview = this.app.previewLevel(levelId)!;
            const [theme, art] = await Promise.all([this.assets.theme(level.defaultThemeId, preview.piecePalette),
                this.assets.battleSkin(level.defaultThemeId, preview.board.mechanic?.kind)]);
            if (!this.alive)
                return;
            artworkReady = true;
            await gameTransaction(this.app, () => this.app.start(levelId));
            await this.activateLevel(theme, art, directPlay);
        }
        catch (error) {
            console.warn('[BattleStart] 关卡未能开始。', { levelId, phase: artworkReady ? 'start-or-render' : 'resources' }, error);
            if (this.alive) {
                this.busy = false;
                if (this.location === 'map')
                    this.closeDialog();
                if (error instanceof Error && error.message.startsWith('体力不足')) {
                    this.closeDialog();
                    void showStaminaEmpty(this, {
                        back: () => { void (this.battle?.returnToLevelMap() || this.returnToMap()); },
                        continueGame: () => { void this.startLevel(levelId, true); },
                    });
                } else this.message(this.t(artworkReady ? 'savingError' : 'loadArtError'));
            }
        }
    }
    protected resetScene(): string { return 'Launch'; }
    async resetLocalProgress(): Promise<void> {
        await this.app.clearLocalCache(); clearAtlasVisit(sys.localStorage);
        this.preferences = loadPreferences(sys.localStorage);
        this.savePreferences();
        this.busy = true;
        this.syncInput();
        director.loadScene(this.resetScene());
    }
}
