import { _decorator, Color, Component, Enum, Graphics, JsonAsset, Label, Node, Sprite, SpriteFrame, UITransform, Vec2, Widget } from 'cc';

const { ccclass, executeInEditMode, menu, property, requireComponent } = _decorator;
export enum DialogSkin { Adventure, Fruit, Forest, Ocean }
interface SkinRecord {
    key: string; frameWidth: number; top: number; bottom: number;
    titleRect: number[]; closePoint: number[];
    palette: { title: string; ink: string; muted: string; accent: string; close: string; closeInk: string; rim: string };
}
interface SkinCatalog { skins: SkinRecord[]; }
const ink = (hex: string, alpha = 255): Color => {
    const n = parseInt(hex.replace('#', ''), 16);
    return new Color(n >> 16 & 255, n >> 8 & 255, n & 255, alpha);
};

/** Standalone authoring shell: frame, optical title area and controls change together. */
@ccclass('DialogSkinFrame')
@executeInEditMode
@menu('UI/DialogSkinFrame')
@requireComponent(UITransform)
export class DialogSkinFrame extends Component {
    @property({ type: Enum(DialogSkin), tooltip: '外框和标题安全区同时切换；不要只手动替换外框图。' })
    skin: DialogSkin = DialogSkin.Adventure;
    @property({ min: 320, tooltip: '公共宽度在DialogShell源Prefab修改；业务Prefab默认继承，含透明安全留白。' }) panelWidth = 700;
    @property({ min: 0, tooltip: '所有业务弹框继承的最大高度；0表示不限制。' }) maxPanelHeight = 1180;
    @property({ min: 280, tooltip: '内容区高度；顶部冠饰和底部装饰额外保留原比例。' }) bodyHeight = 520;
    @property({ min: 0, tooltip: '0沿用内容区加冠饰的高度；大于0时各皮肤使用同样的完整面板高度。' }) fixedPanelHeight = 0;
    @property({ tooltip: '固定面板高度时，共用正文原点的Y坐标。' }) fixedContentOriginY = 0;
    @property showClose = true;
    @property toggleOn = true;
    @property({ range: [0, 3, 1] }) rating = 3;
    @property debugTitleArea = false;
    @property({ type: Vec2, tooltip: '标题光学校正，使用面板坐标；X 向右、Y 向上，外框与正文不受影响。' })
    titleOffset = new Vec2();
    @property({ tooltip: '保留原生 Prefab 的文字样式；布局适配仍由外框管理。' }) preserveAuthoredStyle = false;
    @property({ tooltip: '原生框架模式：外框、标题、关闭按钮及正文约束全部由 Prefab 持有。' }) useAuthoredLayout = false;
    @property contentPaddingTop = 130;
    @property contentPaddingBottom = 30;
    @property minimumBodyHeight = 240;
    @property(JsonAsset) skinCatalog: JsonAsset | null = null;
    @property(Sprite) frame: Sprite | null = null;
    @property(Node) titleArea: Node | null = null;
    @property(Label) titleLabel: Label | null = null;
    @property(Node) contentRoot: Node | null = null;
    @property(Node) closeRoot: Node | null = null;
    @property(Label) closeLabel: Label | null = null;
    @property({ type: Node, tooltip: '可选：示例弹框的全屏遮罩节点，其 UITransform 决定遮罩范围。' }) backdrop: Node | null = null;
    @property({ type: [SpriteFrame] }) frames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame] }) primaryFrames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame] }) secondaryFrames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame] }) starFrames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame] }) emptyStarFrames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame], tooltip: '可选：世界、果乡、森林、海洋的关闭按钮切图。留空沿用原生绘制。' }) closeFrames: SpriteFrame[] = [];
    @property({ type: [Sprite], tooltip: '拖入按钮根节点下的 Face/Sprite，外层根节点控制按钮显示尺寸。' }) primaryButtons: Sprite[] = [];
    @property({ type: [Sprite] }) secondaryButtons: Sprite[] = [];
    @property({ type: [Sprite], tooltip: '右侧中文/Lv.3小按钮，保留各自的浅色底板；左侧设置名称不带底板。' }) valueButtons: Sprite[] = [];
    @property({ type: [Sprite], tooltip: '通用卡片承托底板；设置整行不放底板。' }) rowBackgrounds: Sprite[] = [];
    @property({ type: [Sprite], tooltip: '同组分隔线统一显示尺寸和Scale，避免旧按钮节点遗留缩放。' }) dividers: Sprite[] = [];
    @property({ min: 1 }) dividerWidth = 440;
    @property({ min: 1 }) dividerHeight = 22;
    @property({ type: [Sprite] }) stars: Sprite[] = [];
    @property({ type: [Label] }) bodyLabels: Label[] = [];
    @property({ type: [Label] }) mutedLabels: Label[] = [];
    @property({ type: [Node] }) toggleRoots: Node[] = [];
    @property({ type: [Node], tooltip: '独立开关的编辑器默认关闭状态。' }) offToggleRoots: Node[] = [];
    private readonly toggleStates = new WeakMap<Node, boolean>();
    private signature = '';

    /** The native title may extend above the panel; fitters reserve its authored inset. */
    get topOverflow(): number {
        return this.useAuthoredLayout ? Math.max(0, -(this.titleArea?.getComponent(Widget)?.top || 0)) : 0;
    }

    protected onEnable(): void { this.rebuild(); }
    protected onValidate(): void { this.signature = ''; }
    protected update(): void {
        const signature = this.layoutSignature();
        if (signature !== this.signature) this.rebuild();
    }

    setSkin(key: string): void {
        const catalog = this.skinCatalog?.json as SkinCatalog | undefined;
        const index = catalog?.skins.findIndex(item => item.key === key) ?? -1;
        if (index < 0) throw new Error('Unknown dialog skin: ' + key);
        this.skin = index;
        this.rebuild();
    }

    rebuild(): void {
        if (this.useAuthoredLayout) {
            const height = this.bodyHeight + this.contentPaddingTop + this.contentPaddingBottom;
            this.getComponent(UITransform)!.setContentSize(this.panelWidth, this.maxPanelHeight > 0 ? Math.min(height, this.maxPanelHeight) : height);
            if (this.closeRoot) this.closeRoot.active = this.showClose;
            const index=Math.max(0,Math.min(this.starFrames.length-1,this.skin));
            this.stars.forEach((sprite,star)=>{const image=(star<this.rating?this.starFrames:this.emptyStarFrames)[index];if(image)sprite.spriteFrame=image;});
            this.toggleRoots.forEach(node=>{const enabled=this.isToggleOn(node);const on=node.getChildByName('OnState'),off=node.getChildByName('OffState');if(on)on.active=enabled;if(off)off.active=!enabled;});
            this.node.getComponentsInChildren(Widget).forEach(widget => {
                if (widget.enabled && widget.node.activeInHierarchy) widget.updateAlignment();
            });
            this.signature = this.layoutSignature();
            return;
        }
        const catalog = this.skinCatalog?.json as SkinCatalog | undefined;
        const index = Math.max(0, Math.min((catalog?.skins.length ?? 1) - 1, Math.floor(this.skin)));
        const data = catalog?.skins[index], frame = this.frames[index];
        if (!data || !frame || !this.frame || !this.titleArea || !this.titleLabel || !this.contentRoot) return;
        const width = Math.max(320, this.panelWidth), body = Math.max(280, this.bodyHeight);
        const scale = width / data.frameWidth;
        const preferredHeight = this.fixedPanelHeight > 0 ? Math.max(body, this.fixedPanelHeight) : body + (data.top + data.bottom) * scale;
        const height = this.maxPanelHeight > 0 ? Math.min(preferredHeight,this.maxPanelHeight) : preferredHeight;
        this.getComponent(UITransform)!.setContentSize(width, height);
        this.frame.spriteFrame = frame;
        this.frame.type = Sprite.Type.SLICED;
        this.frame.sizeMode = Sprite.SizeMode.CUSTOM;
        this.frame.trim = false;
        this.frame.node.getComponent(UITransform)!.setContentSize(data.frameWidth, height / scale);
        this.frame.node.setScale(scale, scale, 1);
        this.frame.node.setPosition(0, 0, 0);
        const [x, y, w, h] = data.titleRect;
        this.titleArea.getComponent(UITransform)!.setContentSize(w * scale, h * scale);
        this.titleArea.setPosition((x + w / 2 - data.frameWidth / 2) * scale + this.titleOffset.x, height / 2 - (y + h / 2) * scale + this.titleOffset.y, 0);
        this.titleLabel.node.getComponent(UITransform)!.setContentSize(w * scale, h * scale);
        this.titleLabel.node.setPosition(0, 0, 0);
        if(!this.preserveAuthoredStyle){
            this.titleLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
            this.titleLabel.verticalAlign = Label.VerticalAlign.CENTER;
            this.titleLabel.overflow = Label.Overflow.SHRINK;
            this.titleLabel.enableWrapText = false;
            this.titleLabel.color = ink(data.palette.title);
        }
        this.contentRoot.getComponent(UITransform)!.setContentSize(width * 480 / 584, body);
        this.contentRoot.setPosition(0, this.fixedPanelHeight > 0 ? this.fixedContentOriginY : (data.bottom - data.top) * scale / 2, 0);
        this.primaryButtons.forEach(sprite => this.button(sprite, this.primaryFrames[index], '#FFF3CF'));
        this.secondaryButtons.forEach(sprite => this.button(sprite, this.secondaryFrames[index], data.palette.ink));
        this.valueButtons.forEach(sprite => {
            if (sprite.spriteFrame) this.button(sprite, sprite.spriteFrame, data.palette.ink);
        });
        this.rowBackgrounds.forEach(sprite => {
            if (sprite.spriteFrame) this.button(sprite, sprite.spriteFrame, data.palette.ink);
        });
        this.dividers.forEach(sprite => {
            if (!sprite) return;
            sprite.type = Sprite.Type.SIMPLE; sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false;
            sprite.node.setScale(1, 1, 1);
            sprite.node.getComponent(UITransform)!.setContentSize(this.dividerWidth, this.dividerHeight);
        });
        this.bodyLabels.forEach(label => { if (label) label.color = ink(data.palette.ink); });
        this.mutedLabels.forEach(label => { if (label) label.color = ink(data.palette.muted); });
        this.stars.forEach((sprite, star) => {
            const image = star < this.rating ? this.starFrames[index] : this.emptyStarFrames[index];
            if (sprite && image) sprite.spriteFrame = image;
        });
        this.toggleRoots.forEach(node => this.toggle(node, data));
        if (this.backdrop) {
            const size = this.backdrop.getComponent(UITransform)!;
            const g = this.backdrop.getComponent(Graphics) || this.backdrop.addComponent(Graphics);
            g.clear(); g.fillColor = ink('#101D28', 175);
            g.rect(-size.width / 2, -size.height / 2, size.width, size.height); g.fill();
        }
        if (this.closeRoot) {
            this.closeRoot.active = this.showClose;
            this.closeRoot.setPosition((data.closePoint[0] - data.frameWidth / 2) * scale, height / 2 - data.closePoint[1] * scale, 0);
            const g = this.closeRoot.getComponent(Graphics) || this.closeRoot.addComponent(Graphics);
            g.clear();
            const closeImage=this.closeFrames[index];
            let closeArt=this.closeRoot.getChildByName('CloseArtwork');
            if (closeImage) {
                if (!closeArt) {
                    closeArt=new Node('CloseArtwork');closeArt.layer=this.closeRoot.layer;closeArt.parent=this.closeRoot;
                    closeArt.addComponent(UITransform);closeArt.addComponent(Sprite);
                }
                closeArt.active=true;closeArt.setPosition(0,0,0);
                const sprite=closeArt.getComponent(Sprite)!;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.spriteFrame=closeImage;
                const bounds=this.closeRoot.getComponent(UITransform)!;
                const size=Math.min(bounds.width/closeImage.originalSize.width,bounds.height/closeImage.originalSize.height);
                closeArt.getComponent(UITransform)!.setContentSize(closeImage.originalSize.width*size,closeImage.originalSize.height*size);
                if (this.closeLabel) this.closeLabel.node.active=false;
            } else {
                if (closeArt) closeArt.active=false;
                if (this.closeLabel) this.closeLabel.node.active=true;
                for (const [r, color, dy] of [[29, '#000000', -3], [28, '#B77729', 0], [25, data.palette.close, 0]] as const) {
                    g.fillColor = ink(color, color === '#000000' ? 55 : 255); g.circle(0, dy, r); g.fill();
                }
                g.strokeColor = ink('#F7D99B'); g.lineWidth = 2; g.circle(0, 0, 25); g.stroke();
                g.fillColor = ink('#FFFFFF', 45); g.ellipse(0, 12, 18, 7); g.fill();
                if (this.closeLabel) this.closeLabel.color = ink(data.palette.closeInk);
            }
        }
        const debug = this.titleArea.getComponent(Graphics);
        if (this.debugTitleArea) {
            const g = debug || this.titleArea.addComponent(Graphics); g.clear();
            g.strokeColor = ink('#FF5D9D'); g.lineWidth = 1;
            g.rect(-w * scale / 2, -h * scale / 2, w * scale, h * scale); g.stroke();
        } else debug?.clear();
        this.signature = this.layoutSignature();
    }

    private button(sprite: Sprite, image: SpriteFrame, textColor: string): void {
        if (!sprite || !image) return;
        const box = sprite.node.parent?.getComponent(UITransform);
        if (!box) return;
        const scale = box.height / image.originalSize.height;
        sprite.spriteFrame = image; sprite.type = Sprite.Type.SLICED; sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false;
        sprite.node.getComponent(UITransform)!.setContentSize(box.width / scale, image.originalSize.height);
        sprite.node.setScale(scale, scale, 1); sprite.node.setPosition(0, 0, 0);
        sprite.node.parent?.getComponentsInChildren(Label).forEach(label => { label.color = ink(textColor); });
    }

    isToggleOn(node: Node): boolean { return this.toggleStates.get(node) ?? (this.offToggleRoots.includes(node) ? false : this.toggleOn); }
    setToggle(node: Node, enabled: boolean): void {
        this.toggleStates.set(node, enabled); this.rebuild();
    }
    private toggle(node: Node, data: SkinRecord): void {
        if (!node) return;
        const enabled = this.isToggleOn(node);
        const g = node.getComponent(Graphics) || node.addComponent(Graphics); g.clear();
        const box = node.getComponent(UITransform)!;
        const w = box.width, h = box.height, radius = h / 2;
        g.fillColor = ink('#614116', 55); g.roundRect(-w / 2, -h / 2 - 2, w, h, radius); g.fill();
        g.fillColor = ink('#D5A143'); g.roundRect(-w / 2, -h / 2, w, h, radius); g.fill();
        g.strokeColor = ink('#FFF0B2'); g.lineWidth = 1.5;
        g.roundRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, radius - 2); g.stroke();
        g.fillColor = ink(enabled ? data.palette.accent : '#B9B5A7');
        g.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, radius - 4); g.fill();
        g.fillColor = ink('#FFFFFF', 32); g.ellipse(-w * .17, h * .19, w * .24, h * .19); g.fill();
        const x = (enabled ? 1 : -1) * (w / 2 - radius), r = radius - 4;
        g.fillColor = ink('#67471D', 80); g.circle(x, -1.5, r + 1); g.fill();
        g.fillColor = ink('#D9AF58'); g.circle(x, 0, r); g.fill();
        g.fillColor = ink('#FFF9E7'); g.circle(x, 0, r - 2); g.fill();
        g.fillColor = ink('#FFFFFF', 110); g.ellipse(x - r * .2, r * .4, r * .52, r * .28); g.fill();
        if (enabled) {
            g.strokeColor = ink(data.palette.accent); g.lineWidth = Math.max(3, h * .065);
            g.moveTo(x - r * .35, 0); g.lineTo(x - r * .08, -r * .25); g.lineTo(x + r * .4, r * .3); g.stroke();
        }
    }

    private layoutSignature(): string {
        const data = this.skinCatalog?.json as SkinCatalog | undefined;
        return [this.useAuthoredLayout, this.contentPaddingTop, this.contentPaddingBottom, this.minimumBodyHeight,
            this.skin, this.panelWidth, this.maxPanelHeight, this.bodyHeight, this.fixedPanelHeight, this.fixedContentOriginY, this.showClose, this.toggleOn, this.rating, this.debugTitleArea,
            this.dividerWidth, this.dividerHeight, this.titleOffset.x, this.titleOffset.y,
            JSON.stringify(data?.skins[this.skin]), this.frames[this.skin]?.uuid, this.closeFrames[this.skin]?.uuid,
            ...[...this.primaryButtons, ...this.secondaryButtons, ...this.valueButtons, ...this.rowBackgrounds].map(x => {
                const size = x?.node.parent?.getComponent(UITransform);
                return [x?.uuid, size?.width, size?.height].join(',');
            }),
            ...this.bodyLabels.map(x => x?.uuid), ...this.mutedLabels.map(x => x?.uuid), ...this.toggleRoots.map(x => {
                const size = x?.getComponent(UITransform); return [x?.uuid, size?.width, size?.height].join(',');
            }), ...this.dividers.map(sprite => {
                const size = sprite?.node.getComponent(UITransform), scale = sprite?.node.scale;
                return [sprite?.uuid, size?.width, size?.height, scale?.x, scale?.y, scale?.z, sprite?.type, sprite?.sizeMode].join(',');
            })].join('|');
    }
}
