import { _decorator, Button, Component, isValid, Label } from 'cc';
import type { CampGardenAction, CampGardenStatus } from '../../gameplay/application/CampGarden';
import { CAMP_PLOT_COUNT } from '../../gameplay/application/CampGarden';
import { CampGardenPlotView } from './CampGardenPlotView';
const { ccclass, property } = _decorator;

/** Fixed, editor-authored beds. The clock refreshes labels; only player intents can save. */
@ccclass('CampGardenView')
export class CampGardenView extends Component {
    @property([CampGardenPlotView]) plots: CampGardenPlotView[] = [];
    @property(Label) stock: Label | null = null;
    @property(Label) task: Label | null = null;
    @property(Label) seedCaption: Label | null = null;
    @property(Label) orderCaption: Label | null = null;
    @property(Button) seeds: Button | null = null;
    @property(Button) order: Button | null = null;
    private read: (() => CampGardenStatus) | undefined;
    private act: ((action: CampGardenAction, plot: number, revision: number) => void) | undefined;
    private busy: (() => boolean) | undefined;
    private status: CampGardenStatus | undefined;
    bind(read: () => CampGardenStatus, busy: () => boolean, act: NonNullable<CampGardenView['act']>): void {
        this.read = read; this.busy = busy; this.act = act;
        if (!this.seeds || !this.order || this.plots.length !== CAMP_PLOT_COUNT) throw Error('花圃缺少地块、领取或交付绑定。');
        this.seeds.node.off(Button.EventType.CLICK, this.claim, this);
        this.order.node.off(Button.EventType.CLICK, this.deliver, this);
        this.seeds.node.on(Button.EventType.CLICK, this.claim, this);
        this.order.node.on(Button.EventType.CLICK, this.deliver, this);
        this.refresh(); this.unschedule(this.refresh); this.schedule(this.refresh, 1);
    }
    private claim = (): void => { if (this.status) this.act?.('seeds', -1, this.status.revision); };
    private deliver = (): void => { if (this.status) this.act?.('deliver', -1, this.status.revision); };
    private refresh = (): void => {
        if (!this.read || !this.stock || !this.task || !this.seedCaption || !this.orderCaption) return;
        const s = this.read(); this.status = s;
        const busy = !!this.busy?.(), enabled = s.unlocked && s.started && !busy;
        this.stock.string = '花种 ' + s.seeds + '   鲜花 ' + s.flowers + '   肥料 ' + s.fertilizer;
        this.seedCaption.string = !s.started ? '领花种 ×3' : s.pendingSeeds ? '领花种 ×' + s.pendingSeeds : '首通得花种';
        this.seeds!.interactable = s.unlocked && s.pendingSeeds > 0 && !busy;
        this.orderCaption.string = '交付 ' + s.orderSize + ' 朵 · ' + s.orderCoins + '金币＋肥料';
        this.order!.interactable = enabled && s.canDeliver;
        this.task.string = !s.unlocked ? '先邀请小狐，一起照料花圃' : !s.started ? '小狐送你3粒花种，领来试试吧' : s.plots.some(p => p.stage === 'dry') ? '给刚播下的花种浇水，开始成长'
            : s.plots.some(p => p.stage === 'bloom') ? '花开了！收获鲜花，也能收回花种' : s.canDeliver ? '鲜花够啦，可以交给小狐换金币'
            : s.plots.some(p => p.stage === 'sprout' || p.stage === 'bud') ? '首株5分钟，后续30分钟 · 施肥可加速' : '选荒地开垦，再播种 · 向上滑看更多地';
        this.plots.forEach((view, index) => {
            const p = s.plots[index];
            view.bind(p, enabled && (p.stage !== 'empty' || s.seeds > 0) && (p.stage !== 'locked' || s.coins >= s.openCost), s.openCost, () => {
                const action = p.stage === 'locked' ? 'open' : p.stage === 'empty' ? 'plant' : p.stage === 'dry' ? 'water' : 'harvest';
                this.act?.(action, index, s.revision);
            }, () => this.act?.('fertilize', index, s.revision));
        });
    };
    protected onEnable(): void { if (this.read) { this.refresh(); this.unschedule(this.refresh); this.schedule(this.refresh, 1); } }
    protected onDisable(): void { this.unschedule(this.refresh); }
    protected onDestroy(): void {
        this.unschedule(this.refresh);
        if (this.seeds && isValid(this.seeds,true)) this.seeds.node.off(Button.EventType.CLICK, this.claim, this);
        if (this.order && isValid(this.order,true)) this.order.node.off(Button.EventType.CLICK, this.deliver, this);
    }
}
