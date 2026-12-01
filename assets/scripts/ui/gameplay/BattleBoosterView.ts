import { _decorator, Color, Component, Enum, Graphics, isValid, Label, LabelOutline, Node, tween, Tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { EDITOR } from 'cc/env';
import type { ThemeId } from '../../themes/ThemeCatalog';

const { ccclass, executeInEditMode, menu, property } = _decorator;
export enum BoosterPreviewTheme { Fruit, Forest, Ocean }
const THEMES: ThemeId[] = ['fruit', 'pet', 'ocean'];
const PALETTES = {
    fruit: { face: '#19573F', edge: '#0C3028', light: '#77A960', glow: '#FFE6A0' },
    pet: { face: '#69462B', edge: '#35271D', light: '#BC9461', glow: '#FFE3A0' },
    ocean: { face: '#16546E', edge: '#102F47', light: '#62B9C8', glow: '#D6F5FF' },
};
const ink = (hex: string, alpha = 255): Color => {
    const value = parseInt(hex.slice(1), 16);
    return new Color(value >> 16 & 255, value >> 8 & 255, value & 255, alpha);
};

/** Editor-visible badge and feedback. Inventory and hammer commands stay in the controller. */
@ccclass('BattleBoosterView')
@executeInEditMode
@menu('UI/BattleBoosterView')
export class BattleBoosterView extends Component {
    @property useAuthoredLayout = false;
    @property({ type: Enum(BoosterPreviewTheme) }) previewTheme = BoosterPreviewTheme.Fruit;
    @property previewSelected = false;
    @property(Node) icon: Node | null = null;
    @property(Node) badgeRoot: Node | null = null;
    @property(Label) stockLabel: Label | null = null;
    @property(Node) selectionGlow: Node | null = null;
    private theme: ThemeId = 'fruit';
    private selected = false;
    private editorSignature = '';
    private restIcon: Node | null = null;
    private restPosition = new Vec3();
    private restScale = new Vec3(1, 1, 1);
    private restAngle = 0;

    protected onEnable(): void {
        this.capturePose();
        this.draw();
        if (EDITOR) this.showEditorPreview();
        else if (this.selected) this.animateSelection();
        else if (this.selectionGlow) this.selectionGlow.active = false;
    }
    protected update(): void {
        if (!EDITOR) return;
        const box = this.badgeRoot?.getComponent(UITransform);
        const signature = [this.previewTheme, this.previewSelected, box?.width, box?.height].join(':');
        if (signature !== this.editorSignature) {
            this.editorSignature = signature;
            this.draw();
            this.showEditorPreview();
        }
    }
    protected onDisable(): void { this.stopAnimations(); }
    protected onDestroy(): void { this.stopAnimations(); }

    configure(icon: Node, badge: Node, label: Label, glow: Node, theme: ThemeId): void {
        this.icon = icon; this.badgeRoot = badge; this.stockLabel = label; this.selectionGlow = glow;
        this.theme = theme;
        this.capturePose();
        this.draw();
    }
    setSelected(value: boolean): void {
        if (this.selected === value) return;
        this.stopAnimations();
        this.selected = value;
        if (this.selectionGlow) this.selectionGlow.active = value;
        if (value) this.animateSelection();
    }
    flash(): void {
        if (this.selected || !this.icon || !this.selectionGlow) return;
        this.stopAnimations();
        const opacity = this.selectionGlow.getComponent(UIOpacity) || this.selectionGlow.addComponent(UIOpacity);
        this.selectionGlow.active = true; opacity.opacity = 230;
        const scale = this.restScale;
        tween(this.icon).to(.14, { scale: new Vec3(scale.x * 1.12, scale.y * 1.12, scale.z),
            angle: this.restAngle + (this.node.name === 'ShuffleTool' ? -12 : 5) }, { easing: 'quadOut' })
            .to(.2, { scale: scale.clone(), angle: this.restAngle }, { easing: 'backOut' }).start();
        tween(opacity).delay(.24).to(.25, { opacity: 0 }).call(() => {
            if (this.selectionGlow) this.selectionGlow.active = false;
        }).start();
    }
    reset(): void {
        this.selected = false;
        this.stopAnimations();
        if (this.selectionGlow && isValid(this.selectionGlow, true)) this.selectionGlow.active = false;
    }
    private capturePose(): void {
        if (!this.icon || this.restIcon === this.icon) return;
        this.restIcon = this.icon;
        this.restPosition.set(this.icon.position); this.restScale.set(this.icon.scale); this.restAngle = this.icon.angle;
    }
    private stopAnimations(): void {
        if (this.icon && isValid(this.icon, true)) {
            Tween.stopAllByTarget(this.icon);
            // Preview selection never changes authored transforms.
            if (!EDITOR && this.restIcon === this.icon) {
                this.icon.setPosition(this.restPosition); this.icon.setScale(this.restScale); this.icon.angle = this.restAngle;
            }
        }
        if (this.selectionGlow && isValid(this.selectionGlow, true)) {
            const opacity = this.selectionGlow.getComponent(UIOpacity);
            if (opacity) { Tween.stopAllByTarget(opacity); opacity.opacity = 255; }
        }
    }
    private animateSelection(): void {
        if (!this.icon || !this.selectionGlow) return;
        this.selectionGlow.active = true;
        const opacity = this.selectionGlow.getComponent(UIOpacity) || this.selectionGlow.addComponent(UIOpacity);
        opacity.opacity = 235;
        tween(opacity).to(.7, { opacity: 145 }).to(.7, { opacity: 235 }).union().repeatForever().start();
        const position = this.restPosition.clone(); position.y += 8;
        const scale = new Vec3(this.restScale.x * 1.06, this.restScale.y * 1.06, this.restScale.z);
        const icon = this.icon;
        tween(icon).to(.18, { position, scale, angle: this.restAngle - 6 }, { easing: 'quadOut' }).call(() => {
            if (!this.selected || !isValid(icon, true)) return;
            tween(icon).to(.65, { angle: this.restAngle + 4 }, { easing: 'sineInOut' })
                .to(.65, { angle: this.restAngle - 6 }, { easing: 'sineInOut' }).union().repeatForever().start();
        }).start();
    }
    private showEditorPreview(): void {
        if (this.selectionGlow) this.selectionGlow.active = this.previewSelected;
    }
    private draw(): void {
        if (this.useAuthoredLayout) return;
        const palette = PALETTES[EDITOR ? THEMES[this.previewTheme] || 'fruit' : this.theme];
        if (this.badgeRoot) {
            const box = this.badgeRoot.getComponent(UITransform);
            const radius = Math.max(6, Math.min(box?.width || 29, box?.height || 29) / 2 - 1);
            const g = this.badgeRoot.getComponent(Graphics) || this.badgeRoot.addComponent(Graphics);
            g.clear();
            g.fillColor = ink('#13271F', 110); g.circle(0, -2, radius); g.fill();
            g.fillColor = ink('#B57C30'); g.circle(0, 0, radius); g.fill();
            g.fillColor = ink('#F4D38A'); g.circle(0, .6, radius - .8); g.fill();
            g.fillColor = ink(palette.edge); g.circle(0, 0, radius - 2); g.fill();
            g.fillColor = ink(palette.face); g.circle(0, .3, radius - 2.9); g.fill();
            g.fillColor = ink(palette.light, 90); g.ellipse(0, radius * .39, radius * .57, radius * .2); g.fill();
            g.lineWidth = .8; g.strokeColor = ink('#FFF2CB', 170);
            g.arc(0, .4, radius - 1.1, .35, 2.55, false); g.stroke();
        }
        if (this.stockLabel) {
            this.stockLabel.color = ink('#FFF5D6');
            const outline = this.stockLabel.node.getComponent(LabelOutline) || this.stockLabel.node.addComponent(LabelOutline);
            outline.color = ink(palette.edge); outline.width = 1.2;
        }
        if (this.selectionGlow) {
            this.selectionGlow.setSiblingIndex(0);
            const g = this.selectionGlow.getComponent(Graphics) || this.selectionGlow.addComponent(Graphics);
            g.clear();
            for (let ring = 5; ring > 0; ring--) {
                g.fillColor = ink(palette.glow, 12);
                g.ellipse(0, -28, 34 + ring * 3, 9 + ring * 2); g.fill();
            }
            g.fillColor = ink(palette.glow, 24); g.circle(0, 2, 44); g.fill();
            g.lineWidth = 1.5; g.strokeColor = ink('#FFE7A3', 190); g.circle(0, 2, 44); g.stroke();
            for (const [x, y] of [[-39, 23], [39, 12], [-29, -27]]) {
                g.strokeColor = ink('#FFF5D5', 230); g.lineWidth = 1.4;
                g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); g.stroke();
            }
        }
    }
}
