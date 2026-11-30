import { _decorator, Button, Component, Enum, Label, Node, Sprite, SpriteFrame, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import { GardenCurrentEffect } from './GardenCurrentEffect';

const { ccclass, executeInEditMode, menu, property } = _decorator;
export enum GardenPointTheme { Fruit, Forest, Ocean }
export enum GardenPointState { Passed, Current, Locked, Unlocked }
export const GARDEN_LEVEL_CLICK = 'garden-level-click';

export interface GardenLevelPointModel {
    theme: GardenPointTheme;
    level: number;
    state: GardenPointState;
    stars: number;
}

/** Visual state only. The page owns progression and direct entry permissions. */
@ccclass('GardenLevelPointView')
@executeInEditMode
@menu('UI/GardenLevelPointView')
export class GardenLevelPointView extends Component {
    @property({ type: Enum(GardenPointTheme) }) previewTheme = GardenPointTheme.Fruit;
    @property({ type: Enum(GardenPointState) }) previewState = GardenPointState.Current;
    @property previewLevel = 1;
    @property previewStars = 2;
    @property(Button) button: Button | null = null;
    @property(Sprite) pedestal: Sprite | null = null;
    @property(Label) numberLabel: Label | null = null;
    @property({type:Label,tooltip:'当前关卡专用文字；字体、颜色、描边和位置直接编辑此节点。'}) currentNumberLabel: Label | null = null;
    @property(Node) lockMarker: Node | null = null;
    @property(Node) starsRoot: Node | null = null;
    @property(Node) currentGlow: Node | null = null;
    @property(Node) currentArrow: Node | null = null;
    @property({ type: [Sprite] }) starSprites: Sprite[] = [];
    @property({ type: [SpriteFrame] }) pedestalFrames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame] }) fullStarFrames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame] }) emptyStarFrames: SpriteFrame[] = [];
    @property({ tooltip: '当前关卡底座的缩放倍率，三态贴图可独立绑定。',min:.01 }) currentScale = 1;
    @property showLockMarker = false;
    @property showCurrentGlow = false;
    @property showCurrentArrow = false;
    @property showStars = true;
    @property({ type: [SpriteFrame] }) currentFrames: SpriteFrame[] = [];
    @property({ type: [SpriteFrame] }) lockedFrames: SpriteFrame[] = [];
    @property(GardenCurrentEffect) effect: GardenCurrentEffect | null = null;
    private signature = '';
    private pedestalMultiplier = 1;
    private model: GardenLevelPointModel | null = null;
    private readonly click = (): void => { if (this.model) this.node.emit(GARDEN_LEVEL_CLICK, { ...this.model }); };

    protected onEnable(): void {
        this.render(this.model || this.preview());
        if (!EDITOR) this.button?.node.on(Button.EventType.CLICK, this.click, this);
    }
    protected onDisable(): void {
        if (this.button && isValid(this.button, true)) this.button.node.off(Button.EventType.CLICK, this.click, this);
    }
    protected update(): void {
        if (EDITOR && JSON.stringify(this.preview()) !== this.signature) this.render(this.preview());
    }
    render(value: GardenLevelPointModel): void {
        const theme = [0, 1, 2].includes(value.theme) ? value.theme : GardenPointTheme.Fruit;
        const model = { theme, state:value.state, level: Math.max(1, Math.trunc(value.level) || 1), stars: Math.max(0, Math.min(3, Math.trunc(value.stars) || 0)) };
        this.model = model;
        this.signature = JSON.stringify(this.preview());
        const locked = model.state === GardenPointState.Locked;
        const current = model.state === GardenPointState.Current;
        if (this.pedestal) {
            const scale = current ? Math.max(.01,this.currentScale) : 1;
            if(scale!==this.pedestalMultiplier){
                const ratio=scale/this.pedestalMultiplier,base=this.pedestal.node.scale;
                this.pedestal.node.setScale(base.x*ratio,base.y*ratio,base.z);this.pedestalMultiplier=scale;
            }
            this.pedestal.spriteFrame = (current ? this.currentFrames[theme] : locked ? this.lockedFrames[theme] : this.pedestalFrames[theme]) || this.pedestalFrames[theme] || null;
        }
        if(!this.numberLabel||!this.currentNumberLabel)throw new Error('关卡节点缺少普通或当前关卡文字绑定。');
        this.numberLabel.string = this.currentNumberLabel.string = String(model.level);
        this.numberLabel.node.active = !current;this.currentNumberLabel.node.active = current;
        this.effect?.setCurrent(current, theme, model.level);
        // Keep the serialized binding compatible; the muted pedestal is the locked-state cue.
        if (this.lockMarker) this.lockMarker.active = locked && this.showLockMarker;
        if (this.starsRoot) this.starsRoot.active = model.state === GardenPointState.Passed && this.showStars;
        if (this.currentGlow) this.currentGlow.active = current && this.showCurrentGlow;
        if (this.currentArrow) this.currentArrow.active = current && this.showCurrentArrow;
        this.starSprites.forEach((sprite, index) => {
            sprite.spriteFrame = (index < model.stars ? this.fullStarFrames : this.emptyStarFrames)[theme] || null;
        });
    }
    private preview(): GardenLevelPointModel {
        return { theme: this.previewTheme, level: this.previewLevel, state: this.previewState, stars: this.previewStars };
    }
}
