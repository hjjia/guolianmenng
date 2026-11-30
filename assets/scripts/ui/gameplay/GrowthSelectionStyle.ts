import { _decorator, Color, Component, Label, Node, Sprite, SpriteFrame } from 'cc';
import { GrowthImageSlot } from './GrowthImageSlot';
const { ccclass, property } = _decorator;
/** Selected/unselected appearance is configured entirely in the prefab inspector. */
@ccclass('GrowthSelectionStyle')
export class GrowthSelectionStyle extends Component {
    @property(GrowthImageSlot) faceSlot: GrowthImageSlot | null = null;
    @property(Sprite) faceSprite: Sprite | null = null;
    @property(Label) caption: Label | null = null;
    @property(SpriteFrame) selectedFace: SpriteFrame | null = null;
    @property(SpriteFrame) normalFace: SpriteFrame | null = null;
    @property(Color) selectedInk = new Color();
    @property(Color) normalInk = new Color();
    @property(Node) selectedDecoration: Node | null = null;
    applySelected(selected: boolean): void {
        if(!this.enabled)return;
        if(this.selectedDecoration)this.selectedDecoration.active=selected;
        const frame=selected?this.selectedFace:this.normalFace;
        if(frame){if(this.faceSlot)this.faceSlot.setFrame(frame);else if(this.faceSprite)this.faceSprite.spriteFrame=frame;}
        if(this.caption)this.caption.color=selected?this.selectedInk:this.normalInk;
    }
}
