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
    @property(Label) flowerStock: Label | null = null;
    @property(Label) fertilizerStock: Label | null = null;
    @property(Label) openedStock: Label | null = null;
    @property(Label) task: Label | null = null;
    @property(Label) seedCaption: Label | null = null;
    @property(Label) orderCaption: Label | null = null;
    @property(Node) orderDot: Node | null = null;
    @property(Button) seeds: Button | null = null;
    @property(Node) seedClaimBadge: Node | null = null;
    @property(Button) order: Button | null = null;
    @property(Button) shop: Button | null = null;
    @property([Button]) cropButtons: Button[] = [];
    @property([Label]) cropNames: Label[] = [];
    @property([Label]) cropStocks: Label[] = [];
    @property([Label]) cropTimes: Label[] = [];
    @property([Node]) cropSelected: Node[] = [];
    @property([Node]) cropLocks: Node[] = [];
    @property(Node) seedPicker: Node | null = null;
    @property(Button) cancelSeeds: Button | null = null;
    @property(Button) confirmSeeds: Button | null = null;
    @property(Label) confirmCaption: Label | null = null;
    @property(Label) selectionSummary: Label | null = null;
    private bindings?: CampGardenBindings;
    private selected: CampCropId = 'moon';
    private status?: CampGardenStatus;
    private pendingPlot: number | null = null;
    private readonly choices: (() => void)[] = [];
    protected onLoad(): void {
        if (!this.seeds || !this.order || !this.shop || !this.stock || !this.flowerStock || !this.fertilizerStock || !this.openedStock || !this.task || !this.seedCaption || !this.orderCaption || !this.orderDot
            || !this.seedClaimBadge || !this.seedPicker || !this.cancelSeeds || !this.confirmSeeds || !this.confirmCaption || !this.selectionSummary
            || this.plots.length !== CAMP_PLOT_COUNT || [this.cropButtons, this.cropNames, this.cropStocks, this.cropTimes, this.cropSelected, this.cropLocks].some(rows => rows.length !== CAMP_CROP_IDS.length)) throw Error('花圃缺少原生地块、选种面板或订单绑定。');
        this.seeds.node.on(Button.EventType.CLICK, this.claim, this);
        this.order.node.on(Button.EventType.CLICK, this.openOrders, this);
        this.shop.node.on(Button.EventType.CLICK, this.openShop, this);
        this.cancelSeeds.node.on(Button.EventType.CLICK, this.closeSelection, this);
        this.confirmSeeds.node.on(Button.EventType.CLICK, this.confirmSelection, this);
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
    private showSelection(plot: number): void {
        if (!this.seedPicker || !this.bindings || this.bindings.busy()) return;
        this.pendingPlot = plot;
        this.seedPicker.active = true;
        this.refresh();
    }
    private closeSelection = (): void => {
        if (this.seedPicker) this.seedPicker.active = false;
        this.pendingPlot = null;
    };
    private confirmSelection = (): void => {
        if (!this.bindings || this.bindings.busy()) return;
        // Read again at confirmation: a timer, purchase or another action may have refreshed the archive.
        const status = this.bindings.read(), crop = status.crops.find(row => row.id === this.selected)!;
        if (!crop.unlocked) { this.bindings.hint(crop.unlockHint); return; }
        if (!crop.seeds) { this.closeSelection(); this.bindings.shop(); return; }
        const plot = this.pendingPlot;
        this.closeSelection();
        if (plot !== null && status.plots[plot]?.stage === 'empty')
            this.bindings.command({ type: 'plant', plot, cropId: this.selected, revision: status.revision });
        this.refresh();
    };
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
        this.stock.string = String(s.seeds);
        this.flowerStock!.string = String(s.flowers);
        this.fertilizerStock!.string = String(s.fertilizer);
        this.openedStock!.string = s.opened + '/' + s.plots.length;
        this.seedCaption.string = !s.started ? '领花种 ×3' : s.pendingSeeds ? '领花种 ×' + s.pendingSeeds : '首通得花种';
        this.seeds!.interactable = s.unlocked && s.pendingSeeds > 0 && !busy;
        this.seedClaimBadge!.active = s.unlocked && s.pendingSeeds > 0;
        this.orderCaption.string = '花束订单';
        this.orderDot!.active = s.orders.some(row => row.canDeliver);
        this.order!.interactable = !busy; this.shop!.interactable = !busy;
        s.crops.forEach((crop, i) => {
            this.cropNames[i].string = crop.name; this.cropStocks[i].string = crop.unlocked ? '花种 ' + crop.seeds + ' · 鲜花 ' + crop.flowers : '待解锁';
            this.cropTimes[i].string = crop.growMs >= 3600_000 ? crop.growMs / 3600_000 + '小时' : crop.growMs / 60_000 + '分钟';
            this.cropSelected[i].active = crop.id === this.selected; this.cropButtons[i].interactable = !busy;
            this.cropLocks[i].active = !crop.unlocked;
        });
        const selected = s.crops.find(row => row.id === this.selected)!;
        this.confirmCaption!.string = !selected.seeds ? '去补充花种' : '种下' + selected.name;
        this.selectionSummary!.string = selected.name + ' · 消耗1粒花种';
        this.confirmSeeds!.interactable = enabled && selected.unlocked;
        const overnight = s.crops.find(row => row.id === 'orchid')!;
        this.task.string = !s.unlocked ? '先邀请小狐，一起照料花圃' : !s.started ? '小狐送你3粒月露花种，领来试试吧'
            : s.plots.some(p => p.stage === 'dry') ? '浇水后开始成长，离线也会继续长大'
            : s.plots.some(p => p.stage === 'bloom') ? '花开啦！收获后可以交付花束订单'
            : s.canDeliver ? '有花束订单可以交付，去看看吧'
            : overnight.seeds && !overnight.planted ? '选玉露兰种下，明天来看'
            : !selected.seeds ? '收获会返还花种，也可在商店补充'
            : '已选' + selected.name + ' · 向上滑看18块地';
        this.plots.forEach((view, index) => {
            const p = s.plots[index];
            view.bind(p, enabled && (p.stage !== 'locked' || s.coins >= s.openCost), s.openCost, () => {
                if (p.stage === 'empty') { this.showSelection(index); return; }
                const revision = s.revision;
                const command: CampGardenCommand = p.stage === 'locked' ? { type: 'open', plot: index, revision }
                    : { type: p.stage === 'dry' ? 'water' : 'harvest', plot: index, revision };
                this.bindings?.command(command);
            }, () => this.bindings?.command({ type: 'fertilize', plot: index, revision: s.revision }));
        });
    };
    protected onEnable(): void { if (this.bindings) { this.refresh(); this.unschedule(this.refresh); this.schedule(this.refresh, 1); } }
    protected onDisable(): void { this.unschedule(this.refresh); this.closeSelection(); }
    protected onDestroy(): void {
        this.unschedule(this.refresh);
        if (this.seeds && isValid(this.seeds, true)) this.seeds.node.off(Button.EventType.CLICK, this.claim, this);
        if (this.order && isValid(this.order, true)) this.order.node.off(Button.EventType.CLICK, this.openOrders, this);
        if (this.shop && isValid(this.shop, true)) this.shop.node.off(Button.EventType.CLICK, this.openShop, this);
        if (this.cancelSeeds && isValid(this.cancelSeeds, true)) this.cancelSeeds.node.off(Button.EventType.CLICK, this.closeSelection, this);
        if (this.confirmSeeds && isValid(this.confirmSeeds, true)) this.confirmSeeds.node.off(Button.EventType.CLICK, this.confirmSelection, this);
        this.cropButtons.forEach((button, i) => { if (isValid(button, true)) button.node.off(Button.EventType.CLICK, this.choices[i]); });
    }
}
