import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { _decorator, Button, Component, Label, Node, Sprite, SpriteFrame, UITransform, Widget, isValid } from 'cc';
import type { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { ATLAS_GARDENS, discoveryBatch } from './AtlasMapModel';
import type { GameLanguage } from './GameText';
import { MAP_PAGE_READY } from './MapUiEvents';
import { loadAdventureScene, selectAtlasFocus, takeAtlasFocus } from './SceneNavigation';
const { ccclass, property } = _decorator;
interface MapOwner {
    app: LocalPlaySession; busy: boolean; model?: unknown; ready?: boolean;
    preferences: { language: GameLanguage }; dialogs?: { root: Node }; refreshView(): void;
    message?(value: string): void;
}

/** One shared map-only announcement; battles never interrupt play with discovery popups. */
@ccclass('DiscoveryNoticeView')
export class DiscoveryNoticeView extends Component {
    @property(Node) overlay: Node | null = null;
    @property(Node) paper: Node | null = null;
    @property(Button) confirm: Button | null = null;
    @property(Button) later: Button | null = null;
    @property(Label) laterLabel: Label | null = null;
    @property(Label) title: Label | null = null;
    @property(Label) subtitle: Label | null = null;
    @property(Label) confirmation: Label | null = null;
    @property([Node]) cards: Node[] = [];
    @property([Sprite]) illustrations: Sprite[] = [];
    @property([Label]) worldNames: Label[] = [];
    @property([Label]) gardenNames: Label[] = [];
    @property([Label]) tags: Label[] = [];
    @property([SpriteFrame]) gardenFrames: SpriteFrame[] = [];
    private owner: MapOwner | null = null;
    private ids: string[] = [];
    private saved = false;
    private destination = '';
    private readonly explore = (): void => { void this.visitDiscovery(); };
    private readonly dismiss = async (): Promise<void> => {
        const owner = this.owner;
        if (!owner || !this.overlay?.active) return;
        try {
            if (!this.saved) await gameTransaction(owner.app, () => owner.app.acknowledgeDiscoveries(this.ids));
            if (!isValid(this, true)) return;
            this.overlay.active = false; owner.busy = false; owner.refreshView(); this.ids = [];
        } catch { if (this.confirmation) this.confirmation.string = '保存失败，点此重试'; }
    };
    private async visitDiscovery(): Promise<void> {
        const owner = this.owner;
        if (!owner || !this.overlay?.active) return;
        await this.dismiss();
        if (this.overlay.active) return;
        const atlas = this.node.parent?.getComponentInChildren('AtlasMapView') as unknown as { focus(id: string, duration: number): void };
        if (atlas) { atlas.focus(this.destination, .35); return; }
        owner.busy = true; owner.refreshView(); selectAtlasFocus(this.destination);
        try { await loadAdventureScene('AtlasMap'); }
        catch {
            takeAtlasFocus();
            if (isValid(this, true)) { owner.busy = false; owner.refreshView(); owner.message?.(owner.preferences.language === 'en' ? 'Unable to open the map. Please try again.' : '地图暂时无法打开，请重试。'); }
        }
    }
    protected onLoad(): void {
        if (this.node.scene?.name.startsWith('GardenMap')) return;
        const canvas = this.node.parent!;
        this.owner = (canvas.getComponent('MapPageController') || canvas.getComponent('GardenMapController')) as unknown as MapOwner;
        this.confirm?.node.on(Button.EventType.CLICK, this.explore, this);
        this.later?.node.on(Button.EventType.CLICK, this.dismiss, this);
        canvas.on(MAP_PAGE_READY, this.check, this);
        this.scheduleOnce(this.check, 0);
        this.schedule(this.check, .25);
    }
    protected onDestroy(): void {
        this.confirm?.node?.off(Button.EventType.CLICK, this.explore, this);
        this.later?.node?.off(Button.EventType.CLICK, this.dismiss, this);
        this.node.parent?.off(MAP_PAGE_READY, this.check, this);
    }
    private async check(): Promise<void> {
        const owner = this.owner;
        if (!owner?.app || owner.busy || this.overlay?.active || owner.dialogs?.root.active || !(owner.ready || owner.model)) return;
        const features = this.node.parent?.getComponent('MapFeaturesController') as unknown as { panel?: unknown; busy?: boolean };
        if (features?.busy || features?.panel) return;
        const profile = owner.app.snapshot(), batch = discoveryBatch(profile);
        if (!batch.length || !this.overlay) return;
        const en = owner.preferences.language === 'en';
        this.ids = batch.flatMap(b => [...(b.newRegion ? [b.world.id] : []), ...b.gardens.map(g => g.id)]);
        if (this.title) this.title.string = en ? 'A new journey awaits!' : '发现新的乐园';
        if (this.subtitle) this.subtitle.string = en ? 'Your adventure has opened new paths' : '你走过的每一步，都让世界更辽阔';
        if (this.confirmation) this.confirmation.string = en ? 'Take a look' : '去看看';
        if (this.laterLabel) this.laterLabel.string = en ? 'Keep playing' : '继续闯关';
        this.destination = batch[0].gardens[0]?.id || batch[0].world.districts[0].id;
        const height = 560 + (batch.length - 1) * 155;
        this.paper?.getComponent(UITransform)?.setContentSize(642, height);
        this.title?.node.setPosition(0, height / 2 - 75);
        this.subtitle?.node.setPosition(0, height / 2 - 133);
        this.confirm?.node.setPosition(0, -height / 2 + 110);
        this.later?.node.setPosition(0, -height / 2 + 42);
        this.cards.forEach((card, index) => {
            const item = batch[index]; card.active = !!item;
            if (!item) return;
            card.setPosition(0, (batch.length - 1) * 77.5 - index * 155 - 5);
            this.worldNames[index].string = item.world.name[en ? 'en' : 'zh'];
            this.gardenNames[index].string = item.gardens.map(g => g.name[en ? 'en' : 'zh']).join(en ? ' · ' : '、');
            this.tags[index].string = item.newRegion ? en ? 'NEW REGION' : '新区域已开放' : en ? 'NEW GARDEN' : '新小园已开放';
            const garden = item.gardens[0] || item.world.districts[0];
            this.illustrations[index].spriteFrame = this.gardenFrames[ATLAS_GARDENS.findIndex(g => g.id === garden.id)];
        });
        owner.busy = true; owner.refreshView();
        this.node.setSiblingIndex(this.node.parent!.children.length - 1);
        this.overlay.active = true;
        this.getComponentsInChildren(Widget).forEach(w => w.updateAlignment());
        // A short display acknowledgement is persisted independently of a later battle or app restart.
        this.saved = false;
        try { await gameTransaction(owner.app, () => owner.app.acknowledgeDiscoveries(this.ids)); this.saved = true; }
        catch { if (this.confirmation) this.confirmation.string = en ? 'Retry saving' : '保存失败，点此重试'; }
    }
}
