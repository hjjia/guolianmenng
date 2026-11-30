import { instantiate, Material, Node, Sprite, SpriteFrame, UITransform, Vec3 } from 'cc';

interface BackgroundTile { node:Node; index:number; transition?: Sprite; }

/** Recycle full images from viewport coordinates. No level numbers or level templates are consulted. */
export class GardenBackgroundLoop {
    readonly tiles:BackgroundTile[]=[];
    readonly entry:Node|null;
    readonly tileHeight:number;
    readonly origin:number;
    readonly width:number;
    private readonly tileStarts:number[]=[0];
    private readonly minimumHeight:number;
    private readonly offset:Vec3;
    private contentHeight=NaN;

    constructor(private readonly scenery:Node,private readonly source:Node,entrySource:Node|null,
        private readonly sequence:readonly SpriteFrame[] = [], private readonly blend:Material|null = null,
        heights:readonly number[] = [], private readonly fadeTiles:readonly number[] = []){
        const transform=source.getComponent(UITransform)!;
        this.width=transform.width;
        this.tileHeight=transform.height;
        this.offset=source.position.clone();this.offset.y+=transform.height*(1-transform.anchorY);
        this.origin=entrySource?.getComponent(UITransform)!.height||0;
        this.entry=entrySource?this.clone(entrySource,'StartBackground',this.origin):null;
        let minimum=this.tileHeight;
        for(let index=0;index<sequence.length-1;index++){
            const custom=heights[index];
            const height=Number.isFinite(custom)&&custom>0?custom:this.tileHeight;
            this.tileStarts.push(this.tileStarts[index]+height);
            minimum=Math.min(minimum,height);
        }
        this.minimumHeight=minimum;
    }

    get nodes():Node[]{return [...(this.entry?[this.entry]:[]),...this.tiles.map(tile=>tile.node)];}

    update():void {
        const root=this.scenery.parent,box=root?.getComponent(UITransform),viewport=root?.parent?.getComponent(UITransform);
        if(!root||!box||!viewport)return;
        const worldBottom=viewport.convertToWorldSpaceAR(new Vec3(0,-viewport.height*viewport.anchorY));
        const bottom=box.height+this.scenery.getComponent(UITransform)!.convertToNodeSpaceAR(worldBottom).y;
        // Two images cover a normal viewport. Very tall windows need one additional image.
        const count=Math.max(2,Math.ceil(viewport.height/this.minimumHeight)+1);
        while(this.tiles.length<count){
            const node=this.clone(this.source,'BackgroundA'+this.tiles.length,this.tileHeight);
            const transition=this.blend && this.fadeTiles.length
                ? this.clone(this.source,'Transition',this.tileHeight,node).getComponent(Sprite)! : undefined;
            if(transition)transition.customMaterial=this.blend;
            this.tiles.push({node,index:-1,transition});
        }
        while(this.tiles.length>count){const tile=this.tiles.pop()!;tile.node.removeFromParent();tile.node.destroy();}
        const first=this.tileIndex(bottom-this.offset.y);
        const resized=this.contentHeight!==box.height;this.contentHeight=box.height;
        for(let index=first;index<first+count;index++){
            const tile=this.tiles[index%count];
            if(resized||tile.index!==index){
                const start=this.tileStart(index), height=this.tileStart(index+1)-start;
                tile.node.setPosition(this.offset.x,-box.height+start+height*tile.node.getComponent(UITransform)!.anchorY+this.offset.y);
                if(tile.index!==index&&this.sequence.length){
                    tile.node.getComponent(UITransform)!.setContentSize(this.width,height);
                    tile.transition?.getComponent(UITransform)!.setContentSize(this.width,height);
                    this.bindImage(tile,index);
                }
            }
            tile.index=index;
        }
        if(this.entry){
            this.entry.active=bottom<this.origin;
            if(resized)this.entry.setPosition(this.entry.position.x,-box.height+this.origin*this.entry.getComponent(UITransform)!.anchorY);
        }
    }

    private tileIndex(y:number):number {
        const depth=y-this.origin, repeat=this.tileStarts.length-1;
        for(let index=0;index<repeat;index++){
            if(depth<this.tileStarts[index+1])return index;
        }
        return repeat+Math.max(0,Math.floor((depth-this.tileStarts[repeat])/this.tileHeight));
    }

    private tileStart(index:number):number {
        const repeat=this.tileStarts.length-1;
        return this.origin+this.tileStarts[Math.min(index,repeat)]+Math.max(0,index-repeat)*this.tileHeight;
    }

    roadDepth(y:number):number {
        y-=this.offset.y;
        const index=this.tileIndex(y), start=this.tileStart(index);
        const height=this.tileStart(index+1)-start;
        const offset=((y-start)%height+height)%height;
        return this.tileHeight*(1-offset/height);
    }
    get roadCenterX():number{return this.offset.x+(.5-this.source.getComponent(UITransform)!.anchorX)*this.width;}

    private bindImage(tile:BackgroundTile,index:number):void {
        const frame=this.sequence[Math.min(index,this.sequence.length-1)];
        const previous=this.fadeTiles.includes(index)?this.sequence[index-1]:undefined;
        frame.packable=false;
        tile.node.getComponent(Sprite)!.spriteFrame=tile.transition&&previous?previous:frame;
        if(tile.transition){
            tile.transition.node.active=!!previous;
            if(previous)tile.transition.spriteFrame=frame;
        }
    }

    private clone(source:Node,name:string,height:number,parent=this.scenery):Node {
        const node=instantiate(source);node.name=name;node.parent=parent;node.active=true;
        node.setPosition(0,0,0);
        const transform=node.getComponent(UITransform)!;transform.setContentSize(this.width,height);
        const sprite=node.getComponent(Sprite)!;
        if(sprite.spriteFrame)sprite.spriteFrame.packable=false;
        return node;
    }
}
