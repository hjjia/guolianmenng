import { choosePortraitSource, usesWechatPortrait } from './PlayerIdentity';
import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { gameStorage } from './GameAccountRuntime';
import { Button, Component, Node, ScrollView, Vec2, Label, Game, game, sys, view, isValid } from 'cc';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { gardenAlbum, discoveryHint, discoveryGroupRule } from '../../gameplay/application/GardenDiscoveries';
import { activeCampaign } from '../../gameplay/levels/LocalLevelCatalog';
import { COLLECTION_AVATARS, REGIONAL_MATERIALS, REGIONAL_CRAFT_COINS, REGIONAL_RECIPE_UNITS, GROWTH_WORLDS, craftedForWorld, growthCosmetics, growthWorldName } from '../../gameplay/application/GrowthCatalog';
import type { GrowthWorld, RegionalMaterialId, CollectionAvatarId, GrowthCosmeticId } from '../../gameplay/application/GrowthCatalog';
import { MATERIALS, EXCLUSIVE_AVATARS, avatarOwned } from '../../gameplay/application/GardenWorkshop';
import type { AvatarId } from '../../gameplay/application/GardenWorkshop';
import { SHOP_OFFERS, SIGN_IN_REWARDS } from '../../gameplay/application/FeatureEconomy';
import { purchaseShopItem, quoteShopItem } from '../../gameplay/application/ShopPurchase';
import type { Reward } from '../../gameplay/application/FeatureEconomy';
import { loadPreferences, savePreferences } from './controllers/AdventurePreferences';
import { configureSceneEnvironment } from './controllers/SceneEnvironment';
import { currentScreenInsets } from './SafeAreaLayout';
import { loadGrowthArt, avatarArtId, materialArtId, preloadGrowthArt } from './GrowthAssets';
import { growthPageArt, growthPrefetchArt } from './GrowthResourcePlan';
import { GrowthBindings } from './GrowthBindings';
import { GrowthEditorView } from './GrowthEditorView';
import { ShopCatalogView } from './ShopCatalogView';
import { GrowthDialogShell } from './GrowthDialogShell';
import { GrowthHubView, HUB_TITLES, shopPage, rewardCaption } from './GrowthHubView';
import { freshHubState } from './GrowthHubState';
import type { HubState, HubPage } from './GrowthHubState';
import { readShopReturn, readBackpackReturn, readCampReturn, saveHubReturn, rememberCampSourcePage, openShop, openBackpack, openCamp, returnFromShop, returnFromBackpack, returnFromCamp, returnToHubMap, openMaterialGarden, loadAdventureScene } from './SceneNavigation';
import type { ShopReturnContext } from './SceneNavigation';
import { platformAds, adNotice } from './PlatformAds';
import { AdSceneOffer } from '../../gameplay/application/AdSceneAnalytics';
import { trackAdSceneExposure } from './AdSceneExposure';
import type { RewardedAdService } from '../../gameplay/application/RewardedAds';
import { campPageForScene, campSceneForPage } from './CampSceneRoutes';
const UI_KEY = 'guolianmeng.growth.ui.v1';
type HubScene = 'Shop' | 'Backpack' | 'Camp';
type CampActivity = 'wheel' | 'quests' | 'commissions';
const CAMP_ACTIVITIES:readonly string[]=['wheel','quests','commissions'];
/** Shared native Cocos presentation. All wallet and reward writes stay in LocalPlaySession. */
export abstract class GrowthHubController extends Component {
    app!: LocalPlaySession;
    preferences = loadPreferences(sys.localStorage);
    state!: HubState;
    ready = false;
    busy = false;
    alive = true;
    sceneName!: HubScene;
    context!: ShopReturnContext;
    bindings!: GrowthBindings;
    editorView!: GrowthEditorView;
    presentation!: GrowthHubView;
    root: Node | null = null;
    scroll: ScrollView | null = null;
    modal: Node | null = null;
    private base: Node | null = null;
    private scrollKey = '';
    private frameVersion = 0;
    private resourceVersion = 0;
    private loadingPageArt = false;
    private renderedState: HubState | null = null;
    private deferredDialog: {version:number;run:()=>void} | null = null;
    private modalVersion = 0;
    private ads: RewardedAdService | null | undefined;
    private staminaOffer:AdSceneOffer|null=null;
    private toastNode: Node | null = null;
    private endArtNotice: (() => void) | null = null;
    private day = '';
    private mapShortcut?: ShopReturnContext['mapShortcut'];
    private activityPage: CampActivity | null = null;
    private readingDiscovery = false;
    private pendingActivity: CampActivity | null = null;
    private pendingCollectionAvatar: CollectionAvatarId | null = null;
    get backCaption(): string {
        if (this.mapShortcut) return this.mapShortcut === 'events' ? '‹ 返回活动' : '‹ 返回地图';
        const parent = this.state?.parents[this.state.parents.length - 1];
        if(parent)return '‹ 返回'+(parent==='camp'?'图鉴':HUB_TITLES[parent]);
        const trail=this.context?.hubTrail, previous=trail?.[trail.length-1];
        if(previous?.scene==='Camp')return '‹ 返回'+(previous.state.page==='camp'?'图鉴':HUB_TITLES[previous.state.page]);
        if(this.context?.returnHub)return '‹ 返回'+({Shop:'商店',Backpack:'背包',Camp:'图鉴'}[this.context.returnHub]);
        return this.context?.returnToBackpack?'‹ 返回背包':'‹ 返回地图';
    }
    protected onLoad(): void {
        configureSceneEnvironment();
        const campPage = campPageForScene(this.node.scene!.name);
        this.sceneName = campPage ? 'Camp' : this.node.scene!.name as HubScene;
        this.editorView = this.getComponentInChildren(GrowthEditorView)!;
        if (!this.editorView)
            throw new Error('场景未绑定可编辑的GrowthEditorView Prefab。');
        this.root = this.editorView.node;
        this.editorView.setLoading(true);
        this.context = this.readContext(this.sceneName);
        const world = this.context.workshopWorld || (this.context.theme === 'forest' ? 'world.pet' : this.context.theme === 'ocean' ? 'world.ocean' : 'world.fruit');
        this.state = this.readState(this.sceneName === 'Shop' ? 'supply' : this.sceneName === 'Backpack' ? 'backpack' : 'camp', world);
        if(this.editorView.layoutRevision>0&&this.state.layoutRevision!==this.editorView.layoutRevision){
            this.state.scrolls={};this.state.layoutRevision=this.editorView.layoutRevision;
        }
        if(this.sceneName==='Backpack'&&this.context.backpackTab){this.state.bagTab=this.context.backpackTab;this.state.bagCosmetic=this.context.backpackKind||'all';}
        if (this.sceneName === 'Shop' && (this.context.shopPage || this.context.shopCategory === 'materials')) {
            this.state.page = this.context.shopPage || 'workshop';
            this.state.world = world;
            if (this.context.shopPage === 'supply') {
                this.state.shopCategory = undefined;
                this.state.shopWorld = 'all';
            }
        }
        if (campPage) {
            this.state.page = campPage;
            this.state.parents = [];
            this.state.world = world;
            if (campPage === 'collection' && !this.context.hubTrail?.length)
                this.state.collectionTab = 'avatars';
            this.pendingCollectionAvatar = campPage === 'collection' ? this.context.campCollectionAvatar || null : null;
            if(CAMP_ACTIVITIES.includes(this.context.campPage||''))this.pendingActivity=this.context.campPage as CampActivity;
        }
        this.mapShortcut = this.context.mapShortcut;
        this.context = { ...this.context, mapShortcut: undefined, shopCategory: undefined, shopLegacy: undefined, shopPage: undefined, campPage: undefined,backpackTab:undefined,backpackKind:undefined,campCollectionAvatar:undefined };
        try {
            saveHubReturn(this.sceneName, this.context);
        }
        catch { }
        view.on('canvas-resize', this.resize, this);
        game.on(Game.EVENT_SHOW, this.resume, this);
        void this.initialize();
    }
    private async initialize(): Promise<void> {
        this.editorView.setLoading(true, '正在准备页面…');
        const version = ++this.frameVersion;
        try {
            this.app = LocalPlaySession.browse(gameStorage(), activeCampaign());
            const art = await loadGrowthArt(this.pageArt());
            if (!this.alive || version !== this.frameVersion)
                return;
            this.bindings = new GrowthBindings(art.frames);
            this.presentation = new GrowthHubView(this.bindings, this, this.editorView);
            this.editorView.setLoading(false);
            this.ready = true;
            this.day = this.app.featureStatus().day;
            this.resize();
            if(this.pendingActivity){const page=this.pendingActivity;this.pendingActivity=null;this.openActivity(page);}
            if(this.pendingCollectionAvatar){const id=this.pendingCollectionAvatar;this.pendingCollectionAvatar=null;this.avatar(id);}
            this.schedule(this.tick, 1);
        }
        catch (e) {
            if (!this.alive)
                return;
            this.ready = false;
            this.editorView.setLoading(true, '界面加载失败，点击重试');
            this.editorView.loading?.node.once(Node.EventType.TOUCH_END, () => { void this.initialize(); });
            console.warn('[GrowthHub]', e);
        }
    }
    private readContext(scene: HubScene): ShopReturnContext { return scene === 'Shop' ? readShopReturn() : scene === 'Backpack' ? readBackpackReturn() : readCampReturn(); }
    private readState(page: HubPage, world: GrowthWorld): HubState {
        try {
            const all = JSON.parse(sys.localStorage.getItem(UI_KEY) || '{}'), s = all[this.sceneName] as HubState & {legacy?:unknown};
            if (s?.version === 1 && Object.keys(HUB_TITLES).includes(s.page) && GROWTH_WORLDS.includes(s.world) && [1, 2, 3].includes(s.recipe) && Number.isInteger(s.quantity) && s.quantity >= 1 && s.quantity <= 5
                && ['all','avatars','tools','materials','cosmetics','special'].includes(s.bagTab) && Array.isArray(s.inputs) && s.inputs.every(id => REGIONAL_MATERIALS.some(m => m.id === id)) && s.scrolls && typeof s.scrolls === 'object' && !Array.isArray(s.scrolls)
                && Object.values(s.scrolls).every(v => Number.isFinite(v) && v >= 0) && typeof s.selected === 'string' && typeof s.avatar === 'string' && ['avatars', 'frames', 'backgrounds'].includes(s.collectionTab)) {
                delete s.legacy;
                s.parents = [];
                if(s.bagWorld!=='all'&&!GROWTH_WORLDS.includes(s.bagWorld as GrowthWorld))s.bagWorld='all';
                if(!['all','avatars','frames','backgrounds'].includes(s.bagCosmetic||''))s.bagCosmetic='all';
                if(s.bagSort!=='quantity')s.bagSort='type';
                if (!s.worlds || typeof s.worlds !== 'object' || Array.isArray(s.worlds))
                    s.worlds = {};
                for (const key of Object.keys(s.worlds))
                    if (!Object.keys(HUB_TITLES).includes(key) || !GROWTH_WORLDS.includes(s.worlds[key as HubPage]!))
                        delete s.worlds[key as HubPage];
                if (this.sceneName === 'Shop' && !shopPage(s.page) || this.sceneName === 'Backpack' && s.page !== 'backpack' || this.sceneName === 'Camp' && !['camp','services','workshop','collection','wheel','quests','commissions','gifts','milestones'].includes(s.page))
                    s.page = page;
                return s;
            }
        }
        catch { /* UI preferences never replace the gameplay archive. */ }
        return freshHubState(page, world);
    }
    private saveScroll(): void { if (this.scroll && isValid(this.scroll,true) && this.scrollKey)
        this.state.scrolls[this.scrollKey] = Math.max(0, this.scroll.getScrollOffset().y); }
    private saveState(capture = true): void { if (capture)
        this.saveScroll();
        this.state.worlds[this.state.page] = this.state.world;
        try {
        let all: Record<string, unknown> = {};
        try {
            all = JSON.parse(sys.localStorage.getItem(UI_KEY) || '{}') || {};
        }
        catch { }
        all[this.sceneName] = this.state;
        sys.localStorage.setItem(UI_KEY, JSON.stringify(all));
    }
    catch { /* Navigation preferences can be retried; no gameplay asset is spent. */ } }
    private readonly resize = (): void => { if (!this.ready)
        return; this.editorView.fit(); if (this.modal)
        this.editorView.flush();
    else
        this.render(); };
    private readonly resume = (): void => { if (!this.ready || this.busy)
        return; try {
        this.preferences = loadPreferences(sys.localStorage);
        this.editorView.fit();
        if (this.readingDiscovery) this.editorView.flush();
        else this.render();
    }
    catch (e) {
        this.notice('状态读取失败，请保留存档后重试。');
    } };
    private readonly tick = (): void => { if (!this.ready || !this.alive || this.busy)
        return; try {
        const f = this.app.featureStatus();
        if (f.day !== this.day) {
            this.day = f.day;
            if (!this.modal)
                this.render();
        }
        const life = this.app.staminaStatus();
        if(this.state.page==='supply')this.root?.getComponentInChildren(ShopCatalogView)?.renderStamina(life.lives,life.maximum,life.recoveryMs);
        const label=this.bindings.find(this.root!, 'Header').getChildByName('Stamina')?.getComponentInChildren(Label);if(label)label.string = life.lives + '/' + life.maximum;
    }
    catch { } };
    render(): void {
        if (!this.ready || !this.root || !this.alive)
            return;
        this.endArtNotice?.();
        const version=++this.resourceVersion, ids=this.pageArt();
        this.deferredDialog=null;
        this.loadingPageArt=ids.some(id=>!this.bindings.frames.has(id));
        if(this.loadingPageArt){
            const finishNotice=this.artLoadingNotice();
            void loadGrowthArt(ids).then(()=>{
                if(!this.alive||version!==this.resourceVersion)return;
                const deferred=this.deferredDialog;
                this.loadingPageArt=false;this.render();
                if(deferred?.version===version)deferred.run();
            }).catch(e=>{
                if(!this.alive||version!==this.resourceVersion)return;
                this.loadingPageArt=false;
                if(this.renderedState){this.state=JSON.parse(JSON.stringify(this.renderedState));this.render();}
                this.notice('界面资源加载失败，请重新打开。');console.warn('[GrowthHub] art',e);
            }).finally(finishNotice);
            return;
        }
        const activity=this.activityPage;
        this.saveScroll();
        this.closeModal();
        this.base = this.editorView.show(this.state.page);
        if (this.state.page === 'workshop')
            this.inputs();
        this.presentation.chrome(this.root);
        this.presentation.body(this.base);
        this.editorView.flush();
        this.scroll = this.editorView.scroll;
        const key = this.state.page==='supply' ? 'shop:'+this.state.shopCategory+':'+this.state.shopWorld : this.state.page + ':' + this.state.world + ':' + this.state.bagTab + ':' + (this.state.bagWorld||'all') + ':' + (this.state.bagCosmetic||'all') + ':' + this.state.collectionTab;
        this.scrollKey = key;
        const scroller = this.scroll;
        this.scheduleOnce(() => { if (this.alive && scroller && isValid(scroller, true))
            scroller.scrollToOffset(new Vec2(0, this.state.scrolls[key] || 0), 0); }, 0);
        this.saveState(false);
        this.renderedState=JSON.parse(JSON.stringify(this.state));
        if(activity)this.openActivity(activity);
        const catalog=this.base.getComponentInChildren(ShopCatalogView)?.data;
        preloadGrowthArt(growthPrefetchArt(this.sceneName,this.state,this.app.snapshot(),this.preferences,catalog),
            ()=>this.alive&&version===this.resourceVersion);
    }
    private page(page: HubPage, world?: GrowthWorld, push = false): void {
        if(page==='camp')page='collection';
        if(this.sceneName==='Camp'&&CAMP_ACTIVITIES.includes(page)){this.openActivity(page as CampActivity);return;}
        if(this.sceneName==='Camp'&&campSceneForPage(page)!==this.node.scene!.name){
            void this.openHub('Camp',page,push,{world:world||this.state.worlds[page]||this.state.world});return;
        }
        this.saveState();
        if(push&&page!==this.state.page)this.state.parents=[...this.state.parents,this.state.page].slice(-2);
        this.state.worlds[this.state.page]=this.state.world;
        this.state.page=page;this.state.world=world||this.state.worlds[page]||this.state.world;
        this.busy=false;this.saveState();this.render();
    }
    private clearNotice(): void {
        if (!this.toastNode) return;
        this.toastNode.active = false;
        this.toastNode.destroy();
        this.toastNode = null;
    }
    private notice(message: string): Node | null {
        if (!this.root || !this.bindings)
            return null;
        this.clearNotice();
        const n = this.editorView.create('Notice');
        this.toastNode = n;
        this.bindings.text(n, 'Notice', message);
        this.bindings.play(n, () => { if (isValid(n, true))
            n.destroy(); if (this.toastNode === n)
            this.toastNode = null; });
        this.editorView.flush();
        return n;
    }
    private artLoadingNotice(): () => void {
        this.endArtNotice?.();
        let notice: Node | null = null;
        const show = () => { notice = this.notice('正在准备页面…'); };
        const finish = () => {
            this.unschedule(show);
            if (notice && this.toastNode === notice) this.clearNotice();
            if (this.endArtNotice === finish) this.endArtNotice = null;
        };
        this.endArtNotice = finish;
        this.scheduleOnce(show, .2);
        return finish;
    }
    private closeModal(): void { this.staminaOffer=null;this.activityPage=null;this.readingDiscovery=false;this.modalVersion++; if (this.modal) {
        if(isValid(this.modal,true)){this.modal.active = false;this.modal.destroy();}
        this.modal = null;
    } }
    private pageArt(page:HubPage=this.state.page):string[]{
        return growthPageArt(this.state,this.app.snapshot(),this.preferences,this.root?.getComponentInChildren(ShopCatalogView)?.data,page,false);
    }
    /** Keep the current authored UI visible while preparing an optional dialog. */
    private prepareDialogArt(ids:readonly string[],resume:()=>void):boolean {
        if(this.loadingPageArt){this.deferredDialog={version:this.resourceVersion,run:resume};return false;}
        if(ids.every(id=>this.bindings.frames.has(id)))return true;
        const version=++this.modalVersion,resourceVersion=this.resourceVersion;
        const finishNotice=this.artLoadingNotice();
        void loadGrowthArt(ids).then(()=>{if(this.alive&&version===this.modalVersion&&resourceVersion===this.resourceVersion&&!this.busy){finishNotice();resume();}})
            .catch(e=>{if(this.alive&&version===this.modalVersion&&resourceVersion===this.resourceVersion){this.notice('界面资源加载失败，请重新打开。');console.warn('[GrowthHub] art',e);}})
            .finally(finishNotice);
        return false;
    }
    private openActivity(page:CampActivity):void {
        const key={wheel:'WheelActivityDialog',quests:'QuestActivityDialog',commissions:'CommissionActivityDialog'}[page];
        if(!this.prepareDialogTemplate(key,()=>this.openActivity(page)))return;
        if(!this.prepareDialogArt(this.pageArt(page),()=>this.openActivity(page)))return;
        this.closeModal();
        const layer=this.editorView.create(key);this.modal=layer;this.activityPage=page;
        const shell=layer.getComponent(GrowthDialogShell)!;
        shell.bind(HUB_TITLES[page], () => { if (!this.busy) void this.back(); });
        if(shell.title)this.bindings.alias(shell.title.node,'ModalTitle');
        if(shell.closeNode)this.bindings.alias(shell.closeNode,'CloseModal');
        this.presentation[page](this.bindings.find(layer,'ModalContent'));
        this.editorView.flush();
        layer.getComponentsInChildren(ScrollView).forEach(scroll=>scroll.scrollToTop(0));
    }
    private prepareDialogTemplate(key: string, resume: () => void): boolean {
        if (this.editorView.templateReady(key)) return true;
        const version = ++this.modalVersion, resourceVersion = this.resourceVersion;
        this.loadingPageArt = true;
        const finishNotice = this.artLoadingNotice();
        void this.editorView.prepareTemplate(key).then(() => {
            if (this.alive && version === this.modalVersion && resourceVersion === this.resourceVersion && !this.busy) {
                this.loadingPageArt = false; finishNotice(); resume();
            }
        }).catch(error => {
            if (this.alive && version === this.modalVersion && resourceVersion === this.resourceVersion) {
                this.loadingPageArt = false;
                this.notice('界面加载失败，请重试。'); console.warn('[GrowthHub] template', error);
            }
        }).finally(finishNotice);
        return false;
    }
    private dialog(key: string, title: string, draw: (content: Node) => void): void {
        if (!this.prepareDialogTemplate(key, () => this.dialog(key, title, draw))) return;
        this.closeModal();
        const layer = this.editorView.create(key);
        this.modal = layer;
        const shell = layer.getComponent(GrowthDialogShell);
        if (shell) {
            shell.bind(title, () => { if (!this.busy) this.closeModal(); });
            if (shell.title) this.bindings.alias(shell.title.node, 'ModalTitle');
            if (shell.closeNode) this.bindings.alias(shell.closeNode, 'CloseModal');
        } else {
            this.bindings.text(layer, 'ModalTitle', title);
            this.bindings.button(layer, 'CloseModal', '×', () => this.closeModal(), !this.busy);
        }
        const content = this.bindings.find(layer, 'ModalContent');
        content.getComponentsInChildren(Button).forEach(button => button.node.active = false);
        draw(content);
        this.editorView.flush();
        layer.getComponentsInChildren(ScrollView).forEach(scroll=>scroll.scrollToTop(0));
    }
    private modalText(parent: Node, name: string, text: string): void { this.bindings.text(parent, name, text); }
    private modalButton(parent: Node, name: string, text: string, click: () => void, enabled = true): void { this.bindings.active(parent, name, true); this.bindings.button(parent, name, text, click, enabled); }
    private failure(e?: unknown): void { console.warn('[GrowthHub] 保存或操作未完成', e); this.busy = false; if(!this.alive)return; this.render(); this.notice('操作尚未确认，请联网后重试或读取最新进度。'); }
    private battleEntryFailure(error: unknown): void {
        if (!this.alive) return;
        console.warn('[GrowthHub] 关卡暂未进入', error);
        this.busy = false;
        this.render();
        if (error instanceof Error && error.message.startsWith('体力不足')) this.stamina('体力不足，补充后再出发吧。');
        else this.notice('关卡暂未进入，请重试。');
    }
    private async commit(work: () => boolean | Promise<boolean>, success: () => void): Promise<void> {
        if (this.busy)
            return;
        this.busy = true;
        let saved: boolean;
        try {
            saved = await work();
        }
        catch (e) {
            this.failure(e);
            return;
        }
        this.busy = false;
        if(!this.alive)return;
        if (!saved) {
            this.render();
            this.notice('余额或状态已更新，请重新确认。');
            return;
        }
        try {
            success();
        }
        catch (e) {
            console.warn('[GrowthHub] 已保存，界面反馈未完成', e);
            try {
                this.render();
                this.notice('操作已保存，重新打开页面可查看结果。');
            }
            catch { /* A presentation failure cannot reverse the committed reward. */ }
        }
    }
    private rewardFlight(art: string): void {
        if (!this.root)
            return;
        const n = this.editorView.create(this.sceneName === 'Shop' ? 'RewardFlightShop' : 'RewardFlightCamp');
        for (let index = 0; index < 4; index++)
            this.bindings.image(n, 'Particle' + index, art);
        this.bindings.play(n, () => { if (isValid(n, true))
            n.destroy(); });
        this.editorView.flush();
    }
    private async openHub(scene: HubScene, page?: HubPage, remember = false, options: {backpackKind?:HubState['bagCosmetic'];world?:GrowthWorld;collectionAvatar?:CollectionAvatarId} = {}): Promise<void> {
        if (this.busy)
            return;
        this.saveState();
        this.busy = true;
        const trail = remember ? [...(this.context.hubTrail || []), { scene: this.sceneName, state: JSON.parse(JSON.stringify(this.state)) as HubState }].slice(-3) : [];
        const context: ShopReturnContext = { ...this.context, hubTrail: trail, returnToBackpack: false, returnHub: remember ? this.sceneName : undefined, shopCategory: undefined, shopLegacy: undefined, shopPage: undefined, campPage: undefined,campCollectionAvatar:options.collectionAvatar };
        if (scene === 'Shop' && page && shopPage(page))
            context.shopPage = page as 'supply' | 'workshop' | 'collection';
        if (scene === 'Camp')
            context.campPage = (page || 'camp') as ShopReturnContext['campPage'];
        context.workshopWorld = options.world || this.state.world;
        if(scene==='Backpack'&&options.backpackKind){context.backpackTab='cosmetics';context.backpackKind=options.backpackKind;}
        try {
            if (scene === 'Shop')
                await openShop(context, () => this.alive);
            else if (scene === 'Backpack')
                await openBackpack(context);
            else
                await openCamp(context, () => this.alive);
        }
        catch (e) {
            if (this.alive) {
                this.busy = false;
                console.warn('[GrowthHub] Failed to open ' + scene + '/' + (page || ''), e);
                this.notice('页面暂未打开，请重试。');
            }
        }
    }
    private async back(): Promise<void> {
    if (this.busy) return;
    const leavingMapShortcut = this.mapShortcut && (!this.modal || this.mapShortcut === 'events' && this.activityPage);
    if (leavingMapShortcut) {
        this.busy = true;
        try { await returnToHubMap(this.context, this.mapShortcut === 'events' ? 'events' : undefined); }
        catch (error) { this.failure(error); }
        return;
    }
    if (this.modal) { this.closeModal(); return; }
    if (this.state.parents.length) {
        this.page(this.state.parents.pop()!);
        return;
    } if (this.busy)
        return; this.saveState(); this.busy = true; try {
        await (this.sceneName === 'Shop' ? returnFromShop() : this.sceneName === 'Backpack' ? returnFromBackpack() : returnFromCamp());
    }
    catch (e) {
        if (this.alive) {
            this.busy = false;
            this.notice('返回失败，请重试。');
        }
    } }
    async act(action: string, arg = ''): Promise<void> {
        if (!this.ready || !this.alive)
            return;
        if (action === 'back') {
            void this.back();
            return;
        }
        if (this.busy)
            return;
        if(this.loadingPageArt&&!['nav','page','world','shop-category','shop-world','bag-tab','bag-world','bag-kind','collection-tab'].includes(action))return;
        try {
            if (action === 'discovery-info') { this.showDiscovery(Number(arg)); return; }
            if (action === 'shop-category' || action === 'shop-world') {
                const catalog=this.root?.getComponentInChildren(ShopCatalogView);
                if(this.state.page!=='supply'||!catalog)return;
                if(action==='shop-category'&&!catalog.data.categories.some(c=>c.id===arg))return;
                if(action==='shop-world'&&arg!=='all'&&!GROWTH_WORLDS.includes(arg as GrowthWorld))return;
                this.saveScroll();
                if(action==='shop-category')this.state.shopCategory=arg;else this.state.shopWorld=arg;
                this.render();return;
            }
            if (action === 'shop-product') { this.shopProduct(arg); return; }
            if (action === 'nav') {
                if (arg === 'world') {
                    this.saveState();
                    this.busy = true;
                    void returnToHubMap(this.context).catch(e => this.failure(e));
                    return;
                }
                if (arg==='camp') { void this.openHub('Camp','collection'); return; }
                const scene = arg==='supply' ? 'Shop' : arg === 'backpack' ? 'Backpack' : 'Camp';
                if (scene === this.sceneName)
                    this.page(arg as HubPage);
                else
                    void this.openHub(scene, arg as HubPage);
                return;
            }
            if (action === 'page') {
                this.page(arg as HubPage, undefined, true);
                return;
            }
            if (action === 'world') {
                if (!GROWTH_WORLDS.includes(arg as GrowthWorld))
                    return;
                this.state.world = arg as GrowthWorld;
                this.state.worlds[this.state.page] = this.state.world;
                this.state.inputs = [];
                this.state.selected = '';
                this.state.avatar = COLLECTION_AVATARS.find(a => a.world === arg)!.id;
                this.render();
                return;
            }
            if (action === 'open-backpack') {
                void this.openHub('Backpack', 'backpack', true);
                return;
            }
            if (action === 'bag-tab') {
                if(!['all','avatars','tools','materials','cosmetics','special'].includes(arg))return;
                this.state.bagTab = arg as HubState['bagTab'];
                this.state.selected = '';
                this.render();
                return;
            }
            if(action==='bag-world'){if(arg!=='all'&&!GROWTH_WORLDS.includes(arg as GrowthWorld))return;this.saveScroll();this.state.bagWorld=arg as HubState['bagWorld'];this.render();return;}
            if(action==='bag-kind'){if(!['all','avatars','frames','backgrounds'].includes(arg))return;this.saveScroll();this.state.bagTab='cosmetics';this.state.bagCosmetic=arg as HubState['bagCosmetic'];this.render();return;}
            if(action==='bag-sort'){this.state.bagSort=this.state.bagSort==='quantity'?'type':'quantity';this.render();return;}
            if(action==='owned-collection'){void this.openHub('Backpack','backpack',true,{backpackKind:this.state.collectionTab});return;}
            if(action==='sign-day'){const index=Number(arg),f=this.app.featureStatus();if(index===f.signIn.index&&!f.signIn.signed){this.act('signin');return;}if(index<0||index>6)return;this.dialog('PurchaseDialog','第'+(index+1)+'天的礼物',n=>{this.bindings.image(n,'PurchaseArt','AT-GIFT-CLOSED');this.modalText(n,'PurchaseItems',rewardCaption(SIGN_IN_REWARDS[index]));this.modalText(n,'PurchaseCost',index<f.signIn.index||index===f.signIn.index&&f.signIn.signed?'已收下这份心意':'签到后打开这一份心意');this.modalText(n,'PurchaseBalance','奖励每天领取一份，按签到顺序开启');this.modalButton(n,'ConfirmPurchase','返回营地',()=>this.closeModal());});return;}
            if (action === 'bag-select') {
                this.state.selected = arg;
                this.render();
                this.bagDetail(arg);
                return;
            }
            if (action === 'bag-workshop') {
                this.state.world = arg as GrowthWorld;
                void this.openHub('Camp', 'workshop', true);
                return;
            }
            if(action==='bag-destination'&&(arg==='workshop'||arg==='collection')){void this.openHub('Camp',arg,true);return;}
            if (action === 'bag-action') {
                this.bagAction(arg);
                return;
            }
            if (action === 'collection-tab') {
                this.state.collectionTab = arg as HubState['collectionTab'];
                this.render();
                return;
            }
            if (action === 'choose-avatar') {
                this.state.avatar = arg as AvatarId;
                this.render();
                return;
            }
            if (action === 'recipe') {
                this.state.recipe = Number(arg) as 1 | 2 | 3;
                this.state.inputs = REGIONAL_MATERIALS.filter(m => m.world === this.state.world).slice(0, this.state.recipe).map(m => m.id);
                this.render();
                return;
            }
            if (action === 'ingredient') {
                if (this.inputs().includes(arg as RegionalMaterialId)) {
                    this.source(arg as RegionalMaterialId);
                    return;
                }
                this.state.inputs = this.state.recipe === 1 ? [arg as RegionalMaterialId] : [this.inputs()[this.inputs().length - 1], arg as RegionalMaterialId].filter((id, i, a) => a.indexOf(id) === i);
                this.render();
                return;
            }
            if (action === 'quantity') {
                this.state.quantity = Math.max(1, Math.min(5, this.state.quantity + Number(arg)));
                this.render();
                return;
            }
            if (action === 'craft') {
                this.craft();
                return;
            }
            if (action === 'buy') {
                this.buy(arg);
                return;
            }
            if (action === 'avatar') {
                this.avatar(arg as AvatarId);
                return;
            }
            if (action === 'target') {
                const a = COLLECTION_AVATARS.find(a => a.id === this.app.snapshot().growth?.target);
                if (a) this.openAvatarCollection(a.world, a.id);
                return;
            }
            if (action === 'source') {
                this.source(arg as RegionalMaterialId);
                return;
            }
            if (action === 'cosmetic') {
                this.cosmetic(arg as GrowthCosmeticId);
                return;
            }
            if (action === 'signin') {
                const art = materialArtId(Object.keys(this.app.featureStatus().signIn.reward)[0]);
                this.commit(async () => !!await gameTransaction(this.app, () => this.app.claimSignIn()), () => { this.render(); this.rewardFlight(art); this.notice('签到成功，补给已到账。'); });
                return;
            }
            if (action === 'first-journey') {
                const status=this.app.growthStatus(this.state.world),owned=status.firstJourney.ownsFrame;
                this.commit(async ()=>await gameTransaction(this.app, () => this.app.claimFirstJourney(status.sequence)),()=>{
                    this.render();this.notice(owned?'锤子与重排各1个已存入背包。':'永久月桂肖像框已存入背包，可在收藏中佩戴。');
                });
                return;
            }
            if (action === 'spin') {
                this.spin();
                return;
            }
            if (action === 'gift') {
                let reward: Reward | null = null;
                this.commit(async () => !!(reward = await gameTransaction(this.app, () => this.app.claimGifts([arg]))), () => {
                    const received = reward;
                    if (!received) return;
                    this.render();
                    this.dialog('PurchaseDialog', '礼盒已打开', n => {
                        const items = Object.keys(received);
                        this.bindings.image(n, 'PurchaseArt', materialArtId(items[0]));
                        this.modalText(n, 'PurchaseItems', rewardCaption(received));
                        this.modalText(n, 'PurchaseCost', '奖励已到账');
                        this.bindings.active(n, 'PurchaseBalance', items.some(item => item !== 'coins'));
                        this.modalText(n, 'PurchaseBalance', '道具可在背包中查看');
                        this.modalButton(n, 'ConfirmPurchase', '收好礼物', () => this.closeModal());
                    });
                });
                return;
            }
            if (action === 'commission') {
                this.commission(arg);
                return;
            }
            if (action === 'milestone') {
                const s = this.app.growthStatus(this.state.world);
                const stamp = s.milestones.find(entry => entry.step === Number(arg));
                if (!stamp || !stamp.ready || stamp.claimed) return;
                this.commit(async () => await gameTransaction(this.app, () => this.app.claimGrowthMilestone(s.world, stamp.step, s.sequence)), () => {
                    this.render();
                    this.notice(stamp.step === 30 ? stamp.name + '已收录 · 纪念风景已解锁' : stamp.name + '已收录');
                });
                return;
            }
            if (action === 'stamina') {
                this.stamina();
                return;
            }
            if (action === 'orchard') {
                this.saveState();
                this.busy = true;
                void (this.sceneName === 'Camp' ? returnFromCamp('orchard') : returnFromShop('orchard')).catch(e => this.failure(e));
                return;
            }
        }
        catch (e) {
            this.failure(e);
        }
    }
    private inputs(): RegionalMaterialId[] { const available = REGIONAL_MATERIALS.filter(m => m.world === this.state.world); if (this.state.inputs.length !== this.state.recipe || this.state.inputs.some(id => !available.some(m => m.id === id)))
        this.state.inputs = available.slice(0, this.state.recipe).map(m => m.id); return this.state.inputs; }
    protected onDestroy(): void {
        this.alive = false; this.frameVersion++; this.resourceVersion++; this.endArtNotice?.();
        // Navigation saved the outgoing page before restoring the destination's UI state.
        // Camp detail scenes share that preference key; a second write here would erase Back's restore.
        if (!this.busy) this.saveState();
        this.closeModal(); view.off('canvas-resize', this.resize, this); game.off(Game.EVENT_SHOW, this.resume, this);
    }
    // Transaction dialogs are defined below, keeping wallet mutation out of the view.
    private shopProduct(id:string):void {
        if(this.state.page!=='supply')return;
        if(SHOP_OFFERS.some(o=>o.id===id)){this.buy(id);return;}
        if(id==='stamina.coin'){this.stamina('',true);return;}
        if(id==='stamina.video'){void this.shopVideo();return;}
        const cosmetic=growthCosmetics.find(item=>item.id===id&&item.coins>0);
        if(!cosmetic||!this.prepareDialogArt([cosmetic.art],()=>this.shopProduct(id)))return;
        const profile=this.app.snapshot(),status=this.app.growthStatus(this.state.world);
        const owned=!!profile.growth?.cosmetics.includes(cosmetic.id),balance=profile.wallet.coins;
        this.dialog('PurchaseDialog',cosmetic.name,node=>{
            this.bindings.image(node,'PurchaseArt',cosmetic.art);
            this.modalText(node,'PurchaseItems','可在背包装备');
            this.modalText(node,'PurchaseCost',owned?'已拥有':'金币 ×'+cosmetic.coins);
            this.modalText(node,'PurchaseBalance','金币 '+balance);
            this.modalButton(node,'ConfirmPurchase',owned?'已拥有':balance<cosmetic.coins?'金币不足':'确认购买',()=>this.commit(
                ()=>gameTransaction(this.app,()=>this.app.buyGrowthCosmetic(cosmetic.id,status.sequence)),()=>{this.render();this.notice('已加入背包');}),!owned&&balance>=cosmetic.coins);
        });
    }
    private async shopVideo():Promise<void> {
        this.busy=true;
        try {
            if(this.ads===undefined)this.ads=await platformAds();
            if(!this.alive)return;
            this.busy=false;
            const life=this.app.staminaStatus(),earned=this.ads?.hasEarnedReward('stamina',this.app),available=this.ads?.available('stamina');
            this.dialog('PurchaseDialog','视频恢复',n=>{
                this.bindings.image(n,'PurchaseArt','CU-02');
                this.modalText(n,'PurchaseItems','完整观看视频，恢复1格体力');
                this.modalText(n,'PurchaseCost','当前体力 '+life.lives+'/'+life.maximum);
                this.modalText(n,'PurchaseBalance','今日剩余 '+life.adRemaining+' 次');
                this.modalButton(n,'ConfirmPurchase',earned?'领取奖励':available?'观看视频':'视频暂不可用',()=>{void this.watchLife(true);},life.lives<life.maximum&&!!(earned||life.adRemaining&&available));
                this.staminaOffer=new AdSceneOffer('stamina',this.sceneName);
                trackAdSceneExposure(this.bindings.find(n,'ConfirmPurchase'),this.ads,this.staminaOffer,!earned&&!!available&&life.lives<life.maximum&&life.adRemaining>0);
            });
        }catch(e){if(this.alive)this.failure(e);}
    }
    private buy(id: string): void {
        const offer = SHOP_OFFERS.find(o => o.id === id);
        if (!offer)
            return;
        const profile = this.app.snapshot(), order = quoteShopItem(offer, 1, profile.features.purchaseSequence);
        this.dialog("PurchaseDialog", '确认购买', n => {
            this.bindings.image(n, 'PurchaseArt', materialArtId(Object.keys(offer.reward)[0]));
            this.modalText(n, 'PurchaseItems', rewardCaption(offer.reward));
            this.modalText(n, 'PurchaseCost', '合计 ' + order.totalCoins + ' 金币');
            this.modalText(n, 'PurchaseBalance', '余额 ' + profile.wallet.coins + ' → ' + Math.max(0, profile.wallet.coins - order.totalCoins));
            this.modalButton(n, 'ConfirmPurchase', profile.wallet.coins < order.totalCoins ? '金币不足' : '确认购买',
                () => this.commit(() => purchaseShopItem(this.app, order), () => { this.render(); this.notice('购买成功，已存入背包。'); }), profile.wallet.coins >= order.totalCoins);
        });
    }
    private craft(): void {
        const world = this.state.world, status = this.app.growthStatus(world), inputs = [...this.inputs()], quantity = this.state.quantity;
        const unit = REGIONAL_RECIPE_UNITS[inputs.length], coins = quantity * REGIONAL_CRAFT_COINS, profile = this.app.snapshot();
        if (!status.unlocked)
            return;
        const missing = status.materials.find(m => inputs.includes(m.id) && m.balance < unit * quantity);
        if (missing) {
            this.source(missing.id);
            return;
        }
        this.dialog("CraftDialog", '确认合成', n => {
            this.bindings.image(n, 'CraftProduct', materialArtId(status.crafted));
            this.modalText(n, 'CraftProductName', MATERIALS.find(m => m.id === status.crafted)!.name.zh + ' ×' + quantity);
            this.modalText(n, 'CraftIngredientCosts', inputs.map(id => REGIONAL_MATERIALS.find(m => m.id === id)!.name + ' ×' + unit * quantity).join(' · '));
            this.modalText(n, 'CraftCoins', '加工费 ' + coins + '金币');
            this.modalText(n, 'CraftCoinBalance', '金币 ' + profile.wallet.coins + ' → ' + Math.max(0, profile.wallet.coins - coins));
            this.modalButton(n, 'ConfirmCraft', profile.wallet.coins < coins ? '金币不足' : '确认合成', () => this.commit(async () => await gameTransaction(this.app, () => this.app.craftRegional(world, inputs, quantity, status.sequence)), () => { this.render(); this.craftSuccess(world, quantity); }), profile.wallet.coins >= coins);
        });
    }
    private craftSuccess(world: GrowthWorld, quantity: number): void {
        const crafted = craftedForWorld(world);
        this.dialog("CraftSuccessDialog", '合成成功', n => {
            this.bindings.image(n, 'CraftedReward', materialArtId(crafted));
            this.modalText(n, 'CraftedRewardCount', MATERIALS.find(m => m.id === crafted)!.name.zh + ' ×' + quantity);
            this.modalButton(n, 'ReturnTarget', '查看背包', () => { void this.openHub('Backpack','backpack',true); });
            this.modalButton(n, 'StayWorkshop', '留在工坊', () => this.closeModal(), true);
        });
    }
    private showDiscovery(index: number): void {
        const profile = this.app.snapshot(), world = this.state.world;
        const rows = gardenAlbum(profile, world), row = rows[index];
        if (!row) return;
        const current = !row.owned && row === rows.find(entry => !entry.owned);
        this.dialog('BagItemDialog', HUB_TITLES.collection, content => {
            this.readingDiscovery = true;
            this.bindings.thumbnail(this.bindings.find(content, 'DetailIcon'), row.art);
            this.modalText(content, 'DetailTitle', row.name);
            this.modalText(content, 'DetailDescription', row.owned ? '已收录'
                : current ? discoveryHint(profile, world, row.starter) : '点亮前面的收藏后开始收集');
            if (current && !row.starter) this.modalText(content, 'DetailAmount', discoveryGroupRule());
            else if (current || row.held) this.modalText(content, 'DetailAmount', '碎片 ' + row.held + ' / ' + row.total);
            else this.bindings.active(content, 'DetailAmount', false);
            this.modalButton(content, 'DetailPrimary', '关闭', () => this.closeModal());
        });
    }
    private openAvatarCollection(world: GrowthWorld, id?: CollectionAvatarId): void {
        if(this.sceneName==='Camp'&&this.node.scene!.name!=='CampCollection'){
            void this.openHub('Camp','collection',true,{world,collectionAvatar:id});return;
        }
        this.state.collectionTab = 'avatars';
        this.page('collection', world, true);
        if (id) this.avatar(id);
    }
    private avatar(id: AvatarId): void {
        if(!avatarOwned(this.app.snapshot(),id)){this.notice('请在图鉴中查看关卡收藏');return;}
        if(!this.prepareDialogArt([avatarArtId(id)||'avatar:'+id],()=>this.avatar(id)))return;
        const profile = this.app.snapshot(), a = COLLECTION_AVATARS.find(a => a.id === id), old = EXCLUSIVE_AVATARS.find(a => a.id === id), owned = avatarOwned(profile, id), world = a?.world || this.state.world, status = this.app.growthStatus(world), name = a?.name || old?.name.zh || (id === 'girl' ? '女孩' : '男孩');
        this.state.avatar = id;
        this.dialog("AvatarDialog", name, n => {
            this.bindings.image(n, 'AvatarLarge', avatarArtId(id) || 'avatar:' + id);
            this.modalText(n, 'AvatarDescription', (a?.style || old?.description.zh || '陪伴你探索三园') + ' · 永久拥有');
            this.modalText(n, 'AvatarPrice', owned ? '已拥有' : a ? MATERIALS.find(m => m.id === status.crafted)!.name.zh + ' ' + status.balance + '/' + a.cost : '旧系列头像');
            if (owned) {
                const equipped = this.preferences.avatar === id && !usesWechatPortrait();
                this.modalButton(n, 'EquipAvatar', equipped ? '使用中' : '立即装备', () => this.equipAvatar(id), !equipped);
                this.modalButton(n, 'BackToCollection', '继续收藏', () => this.closeModal(), true);
            }

        });
    }
    private equipAvatar(id: AvatarId): void {
        if(!avatarOwned(this.app.snapshot(),id))return;
        void this.commit(()=>gameTransaction(this.app,()=>this.app.setEquipment({avatar:id})),()=>{
            this.preferences.avatar=id;savePreferences(sys.localStorage,this.preferences);choosePortraitSource('costume');this.render();this.notice('头像已装备。');
        });
    }
    private source(id: RegionalMaterialId): void {
        const m = REGIONAL_MATERIALS.find(m => m.id === id);
        if (!m)
            return;
        if(!this.prepareDialogArt([m.art],()=>this.source(id)))return;
        const status = this.app.growthStatus(m.world), entry = status.materials.find(a => a.id === id)!;
        this.dialog("SourceDialog", m.name + '从哪里来', n => {
            this.bindings.image(n, 'SourceMaterial', m.art);
            this.modalText(n, 'SourceGarden', growthWorldName(m.world) + ' · 当前第' + status.route.number + '关');
            this.modalText(n, 'SourceNote', '本关掉落' + status.route.material.name + '；' + m.name + (entry.nextDrop===status.route.number?'本关可获得。':'将在第'+entry.nextDrop+'关出现。'));
            this.modalText(n, 'SourceAccess', entry.accessible ? '继续当前对战，或开始这个大园的当前关卡。旧关只补更高档奖励差额。' : '达到探险等级要求后开放这个大园。');
            this.modalButton(n, 'GoMaterialGarden', entry.accessible ? '开始'+growthWorldName(m.world)+'当前关' : '大园尚未开放', () => { this.saveState(); if (this.sceneName === 'Camp')
                rememberCampSourcePage(this.state.page as ShopReturnContext['campPage']); this.busy = true; void openMaterialGarden(m.garden).catch(e => this.battleEntryFailure(e)); }, entry.accessible);
        });
    }
    private cosmetic(id: GrowthCosmeticId): void {
        const c = growthCosmetics.find(c => c.id === id);
        if (!c)
            return;
        const profile = this.app.snapshot(), status = this.app.growthStatus(this.state.world), owned = profile.growth?.cosmetics.includes(id);
        if(!this.prepareDialogArt([c.art],()=>this.cosmetic(id)))return;
        this.dialog("CosmeticDialog", c.name, n => {
            this.bindings.image(n, 'CosmeticPreview', c.art);
            this.modalText(n, 'CosmeticOwnership', owned ? '永久拥有 · 可搭配已拥有头像' : c.coins ? '金币 ' + c.coins : '完成对应大园30关旅途纪念');
            this.modalButton(n, 'CosmeticAction', owned ? (this.preferences.avatarFrame === id || this.preferences.profileBackground === id ? '恢复默认' : '立即使用') : c.coins ? '确认兑换' : '去旅途纪念', () => {
                if (owned) {
                    const field=c.kind==='frame'?'avatarFrame':'profileBackground';
                    void this.commit(()=>gameTransaction(this.app,()=>this.app.setEquipment({[field]:this.preferences[field]===id?null:id})),()=>{
                        const selected=this.app.snapshot().equipment!;
                        this.preferences.avatarFrame=selected.avatarFrame;this.preferences.profileBackground=selected.profileBackground;
                        savePreferences(sys.localStorage,this.preferences);this.render();this.notice('外观已同步。');
                    });
                }
                else if (c.coins)
                    this.commit(async () => await gameTransaction(this.app, () => this.app.buyGrowthCosmetic(id, status.sequence)), () => { this.render(); this.cosmetic(id); });
                else {
                    const world = ('world.' + id.split('.')[1]) as GrowthWorld;
                    if (this.sceneName === 'Camp') this.page('milestones', world, true);
                    else {
                        this.state.world = world;
                        void this.openHub('Camp', 'milestones', true);
                    }
                }
            }, owned || !c.coins || profile.wallet.coins >= c.coins);
        });
    }
    private bagDetail(id:string):void {
        const item=this.presentation.inventoryRows().find(i=>i.id===id);if(!item)return;
        if(item.avatar){this.avatar(item.avatar);return;}
        if(item.cosmetic){this.cosmetic(item.cosmetic);return;}
        if(!this.prepareDialogArt([item.art],()=>this.bagDetail(id)))return;
        if(item.world)this.state.world=item.world;
        this.dialog('BagItemDialog',item.name,n=>{
            this.bindings.image(n,'DetailIcon',item.art);this.modalText(n,'DetailTitle',item.name);this.modalText(n,'DetailDescription',item.description+'\n来源：'+item.source);this.modalText(n,'DetailAmount','已拥有 '+item.quantity+' 份');
            this.modalButton(n,'DetailPrimary',item.regional?'前往合成工坊':item.category==='tools'?'去关卡使用':item.category==='special'?'前往幸运花轮':'查看图鉴',()=>{
                if(item.category==='special'){void this.openHub('Camp','wheel',true);return;}
                this.bagAction(item.id);
            });
            if(item.regional)this.modalButton(n,'DetailSecondary','查看获取来源',()=>this.source(item.regional!));
        });
    }
    private bagAction(id: string): void {
        if (id.startsWith('avatar.')) {
            this.equipAvatar(id.slice(7) as AvatarId);
            return;
        }
        if (growthCosmetics.some(c => c.id === id)) {
            this.cosmetic(id as GrowthCosmeticId);
            return;
        }
        if (id.startsWith('tool.')) {
            this.saveState();
            this.busy = true;
            void returnToHubMap(this.context).catch(e => this.failure(e));
            return;
        }
        const material = id.replace(/^material\./, ''), crafted = ['harvestBadge', 'forestSeal', 'tideBadge'].includes(material);
        void this.openHub('Camp', crafted ? 'collection' : 'workshop', true);
    }
    private commission(id: string): void { const status = this.app.growthStatus(this.state.world), c = status.commissions.find(c => c.id === id); if (!c || c.claimed)
        return; if (c.wins < 2) {
        this.source(c.material);
        return;
    } this.commit(async () => await gameTransaction(this.app, () => this.app.claimCommission(id, status.sequence)), () => { this.render(); this.rewardFlight(materialArtId(c.material)); this.notice('3份采集原料已存入背包。'); }); }
    private spin(): void {
        const wheel = this.activityPage === 'wheel' && this.modal ? this.bindings.find(this.modal, 'ModalContent')
            : this.state.page === 'wheel' ? this.base : null;
        if (!wheel) return;
        this.commit(async () => !!await gameTransaction(this.app, () => this.app.spin()), () => {
            const result = this.app.featureStatus().spin.result!;
            this.presentation.playWheel(wheel, result.index, () => {
                if (!this.alive) return;
                this.busy = false;
                this.presentation.chrome(this.root!);
                this.presentation.wheel(wheel);
                this.notice(rewardCaption(result.reward) + ' · 已到账');
            });
            this.busy = true;
        });
    }
    private stamina(note = '',coinOnly=false,offer=this.staminaOffer||new AdSceneOffer('stamina',this.sceneName)): void {
        const life = this.app.staminaStatus(), status = this.app.growthStatus(this.state.world), earned = this.ads?.hasEarnedReward('stamina', this.app), available = !!this.ads?.available('stamina');
        const token = this.modalVersion + 1;
        const quote = { day: status.day, sequence: status.sequence, price: status.coinStamina.price, lives: life.lives }, coin = () => { const balance = this.app.snapshot().wallet.coins; this.dialog("CoinLifeDialog", '确认补充体力', n => { this.modalText(n, 'CoinLifePrice', '花费 ' + quote.price + ' 金币，恢复1格体力'); this.modalText(n, 'CoinLifeBalance', '金币 ' + balance + ' → ' + Math.max(0, balance - quote.price)); this.modalButton(n, 'ConfirmCoinLife', '确认补充', () => this.commit(async () => await gameTransaction(this.app, () => this.app.buyCoinLife(quote)), () => { this.render(); if(coinOnly)this.notice('体力已恢复1格。');else this.stamina('体力已恢复1格。'); }),life.lives<life.maximum&&life.enabled&&status.coinStamina.remaining>0&&balance>=quote.price); this.modalButton(n, 'CancelCoinLife', '取消', () => {if(coinOnly)this.closeModal();else this.stamina();}, true); }); };
        if(coinOnly){coin();return;}
        this.dialog("StaminaDialog", '体力恢复', n => {
            this.modalText(n, 'StaminaNow', life.lives + '/' + life.maximum);
            this.modalText(n, 'StaminaNote', note || '胜利不扣体力，失败消耗1格');
            const coinFirst = life.adRemaining <= 2, full = life.lives >= life.maximum;
            this.modalText(n,'StaminaAdDetail','今日剩余 '+life.adRemaining+' 次');
            this.modalText(n,'StaminaCoinDetail',quote.price+'金币 · 余'+status.coinStamina.remaining+'次');
            this.modalButton(n, 'StaminaAd', full ? '体力已满' : earned ? '领取奖励' : !life.adRemaining ? '今日已用完' : available ? '观看广告' : this.ads === undefined ? '准备中…' : '暂不可用', () => { void this.watchLife(); }, !full && !!(earned || life.adRemaining && available));
            this.modalButton(n, 'StaminaCoin', full ? '体力已满' : status.coinStamina.remaining ? '确认恢复' : '今日已用完', coin, !full && life.enabled && status.coinStamina.remaining > 0 && this.app.snapshot().wallet.coins >= quote.price);
            this.bindings.find(n, 'StaminaCoinRow').setSiblingIndex(coinFirst ? 0 : 1);
            const seconds=Math.max(0,Math.ceil(life.recoveryMs/1000));
            this.modalText(n, 'CoinLifeLimit', full?'体力已满 · 每30分钟自然恢复1格':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' 后恢复1格');
            this.staminaOffer=offer;
            trackAdSceneExposure(this.bindings.find(n,'StaminaAd'),this.ads,offer,!full&&!earned&&available&&life.adRemaining>0);
        });
        if (this.ads === undefined)
            void platformAds().then(service => { this.ads = service; if (this.alive && this.modal && this.modalVersion === token)
                this.stamina(note,false,offer); }).catch(() => { this.ads = null; if (this.alive && this.modal && this.modalVersion === token)
                this.stamina(note,false,offer); });
    }
    private async watchLife(fromShop=false): Promise<void> { if (this.busy || !this.ads)
        return; this.busy = true; const token = this.modalVersion; try {
        const result = await this.ads.watch(this.app, 'stamina',this.sceneName);
        if (!this.alive)
            return;
        this.busy = false;
        if (this.modalVersion !== token)
            return;
        this.render();
        if(fromShop)this.notice(adNotice(result));else this.stamina(adNotice(result));
    }
    catch (e) {
        if (this.alive)
            this.failure(e);
    } }
}
