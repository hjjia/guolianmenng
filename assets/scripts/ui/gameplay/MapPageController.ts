import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { PLAYER_IDENTITY_CHANGED, gameAccount, gameStorage, observeGameSync, reconcileIdleMapProgress, showAccountDiagnostics } from './GameAccountRuntime';
import { currentRunInfo } from '../../gameplay/application/DeferredBattle';
import { _decorator, Component, Game, Node, game, isValid, sys, view } from 'cc';
import { LOCAL_PLAY_SAVE_KEY, LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { worldExperienceInvitationDue } from '../../gameplay/application/WorldExperience';
import { activeCampaign, LocalLevel, recommendedLevel } from '../../gameplay/levels/LocalLevelCatalog';
import { GARDEN_WORLDS, GARDEN_PLAYTEST, gardenWorld, gardenDistrict, gardenIsOpen, worldIsOpen } from '../../gameplay/levels/WorldCatalog';
import { GameDialogs, DialogKind, DialogVariant } from './GameDialogs';
import { GameplayUIArt } from './GameplayAssets';
import { GameTextKey, gameText } from './GameText';
import { installGameSkin } from './GameUI';
import { MapContinueView } from './MapContinueView';
import { MapHeaderView } from './MapHeaderView';
import { mapDestination } from './MapPageModel';
import { MAP_BACK, MAP_CONTINUE, MAP_PROFILE, MAP_SETTINGS, PARK_GARDEN_CLICK, MAP_PAGE_READY } from './MapUiEvents';
import { adventureAssets, loadAdventureScene, selectGardenMap } from './SceneNavigation';
import { AdventurePreferences, loadPreferences, savePreferences } from './controllers/AdventurePreferences';
import { configureSceneEnvironment } from './controllers/SceneEnvironment';
import type { CommonDialogContext } from './dialogs/DialogContext';
import { JourneyDialog } from './dialogs/JourneyDialog';
import { SettingsDialog } from './dialogs/SettingsDialog';
import { LockedGardenDialog } from './dialogs/LockedGardenDialog';
import { WorldExperienceInviteDialog } from './dialogs/WorldExperienceInviteDialog';
import { enterBattle } from './BattleEntry';
import { showStaminaEmpty, showStaminaRecovered, showStaminaOptions } from './dialogs/StaminaEmptyDialog';
import { AdventureMusic } from './AdventureMusic';
import { MapProgressMarkerView } from './MapProgressMarkerView';
import { AtlasMapView } from './AtlasMapView';
import { layoutMapSafeArea } from './SafeAreaLayout';

const { ccclass, menu } = _decorator;

/** Atlas behavior. Scene geometry stays in the authored Atlas scene and shared prefabs. */
@ccclass('MapPageController')
@menu('UI/MapPageController')
export class MapPageController extends Component implements CommonDialogContext {
    app!: LocalPlaySession;
    art!: GameplayUIArt;
    dialogs!: GameDialogs;
    preferences: AdventurePreferences = loadPreferences(sys.localStorage);
    readonly location = 'map' as const;
    readonly battle = null;
    alive = true;
    busy = false;
    modalVersion = 0;
    selectedGardenId = '';
    private header: MapHeaderView | null = null;
    private footer: MapContinueView | null = null;
    private marker: MapProgressMarkerView | null = null;
    private atlas: AtlasMapView | null = null;
    private stopObservingSync?: () => void;
    private readonly settings = new SettingsDialog(this);
    private readonly journey = new JourneyDialog(this);
    private readonly locked = new LockedGardenDialog(this);
    private readonly experienceInvite = new WorldExperienceInviteDialog(this);
    private readonly clearMessage = (): void => { this.footer?.message(''); };
    private readonly profileClick = (): void => { void this.loadInfo('profile'); };
    private readonly settingsClick = (): void => { void this.loadInfo('settings'); };
    private readonly backClick = (): void => { void this.returnToMap(null); };
    private readonly continueClick = (): void => { void this.continueAdventure(); };
    private readonly gardenClick = (id: string): void => { void this.enterGarden(id); };
    private readonly show = (): void => { this.resize(); try { this.preferences=loadPreferences(sys.localStorage);this.reloadProgress();this.scheduleExperienceReminder(); } catch { this.message(this.t('loadError')); } };
    private readonly scheduleExperienceReminder = ():void => { this.scheduleOnce(()=>{void this.offerExperienceReminder();},0); };
    private readonly resize = (): void => { layoutMapSafeArea(this.node); this.dialogs?.layout(); };

    get currentArt(): GameplayUIArt { return this.art; }
    get level(): LocalLevel {
        const profile = this.app.snapshot();
        return recommendedLevel(profile.levels, id => this.app.canEnter(id), currentRunInfo(profile)?.context.levelId, currentRunInfo(profile)?.board.status==='ready',profile);
    }

    private readonly updatePlayerIdentity = (): void => {
        if (!this.app) return;
        this.preferences = loadPreferences(sys.localStorage);
        this.refreshView();
    };

    protected onLoad(): void {
        configureSceneEnvironment();
        this.resize();
        this.header = this.getComponentInChildren(MapHeaderView);
        this.footer = this.getComponentInChildren(MapContinueView);
        this.marker = this.getComponent(MapProgressMarkerView) || this.getComponentInChildren(MapProgressMarkerView);
        this.atlas = this.getComponentInChildren(AtlasMapView);
        this.atlas?.node.on(PARK_GARDEN_CLICK, this.gardenClick, this);
        this.header?.node.on(MAP_PROFILE, this.profileClick, this);
        this.header?.node.on(MAP_SETTINGS, this.settingsClick, this);
        this.header?.node.on(MAP_BACK, this.backClick, this);
        this.footer?.node.on(MAP_CONTINUE, this.continueClick, this);
        this.node.on(MAP_PAGE_READY,this.scheduleExperienceReminder,this);
        game.on(PLAYER_IDENTITY_CHANGED, this.updatePlayerIdentity, this);
        game.on(Game.EVENT_SHOW, this.show, this);
        view.on('canvas-resize', this.resize, this);
        try {
            this.reloadProgress();
            if (gameAccount()?.mode === 'wechat' && showAccountDiagnostics() && !activeCampaign().saveKey && !gameStorage().getItem(LOCAL_PLAY_SAVE_KEY)) {
                this.message(this.preferences.language === 'en' ? 'You can play while your cloud save loads.' : '云存档尚未取回，可以先玩');
            }
        }
        catch (error) { this.busy = true; this.footer?.render(this.t('continueAdventure'), false); this.message(error instanceof Error && error.message.startsWith('体力不足') ? '体力不足，请点击体力补充' : this.t('loadError')); console.warn('[MapPageController]', error); }
        this.stopObservingSync = observeGameSync(() => { if (this.applyCloudProgress()) this.refreshView(); });
        this.scheduleExperienceReminder();
    }
    protected onDestroy(): void {
        game.off(PLAYER_IDENTITY_CHANGED, this.updatePlayerIdentity, this);
        this.alive = false; this.modalVersion++;
        this.stopObservingSync?.();
        this.node.off(MAP_PAGE_READY,this.scheduleExperienceReminder,this);
        if (this.atlas && isValid(this.atlas, true) && this.atlas.node) {
            this.atlas.rememberVisit(); this.atlas.node.off(PARK_GARDEN_CLICK, this.gardenClick, this);
        }
        if (this.header && isValid(this.header, true)) {
            this.header.node.off(MAP_PROFILE, this.profileClick, this);
            this.header.node.off(MAP_SETTINGS, this.settingsClick, this);
            this.header.node.off(MAP_BACK, this.backClick, this);
        }
        if (this.footer && isValid(this.footer, true)) this.footer.node.off(MAP_CONTINUE, this.continueClick, this);
        game.off(Game.EVENT_SHOW, this.show, this); view.off('canvas-resize', this.resize, this);
    }

    protected start(): void {
        if (GARDEN_PLAYTEST.rescue && loadPreferences(sys.localStorage).location === 'game') void this.continueAdventure();
    }

    reloadProgress(): void { this.app = LocalPlaySession.browse(gameStorage(), activeCampaign()); this.refreshView(); }

    private applyCloudProgress(): boolean {
        if (!this.alive || !this.app || this.busy || this.dialogs?.root.active || !reconcileIdleMapProgress()) return false;
        this.preferences = loadPreferences(sys.localStorage);
        return true;
    }

    refreshView(): void {
        if (!this.app) return;
        this.applyCloudProgress();
        const profile = this.app.snapshot();
        const destination = this.atlas ? mapDestination(profile) : null;
        if (destination) this.atlas!.render(profile, this.preferences.language, destination.gardenId);
        this.header?.render(profile, false, this.preferences.language, this.preferences);
        const level = this.level, run = currentRunInfo(profile);
        this.footer?.renderRoute(gardenWorld(level.worldId).name[this.preferences.language], level.order,
            run?.context.levelId === level.id && run.board.status === 'ready', this.preferences.language === 'en', !this.busy && !this.dialogs?.root.active);
        if (this.marker) {
            if (this.atlas && destination) {
                this.marker.showBuilding(this.atlas.entry(destination.gardenId), this.preferences.avatar, false,this.preferences.avatarFrame);
            } else this.marker.hide();
        }
    }

    get selectedGarden(): string { return this.selectedGardenId; }
    get ready(): boolean { return !!this.app && !this.busy && (!this.atlas || this.atlas.ready); }

    private async offerExperienceReminder():Promise<void> {
        if(!this.alive||!this.ready||this.dialogs?.root.active)return;
        if(!worldExperienceInvitationDue(this.app.snapshot(),this.preferences,'map'))return;
        await this.loadInfo('experience-invite');
    }

    async continueAdventure(): Promise<void> {
        if (this.busy || this.dialogs?.root.active || !this.app) return;
        let targetGarden = '';
        try {
            this.reloadProgress();
            if (this.atlas) {
                const profile = this.app.snapshot();
                const active = currentRunInfo(profile)?.context.levelId;
                const level = recommendedLevel(profile.levels, id => this.app.canEnter(id), active, currentRunInfo(profile)?.board.status==='ready',profile);
                targetGarden = level.chapterId;
                this.busy = true; this.refreshView();
                this.footer?.render(this.t('preparingBattle'), false);
                this.atlas?.rememberVisit();
                await enterBattle(this.app, this.preferences, level.id, true, () => this.alive);
            }
        } catch (error) {
            this.busy = false;
            if (error instanceof Error && error.message.startsWith('体力不足')) {
                this.closeDialog();
                await this.loadInfo('stamina', targetGarden);
            } else this.message(this.t('loadError'));
            console.warn('[MapPageController]', error);
        }
        finally { if (this.alive) { this.busy = false; this.refreshView(); } }
    }

    async enterGarden(id: string): Promise<void> {
        if (!this.app || this.busy || this.dialogs?.root.active) return;
        const world = GARDEN_WORLDS.find(item => item.id === id);
        if (world) {
            const profile = this.app.snapshot();
            if (!worldIsOpen(world, profile)) { await this.loadInfo('locked',world.id); return; }
            id = mapDestination(profile, world.id).gardenId;
        }
        if (!this.selectGarden(id, false)) return;
        this.atlas?.rememberVisit();
        this.busy = true; this.refreshView(); selectGardenMap(id);
        try { await loadAdventureScene('GardenMap'); }
        catch (error) { if (this.alive) { this.busy = false; this.message(this.t('loadArtError')); this.refreshView(); } console.warn('[MapPageController]', error); }
    }

    selectGarden(id: string, _announce = true, focus = true): boolean {
        if (this.atlas) {
            if (!this.app || this.busy || this.dialogs?.root.active) return false;
            const garden = gardenDistrict(id), profile = this.app.snapshot();
            const world = GARDEN_WORLDS.find(w => w.id === garden?.worldId);
            if (!world) return false;
            if (!worldIsOpen(world, profile)) { void this.loadInfo('locked',world.id); return false; }
            if (!gardenIsOpen(garden, profile)) {
                void this.loadInfo('locked', id); return false;
            }
            if (focus) this.atlas.focus(id);
            return true;
        }
        return false;
    }

    message(value: string): void {
        this.unschedule(this.clearMessage); this.footer?.message(value); this.scheduleOnce(this.clearMessage, 5);
    }
    t(key: GameTextKey, values?: Record<string, string | number>): string { return gameText(this.preferences.language, key, values); }
    savePreferences(): boolean { return savePreferences(sys.localStorage, this.preferences); }
    setSound(enabled: boolean): void { AdventureMusic.configure(enabled); }
    openPause(): void { this.settings.show(); }
    showProfile(back?: () => void): void { this.journey.show(back); }
    openDialog(kind: DialogKind, height: number, variant?: DialogVariant): Node {
        this.modalVersion++; installGameSkin(this.currentArt);
        this.dialogs.skinOverride = 'adventure';
        const panel = this.dialogs.open(kind, height, variant); this.refreshView(); return panel;
    }
    closeDialog(): void { this.modalVersion++; this.dialogs?.close(); this.refreshView(); }

    showStaminaRecovered(): Promise<void> { return this.loadInfo('stamina-restored'); }
    showStaminaOptions():Promise<void>{return this.loadInfo('stamina-options');}
    private async loadInfo(kind: 'profile' | 'settings' | 'locked' | 'stamina' | 'stamina-restored'|'stamina-options'|'experience-invite', target = ''): Promise<void> {
        if (this.busy || this.dialogs?.root.active || !this.app) return;
        this.busy = true; this.refreshView();
        const version = ++this.modalVersion;
        try {
            this.reloadProgress();
            const requested = kind==='experience-invite'?['WorldExperience']:kind === 'stamina'||kind==='stamina-options' ? ['Switch', 'Restore'] : kind === 'stamina-restored' ? ['Restore'] : undefined;
            const [art] = await Promise.all([adventureAssets.skin('fruit'), adventureAssets.editorUI('map', requested)]);
            if (!this.alive || version !== this.modalVersion) return;
            this.art = art;
            this.dialogs ||= new GameDialogs(this.node);
            this.busy = false;
            if(kind==='experience-invite'){
                if(worldExperienceInvitationDue(this.app.snapshot(),this.preferences,'map'))this.experienceInvite.show(()=>{},'map');
            }
            else if (kind === 'stamina') await showStaminaEmpty(this, {
                back: () => { this.closeDialog(); void this.enterGarden(target); },
                continueGame: () => { void this.continueAdventure(); },
            });
            else if(kind==='stamina-options')await showStaminaOptions(this);
            else if (kind === 'stamina-restored') await showStaminaRecovered(this, { continueGame: () => { void this.continueAdventure(); } });
            else if (kind === 'profile') this.showProfile(); else if (kind === 'locked') this.locked.show(target); else this.openPause();
        } catch (error) { if (this.alive) this.message(this.t('loadArtError')); console.warn('[MapPageController]', error); }
        finally { if (this.alive) { this.busy = false; this.refreshView(); } }
    }

    async returnToMap(_worldId: string | null = null): Promise<void> {
        if (this.busy) return;
        this.busy = true; this.refreshView();
        try { await loadAdventureScene('AtlasMap'); }
        catch (error) { if (this.alive) { this.busy = false; this.message(this.t('loadArtError')); this.refreshView(); } console.warn('[MapPageController]', error); }
    }
    async resetLocalProgress(): Promise<void> {
        await this.app.clearLocalCache();
        this.atlas?.resetVisit();
        this.preferences = loadPreferences(sys.localStorage);
        this.savePreferences(); this.closeDialog(); void this.returnToMap();
    }
}
