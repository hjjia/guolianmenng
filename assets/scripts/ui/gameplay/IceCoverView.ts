import { _decorator, Component, Enum, instantiate, Node, Prefab } from 'cc';
import { EDITOR } from 'cc/env';

const { ccclass, property, executeInEditMode } = _decorator;
enum IceLayers { Single = 1, Double = 2 }

/** Only binds layer state. Geometry, texture, tint and face opacity belong to the prefab/materials. */
@ccclass('IceCoverView')
@executeInEditMode
export class IceCoverView extends Component {
    @property(Node) singleLayer: Node | null = null;
    @property(Node) doubleLayer: Node | null = null;
    @property({ type: Enum(IceLayers), tooltip: '编辑器预览层数；游戏中的层数由棋盘状态决定。' }) previewLayers = IceLayers.Single;
    private editorLayers = 0;

    render(layers: 1 | 2): void {
        if (!this.singleLayer || !this.doubleLayer) throw new Error('IceCover.prefab 缺少单层或双层冰节点绑定。');
        this.singleLayer.active = layers === 1;
        this.doubleLayer.active = layers === 2;
    }
    private preview(): void {
        if (this.singleLayer && this.doubleLayer) this.render(this.previewLayers);
        this.editorLayers = this.previewLayers;
    }
    protected onEnable(): void { if (EDITOR) this.preview(); }
    protected onValidate(): void { if (EDITOR) this.preview(); }
    protected update(): void { if (EDITOR && this.editorLayers !== this.previewLayers) this.preview(); }
}

export function instantiateIceCover(template: Prefab, parent: Node, layers: 1 | 2): Node {
    const node = instantiate(template), view = node.getComponent(IceCoverView);
    if (!view) { node.destroy(); throw new Error('冰层模板缺少 IceCoverView。'); }
    node.parent = parent; view.render(layers);
    return node;
}
