import { _decorator, Color, Component, Graphics, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { EDITOR } from 'cc/env';
import { DialogSkinFrame } from './DialogSkinFrame';

const { ccclass, executeInEditMode, property } = _decorator;
const tint = (hex: string, alpha = 255): Color => {
    const value = parseInt(hex.replace('#', ''), 16);
    return new Color(value >> 16 & 255, value >> 8 & 255, value & 255, alpha);
};
type Point = { x: number; y: number };

/** Reusable retry illustration. Pieces, paths and glow remain separate editable UI. */
@ccclass('DialogRetryVisual')
@executeInEditMode
export class DialogRetryVisual extends Component {
    @property(Graphics) route: Graphics | null = null;
    @property([Node]) tiles: Node[] = [];
    @property([Sprite]) heroPieces: Sprite[] = [];
    @property(Sprite) glow: Sprite | null = null;
    @property([Sprite]) goalIcons: Sprite[] = [];
    @property([Label]) goalValues: Label[] = [];
    @property({ type: [SpriteFrame], tooltip: '目标1、目标2各填写世界/果乡/森林/海洋四张图。' }) goalThemeFrames: SpriteFrame[] = [];
    @property({ type: SpriteFrame, tooltip: '留空按主题预览；拖入任意棋子可替换目标1和顶部三枚棋子。' }) firstGoalOverride: SpriteFrame | null = null;
    @property({ type: SpriteFrame, tooltip: '留空按主题预览；可独立替换目标2。' }) secondGoalOverride: SpriteFrame | null = null;
    @property({ min: 0 }) firstRemaining = 3;
    @property({ min: 0 }) secondRemaining = 2;
    @property({ min: 1 }) centerPieceSize = 100;
    @property({ min: 1 }) sidePieceSize = 78;
    @property({ min: 1 }) goalPieceSize = 80;
    @property({ tooltip: '运行时连接光点与中心柔光循环；编辑器保持静态。' }) animate = true;
    private signature = '';
    private elapsed = 0;
    private accent = '#56A623';
    private readonly extraGoals = new Map<number, { image: SpriteFrame; remaining: number }>();

    protected onEnable(): void { this.signature = ''; this.refresh(); }
    protected onValidate(): void { this.signature = ''; }
    protected update(dt: number): void {
        const frame = this.findFrame();
        const next = [frame?.skin, this.firstGoalOverride?.uuid, this.secondGoalOverride?.uuid,
            this.firstRemaining, this.secondRemaining, this.centerPieceSize, this.sidePieceSize, this.goalPieceSize,
            ...this.goalThemeFrames.map(image => image?.uuid),
            ...this.tiles.map(node => { const box = node.getComponent(UITransform); return [node.position.x, node.position.y, box?.width, box?.height].join(','); })].join('|');
        if (next !== this.signature) { this.refresh(); this.signature = next; }
        if (!EDITOR && this.animate) {
            this.elapsed += dt;
            this.paintRoute();
        }
    }

    /** Future game binding can change either target without generating another illustration. */
    setGoal(index: number, image: SpriteFrame, remaining: number): void {
        if (index === 0) { this.firstGoalOverride = image; this.firstRemaining = remaining; }
        else if (index === 1) { this.secondGoalOverride = image; this.secondRemaining = remaining; }
        else this.extraGoals.set(index, { image, remaining });
        this.refresh();
    }

    refresh(): void {
        const frame = this.findFrame();
        if (!frame) return;
        const catalog = frame.skinCatalog?.json as { skins: { palette: { accent: string } }[] } | undefined;
        this.accent = catalog?.skins[frame.skin]?.palette.accent ?? '#56A623';
        const images = this.goalIcons.map((_, i) => i === 0 ? this.firstGoalOverride ?? this.goalThemeFrames[frame.skin]
            : i === 1 ? this.secondGoalOverride ?? this.goalThemeFrames[4 + frame.skin]
            : this.extraGoals.get(i)?.image ?? this.goalThemeFrames[i * 4 + frame.skin]);
        this.heroPieces.forEach((sprite, i) => this.fit(sprite, images[0], i === 1 ? this.centerPieceSize : this.sidePieceSize));
        this.goalIcons.forEach((sprite, i) => this.fit(sprite, images[i], this.goalPieceSize));
        this.goalValues.forEach((label, i) => { label.string = String(Math.max(0, Math.floor((i === 0 ? this.firstRemaining : i === 1 ? this.secondRemaining : this.extraGoals.get(i)?.remaining) || 0))); });
        this.tiles.forEach((tile, i) => {
            const box = tile.getComponent(UITransform), g = tile.getComponent(Graphics);
            if (!box || !g) return;
            const w = box.width, h = box.height, r = 22;
            g.clear();
            g.fillColor = tint('#714323', 28); g.roundRect(-w / 2, -h / 2 - 6, w, h, r); g.fill();
            g.fillColor = tint('#FFF8E7'); g.roundRect(-w / 2, -h / 2, w, h, r); g.fill();
            g.strokeColor = tint('#C59337'); g.lineWidth = i === 1 ? 3 : 2;
            g.roundRect(-w / 2, -h / 2, w, h, r); g.stroke();
            g.strokeColor = tint('#FFE6A0'); g.lineWidth = 2;
            g.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, r - 4); g.stroke();
            g.fillColor = tint(this.accent, i === 1 ? 25 : 12);
            g.roundRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, r - 6); g.fill();
        });
        this.paintRoute();
    }

    private fit(sprite: Sprite, image: SpriteFrame | undefined, maxSize: number): void {
        if (!image) return;
        sprite.spriteFrame = image; sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false;
        const scale = maxSize / Math.max(image.originalSize.width, image.originalSize.height);
        sprite.node.getComponent(UITransform)?.setContentSize(image.originalSize.width * scale, image.originalSize.height * scale);
    }

    private findFrame(): DialogSkinFrame | null {
        for (let node: Node | null = this.node; node; node = node.parent) {
            const frame = node.getComponent(DialogSkinFrame);
            if (frame) return frame;
        }
        return null;
    }

    private curve(a: Point, b: Point, t: number): Point {
        const u = 1 - t, dx = (b.x - a.x) * .45;
        return { x: u * u * u * a.x + 3 * u * u * t * (a.x + dx) + 3 * u * t * t * (b.x - dx) + t * t * t * b.x,
            y: u * u * u * a.y + 3 * u * u * t * (a.y - 30) + 3 * u * t * t * (b.y - 30) + t * t * t * b.y };
    }

    private paintRoute(): void {
        const g = this.route;
        if (!g || this.tiles.length < 3) return;
        g.clear();
        g.fillColor = tint('#FFF9E9', 100); g.roundRect(-226, -82, 452, 164, 72); g.fill();
        g.strokeColor = tint('#D4A34F', 65); g.lineWidth = 1;
        g.roundRect(-226, -82, 452, 164, 72); g.stroke();
        for (let i = 0; i < 2; i++) {
            const a = this.tiles[i].position, b = this.tiles[i + 1].position, dx = (b.x - a.x) * .45;
            for (const [width, color] of [[9, '#D49A32'], [5, '#FFE494']] as const) {
                g.lineWidth = width; g.strokeColor = tint(color);
                g.moveTo(a.x, a.y); g.bezierCurveTo(a.x + dx, a.y - 30, b.x - dx, b.y - 30, b.x, b.y); g.stroke();
            }
            const p = this.curve(a, b, .5), next = this.curve(a, b, .54);
            const angle = Math.atan2(next.y - p.y, next.x - p.x), size = 9;
            g.fillColor = tint('#A87525'); g.moveTo(p.x + Math.cos(angle) * size, p.y + Math.sin(angle) * size);
            for (const side of [-1, 1]) {
                g.lineTo(p.x - Math.cos(angle) * size + Math.sin(angle) * size * .65 * side,
                    p.y - Math.sin(angle) * size - Math.cos(angle) * size * .65 * side);
            }
            g.close(); g.fill();
            const dot = this.curve(a, b, (!EDITOR && this.animate ? this.elapsed * .32 + i * .35 : .48) % 1);
            g.fillColor = tint('#FFFFFF', 180); g.circle(dot.x, dot.y, 4); g.fill();
        }
        if (this.glow) {
            const pulse = !EDITOR && this.animate ? Math.sin(this.elapsed * 2) * .5 + .5 : .5;
            this.glow.color = new Color(255, 255, 255, Math.round(90 + pulse * 65));
        }
    }
}
