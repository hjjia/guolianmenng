import { _decorator, Component, Node, UIOpacity, UITransform, Widget } from 'cc';

const { ccclass, property } = _decorator;

/** Authored layer hierarchy. Scroll content height is the only runtime-owned dimension. */
@ccclass('GardenMapContentView')
export class GardenMapContentView extends Component {
    @property(Node) scenery: Node | null = null;
    @property(Node) levels: Node | null = null;
    @property(Node) landmarks: Node | null = null;
    @property({ type: Node, tooltip: '当前关卡头像层，绘制在关卡和地标上方。' }) portraits: Node | null = null;
    @property(Node) frontier: Node | null = null;

    validate(): void {
        if (!this.getComponent(UITransform) || !this.scenery?.getComponent(UITransform)
            || !this.levels?.getComponent(UITransform) || !this.landmarks
            || !this.portraits?.getComponent(UITransform) || !this.portraits.getComponent(UIOpacity) || !this.frontier)
            throw new Error('GardenMapContent.prefab 的图层绑定不完整。');
    }
    setHeight(height: number): void {
        this.getComponent(UITransform)!.height = height;
        this.getComponentsInChildren(Widget).forEach(widget => {
            if (widget.enabled && widget.node.activeInHierarchy) widget.updateAlignment();
        });
    }
}
