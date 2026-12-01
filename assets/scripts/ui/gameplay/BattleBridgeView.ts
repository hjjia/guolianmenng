import { _decorator, CCObject, Color, Component, Enum, Graphics, isValid, Label, Node, Sprite, SpriteFrame, tween, Tween, UITransform } from 'cc';
import { EDITOR } from 'cc/env';
import type { ThemeId } from '../../themes/ThemeCatalog';
import type { GameLanguage } from './GameText';
import { PRESENTATION_STYLES } from '../../themes/PresentationCatalog';
import { applyGameFont } from './EditorUI';

const { ccclass, executeInEditMode, menu, property } = _decorator;
export enum BridgePreviewTheme { Fruit, Forest, Ocean }
const THEMES:ThemeId[]=['fruit','pet','ocean'];
const ink=(hex:string,alpha=255):Color=>{const c=new Color().fromHEX(hex);c.a=alpha;return c;};

/** One shared artwork transform owns the plan, fill and completion pulse in all three skins. */
@ccclass('BattleBridgeView')
@executeInEditMode
@menu('UI/BattleBridgeView')
export class BattleBridgeView extends Component {
    @property useAuthoredLayout = false;
    @property(Sprite) progressFill: Sprite | null = null;
    @property({type:Enum(BridgePreviewTheme)}) previewTheme=BridgePreviewTheme.Fruit;
    @property previewEnergy=2;
    @property previewThreshold=6;
    private theme:ThemeId='fruit';
    private readonly motion={progress:0};
    private painted=-1;
    private runId='';
    private energy=-1;
    private threshold=0;
    private editorSignature='';
    artwork!:Node;
    plan!:Sprite;
    fill!:Sprite;
    private meter!:Graphics;
    private caption!:Label;
    private count!:Label;

