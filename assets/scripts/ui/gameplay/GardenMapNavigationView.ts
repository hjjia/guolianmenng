import { _decorator, Button, Component, Label, Node, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import { MAP_BACK } from './MapUiEvents';
import { SharedPageHeaderView } from './SharedPageHeaderView';

const { ccclass, executeInEditMode, menu, property } = _decorator;
export const GARDEN_MAP_WORLD = 'garden-map-world';

/** Companion to the existing MapHeaderView; all button bindings stay inside the prefab. */
@ccclass('GardenMapNavigationView')
@executeInEditMode
@menu('UI/GardenMapNavigationView')
export class GardenMapNavigationView extends Component {
    @property(Node) sharedHeaderRoot: Node | null = null;
    @property previewTitle = '晨露果园';
    @property(Label) titleLabel: Label | null = null;
    @property(Button) worldButton: Button | null = null;
    @property(Button) gardenListButton: Button | null = null;
    private readonly world = (): void => { this.node.emit(GARDEN_MAP_WORLD); };
    private readonly back = (): void => { this.node.emit(MAP_BACK); };
    private bindSharedHeader(): void {
        if (!this.sharedHeaderRoot) return;
        const shared = this.sharedHeaderRoot.getComponent(SharedPageHeaderView);
        if (!shared?.title || !shared.returnButton) throw Error('园区公共头部缺少原生导航绑定。');
        this.titleLabel = shared.title;
        this.worldButton = shared.returnButton;
    }
    protected onEnable(): void {
        this.bindSharedHeader();
        if (this.gardenListButton) this.gardenListButton.node.active = false;
        if (EDITOR) { this.renderTitle(this.previewTitle); return; }
        this.worldButton?.node.on(Button.EventType.CLICK, this.world, this);
        this.gardenListButton?.node.on(Button.EventType.CLICK, this.back, this);
    }
    protected onDisable(): void {
        for (const [button, click] of [[this.worldButton, this.world], [this.gardenListButton, this.back]] as const)
            if (button && isValid(button, true)) button.node.off(Button.EventType.CLICK, click, this);
    }
    protected update(): void { if (EDITOR && this.titleLabel?.string !== this.previewTitle) this.renderTitle(this.previewTitle); }
    renderTitle(value: string): void { this.bindSharedHeader();if (!this.titleLabel) return; this.titleLabel.string = value; for(const name of ['TitleFlourishLeft','TitleFlourishRight']){const node=this.titleLabel.node.getChildByName(name);if(node)node.active=/[\u3400-\u9fff]/.test(value);} }
}
