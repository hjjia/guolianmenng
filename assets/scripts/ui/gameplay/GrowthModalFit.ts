import { _decorator, Component, Node, UITransform, Widget } from 'cc';
import { EDITOR } from 'cc/env';
const { ccclass, executeInEditMode, property } = _decorator;

@ccclass('GrowthModalFit')
@executeInEditMode
export class GrowthModalFit extends Component {
    @property(Node) panel: Node | null = null;
    @property edgeMargin = 11;
    private preferredHeight = 0;
    protected onLoad(): void { this.preferredHeight = this.panel?.getComponent(UITransform)?.height || 0; }
    protected lateUpdate(): void { this.refresh(); }
    refresh(): void {
        if(!this.enabled)return;
        const box = this.node.getComponent(UITransform), panel = this.panel?.getComponent(UITransform);
        if (!box || !panel) return;
        if(EDITOR){this.preferredHeight=panel.height;return;}
        if (!this.preferredHeight) this.preferredHeight = panel.height;
        const height = Math.min(this.preferredHeight, box.height - this.edgeMargin * 2);
        if (Math.abs(panel.height - height) > .01) panel.setContentSize(panel.width, height);
        this.panel?.getComponentsInChildren(Widget).forEach(widget => {if(widget.enabled&&widget.node.activeInHierarchy)widget.updateAlignment();});
    }
}
