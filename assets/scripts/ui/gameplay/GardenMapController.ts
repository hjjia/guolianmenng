import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { gameStorage } from './GameAccountRuntime';
import { currentRunInfo } from '../../gameplay/application/DeferredBattle';
import { clearAtlasVisit } from './AtlasMapModel';
import { _decorator, Component, Director, director, Game, game, instantiate, Label, Node, Prefab, ScrollView, sys, view, isValid, Widget } from 'cc';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { activeCampaign, localLevel, LOCAL_LEVELS, LocalLevel } from '../../gameplay/levels/LocalLevelCatalog';
import { gardenDistrict, gardenWorld, currentGarden } from '../../gameplay/levels/WorldCatalog';
import { GameDialogs, DialogKind, DialogVariant } from './GameDialogs';
import { GameplayUIArt } from './GameplayAssets';
import { GameLanguage, GameTextKey, gameText } from './GameText';
import { installGameSkin } from './GameUI';
import { GardenMapThemeView, GARDEN_WINDOW_CHANGED } from './GardenMapThemeView';
import { GardenMapModel, gardenLevels, gardenMapModel, gardenMapItem, readGardenVisit, saveGardenVisit, GARDEN_LAYOUT_VERSION,
    GARDEN_ROUTE_LAYOUT_VERSION, gardenRouteModel, gardenRouteNumber } from './GardenMapModel';
