import { rankNotice } from './GardenRankingData';
import { confirmRankingProfile } from './GameAccountDialog';
import { openGardenRanking, takeRankBattleReturn } from './SceneNavigation';
import { reportOrchardOpening } from './OrchardOpeningMetrics';
import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { PLAYER_IDENTITY_CHANGED, gameStorage, observeGameSync, reconcileIdleMapProgress } from './GameAccountRuntime';
import { worldContinueId, worldReadyBattle, worldRouteNumber } from '../../gameplay/levels/WorldRoutes';
import { currentRunInfo } from '../../gameplay/application/DeferredBattle';
import { clearAtlasVisit } from './AtlasMapModel';
import { _decorator, Component, Game, game, Label, Node, ScrollView, sys, view, isValid, Widget } from 'cc';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { activeCampaign, localLevel, LOCAL_LEVELS, LocalLevel } from '../../gameplay/levels/LocalLevelCatalog';
import { GARDEN_WORLDS, gardenDistrict, gardenWorld } from '../../gameplay/levels/WorldCatalog';
import { GameDialogs, DialogKind, DialogVariant } from './GameDialogs';
import { GameplayUIArt } from './GameplayAssets';
import { GameLanguage, GameTextKey, gameText } from './GameText';
import { installGameSkin } from './GameUI';
import { GardenMapThemeView, GARDEN_WINDOW_CHANGED } from './GardenMapThemeView';
import { GardenMapModel, gardenLevels, gardenMapModel, gardenMapItem, readGardenVisit, saveGardenVisit, GARDEN_LAYOUT_VERSION,
    GARDEN_ROUTE_LAYOUT_VERSION, gardenRouteModel, gardenRouteNumber } from './GardenMapModel';
import { GARDEN_POINT_CLICK, GardenSegmentView } from './GardenSegmentView';
import { GARDEN_HINT_SKIPPED, MapSideActionsView } from './MapSideActionsView';
import { MapHeaderView } from './MapHeaderView';
import { MapContinueView } from './MapContinueView';
import { MAP_PAGE_READY, MAP_BACK, MAP_CONTINUE, MAP_PROFILE, MAP_SETTINGS } from './MapUiEvents';
import { adventureAssets, loadAdventureScene, prepareBattle, releaseGardenReturnAssets, takeGardenMapSelection, takeHubMapReturn, selectGardenMap, selectAtlasFocus, atlasPreviewMode } from './SceneNavigation';
import type { GardenMapArt } from './SceneNavigation';
import { AdventurePreferences, loadPreferences, rememberGarden, savePreferences } from './controllers/AdventurePreferences';
import { configureSceneEnvironment } from './controllers/SceneEnvironment';
import type { CommonDialogContext } from './dialogs/DialogContext';
import { JourneyDialog } from './dialogs/JourneyDialog';
import { SettingsDialog } from './dialogs/SettingsDialog';
import { LockedGardenDialog } from './dialogs/LockedGardenDialog';
import { enterBattle } from './BattleEntry';
import { showStaminaEmpty, showStaminaRecovered, showStaminaOptions } from './dialogs/StaminaEmptyDialog';
import { AdventureMusic } from './AdventureMusic';
import { layoutMapSafeArea } from './SafeAreaLayout';
import { MapProgressMarkerView } from './MapProgressMarkerView';

