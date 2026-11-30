import { _decorator, Animation, Component, Label, Node, Sprite, SpriteFrame } from 'cc';
import type { PieceKind } from '../../../../gameplay/model/BoardState';
import type { GameplayTheme } from '../../GameplayAssets';
import { forestRescueCharacterId } from '../../../../themes/ForestRescueAppearances';
const {ccclass,property}=_decorator;

@ccclass('ForestRescueCharacter')
export class ForestRescueCharacter {
    @property id='';
    @property(SpriteFrame) frame:SpriteFrame|null=null;
}

/** Portraits, frames, sizes and idle motion are authored in ForestRescueActor.prefab. */
@ccclass('ForestRescueActorView')
export class ForestRescueActorView extends Component {
    @property([ForestRescueCharacter]) characters:ForestRescueCharacter[]=[];
    @property(Sprite) portrait:Sprite|null=null;
    @property(Sprite) frame:Sprite|null=null;
    @property(SpriteFrame) waitingFrame:SpriteFrame|null=null;
    @property(SpriteFrame) rescuedFrame:SpriteFrame|null=null;
    @property(Node) waitingActor:Node|null=null;
    @property(Node) rescuedStar:Node|null=null;
    @property(Animation) idle:Animation|null=null;
    @property(Node) enclosureBase:Node|null=null;
    @property(Node) captureNet:Node|null=null;
    @property(Label) rescueStatus:Label|null=null;
    @property(Node) enclosureHeader:Node|null=null;
    @property(Node) enclosureExample:Node|null=null;
    @property(Node) roadYieldTemplate:Node|null=null;

    protected onEnable():void {
        // The board is first rendered while hidden. Play after the child Animation has loaded.
        this.scheduleOnce(()=>{if(this.waitingActor?.activeInHierarchy)this.playIdle();},0);
    }

    frameFor(theme:GameplayTheme,slot:PieceKind):SpriteFrame {
        const choices=this.characters.map(character=>({id:character.id,icon:character.frame?.uuid||''}));
        const pieces=Object.values(theme.pieces).flatMap(piece=>[piece.normal.uuid,piece.selected.uuid]);
        const id=forestRescueCharacterId(choices,pieces,slot);
        return this.characters.find(character=>character.id===id)!.frame!;
    }
    bind(theme:GameplayTheme,slot:PieceKind,rescued:boolean,captivity?:{vinesRemaining:number},english=false):void {
        if(!this.portrait||!this.frame||!this.waitingFrame||!this.rescuedFrame||!this.waitingActor||!this.rescuedStar||!this.idle?.defaultClip)
            throw new Error('ForestRescueActor.prefab is missing its portrait, state or animation bindings.');
        this.portrait.spriteFrame=this.frameFor(theme,slot);
        this.frame.spriteFrame=rescued?this.rescuedFrame:this.waitingFrame;
        this.frame.node.active=!captivity;
        if(captivity&&(!this.enclosureBase||!this.captureNet||!this.rescueStatus))
            throw new Error('ForestRescueActor.prefab is missing enclosure bindings.');
        if(this.enclosureBase)this.enclosureBase.active=!!captivity;
        if(this.captureNet)this.captureNet.active=!!captivity&&!rescued&&captivity.vinesRemaining>0;
        if(this.rescueStatus){
            this.rescueStatus.node.active=!!captivity;
            this.rescueStatus.string=rescued?(english?'Home!':'已回家'):!captivity?.vinesRemaining
                ?(english?'Waiting for a way':'等路通'):(english?'Vines hold':'待解困');
        }
        this.waitingActor.active=!rescued;this.rescuedStar.active=rescued;
        if(rescued){this.idle.stop();return;}
        this.playIdle();
    }
    release():void {if(this.captureNet)this.captureNet.active=false;if(this.rescueStatus)this.rescueStatus.node.active=false;}
    private playIdle():void {
        const clip=this.idle?.defaultClip;if(!clip||!this.idle)return;
        this.idle.play(clip.name);
        const state=this.idle.getState(clip.name);
        // Rebuilt fixtures sample the same authored loop phase instead of snapping to frame zero.
        if(state){state.time=clip.duration>0?(Date.now()/1000)%clip.duration:0;state.sample();}
    }
}
