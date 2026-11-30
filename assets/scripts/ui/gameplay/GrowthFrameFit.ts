import { _decorator, Component, Node, UITransform } from 'cc';
const { ccclass, executeInEditMode, property } = _decorator;

/** Extend the authored frame around a Layout; ornament sizes remain in the prefab. */
@ccclass('GrowthFrameFit')
@executeInEditMode
export class GrowthFrameFit extends Component {
    @property(Node) content: Node | null = null;
    @property minimumHeight = 0;
    @property paddingTop = 0;
    @property paddingBottom = 0;
    protected lateUpdate(): void { this.refresh(); }
    refresh(): void {
        if(!this.enabled)return;
        const box = this.node.getComponent(UITransform), content = this.content?.getComponent(UITransform);
        if (!box || !content) return;
        const height = Math.max(this.minimumHeight, (this.content?.active?content.height:0) + this.paddingTop + this.paddingBottom);
        if (Math.abs(box.height - height) > .01) box.setContentSize(box.width, height);
    }
}