const {ccclass,menu,property}=_decorator;
@ccclass('GardenMapController')
@menu('UI/GardenMapController')
export class GardenMapController extends Component implements CommonDialogContext {
    @property(GardenMapThemeView) mapView:GardenMapThemeView|null=null;
    @property(Label) statusLabel:Label|null=null;
    app!:LocalPlaySession;art!:GameplayUIArt;dialogs!:GameDialogs;
    preferences!:AdventurePreferences;
    readonly location='map' as const;readonly battle=null;
    alive=true;busy=true;modalVersion=0;gardenId='';model:GardenMapModel|null=null;
    private header:MapHeaderView|null=null;
    private footer:MapContinueView|null=null;
    private shortcuts:MapSideActionsView|null=null;
    private segment:GardenSegmentView|null=null;
    private marker:MapProgressMarkerView|null=null;
    private stopObservingSync?: () => void;
    private readonly settings=new SettingsDialog(this);
    private readonly locked=new LockedGardenDialog(this);
    private readonly journey=new JourneyDialog(this);
    private readonly profileClick=():void=>{void this.information('profile');};
    private readonly settingsClick=():void=>{void this.information('settings');};
    private readonly backClick=():void=>{void this.returnToMap();};
    private rankPromptPending = false;
    private readonly openRanking = async (): Promise<void> => {
        if (this.busy || this.dialogs?.root.active || this.shortcuts?.gardenHint?.active) return;
        const theme = gardenWorld(gardenDistrict(this.gardenId).worldId).themeId;
        this.remember();
        this.busy = true;
        try {
            if (!await confirmRankingProfile(this.node) || !this.alive) return;
            await openGardenRanking({ scene: 'GardenMap', theme: theme === 'pet' ? 'forest' : theme,
                gardenId: this.gardenId, mapVersion: this.layoutVersion, offset: this.mapView?.getComponent(ScrollView)?.getScrollOffset().y || 0 });
        } catch {
            if (this.alive) this.message('暂时无法打开排行榜，请重试');
        } finally {
            if (this.alive) { this.busy = false; this.refreshView(); }
        }
    };
    private readonly checkRankReminder = async (): Promise<void> => {
        if (!this.rankPromptPending || this.busy || this.dialogs?.root.active || this.shortcuts?.gardenHint?.active || !this.footer?.rankButton) return;
        this.rankPromptPending = false;
        const garden = gardenWorld(gardenDistrict(this.gardenId).worldId).themeId;
        try {
            const notice = await rankNotice(garden, 'return');
            if (!this.alive || this.busy || this.dialogs?.root.active || this.shortcuts?.gardenHint?.active || !notice.kind) return;
            const name = { fruit: '果园', pet: '森林', ocean: '海洋' }[garden];
            this.footer.showRankHint(notice.kind === 'rise' ? name + '星级榜升了' + notice.gain + '名，现在第' + notice.rank + '！'
                : '看看你在' + name + '星级榜排第几');
        } catch { /* Offline play continues; the next battle return can retry. */ }
    };
    private readonly continueClick=():void=>{void this.continueAdventure();};
    private readonly skipGardenHint = (): void => {
        if (!this.shortcuts?.gardenHint?.active) return;
        ++this.modalVersion;
        this.acknowledgeGardenHint();
    };
    private readonly pointClick=(number:string):void=>{void this.enterNumber(Number(number));};
    private readonly show=():void=>{layoutMapSafeArea(this.node);this.dialogs?.layout();if(this.model&&!this.busy){try{this.reloadProgress();}catch{this.message(this.t('loadError'));}}};
    private readonly resize=():void=>{
        layoutMapSafeArea(this.node);
        this.dialogs?.layout();
        this.scheduleOnce(()=>{this.getComponentsInChildren(Widget).forEach(widget=>widget.updateAlignment());if(!this.busy&&this.model)this.mapView?.focus(this.displayStage);},0);
    };
    private readonly clearMessage=():void=>{if(this.statusLabel)this.statusLabel.string='';};
    get currentArt():GameplayUIArt{return this.art;}
    get level():LocalLevel{return (this.app?.level(this.model?.continueId||'') as LocalLevel)||gardenLevels(this.gardenId)[0]||LOCAL_LEVELS[0];}
    get layoutVersion(): number { return this.mapView?.continuousRoute ? GARDEN_ROUTE_LAYOUT_VERSION : GARDEN_LAYOUT_VERSION; }
    private get displayStage(): number { return this.model?.continuousRoute ? this.level.order : this.level.stage; }
    private buildModel(): GardenMapModel {
        const profile = this.app.snapshot(), canEnter = (id: string) => this.app.canEnter(id);
        return this.mapView?.continuousRoute ? gardenRouteModel(this.gardenId, profile, canEnter) : gardenMapModel(this.gardenId, profile, canEnter);
    }

    private readonly updatePlayerIdentity = (): void => {
        if (!this.app) return;
        this.preferences = loadPreferences(sys.localStorage);
        this.refreshView();
    };

