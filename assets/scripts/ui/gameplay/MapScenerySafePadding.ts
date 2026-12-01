import { _decorator, Component, Node, UITransform } from 'cc';
import { currentScreenInsets } from './SafeAreaLayout';
const { ccclass, property } = _decorator;

/** Scroll padding keeps upper/lower landmarks reachable while the viewport stays full bleed. */
@ccclass('MapScenerySafePadding')
export class MapScenerySafePadding extends Component {
    @property(Node) scenery: Node | null = null;
    @property(Node) skyExtension: Node | null = null;
    @property({ tooltip: '场景顶部原生留白；安全区在此基础上追加。' }) topGap = 0;
    @property({ tooltip: '场景底部原生留白；不改变地标本身的布局。' }) bottomGap = 0;
    protected onEnable(): void { this.refresh(); }
    protected update(): void { this.refresh(); }
    refresh(): void {
        const outer = this.node.getComponent(UITransform), inner = this.scenery?.getComponent(UITransform);
        if (!outer || !inner || !this.scenery) return;
        const insets = currentScreenInsets(), top = insets.top + this.topGap;
        const height = inner.height + top + insets.bottom + this.bottomGap;
        if (Math.abs(outer.height - height) > .01) outer.height = height;
        if (Math.abs(this.scenery.position.y + top) > .01) this.scenery.setPosition(this.scenery.position.x, -top, this.scenery.position.z);
        const sky = this.skyExtension, skyBox = sky?.getComponent(UITransform), viewport = this.node.parent?.getComponent(UITransform);
        if (sky && skyBox && viewport) {
            sky.active = insets.top > 0;
            skyBox.setContentSize(viewport.width, Math.max(1, insets.top));
            sky.setPosition(sky.position.x, viewport.height * (1 - viewport.anchorY), sky.position.z);
        }
    }
}
