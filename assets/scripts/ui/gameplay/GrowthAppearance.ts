import { instantiate, Node, Sprite, isValid } from 'cc';
import { growthPrefab, growthSprite } from './GrowthAssets';
import { GrowthImageSlot } from './GrowthImageSlot';
import { growthCosmetics } from '../../gameplay/application/GrowthCatalog';
import type { GrowthCosmeticId } from '../../gameplay/application/GrowthCatalog';
const versions=new WeakMap<Node,number>(),wanted=new WeakMap<Node,string>();
const backgroundVersions=new WeakMap<Sprite,number>(),original=new WeakMap<Sprite,import('cc').SpriteFrame>();

function bindFramePhoto(node: Node, portrait: Sprite): void {
    const photo = node.getChildByPath('Opening/Photo')!.getComponent(Sprite)!;
    photo.spriteFrame = portrait.spriteFrame;
    node.active = true;
    portrait.enabled = false;
}

/** Select the earned decoration. All framing bounds and alignment come from AvatarFrame.prefab. */
export function applyAvatarFrame(portrait:Sprite,id?:GrowthCosmeticId):void {
    const parent=portrait.node,old=parent.getChildByName('CollectionAvatarFrame');
    if(!id){versions.set(parent,(versions.get(parent)||0)+1);wanted.delete(parent);if(old)old.active=false;portrait.enabled=true;return;}
    if(!growthCosmetics.some(c=>c.id===id&&c.kind==='frame'))return;
    if(old?.active&&wanted.get(parent)===id){bindFramePhoto(old,portrait);return;}
    wanted.set(parent,id);const token=(versions.get(parent)||0)+1;versions.set(parent,token);
    void growthPrefab('AvatarFrame').then(prefab=>{
        if(!isValid(parent,true)||versions.get(parent)!==token)return;
        const node=parent.getChildByName('CollectionAvatarFrame')||instantiate(prefab);
        node.name='CollectionAvatarFrame';node.parent=parent;bindFramePhoto(node,portrait);
    }).catch(e=>console.warn('[CollectionFrame]',e));
}

/** Bind the selected picture to the authored profile image slot. */
export function applyProfileBackground(sprite:Sprite|null,id?:GrowthCosmeticId):void {
    if(!sprite)return;if(!original.has(sprite)&&sprite.spriteFrame)original.set(sprite,sprite.spriteFrame);
    const token=(backgroundVersions.get(sprite)||0)+1;backgroundVersions.set(sprite,token);
    const slot=sprite.node.parent?.getComponent(GrowthImageSlot),assign=(frame:import('cc').SpriteFrame)=>{if(slot)slot.setFrame(frame);else sprite.spriteFrame=frame;};
    if(!id){const saved=original.get(sprite);if(saved)assign(saved);return;}
    const cosmetic=growthCosmetics.find(c=>c.id===id&&c.kind==='background');if(!cosmetic)return;
    void growthSprite(cosmetic.art).then(frame=>{if(isValid(sprite,true)&&backgroundVersions.get(sprite)===token)assign(frame);}).catch(e=>console.warn('[CollectionBackground]',e));
}
