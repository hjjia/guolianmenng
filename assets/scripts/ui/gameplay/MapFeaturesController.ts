import { openFriendPk } from './FriendPkNavigation';
import type { FriendPkPanel } from './FriendPkPanel';
import { observePkInvitations, pendingPkInvitation, takePkInvitation } from './FriendPkData';
import { worldRouteFrontier, worldRouteLevelId } from '../../gameplay/levels/WorldRoutes';
import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { gameStorage } from './GameAccountRuntime';
import { _decorator, Component, Game, Node, ScrollView, game, view, instantiate, isValid, sys } from 'cc';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { enterOrchardBattle } from './BattleEntry';
import { loadPreferences } from './controllers/AdventurePreferences';
import { activeCampaign } from '../../gameplay/levels/LocalLevelCatalog';
import { gardenDistrict, gardenWorld } from '../../gameplay/levels/WorldCatalog';
import { MapSideActionsView, MAP_FEATURE_OPEN } from './MapSideActionsView';
import { FeaturePanelView } from './FeaturePanelView';
import { featurePrefab, featureSprite } from './FeatureAssets';
import { MapPageController } from './MapPageController';
import { GardenMapController } from './GardenMapController';
import { mapDestination } from './MapPageModel';
import { saveGardenVisit } from './GardenMapModel';
import { adventureAssets, openShop, openBackpack, openCamp, ShopReturnContext, takeShopActivity } from './SceneNavigation';
import { MAP_PAGE_READY } from './MapUiEvents';
import { ATLAS_LAYOUT_VERSION } from './AtlasMapModel';
import { AtlasMapView } from './AtlasMapView';