    protected onEnable():void {this.bind();this.painted=-1;if(EDITOR)this.editorPreview();}
    protected update():void {
        if(EDITOR){const next=`${this.previewTheme}:${this.previewEnergy}:${this.previewThreshold}:${this.plan?.spriteFrame?.uuid}`;if(next!==this.editorSignature)this.editorPreview();}
        if(this.fill&&this.painted!==this.motion.progress)this.paint();
    }
    protected onDisable():void {Tween.stopAllByTarget(this.motion);}
    private child(name:string,parent=this.node):Node {
        let node=parent.children.find(child=>child.name===name&&isValid(child,true))||null;
        if(!node){node=new Node(name);node.layer=parent.layer;node.addComponent(UITransform);if(EDITOR)node.hideFlags|=CCObject.Flags.DontSave;parent.addChild(node);}
        return node;
    }
    private bind():void {
        if(this.useAuthoredLayout){
            this.artwork=this.node.getChildByName('BridgeArtwork')!;
            this.plan=this.artwork.getChildByName('BridgePlan')!.getComponent(Sprite)!;
            this.fill=this.artwork.getChildByName('GrowingBridge')!.getComponent(Sprite)!;
            this.caption=this.node.getChildByName('BridgeCaption')!.getComponent(Label)!;
            this.count=this.node.getChildByName('BridgeEnergy')!.getComponent(Label)!;
            return;
        }
        this.artwork=this.child('BridgeArtwork');this.artwork.setPosition(0,28);
        const plan=this.artwork.getChildByName('BridgePlan')||this.node.getChildByName('BridgePlan');
        const fill=this.artwork.getChildByName('GrowingBridge')||this.node.getChildByName('GrowingBridge');
        if(!plan||!fill)return;
        plan.parent=this.artwork;fill.parent=this.artwork;
        this.plan=plan.getComponent(Sprite)!;this.fill=fill.getComponent(Sprite)!;
        const meter=this.child('BridgeMeter');meter.setPosition(0,-27);meter.getComponent(UITransform)!.setContentSize(208,18);
        this.meter=meter.getComponent(Graphics)||meter.addComponent(Graphics);
        const title=this.child('BridgeCaption');title.setPosition(0,67);title.getComponent(UITransform)!.setContentSize(218,25);
        this.caption=title.getComponent(Label)||title.addComponent(Label);this.caption.fontSize=16;this.caption.lineHeight=20;
        applyGameFont(this.caption);
        this.caption.overflow=Label.Overflow.SHRINK;this.caption.horizontalAlign=Label.HorizontalAlign.CENTER;this.caption.verticalAlign=Label.VerticalAlign.CENTER;
        const count=this.child('BridgeEnergy');count.setPosition(0,-49);count.getComponent(UITransform)!.setContentSize(228,25);
        this.count=count.getComponent(Label)||count.addComponent(Label);this.count.fontSize=18;this.count.lineHeight=22;
        applyGameFont(this.count);
        this.count.overflow=Label.Overflow.SHRINK;this.count.horizontalAlign=Label.HorizontalAlign.CENTER;this.count.verticalAlign=Label.VerticalAlign.CENTER;
        for(const name of ['DeviceContrast','DeviceEnergyGlyph','BridgeSegment_0','BridgeSegment_1','BridgeSegment_2']){const old=this.node.getChildByName(name);if(old)old.active=false;}
    }
    configure(frame:SpriteFrame,theme:ThemeId):void {
        this.bind();if(!this.plan||!this.fill)return;
        this.theme=theme;
        if(this.useAuthoredLayout){this.plan.spriteFrame=frame;this.fill.spriteFrame=frame;this.painted=-1;this.paint();return;}
        const size=frame.originalSize,scale=Math.min(218/size.width,88/size.height);
        this.artwork.getComponent(UITransform)!.setContentSize(size.width*scale,size.height*scale);
        for(const sprite of [this.plan,this.fill]){
            sprite.spriteFrame=frame;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
            sprite.node.setPosition(0,0);sprite.node.setScale(1,1,1);
            sprite.getComponent(UITransform)!.setContentSize(size.width*scale,size.height*scale);
        }
        this.plan.type=Sprite.Type.SIMPLE;this.plan.grayscale=true;this.plan.color=ink('#FFFFFF',145);
        this.fill.type=Sprite.Type.FILLED;this.fill.fillType=Sprite.FillType.HORIZONTAL;this.fill.fillStart=0;
        this.fill.grayscale=false;this.fill.color=Color.WHITE;
        this.caption.color=ink(theme==='ocean'?'#65485F':'#694124');this.count.color=ink(theme==='ocean'?'#176B80':'#376B24');
        this.caption.node.active=false;
        const legacy=this.node.parent?.getChildByName('ObjectivesBacking');if(legacy)legacy.active=false;
        this.painted=-1;this.paint();
    }
    render(energy:number,threshold:number,runId:string,required:boolean,language:GameLanguage):void {
        const progress=Math.max(0,Math.min(1,energy/Math.max(1,threshold)));
        this.caption.string=PRESENTATION_STYLES[this.theme].device[language];
        this.count.string=progress===1?(language==='en'?'Path open':'通路已生长'):`${energy} / ${threshold}${required?'':language==='en'?' · Bonus':' · 额外空间'}`;
        if(runId!==this.runId||threshold!==this.threshold){Tween.stopAllByTarget(this.motion);this.motion.progress=progress;this.paint();}
        else if(this.energy!==energy){Tween.stopAllByTarget(this.motion);tween(this.motion).to(.3,{progress},{easing:'quadOut'}).start();}
        this.runId=runId;this.energy=energy;this.threshold=threshold;
    }
    private paint():void {
        if(this.useAuthoredLayout){if(this.fill){this.painted=this.motion.progress;this.fill.fillRange=this.motion.progress;if(this.progressFill)this.progressFill.fillRange=this.motion.progress;}return;}
        if(!this.fill||!this.meter)return;
        const p=this.motion.progress,g=this.meter,style=PRESENTATION_STYLES[this.theme];this.painted=p;this.fill.fillRange=p;
        g.clear();g.fillColor=ink('#5D3B26',65);g.roundRect(-105,-11,210,19,9);g.fill();
        g.fillColor=ink(this.theme==='ocean'?'#204C64':'#284C26');g.roundRect(-104,-9,208,18,9);g.fill();
        g.strokeColor=ink(style.rim);g.lineWidth=1.5;g.roundRect(-104,-9,208,18,9);g.stroke();
        if(p>0){g.fillColor=ink(this.theme==='ocean'?'#31D7DD':'#98CC39');g.roundRect(-101,-6,Math.max(3,202*p),12,Math.min(6,101*p));g.fill();
            g.fillColor=ink('#FFFFFF',75);g.roundRect(-100,1,Math.max(2,200*p),4,2);g.fill();}
    }
    private editorPreview():void {
        this.bind();const frame=this.plan?.spriteFrame;if(!frame)return;
        this.configure(frame,THEMES[this.previewTheme]||'fruit');
        this.render(this.previewEnergy,Math.max(1,this.previewThreshold),'editor',true,'zh');
        Tween.stopAllByTarget(this.motion);this.motion.progress=Math.max(0,Math.min(1,this.previewEnergy/Math.max(1,this.previewThreshold)));this.paint();
        this.editorSignature=`${this.previewTheme}:${this.previewEnergy}:${this.previewThreshold}:${frame.uuid}`;
    }
}
