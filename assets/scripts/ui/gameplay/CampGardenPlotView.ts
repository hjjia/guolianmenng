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
    private action: (() => void) | undefined;
    private fertilize: (() => void) | undefined;
    bind(plot: CampGardenStatus['plots'][number], enabled: boolean, openCost: number, action: () => void, fertilize: () => void): void {
        if (!this.control || !this.caption || !this.fertilizer || !this.cropCaption || this.stages.length !== 6 || this.flowers.length !== CAMP_CROP_IDS.length) throw Error('花田地块缺少原生状态绑定。');
        if (this.action) this.control.node.off(Button.EventType.CLICK, this.action);
        this.action = action; this.control.node.on(Button.EventType.CLICK, action);
        if (this.fertilize) this.fertilizer.node.off(Button.EventType.CLICK, this.fertilize);
        this.fertilize = fertilize; this.fertilizer.node.on(Button.EventType.CLICK, fertilize);
        this.fertilizer.node.active = plot.canFertilize;
        this.fertilizer.interactable = enabled;
        const index = ['locked', 'empty', 'dry', 'sprout', 'bud', 'bloom'].indexOf(plot.stage);
        this.stages.forEach((node, i) => { node.active = i === index; });
        this.cropCaption.string = plot.cropName || '';
        this.cropCaption.node.active = !!plot.cropId;
        this.flowers.forEach((node, i) => { node.active = CAMP_CROP_IDS[i] === plot.cropId; });
        const seconds = Math.ceil(plot.remainingMs / 1000);
        const timer = seconds >= 3600 ? Math.floor(seconds / 3600) + ':' + String(Math.floor(seconds / 60) % 60).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
            : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
        this.caption.string = plot.stage === 'locked' ? '开垦 ' + openCost + '金币' : plot.stage === 'empty' ? '播种' : plot.stage === 'dry' ? '浇水' : plot.stage === 'bloom' ? '收获'
            : (plot.stage === 'bud' ? '含苞 ' : '成长 ') + timer;
        this.control.interactable = enabled && ['locked', 'empty', 'dry', 'bloom'].includes(plot.stage);
    }
    protected onDestroy(): void {
        if (this.action && this.control && isValid(this.control,true)) this.control.node.off(Button.EventType.CLICK, this.action);
        if (this.fertilize && this.fertilizer && isValid(this.fertilizer,true)) this.fertilizer.node.off(Button.EventType.CLICK, this.fertilize);
    }
}