import { GARDEN_POINT_CLICK, GardenSegmentView } from './GardenSegmentView';
import { GardenMapNavigationView, GARDEN_MAP_WORLD } from './GardenMapNavigationView';
import { MapHeaderView } from './MapHeaderView';
import { MapContinueView } from './MapContinueView';
import { MAP_PAGE_READY, MAP_BACK, MAP_CONTINUE, MAP_LOCATE, MAP_PROFILE, MAP_SETTINGS } from './MapUiEvents';
import { adventureAssets, loadAdventureScene, prepareBattle, releaseGardenReturnAssets, takeGardenMapSelection, takeHubMapReturn, selectAtlasFocus } from './SceneNavigation';
import type { GardenMapArt } from './SceneNavigation';
import { AdventurePreferences, loadPreferences, savePreferences } from './controllers/AdventurePreferences';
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
    preferences:AdventurePreferences=loadPreferences(sys.localStorage);
    readonly location='map' as const;readonly battle=null;
    alive=true;busy=true;modalVersion=0;gardenId='';model:GardenMapModel|null=null;
    private header:MapHeaderView|null=null;
    private navigation:GardenMapNavigationView|null=null;
    private footer:MapContinueView|null=null;
    private segment:GardenSegmentView|null=null;
    private marker:MapProgressMarkerView|null=null;
    private footerLease:Prefab|null=null;
    private readonly settings=new SettingsDialog(this);
    private readonly locked=new LockedGardenDialog(this);
    private readonly journey=new JourneyDialog(this);
    private readonly profileClick=():void=>{void this.information('profile');};
    private readonly settingsClick=():void=>{void this.information('settings');};
    private readonly backClick=():void=>{void this.returnToMap();};
    private readonly worldClick=():void=>{void this.returnToMap(null);};
    private readonly continueClick=():void=>{void this.continueAdventure();};
    private readonly locateClick=():void=>{if(!this.busy&&this.model&&!this.dialogs?.root.active)this.mapView?.focus(this.displayStage);};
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

    protected onLoad():void {
        configureSceneEnvironment();
        layoutMapSafeArea(this.node);
        this.mapView ||= this.getComponentInChildren(GardenMapThemeView);
        this.header=this.getComponentInChildren(MapHeaderView);this.navigation=this.getComponentInChildren(GardenMapNavigationView);this.footer=this.getComponentInChildren(MapContinueView);
        this.marker=this.getComponent(MapProgressMarkerView)||this.getComponentInChildren(MapProgressMarkerView);
        this.header?.node.on(MAP_PROFILE,this.profileClick,this);this.header?.node.on(MAP_SETTINGS,this.settingsClick,this);
        this.navigation?.node.on(MAP_BACK,this.backClick,this);this.navigation?.node.on(GARDEN_MAP_WORLD,this.worldClick,this);
        this.footer?.node.on(MAP_CONTINUE,this.continueClick,this);
        this.footer?.node.on(MAP_LOCATE,this.locateClick,this);
        game.on(Game.EVENT_SHOW,this.show,this);view.on('canvas-resize',this.resize,this);
        const selection = takeGardenMapSelection();
        this.gardenId=this.mapView?.continuousRoute ? this.mapView.previewGardenId
            : selection?.gardenId||this.mapView?.previewGardenId||'chapter.fruit.intro';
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
            const footer = this.installFooter(prepared?.footer);
            // A decoded map can be positioned before the engine draws its first frame.
            if (prepared) this.mapView.render(this.model, initial);
            const [shown]=await Promise.all([art, footer]);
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
            this.scheduleOnce(()=>{if(this.alive&&!this.busy)void prepareBattle(this.level.id, this.app.previewLevel(this.level.id)).catch(()=>{});},.15);
        }catch(error){if(!this.alive)return;this.busy=false;this.model=null;this.footer?.render(this.t('loadError'),false);this.message(error instanceof Error?error.message:this.t('loadError'));console.warn('[GardenMapController]',error);}
        finally { if (this.alive) releaseGardenReturnAssets(); }
    }
    private async installFooter(prepared?: Prefab):Promise<void>{
        const theme=gardenWorld(gardenDistrict(this.gardenId).worldId).themeId;
        if(theme==='fruit')return;
        const prefab=prepared || await adventureAssets.acquirePrefab('garden-map-ui','layouts/GardenStart'+(theme==='pet'?'Forest':'Ocean'));
        if (prepared) prefab.addRef();
        if(!this.alive){prefab.decRef();return;}
        const node=instantiate(prefab),old=this.footer?.node;
        node.parent=old?.parent||this.node;node.setPosition(old?.position||node.position);
        this.footer?.node.off(MAP_CONTINUE,this.continueClick,this);this.footer?.node.off(MAP_LOCATE,this.locateClick,this);if(old)old.active=false;
        this.footer=node.getComponent(MapContinueView);this.footer?.node.on(MAP_CONTINUE,this.continueClick,this);this.footer?.node.on(MAP_LOCATE,this.locateClick,this);this.footerLease=prefab;
        layoutMapSafeArea(this.node);
    }
    reloadProgress():void{
        this.app=LocalPlaySession.browse(gameStorage(),activeCampaign());
        this.model=this.buildModel();this.refreshView();
    }
    refreshView(initial?: { offset: number } | { stage: number }):void{
        if(!this.app)return;
        this.header?.render(this.app.snapshot(),false,this.preferences.language);
        const garden=gardenDistrict(this.gardenId);
        if(garden)this.navigation?.renderTitle((this.mapView?.continuousRoute ? gardenWorld(garden.worldId).name : garden.name)[this.preferences.language]);
        if(!this.model)return;
        this.mapView?.render(this.model, initial);
        if (!initial) this.refreshMarker();
        const level=this.level;
        const active=currentRunInfo(this.app.snapshot());
        const resume=active?.board.status==='ready'&&active.context.levelId===level.id;
        const caption=this.preferences.language==='en'?`${resume?'Continue':'Start'} level ${this.displayStage}`:`${resume?'继续':'开始'}第${this.displayStage}关`;
        this.footer?.render(caption,!this.busy&&!this.dialogs?.root.active&&this.app.canEnter(level.id));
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
        if(active?.board.status==='ready'&&active.context.levelId!==levelId){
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
        if(this.busy)return;this.busy=true;this.refreshView();this.remember();
        try{selectAtlasFocus(this.gardenId);await loadAdventureScene('AtlasMap');}catch(error){if(this.alive){this.busy=false;this.message(error instanceof Error && error.message.startsWith('体力不足') ? '体力不足，请点击体力补充' : this.t('loadError'));this.refreshView();}console.warn('[GardenMapController]',error);}
    }
    private async prepareInformation(requested?:readonly string[]):Promise<void>{
        const theme=gardenWorld(gardenDistrict(this.gardenId).worldId).themeId;
        const [art]=await Promise.all([adventureAssets.skin(theme),adventureAssets.editorUI('map',requested)]);
        if(!this.alive)return;
        this.art=art;this.dialogs ||= new GameDialogs(this.node);
    }
    showStaminaRecovered():Promise<void>{return this.information('stamina-restored');}
    showStaminaOptions():Promise<void>{return this.information('stamina-options');}
    private async information(kind:'profile'|'settings'|'locked'|'stamina'|'stamina-restored'|'stamina-options',target='',continueGame?:()=>void):Promise<void>{
        if(this.busy||this.dialogs?.root.active)return;this.busy=true;this.refreshView();const version=++this.modalVersion;
        try{
            await this.prepareInformation(kind==='stamina'||kind==='stamina-options'?['Switch','Restore']:kind==='stamina-restored'?['Restore']:undefined);
            if(!this.alive||version!==this.modalVersion)return;this.busy=false;
            if(kind==='stamina')await showStaminaEmpty(this,{continueGame});
            else if(kind==='stamina-options')await showStaminaOptions(this);
            else if(kind==='stamina-restored')await showStaminaRecovered(this,{continueGame:()=>{void this.continueAdventure();}});
            else if(kind==='profile')this.showProfile();else if(kind==='locked')this.locked.show(target);else this.openPause();
        }
        catch(error){if(this.alive)this.message(this.t('loadArtError'));console.warn('[GardenMapController]',error);}
        finally{if(this.alive){this.busy=false;this.refreshView();}}
    }
    message(value:string):void{this.unschedule(this.clearMessage);if(this.statusLabel)this.statusLabel.string=value;this.scheduleOnce(this.clearMessage,5);}
    t(key:GameTextKey,values?:Record<string,string|number>):string{return gameText(this.preferences.language,key,values);}
    savePreferences():boolean{return savePreferences(sys.localStorage,this.preferences);}
    setSound(enabled:boolean):void{AdventureMusic.configure(enabled);}
    openPause():void{this.settings.show();}
    showProfile(back?:()=>void):void{this.journey.show(back);}
    openDialog(kind:DialogKind,height:number,variant?:DialogVariant):Node{this.modalVersion++;installGameSkin(this.currentArt);const panel=this.dialogs.open(kind,height,variant);this.refreshView();return panel;}
    closeDialog():void{this.modalVersion++;this.dialogs?.close();this.refreshView();}
    async resetLocalProgress():Promise<void>{await this.app.clearLocalCache(); clearAtlasVisit(sys.localStorage);this.preferences=loadPreferences(sys.localStorage);this.savePreferences();this.closeDialog();void this.returnToMap(null);}
    protected onDestroy():void{
        this.alive=false;this.modalVersion++;game.off(Game.EVENT_SHOW,this.show,this);view.off('canvas-resize',this.resize,this);
        if(this.header&&isValid(this.header,true)){this.header.node.off(MAP_PROFILE,this.profileClick,this);this.header.node.off(MAP_SETTINGS,this.settingsClick,this);}
        if(this.navigation&&isValid(this.navigation,true)){this.navigation.node.off(MAP_BACK,this.backClick,this);this.navigation.node.off(GARDEN_MAP_WORLD,this.worldClick,this);}
        if(this.footer&&isValid(this.footer,true)){this.footer.node.off(MAP_CONTINUE,this.continueClick,this);this.footer.node.off(MAP_LOCATE,this.locateClick,this);}
        if(this.mapView&&isValid(this.mapView,true)&&this.mapView.node){this.mapView.node.off(GARDEN_POINT_CLICK,this.pointClick,this);this.mapView.node.off(GARDEN_WINDOW_CHANGED,this.refreshMarker,this);}
        const lease=this.footerLease;if(lease)director.once(Director.EVENT_AFTER_DRAW,()=>lease.decRef());
    }
}
