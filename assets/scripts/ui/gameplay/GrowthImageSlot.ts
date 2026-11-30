import { _decorator, Component, Sprite, SpriteFrame, UITransform } from 'cc';
const { ccclass, executeInEditMode, property } = _decorator;

/** A reusable image fitting component; the slot bounds and artwork are edited in Cocos. */
@ccclass('GrowthImageSlot')
@executeInEditMode
export class GrowthImageSlot extends Component {
    @property(Sprite) artwork: Sprite | null = null;
    @property({ tooltip: '九宫格以原图高度为基准，保留按钮圆角和装饰比例。' }) sliced = false;
    @property({ tooltip: '九宫格角饰按原图等比缩放，延展中间区域；适合高宽比例不同的卡片。' }) fitSlicedCorners = false;
    @property({ tooltip: '按槽宽等比平铺，避免木边框被裁掉。' }) tiled = false;
    @property({ tooltip: '单张完整背景按宽度适配，只延展中部，上下花枝与地板保持比例。' }) vertical = false;
    @property({ tooltip: '完整图片等比铺满槽位，超出部分由页面裁切；与contain模式均不拉伸图片。' }) cover = false;
    private signature = '';
    setFrame(frame: SpriteFrame | null): void { if (this.artwork) this.artwork.spriteFrame = frame; this.refresh(); }
    protected onEnable(): void { this.refresh(); }
    protected update(): void { this.refresh(); }
    refresh(): void {
        if(!this.enabled)return;
        const sprite = this.artwork, bounds = this.node.getComponent(UITransform);
        if (!sprite?.spriteFrame || !bounds) return;
        const size = sprite.spriteFrame.originalSize;
        const signature = [bounds.width, bounds.height, sprite.spriteFrame.uuid,this.sliced,this.fitSlicedCorners,this.tiled,this.vertical,this.cover].join(':');
        if (signature === this.signature) return;
        this.signature = signature;
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        if(this.vertical){const scale=bounds.width/size.width;sprite.type=Sprite.Type.SLICED;sprite.node.setScale(scale,scale,1);sprite.node.getComponent(UITransform)!.setContentSize(size.width,bounds.height/scale);}
        else if(this.sliced){const scale=this.fitSlicedCorners?Math.min(bounds.width/size.width,bounds.height/size.height):bounds.height/size.height;sprite.type=Sprite.Type.SLICED;sprite.node.setScale(scale,scale,1);sprite.node.getComponent(UITransform)!.setContentSize(bounds.width/scale,bounds.height/scale);}
        else if(this.tiled){const scale=bounds.width/size.width;sprite.type=Sprite.Type.TILED;sprite.node.setScale(scale,scale,1);sprite.node.getComponent(UITransform)!.setContentSize(size.width,bounds.height/scale);}
        else{sprite.type=Sprite.Type.SIMPLE;sprite.node.setScale(1,1,1);const scale = this.cover ? Math.max(bounds.width / size.width, bounds.height / size.height) : Math.min(bounds.width / size.width, bounds.height / size.height);sprite.node.getComponent(UITransform)!.setContentSize(size.width * scale, size.height * scale);}
    }
}