const { ccclass, property } = _decorator;
@ccclass('MapFeaturesController')
export class MapFeaturesController extends Component {
    @property(Node) commonUI: Node | null = null;
    app!: LocalPlaySession;
    side: MapSideActionsView | null = null;
    panel: FeaturePanelView | null = null;
    private stopInvites?: () => void;
    private loadingInvitation = false;
    private version = 0;
    private orchardFromEvents = false;
    private alive = true;
    private busy = false;
    private readonly layoutPanel = (): void => { this.panel?.layoutDialog(); };
    private readonly enter = (id: string, fromEvents = false) => { void this.open(id, fromEvents); };
    private readonly pageReady = () => { this.refresh(false); this.openReturnActivity(); };
    private readonly resume = () => { try { this.refresh(false); this.redrawPanel(); this.scheduleRewardDay(); } catch { this.side?.notice('档案读取失败，请重试。'); } };
    protected onLoad(): void {
        this.stopInvites=observePkInvitations(()=>this.openReturnActivity());
        this.side = this.commonUI?.getComponent(MapSideActionsView) || null;
        this.side?.node.on(MAP_FEATURE_OPEN, this.enter, this);
        this.node.on(MAP_PAGE_READY, this.pageReady, this);
        game.on(Game.EVENT_SHOW, this.resume, this); view.on('canvas-resize', this.layoutPanel, this);
        try { this.app = LocalPlaySession.browse(gameStorage(), activeCampaign()); this.refresh(); this.scheduleRewardDay(); this.scheduleOnce(() => this.openReturnActivity(), 0); }
        catch { this.side?.notice('档案读取失败，请保留存档后重试。'); }
        this.schedule(() => { if (this.app) this.renderStamina(); }, 1);
    }
    private scheduleRewardDay(): void {
        this.unschedule(this.rewardDayChanged);
        const now = Date.now(), shifted = now + 8 * 3600000;
        this.scheduleOnce(this.rewardDayChanged, (86400000 - shifted % 86400000) / 1000 + .05);
    }
    private readonly rewardDayChanged = (): void => {
        if (!this.alive) return;
        try { this.refresh(); this.redrawPanel(); } catch { this.side?.notice('奖励状态读取失败，请重试。'); }
        this.scheduleRewardDay();
    };
    protected onDestroy(): void {
        this.alive = false; this.version++;this.stopInvites?.();
        this.node.off(MAP_PAGE_READY, this.pageReady, this);
        if (this.side && isValid(this.side, true) && this.side.node && isValid(this.side.node, true)) this.side.node.off(MAP_FEATURE_OPEN, this.enter, this);
        game.off(Game.EVENT_SHOW, this.resume, this); view.off('canvas-resize', this.layoutPanel, this);
    }
    refresh(reloadMap = true): void {
        if (!this.app || !this.alive) return;
        const ready = this.isPageReady();
        this.side?.render(this.app.featureStatus(), !this.busy && ready);
        this.renderStamina();
        if (ready && reloadMap) {
            this.node.getComponent(MapPageController)?.reloadProgress();
            this.node.getComponent(GardenMapController)?.reloadProgress();
        }
    }
    private renderStamina(): void {
        const s = this.app.staminaStatus();
        if (this.side?.staminaButton) this.side.staminaButton.node.active = s.enabled;
        if (this.side?.staminaLabel) this.side.staminaLabel.string = `${s.lives}/${s.maximum}`;
    }
    private isPageReady(): boolean {
        const map = this.node.getComponent(MapPageController), garden = this.node.getComponent(GardenMapController);
        return garden ? !!garden.model && !garden.busy : !!map?.ready;
    }
    private openReturnActivity(): void {
        if (!this.alive || !this.app || !this.isPageReady()) return;
        const letter = this.node.getChildByName('FriendPkPanel')?.getComponent('FriendPkPanel') as FriendPkPanel | null;
        if (letter) {
            if (pendingPkInvitation()) letter.openIncoming();
            return;
        }
        if (pendingPkInvitation()) {
            if (!this.loadingInvitation) void this.openMapInvitation();
            return;
        }
        const id = takeShopActivity(this.node.getComponent(GardenMapController) ? 'GardenMap' : 'AtlasMap');
        if (id) void this.open(id);
    }
    private mapLevel(): string {
        const profile = this.app.snapshot();
        const garden = this.node.getComponent(GardenMapController)?.gardenId || mapDestination(profile).gardenId;
        return worldRouteLevelId(garden, worldRouteFrontier(garden, profile));
    }
    private async openMapInvitation(): Promise<void> {
        this.loadingInvitation = true;
        try {
            const prefab = await adventureAssets.acquirePrefab('dialog-ui', 'dialogs/FriendPkPanel');
            if (!this.alive || !this.isPageReady() || !pendingPkInvitation()) {
                prefab.decRef();
                return;
            }
            const root = instantiate(prefab);
            root.once(Node.EventType.NODE_DESTROYED, () => prefab.decRef());
            const letter = root.getComponent('FriendPkPanel') as FriendPkPanel | null;
            if (!letter) {
                root.destroy();
                throw new Error('挑战信组件未绑定');
            }
            letter.mountOnMap(this.node, takePkInvitation(), this.mapLevel());
            this.node.addChild(root);
        } catch (error) {
            if (this.alive) this.side?.notice('挑战信暂未打开，可在好友 PK 中重试');
            console.warn('[MapFeatures] invitation', error);
        } finally {
            this.loadingInvitation = false;
        }
    }
    private async openPk(): Promise<void> {
        if (pendingPkInvitation()) {
            this.openReturnActivity();
            return;
        }
        this.busy = true;
        this.refresh(false);
        try { await openFriendPk(this.node, { level: this.mapLevel() }); }
        catch { if (this.alive) this.side?.notice('挑战资源暂未加载，请重试'); }
        finally {
            this.busy = false;
            if (this.alive) this.refresh(false);
        }
    }
    private origin(): ShopReturnContext {
        const garden = this.node.getComponent(GardenMapController);
        const destination = mapDestination(this.app.snapshot());
        const gardenId = garden?.gardenId || destination.gardenId;
        const atlas = this.getComponentInChildren(AtlasMapView);
        const scroll = garden ? garden.mapView?.getComponent(ScrollView) : atlas?.scroll;
        scroll?.stopAutoScroll();
        const offset = Math.max(0, scroll?.getScrollOffset().y || 0);
        const offsetX = Math.max(0, -(scroll?.getScrollOffset().x || 0));
        if (garden?.model) saveGardenVisit(sys.localStorage, garden.gardenId, { currentNumber: garden.model.currentNumber, offset, layoutVersion: garden.layoutVersion });
        const mapVersion = garden ? garden.layoutVersion : atlas?.visitVersion ?? ATLAS_LAYOUT_VERSION;
        return { scene: garden ? 'GardenMap' : 'AtlasMap', theme: garden ? ({ fruit: 'fruit', pet: 'forest', ocean: 'ocean' } as const)[gardenWorld(gardenDistrict(garden.gardenId).worldId).themeId] : destination.theme, gardenId, offset, offsetX, mapVersion };
    }
    async open(id: string, fromEvents = false): Promise<void> {
        if (this.busy || !this.app || !this.isPageReady()) return;
        if(id==='friendPk'){await this.openPk();return;}
        if (id === 'events') { this.side?.showActivities(this.app.featureStatus()); return; }
        if (id === 'world') {
            const garden = this.node.getComponent(GardenMapController);
            if (garden) await garden.returnToMap();
            else this.getComponentInChildren(AtlasMapView)?.locateProgress();
            return;
        }
        if (id === 'stamina') {
            const host = this.node.getComponent(GardenMapController) || this.node.getComponent(MapPageController);
            if (host) await host.showStaminaOptions();
            return;
        }
        const destinations = { camp: 'camp', signin: 'services', spin: 'wheel', gifts: 'gifts', quests: 'quests' } as const;
        if (Object.prototype.hasOwnProperty.call(destinations, id)) {
            const page = id === 'camp' ? 'collection' : destinations[id as keyof typeof destinations];
            this.busy = true;
            this.side?.render(this.app.featureStatus(), false);
            this.side?.notice(id === 'camp' ? '正在打开图鉴…' : id === 'signin' ? '正在打开日常…' : '正在打开活动…');
            try { await openCamp({ ...this.origin(), campPage: page, mapShortcut: fromEvents ? 'events' : id === 'signin' ? 'daily' : undefined }, () => this.alive); }
            catch (error) {
                if (this.alive) { this.busy = false; this.side?.notice('页面暂未打开，请重试。'); this.refresh(); }
                console.warn('[MapFeatures] open', id, error);
            }
            return;
        }
        if (id !== 'shop' && id !== 'backpack' && id !== 'orchard') return;
        if (id === 'orchard' && !this.app.orchardStatus().dailyUnlocked && !this.app.orchardStatus().materialUnlocked) return;

        const token = ++this.version; this.busy = true; this.side?.render(this.app.featureStatus(), false);
        try {
            if (id === 'shop') {
                this.side?.notice('正在打开商店…');
                await openShop({ ...this.origin(), shopPage: 'supply' }, () => this.alive && token === this.version && this.isPageReady()); return;
            }
            if (id === 'backpack') {
                this.side?.notice('正在打开背包…');
                await openBackpack(this.origin()); return;
            }
            const prefab = await featurePrefab('OrchardPanel');
            if (!this.alive || token !== this.version) return;
            this.closeNodes();
            const root = instantiate(prefab); root.active = false; root.parent = this.side!.overlay!;
            this.panel = root.getComponent(FeaturePanelView);
            if (!this.panel) throw new Error('功能面板组件未绑定。');
            this.orchardFromEvents = fromEvents;
            this.panel.bind(action => { void this.action(action); });
            this.panel.configureDialog(this.origin().theme);
            await this.renderPanel(); this.layoutPanel();
            if (!this.alive || token !== this.version) { root.destroy(); return; }
            this.side!.overlay!.active = true; this.side!.overlay!.setSiblingIndex(this.side!.overlay!.parent!.children.length - 1);
            this.commonUI?.setSiblingIndex(this.commonUI.parent!.children.length - 1); root.active = true;
        } catch (error) { this.closeNodes(); this.side?.notice('功能加载失败，请重试。'); console.warn('[MapFeatures]', error); }
        finally { if (this.alive) { this.busy = false; this.refresh(); } }
    }
    close(): void { this.version++; this.closeNodes(); this.busy = false; this.refresh(); }
    private closeNodes(): void {
        if (this.panel && isValid(this.panel.node, true)) {
            this.panel.node.active = false;
            this.panel.node.destroy();
        }
        this.panel = null;
        if (this.side?.overlay) this.side.overlay.active = false;
    }
    private async renderPanel(): Promise<void> {
        const v = this.panel;
        if (!v) return;
        const o = this.app.orchardStatus();
        const range = (a: number[]) => a[0] === a[2] ? String(a[0]) : `${a[0]}～${a[2]}`;
        v.text('ExchangeTitle', '果园工坊'); v.text('ExchangeNote', '果露合成徽章，兑换永久限定头像'); v.text('ExchangeMaterialsText', '前往果园工坊');
        v.text('Balance', `工坊果露 ${o.dailyBalance}`); v.show('ClaimDew', o.welcome);
        v.text('ClaimDewText', this.app.snapshot().growth ? '领取丰收徽章 ×1' : `领取果露 ×${o.welcomeReward}`);
        v.text('HarvestStatus', o.harvestPending ? `待采收 ${o.harvestPending} 次 · 果露${range(o.harvestAmounts)} · 重玩仅补差额` : o.harvestUnlocked ? `再完成 ${Math.max(0, o.nextHarvest - o.clears)} 个新关开启下一次丰收` : '继续探索，开启丰收采收');
        v.text('HarvestStartText', o.harvestUnlocked ? (o.harvestPending ? '开始丰收' : '重玩丰收') : '继续探索后开放'); v.enable('HarvestStart', o.harvestUnlocked);
        v.text('DailyStatus', !o.dailyUnlocked ? `首通${o.dailyUnlockClears}关开放每日挑战` : o.dailyResume ? `继续 ${o.dailyResumeDate} 的未完成委托` : o.dailyClaimed ? '今日已完成，可重玩挑战更高得分' : `${o.day} · 只用已学机关，重试保持初盘`);
        v.text('DailyStartText', o.dailyResume ? '继续委托' : o.dailyClaimed ? '重玩委托 · 仅补差额' : `每日委托 · 果露${range(o.dailyAmounts)}`); v.enable('DailyStart', o.dailyUnlocked);
        v.text('Journal', `丰收手册第${o.pages + 1}页 ${o.journal}/3 · 完成另得果露${o.journalReward}`);
        v.text('Footer', o.bestHarvest ? `丰收最高 ${o.bestHarvest} 分 · 主线可以随时继续` : '未完成的主线可以随时继续');
        v.image('FruitDewIcon', await featureSprite('fruit', 'fruitDew'));
    }
    private redrawPanel(): void {
        if (this.panel) void this.renderPanel().catch(() => this.side?.notice('面板显示失败，请关闭后重新打开。'));
    }
    private async action(id: string): Promise<void> {
        if (this.busy) return;
        if (id === 'Close' || id === 'Continue') {
            const reopen = this.orchardFromEvents;
            this.orchardFromEvents = false;
            this.close();
            if (reopen) this.side?.showActivities(this.app.featureStatus());
            return;
        }
        this.busy = true;
        try {
            if (id === 'ClaimDew') {
                await gameTransaction(this.app, () => this.app.claimFruitWelcome());
                await this.renderPanel();
            } else if (id === 'ExchangeMaterials') {
                await openShop({ ...this.origin(), shopCategory: 'materials' });
            } else if (id === 'HarvestStart' || id === 'DailyStart') {
                const token = this.version;
                const activity = id === 'HarvestStart' ? 'harvest' : 'daily';
                await enterOrchardBattle(this.app, loadPreferences(sys.localStorage), activity, () => this.alive && token === this.version);
            }
        } catch (error) {
            this.side?.notice('操作未保存，请重试。');
            console.warn('[MapFeatures]', error);
        } finally {
            this.busy = false;
            this.refresh();
        }
    }
}
