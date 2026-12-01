import { _decorator, Button, Component, isValid, Label, Node } from 'cc';
import type { CampGardenCommand, CampGardenStatus } from '../../gameplay/application/CampGarden';
import { CAMP_PLOT_COUNT } from '../../gameplay/application/CampGarden';
import { CAMP_CROP_IDS } from '../../gameplay/application/CampGardenCatalog';
import type { CampCropId } from '../../gameplay/application/CampGardenCatalog';
import { CampGardenPlotView } from './CampGardenPlotView';
const { ccclass, property } = _decorator;
export interface CampGardenBindings {
    read: () => CampGardenStatus; busy: () => boolean; command: (command: CampGardenCommand) => void;
    orders: () => void; shop: () => void; hint: (message: string) => void;
}
/** Authored plots and crop choices; selecting a crop is view state and never writes a save. */
@ccclass('CampGardenView')
export class CampGardenView extends Component {
    @property([CampGardenPlotView]) plots: CampGardenPlotView[] = [];
    @property(Label) stock: Label | null = null;
    @property(Label) task: Label | null = null;
    @property(Label) seedCaption: Label | null = null;
    @property(Label) orderCaption: Label | null = null;
    @property(Button) seeds: Button | null = null;
    @property(Button) order: Button | null = null;
    @property(Button) shop: Button | null = null;
    @property([Button]) cropButtons: Button[] = [];
    @property([Label]) cropNames: Label[] = [];
    @property([Label]) cropStocks: Label[] = [];
    @property([Label]) cropTimes: Label[] = [];
    @property([Node]) cropSelected: Node[] = [];
    private bindings?: CampGardenBindings;
    private selected: CampCropId = 'moon';
    private status?: CampGardenStatus;
    private readonly choices: (() => void)[] = [];
    protected onLoad(): void {
        if (!this.seeds || !this.order || !this.shop || !this.stock || !this.task || !this.seedCaption || !this.orderCaption
            || this.plots.length !== CAMP_PLOT_COUNT || [this.cropButtons, this.cropNames, this.cropStocks, this.cropTimes, this.cropSelected].some(rows => rows.length !== CAMP_CROP_IDS.length)) throw Error('花圃缺少原生地块、花种或订单绑定。');
        this.seeds.node.on(Button.EventType.CLICK, this.claim, this);
        this.order.node.on(Button.EventType.CLICK, this.openOrders, this);
        this.shop.node.on(Button.EventType.CLICK, this.openShop, this);
        this.cropButtons.forEach((button, index) => {
            const action = () => this.choose(CAMP_CROP_IDS[index]); this.choices.push(action); button.node.on(Button.EventType.CLICK, action);
        });
    }
    bind(bindings: CampGardenBindings): void {
        this.bindings = bindings; this.refresh(); this.unschedule(this.refresh); this.schedule(this.refresh, 1);
    }
    private claim = (): void => { if (this.status && !this.bindings?.busy()) this.bindings?.command({ type: 'claimSeeds', revision: this.status.revision }); };
    private openOrders = (): void => { if (!this.bindings?.busy()) this.bindings?.orders(); };
    private openShop = (): void => { if (!this.bindings?.busy()) this.bindings?.shop(); };
    private choose(id: CampCropId): void {
        if (!this.status || this.bindings?.busy()) return;
        const crop = this.status.crops.find(row => row.id === id)!;
        if (!crop.unlocked) { this.bindings?.hint(crop.unlockHint); return; }
        this.selected = id; this.refresh();
    }
    private refresh = (): void => {
        if (!this.bindings || !this.stock || !this.task || !this.seedCaption || !this.orderCaption) return;
        const s = this.bindings.read(); this.status = s;
        const busy = this.bindings.busy(), enabled = s.unlocked && s.started && !busy;
        this.stock.string = '花种 ' + s.seeds + '   鲜花 ' + s.flowers + '   花肥 ' + s.fertilizer;
        this.seedCaption.string = !s.started ? '领花种 ×3' : s.pendingSeeds ? '领花种 ×' + s.pendingSeeds : '首通得花种';
        this.seeds!.interactable = s.unlocked && s.pendingSeeds > 0 && !busy;
        this.orderCaption.string = '花束订单' + (s.orders.some(row => row.canDeliver) ? ' · 可交付' : '');
        this.order!.interactable = !busy; this.shop!.interactable = !busy;
        s.crops.forEach((crop, i) => {
            this.cropNames[i].string = crop.name; this.cropStocks[i].string = '种 ' + crop.seeds + ' · 花 ' + crop.flowers;
            this.cropTimes[i].string = !crop.unlocked ? '待解锁' : crop.growMs >= 3600_000 ? crop.growMs / 3600_000 + '小时' : crop.growMs / 60_000 + '分钟';
            this.cropSelected[i].active = crop.id === this.selected; this.cropButtons[i].interactable = !busy;
        });
        const selected = s.crops.find(row => row.id === this.selected)!;
        const overnight = s.crops.find(row => row.id === 'orchid')!;
        this.task.string = !s.unlocked ? '先邀请小狐，一起照料花圃' : !s.started ? '小狐送你3粒月露花种，领来试试吧'
            : s.plots.some(p => p.stage === 'dry') ? '浇水后开始成长，离线也会继续长大'
            : s.plots.some(p => p.stage === 'bloom') ? '花开啦！收获后可以交付花束订单'
            : s.canDeliver ? '有花束订单可以交付，去看看吧'
            : overnight.seeds && !overnight.planted ? '新得玉露兰花种，滑动选花种下，明天来看'
            : !selected.seeds ? '收获会返还花种，也可在商店补充'
            : '已选' + selected.name + ' · 点空地播种，向上滑看更多地';
        this.plots.forEach((view, index) => {
            const p = s.plots[index];
            view.bind(p, enabled && (p.stage !== 'empty' || selected.seeds > 0) && (p.stage !== 'locked' || s.coins >= s.openCost), s.openCost, () => {
                const revision = s.revision;
                const command: CampGardenCommand = p.stage === 'locked' ? { type: 'open', plot: index, revision }
                    : p.stage === 'empty' ? { type: 'plant', plot: index, cropId: this.selected, revision }
                    : { type: p.stage === 'dry' ? 'water' : 'harvest', plot: index, revision };
                this.bindings?.command(command);
            }, () => this.bindings?.command({ type: 'fertilize', plot: index, revision: s.revision }));
        });
    };
    protected onEnable(): void { if (this.bindings) { this.refresh(); this.unschedule(this.refresh); this.schedule(this.refresh, 1); } }
    protected onDisable(): void { this.unschedule(this.refresh); }
    protected onDestroy(): void {
        this.unschedule(this.refresh);
        if (this.seeds && isValid(this.seeds, true)) this.seeds.node.off(Button.EventType.CLICK, this.claim, this);
        if (this.order && isValid(this.order, true)) this.order.node.off(Button.EventType.CLICK, this.openOrders, this);
        if (this.shop && isValid(this.shop, true)) this.shop.node.off(Button.EventType.CLICK, this.openShop, this);
        this.cropButtons.forEach((button, i) => { if (isValid(button, true)) button.node.off(Button.EventType.CLICK, this.choices[i]); });
    }
}
