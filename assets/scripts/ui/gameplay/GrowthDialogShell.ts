import { _decorator, Component, Label, Node, UITransform, Widget } from 'cc';
import { DialogSkinFrame } from './DialogSkinFrame';
const { ccclass, executeInEditMode, property } = _decorator;

/** Mount commerce body content in the existing shared map dialog shell. No transaction logic. */
@ccclass('GrowthDialogShell')
@executeInEditMode
export class GrowthDialogShell extends Component {
    @property(Node) shell: Node | null = null;
    @property(Node) panel: Node | null = null;
    @property bodyHeight = 520;
    @property edgeMargin = 20;
    private close: (() => void) | null = null;
    private lastSize = '';
    get frame(): DialogSkinFrame | null { return this.shell?.getComponentInChildren(DialogSkinFrame) || null; }
    get title(): Label | null { return this.frame?.titleLabel || null; }
    get closeNode(): Node | null { return this.frame?.closeRoot || null; }
    protected onEnable(): void { this.refresh(); }
    protected update(): void { this.refresh(); }
    bind(title: string, close: () => void): void {
        this.refresh();
        if (this.title) this.title.string = title;
        if (this.close && this.closeNode) this.closeNode.off(Node.EventType.TOUCH_END, this.close);
        this.close = close; this.closeNode?.on(Node.EventType.TOUCH_END, close);
    }
    refresh(): void {
        if (!this.enabled) return;
        const frame = this.frame, outer = this.node.getComponent(UITransform), panel = this.panel?.getComponent(UITransform);
        if (!frame || !outer || !panel) return;
        const skin = (frame.skinCatalog?.json as { skins: { top: number; bottom: number; frameWidth: number }[] } | undefined)?.skins[frame.skin];
        if (!skin) return;
        const signature = [outer.width, outer.height, this.bodyHeight, this.edgeMargin, frame.panelWidth, frame.maxPanelHeight, frame.skin].join(':');
        if (signature === this.lastSize) return;
        this.lastSize = signature;
        const decoration = (skin.top + skin.bottom) * frame.panelWidth / skin.frameWidth;
        frame.bodyHeight = Math.max(280, frame.maxPanelHeight > 0 ? Math.min(this.bodyHeight, frame.maxPanelHeight - decoration) : this.bodyHeight);
        frame.rebuild();
        const height = frame.node.getComponent(UITransform)!.height;
        panel.setContentSize(frame.panelWidth, height);
        const scale = Math.min(1, (outer.width - 2 * this.edgeMargin) / frame.panelWidth, (outer.height - 2 * this.edgeMargin) / height);
        this.panel!.setScale(scale, scale, 1);
        this.node.getComponentsInChildren(Widget).forEach(widget => { if (widget.enabled && widget.node.activeInHierarchy) widget.updateAlignment(); });
    }
}
