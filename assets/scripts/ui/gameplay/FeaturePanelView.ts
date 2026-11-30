import { _decorator, Button, Component, Label, Node, Sprite, SpriteFrame, Tween, UITransform, Vec2, isValid, view } from 'cc';
import { EDITOR } from 'cc/env';
import { DialogContentView } from './DialogContentView';
import { DialogSkinFrame } from './DialogSkinFrame';
import { currentScreenInsets } from './SafeAreaLayout';
const { ccclass, property } = _decorator;

/** References are authored inside each Prefab; scene hosts bind one action handler. */
@ccclass('FeaturePanelView')
export class FeaturePanelView extends Component {
    @property({ type: [Label] }) fields: Label[] = [];
    @property({ type: [Sprite] }) images: Sprite[] = [];
    @property({ type: [Vec2], tooltip: '每个图片的可用宽高；更换主题时保持原图比例，不拉伸道具。' }) imageBounds: Vec2[] = [];
    @property({ type: [Button] }) actions: Button[] = [];
    @property({ type: [Node] }) parts: Node[] = [];
    @property({ tooltip: '共用外框关闭按钮对应的已有业务动作，不包含发奖或购买逻辑。' }) dialogCloseAction = 'Close';
    private handler: ((action: string) => void) | null = null;
    private readonly callbacks = new Map<Button, () => void>();
    private priceLabel: Label | null = null;
    private priceIcon: Sprite | null = null;
    private priceSignature = '';
    private readonly dismissDialog = (): void => { this.handler?.(this.dialogCloseAction); };
    get dialogFrame(): DialogSkinFrame | null {
        return this.node.getComponent(DialogContentView) ? this.node.getComponentInChildren(DialogSkinFrame) : null;
    }
    /** All feature modals use the same native shell as battle and journey dialogs. */
    configureDialog(skin: string): void {
        const body = this.node.getComponent(DialogContentView), frame = this.dialogFrame;
        if (!body || !frame) return;
        frame.setSkin(skin); body.refresh();
        body.enabled = false; frame.enabled = false;
        const title = this.fields.find(l => l.node.name === 'Title');
        if (title && frame.titleLabel) frame.titleLabel.string = title.string;
        this.priceLabel = this.fields.find(l => l.node.name === 'Price') || null;
        this.priceIcon = this.images.find(s => s.node.name === 'PriceCoin') || null;
        this.priceSignature = '';
        this.layoutDialog();
    }
    protected lateUpdate(): void {
        const label = this.priceLabel, icon = this.priceIcon;
        if (!label?.renderData || !icon) return;
        const box = label.node.getComponent(UITransform)!, iconBox = icon.node.getComponent(UITransform)!;
        const signature = [label.string, label.font?.uuid, label.fontSize, box.width, box.height, iconBox.width, icon.node.scale.x].join('|');
        if (signature === this.priceSignature) return;
        const width = box.width, height = box.height, overflow = label.overflow;
        label.overflow = Label.Overflow.NONE; label.updateRenderData(true);
        const textWidth = Math.min(width, box.width);
        label.overflow = overflow; box.setContentSize(width, height); label.updateRenderData(true);
        const iconWidth = iconBox.width * icon.node.scale.x, gap = 10;
        label.node.setPosition((iconWidth + gap) / 2, label.node.position.y);
        icon.node.setPosition(-(textWidth + gap) / 2, label.node.position.y);
        this.priceSignature = signature;
    }
    setDialogBodyHeight(height: number): void {
        const frame = this.dialogFrame; if (!frame) return;
        frame.bodyHeight = height; this.layoutDialog();
    }
    readonly layoutDialog = (): void => {
        const frame = this.dialogFrame; if (!frame || !isValid(this.node, true)) return;
        const size = view.getVisibleSize();
        this.node.getComponent(UITransform)?.setContentSize(size.width, size.height);
        frame.backdrop?.getComponent(UITransform)?.setContentSize(size.width, size.height);
        frame.rebuild();
        const box = frame.node.getComponent(UITransform)!;
        const insets = currentScreenInsets();
        const scale = Math.min(1, (size.width - insets.left - insets.right - 20) / box.width, (size.height - insets.top - insets.bottom - 48) / box.height);
        frame.node.setScale(scale, scale, 1);
        frame.node.setPosition((insets.left - insets.right) / 2, (insets.bottom - insets.top) / 2);
    };
    bind(handler: (action: string) => void): void { this.handler = handler; }
    text(name: string, value: string | number): void {
        if (!isValid(this.node, true)) return;
        const l = this.fields.find(l => l.node.name === name); if (l) l.string = String(value);
        if (name === 'Title' && this.dialogFrame?.titleLabel) this.dialogFrame.titleLabel.string = String(value);
    }
    image(name: string, frame: SpriteFrame | null): void {
        if (!isValid(this.node, true) || !frame) return;
        const index = this.images.findIndex(s => s.node.name === name), s = this.images[index]; if (!s) return;
        const box = s.node.getComponent(UITransform), size = frame.originalSize;
        if (box && s.type === Sprite.Type.SIMPLE && size.width > 0 && size.height > 0) {
            const bounds = this.imageBounds[index] || (this.imageBounds[index] = new Vec2(box.width, box.height));
            const scale = Math.min(bounds.x / size.width, bounds.y / size.height);
            box.setContentSize(size.width * scale, size.height * scale);
        }
        s.spriteFrame = frame;
        const presentation = this.node.getComponent(DialogContentView), target = presentation?.artTargets.indexOf(s) ?? -1;
        if (presentation && target >= 0) for (let skin = 0; skin < 4; skin++) presentation.themeArt[target * 4 + skin] = frame;
    }
    part(name: string): Node | null { if (!isValid(this.node, true)) return null; return this.parts.find(n => n.name === name) || null; }
    show(name: string, value: boolean): void { const n = this.part(name); if (n) n.active = value; }
    enable(name: string, value: boolean): void { if (!isValid(this.node, true)) return; const b = this.actions.find(b => b.node.name === name); if (b) b.interactable = value; }
    protected onEnable(): void {
        if (EDITOR) return;
        for (const b of this.actions) { const f = () => this.handler?.(b.node.name); this.callbacks.set(b, f); b.node.on(Button.EventType.CLICK, f, this); }
        if (this.dialogFrame) {
            this.dialogFrame.closeRoot?.on(Node.EventType.TOUCH_END, this.dismissDialog, this);
            view.on('canvas-resize', this.layoutDialog, this); this.layoutDialog();
        }
    }
    protected onDisable(): void {
        for (const [b, f] of this.callbacks) if (isValid(b, true) && b.node && isValid(b.node, true)) b.node.off(Button.EventType.CLICK, f, this);
        this.callbacks.clear();
        if (this.dialogFrame?.closeRoot && isValid(this.dialogFrame.closeRoot, true)) this.dialogFrame.closeRoot.off(Node.EventType.TOUCH_END, this.dismissDialog, this);
        view.off('canvas-resize', this.layoutDialog, this);
    }
    protected onDestroy(): void { for (const n of this.parts) if (isValid(n, true)) Tween.stopAllByTarget(n); this.handler = null; }
}
