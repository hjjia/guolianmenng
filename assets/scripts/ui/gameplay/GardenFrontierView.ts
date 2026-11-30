import { _decorator, Color, Component, Enum, Node, Sprite, SpriteFrame, UITransform, Vec3 } from 'cc';
import { EDITOR } from 'cc/env';

const { ccclass, executeInEditMode, menu, property } = _decorator;
export enum GardenFogTheme { Fruit, Forest, Ocean, MoonForest, DeepOcean }

/** Theme assets and geometry belong to GardenFrontier.prefab; only placement is dynamic. */
@ccclass('GardenFrontierView')
@executeInEditMode
@menu('UI/GardenFrontierView')
export class GardenFrontierView extends Component {
    @property({ type: Enum(GardenFogTheme) }) theme = GardenFogTheme.Fruit;
    @property({ tooltip: '前方覆盖高度；运行时可按视口需要延长，不改写此配置。' }) coverageHeight = 1280;
    @property({ tooltip: '最后一个关卡与迷雾绘制边缘的间距。' }) pointGap = 76;
    @property({ tooltip: '按边缘图片的原始比例适配根节点宽度。' }) fitEdgeToFrame = true;
    @property({ tooltip: '关闭按图片比例适配后使用的边缘高度。' }) edgeHeight = 640;
    @property(Sprite) opaqueBody: Sprite | null = null;
    @property(Sprite) softFill: Sprite | null = null;
    @property(Sprite) paintedEdge: Sprite | null = null;
    @property({ type: [SpriteFrame], tooltip: '依次为果园、森林、海洋、月林、深海。' }) edgeFrames: SpriteFrame[] = [];
    @property({ type: [Color], tooltip: '五种主题的填充颜色，与主题枚举对应。' }) fillColors: Color[] = [];
    @property({ type: [Color], tooltip: '五种主题的边缘颜色，与主题枚举对应。' }) edgeColors: Color[] = [];
    private signature = '';
    private requiredHeight = 0;
    private origin: Vec3 | null = null;
    private readonly offsets = new Map<Node, Vec3>();
    protected onEnable(): void { this.refresh(); }
    protected onValidate(): void { if (EDITOR) this.refresh(); }
    protected update(): void { if (EDITOR && this.signature !== this.configurationKey()) this.refresh(); }
    applyTheme(theme: GardenFogTheme, requiredHeight = 0): void {
        this.theme = theme; this.requiredHeight = requiredHeight; this.refresh();
    }
    placeAfter(anchor: Node): void {
        const parent = this.node.parent?.getComponent(UITransform);
        if (!parent || !this.paintedEdge) return;
        this.origin ||= this.node.position.clone();
        const local = parent.convertToNodeSpaceAR(anchor.worldPosition);
        const edge = this.paintedEdge.getComponent(UITransform)!.height;
        this.node.setPosition(this.origin.x, local.y + this.pointGap + edge + this.origin.y, this.origin.z);
    }
    private layout(sprite: Sprite, width: number, height: number, upwards: boolean): void {
        const box = sprite.getComponent(UITransform)!;
        let offset = this.offsets.get(sprite.node);
        if (!offset) {
            const baseline = upwards ? box.height * box.anchorY : -box.height * (1 - box.anchorY);
            offset = new Vec3(sprite.node.position.x, sprite.node.position.y - baseline, sprite.node.position.z);
            this.offsets.set(sprite.node, offset);
        }
        box.setContentSize(width, height);
        const y = upwards ? height * box.anchorY : -height * (1 - box.anchorY);
        sprite.node.setPosition(offset.x, y + offset.y, offset.z);
    }
    private refresh(): void {
        const width = this.getComponent(UITransform)?.width;
        if (!width || !this.opaqueBody || !this.softFill || !this.paintedEdge) return;
        const frame = this.edgeFrames[this.theme], fill = this.fillColors[this.theme], tint = this.edgeColors[this.theme];
        if (!frame || !fill || !tint) throw new Error('GardenFrontier.prefab 缺少当前主题的图片或颜色配置。');
        this.opaqueBody.color = fill; this.softFill.color = fill;
        this.paintedEdge.spriteFrame = frame; this.paintedEdge.color = tint;
        this.layout(this.opaqueBody, width, Math.max(this.coverageHeight, this.requiredHeight), true);
        const height = this.fitEdgeToFrame ? frame.originalSize.height * width / frame.originalSize.width : this.edgeHeight;
        this.layout(this.softFill, width, height, false); this.layout(this.paintedEdge, width, height, false);
        this.signature = this.configurationKey();
    }
    private configurationKey(): string {
        const fill=this.fillColors[this.theme],edge=this.edgeColors[this.theme];
        return [this.theme,this.coverageHeight,this.fitEdgeToFrame,this.edgeHeight,this.getComponent(UITransform)?.width,
            this.edgeFrames[this.theme]?.uuid,fill?.r,fill?.g,fill?.b,fill?.a,edge?.r,edge?.g,edge?.b,edge?.a].join(':');
    }
}
