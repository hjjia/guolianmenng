import { _decorator, Button, Component, isValid, Label, Node } from 'cc';
import type { CampGardenStatus } from '../../gameplay/application/CampGarden';
import { CAMP_CROP_IDS } from '../../gameplay/application/CampGardenCatalog';
const { ccclass, property } = _decorator;

@ccclass('CampGardenPlotView')
export class CampGardenPlotView extends Component {
    @property(Button) control: Button | null = null;
    @property(Label) caption: Label | null = null;
    @property([Node]) stages: Node[] = [];
    @property(Button) fertilizer: Button | null = null;
    @property(Label) cropCaption: Label | null = null;
    @property([Node]) flowers: Node[] = [];
    @property(Node) harvestBadge: Node | null = null;
    @property(Node) timerBadge: Node | null = null;
    @property(Label) timer: Label | null = null;
    @property(Label) openPrice: Label | null = null;
    @property showCropName = false;
    private action: (() => void) | undefined;
    private fertilize: (() => void) | undefined;
    bind(plot: CampGardenStatus['plots'][number], enabled: boolean, openCost: number, action: () => void, fertilize: () => void): void {
        if (!this.control || !this.caption || !this.fertilizer || !this.cropCaption || !this.harvestBadge || !this.timerBadge || !this.timer || !this.openPrice || this.stages.length !== 6 || this.flowers.length !== CAMP_CROP_IDS.length) throw Error('花田地块缺少原生状态绑定。');
        if (this.action) this.control.node.off(Button.EventType.CLICK, this.action);
        this.action = action; this.control.node.on(Button.EventType.CLICK, action);
        if (this.fertilize) this.fertilizer.node.off(Button.EventType.CLICK, this.fertilize);
        this.fertilize = fertilize; this.fertilizer.node.on(Button.EventType.CLICK, fertilize);
        this.fertilizer.node.active = plot.canFertilize;
        this.fertilizer.interactable = enabled;
        const index = ['locked', 'empty', 'dry', 'sprout', 'bud', 'bloom'].indexOf(plot.stage);
        this.stages.forEach((node, i) => { node.active = i === index; });
        this.cropCaption.string = plot.cropName || '';
        this.cropCaption.node.active = this.showCropName && !!plot.cropId;
        this.flowers.forEach((node, i) => { node.active = CAMP_CROP_IDS[i] === plot.cropId; });
        this.openPrice.string = String(openCost);
        this.harvestBadge.active = plot.stage === 'bloom';
        this.timerBadge.active = plot.stage === 'sprout' || plot.stage === 'bud';
        const minutes = Math.ceil(plot.remainingMs / 60_000);
        this.timer.string = minutes >= 60 ? Math.floor(minutes / 60) + '时' + (minutes % 60 ? minutes % 60 + '分' : '') : minutes + '分';
        this.caption.node.active = plot.stage === 'empty' || plot.stage === 'dry';
        this.caption.string = plot.stage === 'dry' ? '浇水' : '播种';
        this.control.interactable = enabled && ['locked', 'empty', 'dry', 'bloom'].includes(plot.stage);
    }
    protected onDestroy(): void {
        if (this.action && this.control && isValid(this.control,true)) this.control.node.off(Button.EventType.CLICK, this.action);
        if (this.fertilize && this.fertilizer && isValid(this.fertilizer,true)) this.fertilizer.node.off(Button.EventType.CLICK, this.fertilize);
    }
}
