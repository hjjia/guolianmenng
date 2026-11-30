import { _decorator, Color, Component, Label, Sprite, SpriteFrame } from 'cc';
import { EDITOR } from 'cc/env';
const { ccclass, property, executeInEditMode } = _decorator;
/** The same five slots are used by the map and recovery panel; no life count is owned by the view. */
@ccclass('StaminaMeterView')
@executeInEditMode
export class StaminaMeterView extends Component {
    @property(SpriteFrame) full: SpriteFrame | null = null;
    @property(SpriteFrame) empty: SpriteFrame | null = null;
    @property({ type: [Sprite] }) slots: Sprite[] = [];
    @property(Label) recoveryLabel: Label | null = null;
    @property useSlotColors = false;
    @property(Color) fullColor = new Color();
    @property(Color) emptyColor = new Color();
    @property grayscaleEmptySlots = false;
    @property({ min: 0, max: 5, step: 1 }) previewLives = 5;
    private signature = '';
    render(lives: number, recoveryMs = 0): void {
        const count = Math.max(0, Math.min(5, Math.floor(lives)));
        for (let i = 0; i < this.slots.length; i++) {
            this.slots[i].spriteFrame = i < count ? this.full : this.empty;
            if(this.useSlotColors)this.slots[i].color=i<count?this.fullColor:this.emptyColor;
            if(this.grayscaleEmptySlots)this.slots[i].grayscale=i>=count;
        }
        if (this.recoveryLabel) {
            const seconds = Math.max(0, Math.ceil(recoveryMs / 1000));
            this.recoveryLabel.node.active = count < 5 && seconds > 0;
            this.recoveryLabel.string = seconds > 0 ? `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}` : '';
        }
    }
    protected update(): void {
        if (!EDITOR) return;
        const signature = `${this.previewLives}:${this.full?.uuid}:${this.empty?.uuid}:${this.useSlotColors}:${this.fullColor.toHEX('#rrggbbaa')}:${this.emptyColor.toHEX('#rrggbbaa')}:${this.grayscaleEmptySlots}`;
        if (signature !== this.signature) { this.signature = signature; this.render(this.previewLives); }
    }
}
