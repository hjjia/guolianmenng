import { Animation, Button, Label, Node, Prefab, Sprite, SpriteFrame, isValid } from 'cc';
import { EDITOR } from 'cc/env';
import { queueGrowthThumbnail } from './GrowthAssets';
import { GrowthImageSlot } from './GrowthImageSlot';
import { GrowthList } from './GrowthList';
import { GrowthSelectionStyle } from './GrowthSelectionStyle';
import { GrowthButtonState } from './GrowthButtonState';
const actions = new WeakMap<Node, () => void>(), roles = new WeakMap<Node, string>();

/** Data/interaction binding only. Geometry, colors, ornamentation and motion are authored assets. */
export class GrowthBindings {
    constructor(readonly frames: Map<string, SpriteFrame>) {}
    optional(root: Node, name: string): Node | null {
        if (root.name === name || roles.get(root) === name) return root;
        for (const child of root.children) { const node = this.optional(child, name); if (node) return node; }
        return null;
    }
    find(root: Node, name: string): Node { const node = this.optional(root,name); if (!node) throw new Error('Cocos模板缺少节点：'+root.name+'/'+name); return node; }
    alias(node: Node, name: string): void { if (!roles.has(node)) roles.set(node,node.name); node.name=name; }
    active(root: Node, name: string, active: boolean): void { this.find(root,name).active=active; }
    selected(root: Node,name:string,selected:boolean):void {this.find(root,name).getComponent(GrowthSelectionStyle)?.applySelected(selected);}
    enabled(node:Node,enabled:boolean):void {const button=node.getComponent(Button);if(button)button.interactable=enabled;node.getComponent(GrowthButtonState)?.refresh();}
    text(root: Node, name: string, value: string | number): void {
        const node=this.find(root,name),label=node.getComponent(Label)||node.getComponentInChildren(Label);
        if (!label) throw new Error('节点缺少Label：'+name); label.string=String(value);
    }
    progress(root:Node,name:string,value:number):void {
        const fill=this.find(root,name).getChildByName('Fill')?.getComponent(Sprite);
        if(fill)fill.fillRange=Math.max(0,Math.min(1,value));
    }
    image(root: Node, name: string, id: string): void {
        const frame=this.frames.get(id); if (!frame) throw new Error('贴图未准备好：'+id);
        this.setImage(this.find(root, name), frame);
    }
    private readonly thumbnailIds = new WeakMap<Node, string>();
    thumbnail(node: Node, id: string): void {
        this.thumbnailIds.set(node,id);
        const frame = this.frames.get(id);
        if (frame) { this.setImage(node, frame); return; }
        if (EDITOR) return;
        this.setImage(node, null);
        queueGrowthThumbnail({ id, active: () => isValid(node, true) && node.activeInHierarchy && this.thumbnailIds.get(node) === id,
            show: loaded => this.setImage(node, loaded) });
    }
    private setImage(node: Node, frame: SpriteFrame | null): void {
        const slot = node.getComponent(GrowthImageSlot);
        if (slot) { slot.setFrame(frame); return; }
        const sprite = node.getComponent(Sprite) || node.getComponentInChildren(Sprite);
        if (!sprite) throw new Error('节点缺少Sprite：' + node.name);
        sprite.spriteFrame = frame;
    }
    button(root: Node, name: string, caption: string | undefined, action: () => void, enabled=true, alias?:string): Node {
        const node=this.find(root,name),button=node.getComponent(Button);
        if (!button) throw new Error('节点缺少Button：'+name);
        const old=actions.get(node); if(old)node.off(Button.EventType.CLICK,old);
        node.on(Button.EventType.CLICK,action);actions.set(node,action);button.interactable=enabled;
        const label=node.getComponentInChildren(Label);if(label&&caption!==undefined)label.string=caption;
        this.enabled(node,enabled);
        if(alias)this.alias(node,alias);return node;
    }
    list<T>(root:Node,name:string,rows:readonly T[],bind:(node:Node,row:T|undefined,index:number)=>void,templateForRow?:(row:T|undefined,index:number)=>Prefab|null):void {
        const list=this.find(root,name).getComponent(GrowthList);if(!list)throw new Error('节点缺少GrowthList：'+name);list.setRows(rows,bind,templateForRow);
    }
    play(node:Node,finished?:()=>void,clip?:string):void {
        const animation=node.getComponent(Animation)||node.getComponentInChildren(Animation);
        if(!animation)throw new Error('Prefab缺少Animation：'+node.name);
        if(finished)animation.once(Animation.EventType.FINISHED,finished);
        animation.play(clip);
    }
}
