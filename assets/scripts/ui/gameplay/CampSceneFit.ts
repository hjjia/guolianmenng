import { _decorator, Component, Node, UITransform } from 'cc';
const { ccclass, executeInEditMode, property } = _decorator;

/** Fits the authored scene as a whole; its children keep their edited positions, sizes and styles. */
@ccclass('CampSceneFit')
@executeInEditMode
export class CampSceneFit extends Component {
    @property(Node) content: Node | null = null;
    protected lateUpdate(): void {
        const viewport = this.node.getComponent(UITransform), authored = this.content?.getComponent(UITransform);
        if (!viewport || !authored || !this.content || authored.width <= 0 || authored.height <= 0) return;
        const scale = Math.min(viewport.width / authored.width, viewport.height / authored.height);
        if (Math.abs(this.content.scale.x - scale) > .0001) this.content.setScale(scale, scale, 1);
    }
}