    protected onLoad():void {
        // Scene decoding can precede the garden choice being saved during activation.
        this.preferences = loadPreferences(sys.localStorage);
        configureSceneEnvironment();
        layoutMapSafeArea(this.node);
        this.mapView ||= this.getComponentInChildren(GardenMapThemeView);
        this.header=this.getComponentInChildren(MapHeaderView);this.footer=this.getComponentInChildren(MapContinueView);
        this.shortcuts=this.getComponentInChildren(MapSideActionsView);
        this.shortcuts?.setGardenCaption(this.preferences.language);
        this.shortcuts?.node.on(GARDEN_HINT_SKIPPED, this.skipGardenHint, this);
        this.marker=this.getComponent(MapProgressMarkerView)||this.getComponentInChildren(MapProgressMarkerView);
        this.header?.node.on(MAP_PROFILE,this.profileClick,this);this.header?.node.on(MAP_SETTINGS,this.settingsClick,this);this.header?.node.on(MAP_BACK,this.backClick,this);
        this.footer?.node.on(MAP_CONTINUE,this.continueClick,this);
        this.footer?.node.on('open-garden-ranking',this.openRanking,this);
        game.on(PLAYER_IDENTITY_CHANGED, this.updatePlayerIdentity, this);
        game.on(Game.EVENT_SHOW,this.show,this);view.on('canvas-resize',this.resize,this);
        const selection = takeGardenMapSelection();
        this.gardenId=this.mapView?.continuousRoute ? this.mapView.previewGardenId
            : selection?.gardenId||this.mapView?.previewGardenId||'chapter.fruit.intro';
        this.stopObservingSync = observeGameSync(() => {
            if (this.applyCloudProgress()) this.refreshView();
        });
        void this.initialize(selection?.art);
    }
    private async initialize(prepared?: GardenMapArt):Promise<void>{
        try{
            this.app=LocalPlaySession.browse(gameStorage(),activeCampaign());
            const visit=readGardenVisit(sys.localStorage,this.gardenId,this.layoutVersion);
            this.model=this.buildModel();
            this.refreshView();
            if(!this.mapView)throw new Error('地图组件未绑定。');
            const returned=takeHubMapReturn('GardenMap');
            const initial = returned?.gardenId===this.gardenId&&returned.mapVersion===this.layoutVersion
                ? { offset: returned.offset } : { stage: this.displayStage };
            const art = this.mapView.showGarden(this.gardenId, prepared);
            // A decoded map can be positioned before the engine draws its first frame.
            if (prepared) this.mapView.render(this.model, initial);
            const shown = await art;
            if(!shown)throw new Error(this.mapView?.lastError||'地图组件未绑定。');
            if(!this.alive)return;
            this.segment=this.mapView.segment!;this.mapView.node.on(GARDEN_POINT_CLICK,this.pointClick,this);this.mapView.node.on(GARDEN_WINDOW_CHANGED,this.refreshMarker,this);
            this.busy=false;
            this.refreshView(initial);
            this.refreshMarker();
            const run=currentRunInfo(this.app.snapshot());
            if (visit && this.model.currentNumber > visit.currentNumber && run?.board.status === 'won') {
                const completed = this.model.continuousRoute && gardenDistrict(run.context.chapterId)?.worldId === gardenDistrict(this.gardenId).worldId ? gardenRouteNumber(run.context.levelId,this.app.snapshot())
                    : run.context.chapterId === this.gardenId ? this.model.currentNumber - 1 : undefined;
                if (completed) this.mapView.playCompletion(completed);
            }
            this.remember();
            this.node.emit(MAP_PAGE_READY);
            if (!atlasPreviewMode() && this.gardenId === 'chapter.fruit.intro' && this.app.snapshot().nextRunSequence === 1)
                reportOrchardOpening('map');
            if (!returned && !atlasPreviewMode() && !this.preferences.gardenMapHintSeen
                && Object.values(this.app.snapshot().levels).some(record => record.clears > 0)) {
                const world = gardenWorld(gardenDistrict(this.gardenId).worldId);
                this.shortcuts?.showGardenHint(this.preferences.language, world.themeId, this.node);
            }
            this.rankPromptPending = takeRankBattleReturn() && run?.board.status === 'won' && !run.context.side
                && run.context.worldId === gardenDistrict(this.gardenId).worldId;
            void this.checkRankReminder();
            this.scheduleOnce(() => {
                if (!this.alive || this.busy || !this.model) return;
                const id = this.model.continueId;
                void prepareBattle(id, this.app.previewLevel(id)).catch(() => {});
            });
        }catch(error){if(!this.alive)return;this.busy=false;this.model=null;this.footer?.render(this.t('loadError'),false);this.message(error instanceof Error?error.message:this.t('loadError'));console.warn('[GardenMapController]',error);}
        finally { if (this.alive) releaseGardenReturnAssets(); }
    }
    reloadProgress():void{
        this.app=LocalPlaySession.browse(gameStorage(),activeCampaign());
        this.model=this.buildModel();this.refreshView();
    }
    private applyCloudProgress(): boolean {
        if (!this.alive || !this.model || this.busy || this.dialogs?.root.active || !reconcileIdleMapProgress()) return false;
        this.preferences = loadPreferences(sys.localStorage);
        this.model = this.buildModel();
        return true;
    }
    refreshView(initial?: { offset: number } | { stage: number }):void{
        if(!this.app)return;
        this.applyCloudProgress();
        const garden = gardenDistrict(this.gardenId);
        const name = garden && (this.mapView?.continuousRoute ? gardenWorld(garden.worldId).name : garden.name)[this.preferences.language];
        this.header?.render(this.app.snapshot(), atlasPreviewMode() !== null, this.preferences.language, this.preferences, name);
        if(!this.model)return;
        this.mapView?.render(this.model, initial);
        if (!initial) this.refreshMarker();
        const level=this.level;
        const active=worldReadyBattle(this.gardenId,this.app.snapshot());
        const resume=active?.board.status==='ready'&&active.context.levelId===level.id;
        this.footer?.renderRoute(gardenWorld(level.worldId).name[this.preferences.language], this.displayStage, resume,
            this.preferences.language === 'en', !this.busy && !this.dialogs?.root.active && this.app.canEnter(level.id));
    }
    private readonly refreshMarker=():void=>{
        if(!this.model)return;
        const anchor=this.mapView?.levelAnchor(this.model.currentNumber);
        this.marker?.showLevel(anchor?.getComponentInChildren('GardenLevelPointView')?.node||null,this.preferences.avatar,this.preferences.avatarFrame,this.mapView?.portraitLayer);
    };
    async enterNumber(number:number):Promise<void>{
        if(this.busy||this.dialogs?.root.active||!this.model)return;
        const item=gardenMapItem(this.model,number);if(!item)return;
        if(item.state==='locked'||!this.app.canEnter(item.id)){await this.information('locked',item.id);return;}
        await this.enterLevel(item.id,true);
    }
    async continueAdventure(directPlay=true):Promise<void>{
        if(this.busy||this.dialogs?.root.active||!this.model)return;
        this.reloadProgress();
        await this.enterLevel(this.model.continueId,directPlay);
    }
    private async enterLevel(levelId:string,directPlay:boolean):Promise<void>{
        const active=currentRunInfo(this.app.snapshot());
        if(active?.board.status==='ready'&&active.context.worldId===this.level.worldId&&!active.context.side&&active.context.levelId!==levelId){
            this.busy=true;this.refreshView();
            try{await this.prepareInformation();if(!this.alive)return;this.busy=false;
                const panel=this.openDialog('restart',440,'switch');this.dialogs.title(panel,'ChangeLevelTitle',this.t('switchLevel'));
                const ui=this.dialogs.content;ui.text('SwitchNote',this.t('switchLevelNote'));
                ui.button('Enter',this.t('enterLevel'),()=>{this.closeDialog();void this.startLevel(levelId,directPlay);},'ConfirmLevelChange');
                ui.button('Cancel',this.t('cancel'),()=>this.closeDialog(),'CancelLevelChange');this.dialogs.dismiss(panel,()=>this.closeDialog());
            }catch{this.busy=false;this.message(this.t('loadArtError'));this.refreshView();}return;
        }
        await this.startLevel(levelId,directPlay);
    }
    private async startLevel(levelId:string,directPlay:boolean):Promise<void>{
        if(this.busy||!this.model)return;this.busy=true;this.refreshView();
        this.footer?.render(this.t('preparingBattle'), false);
        try{
            this.remember();
            if (levelId === 'fruit.intro.001' && !atlasPreviewMode()) reportOrchardOpening('start');
            await enterBattle(this.app,this.preferences,levelId,directPlay,()=>this.alive);
        }catch(error){
            if(this.alive){
                this.busy=false;this.refreshView();
                if(error instanceof Error && error.message.startsWith('体力不足')){
                    this.closeDialog();await this.information('stamina', levelId, () => { void this.startLevel(levelId, directPlay); });
                }else this.message(this.t('loadError'));
            }
            console.warn('[GardenMapController]',error);
        }
    }
    private remember():void{
        if(!this.model)return;
        try{saveGardenVisit(sys.localStorage,this.gardenId,{currentNumber:this.model.currentNumber,offset:this.mapView?.getComponent(ScrollView)?.getScrollOffset().y||0,layoutVersion:this.layoutVersion});}
        catch{ /* A failed UI preference write must not replace the gameplay archive. */ }
    }
    async returnToMap(worldId?:string|null):Promise<void>{
        if (this.busy) return;
        if (atlasPreviewMode()) {
            this.remember();selectAtlasFocus(this.gardenId);await loadAdventureScene('AtlasMap');return;
        }
        if (worldId) { await this.enterGarden(worldId); return; }
        await this.information('home');
    }
    private acknowledgeGardenHint(): void {
        this.shortcuts?.hideGardenHint();
        this.scheduleOnce(this.checkRankReminder,0);
        if (this.preferences.gardenMapHintSeen) return;
        this.preferences.gardenMapHintSeen = true;
        this.savePreferences();
    }
    private showGardenChoices(): void {
        const en = this.preferences.language === 'en';
        const panel = this.openDialog('garden-atlas', 680);
        const ui = this.dialogs.content;
        const profile = this.app.snapshot();
        const current = gardenDistrict(this.gardenId).worldId;
        const descriptions = en
            ? { fruit: 'Water fruit trees', pet: 'Rescue forest friends', ocean: 'Deliver pearls' }
            : { fruit: '连起水果，浇灌果树', pet: '连线清路，救回伙伴', ocean: '打通水路，送出珍珠' };
        this.dialogs.title(panel, 'AtlasTitle', en ? 'World Map' : '世界地图');
        ui.text('AtlasNote', en ? 'Choose a garden · Progress is saved in each' : '点选地标进入，各园进度都会保留');
        for (const world of GARDEN_WORLDS) {
            const key = world.themeId;
            const stage = worldRouteNumber(worldContinueId(world.id, profile))!;
            const started = stage > 1 || !!worldReadyBattle(world.id, profile);
            ui.text(key + 'Name', world.name[this.preferences.language]);
            ui.text(key + 'Note', started ? (en ? 'Continue · Level ' + stage : '继续第' + stage + '关') : descriptions[key]);
            ui.visible(key + 'Here', world.id === current);
            ui.text(key + 'HereText', en ? 'You are here' : '我在这里');
            ui.on(key + 'Landmark', () => {
                if (this.busy) return;
                if (world.id === current) this.closeDialog();
                else void this.enterGarden(world.id);
            });
        }
        this.dialogs.dismiss(panel, () => { if (!this.busy) this.closeDialog(); });
        this.acknowledgeGardenHint();
    }
    private async enterGarden(id:string): Promise<void> {
        if(this.busy)return;
        const target=gardenWorld(id);
        if(!target)return;
        const save=():void=>{
            const prefs=loadPreferences(sys.localStorage);
            rememberGarden(prefs, target.id, target.districts[0].id);
            if(!savePreferences(sys.localStorage,prefs))throw Error(this.t('preferenceSaveFailed'));
            this.preferences=prefs;
        };
        this.remember();this.busy=true;
        try{
            if(gardenDistrict(this.gardenId).worldId===id){save();this.closeDialog();return;}
            selectGardenMap(target.districts[0].id,save);
            await loadAdventureScene('GardenMap');
        } catch(error){if(this.alive)this.message(error instanceof Error?error.message:this.t('loadError'));}
        finally{if(this.alive){this.busy=false;this.refreshView();}}
    }
    private async prepareInformation(requested?:readonly string[]):Promise<void>{
        const theme=gardenWorld(gardenDistrict(this.gardenId).worldId).themeId;
        const [art]=await Promise.all([adventureAssets.skin(theme),adventureAssets.editorUI('map',requested)]);
        if(!this.alive)return;
        this.art=art;this.dialogs ||= new GameDialogs(this.node);
    }
    showStaminaRecovered():Promise<void>{return this.information('stamina-restored');}
    showStaminaOptions():Promise<void>{return this.information('stamina-options');}
    private async information(kind:'home'|'profile'|'settings'|'locked'|'stamina'|'stamina-restored'|'stamina-options',target='',continueGame?:()=>void):Promise<void>{
        if(this.busy||this.dialogs?.root.active)return;this.busy=true;this.refreshView();const version=++this.modalVersion;
        try{
            await this.prepareInformation(kind==='home'?['GardenAtlas']:kind==='stamina'||kind==='stamina-options'?['Switch','Restore']:kind==='stamina-restored'?['Restore']:undefined);
            if(!this.alive||version!==this.modalVersion)return;this.busy=false;
            if(kind==='home')this.showGardenChoices();
            else if(kind==='stamina')await showStaminaEmpty(this,{continueGame});
            else if(kind==='stamina-options')await showStaminaOptions(this);
            else if(kind==='stamina-restored')await showStaminaRecovered(this,{continueGame:()=>{void this.continueAdventure();}});
            else if(kind==='profile')this.showProfile();else if(kind==='locked')this.locked.show(target);else this.openPause();
        }
        catch(error){
            if (this.alive) {
                if (kind === 'home' && this.dialogs?.kind === 'garden-atlas') this.closeDialog();
                this.message(this.t('loadArtError'));
            }
            console.warn('[GardenMapController]',error);
        }
        finally{if(this.alive){this.busy=false;this.refreshView();}}
    }
    message(value:string):void{this.unschedule(this.clearMessage);if(this.statusLabel)this.statusLabel.string=value;this.scheduleOnce(this.clearMessage,5);}
    t(key:GameTextKey,values?:Record<string,string|number>):string{return gameText(this.preferences.language,key,values);}
    savePreferences():boolean{return savePreferences(sys.localStorage,this.preferences);}
    setSound(enabled:boolean):void{AdventureMusic.configure(enabled);}
    openPause():void{this.settings.show();}
    showProfile(back?:()=>void):void{this.journey.show(back);}
    openDialog(kind: DialogKind, height: number, variant?: DialogVariant): Node {
        this.modalVersion++;
        installGameSkin(this.currentArt);
        this.dialogs.skinOverride = kind === 'garden-atlas' ? 'adventure' : null;
        const panel = this.dialogs.open(kind, height, variant);
        this.refreshView();
        return panel;
    }
    closeDialog():void{this.modalVersion++;this.dialogs?.close();this.refreshView();void this.checkRankReminder();}
    async resetLocalProgress():Promise<void>{await this.app.clearLocalCache(); clearAtlasVisit(sys.localStorage);this.preferences=loadPreferences(sys.localStorage);this.savePreferences();this.closeDialog();void this.returnToMap(null);}
    protected onDestroy():void{
        game.off(PLAYER_IDENTITY_CHANGED, this.updatePlayerIdentity, this);
        this.stopObservingSync?.();
        if (this.footer && isValid(this.footer, true)) this.footer.node.off('open-garden-ranking', this.openRanking, this);
        this.alive=false;this.modalVersion++;game.off(Game.EVENT_SHOW,this.show,this);view.off('canvas-resize',this.resize,this);
        if(this.header&&isValid(this.header,true)){this.header.node.off(MAP_PROFILE,this.profileClick,this);this.header.node.off(MAP_SETTINGS,this.settingsClick,this);this.header.node.off(MAP_BACK,this.backClick,this);}
        if(this.footer&&isValid(this.footer,true))this.footer.node.off(MAP_CONTINUE,this.continueClick,this);
        if(this.shortcuts&&isValid(this.shortcuts,true))this.shortcuts.node.off(GARDEN_HINT_SKIPPED,this.skipGardenHint,this);
        if(this.mapView&&isValid(this.mapView,true)&&this.mapView.node){this.mapView.node.off(GARDEN_POINT_CLICK,this.pointClick,this);this.mapView.node.off(GARDEN_WINDOW_CHANGED,this.refreshMarker,this);}
    }
}
