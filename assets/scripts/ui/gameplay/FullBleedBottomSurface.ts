import { _decorator, Canvas, Component, Node, UITransform, Vec3 } from 'cc';
const { ccclass, executeInEditMode, property } = _decorator;

/** The native bar owns its controls; only its paper/atmosphere extends through safe insets. */
@ccclass('FullBleedBottomSurface')
@executeInEditMode
export class FullBleedBottomSurface extends Component {
    @property(Node) surface: Node | null = null;
    @property({ tooltip: '背景顶边相对原生容器顶边的偏移；按钮始终保留在安全区内。' }) topOffset = 0;

    protected onEnable(): void { this.refresh(); }
    protected lateUpdate(): void { this.refresh(); }
    refresh(): void {
        const root = this.node.getComponent(UITransform), surface = this.surface;
        const box = surface?.getComponent(UITransform);
        if (!root || !surface || !box) return;
        let canvas: Node | null = this.node;
        while (canvas && !canvas.getComponent(Canvas)) canvas = canvas.parent;
        const canvasBox = canvas?.getComponent(UITransform);
        if (!canvasBox) return;
        // Canvas content bounds exclude children such as scrollable scenery outside the viewport.
        const bottomLeft = canvasBox.convertToWorldSpaceAR(new Vec3(-canvasBox.width * canvasBox.anchorX, -canvasBox.height * canvasBox.anchorY));
        const bottomRight = canvasBox.convertToWorldSpaceAR(new Vec3(canvasBox.width * (1 - canvasBox.anchorX), -canvasBox.height * canvasBox.anchorY));
        const left = root.convertToNodeSpaceAR(bottomLeft);
        const right = root.convertToNodeSpaceAR(bottomRight);
        const top = root.height * (1 - root.anchorY) + this.topOffset;
        const width = right.x - left.x, height = top - left.y;
        if (width <= 0 || height <= 0) return;
        const x = left.x + box.anchorX * width, y = top - (1 - box.anchorY) * height;
        if (Math.abs(box.width - width) > .01 || Math.abs(box.height - height) > .01) box.setContentSize(width, height);
        if (Math.abs(surface.position.x - x) > .01 || Math.abs(surface.position.y - y) > .01) surface.setPosition(x, y, surface.position.z);
    }
}
