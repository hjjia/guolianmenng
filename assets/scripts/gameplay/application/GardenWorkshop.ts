import type { LocalPlayProfile } from './LocalPlaySession';
import { COLLECTION_AVATARS, REGIONAL_MATERIALS } from './GrowthCatalog';
import type { CollectionAvatarId, RegionalMaterialId } from './GrowthCatalog';

export type MaterialId = 'fruitDew' | 'harvestBadge' | 'forestEmblem' | 'forestSeal' | 'tidalCrystal' | 'tideBadge' | RegionalMaterialId;
export type AvatarId = 'boy' | 'girl' | 'orchard-guardian-boy' | 'orchard-guardian-girl' | 'forest-ranger-boy' | 'forest-ranger-girl' | 'ocean-warden-boy' | 'ocean-warden-girl' | CollectionAvatarId;
export type ExclusiveAvatarId = Exclude<AvatarId, 'boy' | 'girl'>;
export interface WorkshopState { version: 1; sequence: number; ownedAvatars: ExclusiveAvatarId[]; }
export interface MaterialInfo { id: MaterialId; name: { zh: string; en: string }; description: { zh: string; en: string }; }
export const MATERIALS: readonly MaterialInfo[] = [
    { id:'tidalCrystal',name:{zh:'潮晶',en:'Tidal Crystal'},description:{zh:'历史存档保留的海洋原料。',en:'Historical ocean material retained in the archive.'}},
    { id:'tideBadge',name:{zh:'海潮徽章',en:'Tide Badge'},description:{zh:'海洋工坊成品，用于兑换旅途收藏。',en:'An ocean workshop badge for journey collectibles.'}},
    { id: 'forestEmblem', name: { zh: '森灵徽记', en: 'Forest Emblem' }, description: { zh: '历史存档保留的森林原料。', en: 'Historical forest material retained in the archive.' } },
    { id: 'forestSeal', name: { zh: '森灵契印', en: 'Forest Seal' }, description: { zh: '森林工坊成品，用于兑换旅途收藏。', en: 'A forest workshop seal for journey collectibles.' } },
    { id: 'fruitDew', name: { zh: '果露', en: 'Fruit Dew' }, description: { zh: '历史存档保留的果园原料。', en: 'Historical orchard material retained in the archive.' } },
    { id: 'harvestBadge', name: { zh: '丰收徽章', en: 'Harvest Badge' }, description: { zh: '果园工坊成品，用于兑换旅途收藏。', en: 'An orchard workshop badge for journey collectibles.' } },
    ...REGIONAL_MATERIALS.map(m=>({id:m.id,name:{zh:m.name,en:m.name},description:{zh:`${m.world==='world.fruit'?'果园':m.world==='world.pet'?'森林':'海洋'}原料。前60关分阶段掉落，第61关起三种原料轮换；可与金币一起合成大园成品。`,en:'World material. Introduced in 20-level stages, then cycled from level 61.'}})),
];
/** Historical portrait IDs remain valid for save loading, inventory and equipment. */
export const EXCLUSIVE_AVATARS: readonly { id: ExclusiveAvatarId; name: { zh: string; en: string }; description: { zh: string; en: string } }[] = [
    {id:'ocean-warden-boy',name:{zh:'海潮守望者·男',en:'Ocean Warden · Boy'},description:{zh:'海洋限定永久头像，海玻璃披风、珊瑚冠与贝壳徽饰。',en:'A permanent ocean portrait with a sea-glass cape and shell circlet.'}},
    {id:'ocean-warden-girl',name:{zh:'海潮守望者·女',en:'Ocean Warden · Girl'},description:{zh:'海洋限定永久头像，海玻璃披风、珊瑚冠与贝壳徽饰。',en:'A permanent ocean portrait with a sea-glass cape and shell circlet.'}},
    { id: 'forest-ranger-boy', name: { zh: '森林巡护员·男', en: 'Forest Ranger · Boy' }, description: { zh: '森林限定永久头像，橡叶冠、松果饰与绿金巡护披风。', en: 'A permanent forest portrait with an oak-leaf circlet and woodland cloak.' } },
    { id: 'forest-ranger-girl', name: { zh: '森林巡护员·女', en: 'Forest Ranger · Girl' }, description: { zh: '森林限定永久头像，橡叶冠、松果饰与绿金巡护披风。', en: 'A permanent forest portrait with an oak-leaf circlet and woodland cloak.' } },
    { id: 'orchard-guardian-boy', name: { zh: '果园守护者·男', en: 'Orchard Guardian · Boy' }, description: { zh: '果园限定的永久头像，果香花冠与丰收披风。', en: 'A permanent orchard-exclusive portrait with a blossom crown and harvest cloak.' } },
    { id: 'orchard-guardian-girl', name: { zh: '果园守护者·女', en: 'Orchard Guardian · Girl' }, description: { zh: '果园限定的永久头像，果香花冠与丰收披风。', en: 'A permanent orchard-exclusive portrait with a blossom crown and harvest cloak.' } },
    ...COLLECTION_AVATARS.map(a=>({id:a.id,name:{zh:a.name,en:a.name},description:{zh:a.style+' · 永久拥有',en:a.style+' · Permanent'}})),
];
export const isAvatarId = (id: unknown): id is AvatarId => id === 'boy' || id === 'girl' || EXCLUSIVE_AVATARS.some(a => a.id === id);
export function avatarOwned(profile: Pick<LocalPlayProfile, 'workshop'>, id: AvatarId): boolean {
    return id === 'boy' || id === 'girl' || !!profile.workshop?.ownedAvatars.includes(id);
}
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
export const materialBalance = (p: LocalPlayProfile, id: MaterialId): number => p.materials?.[id] || 0;
export const materialWorld=(id:MaterialId):'world.fruit'|'world.pet'|'world.ocean'=>REGIONAL_MATERIALS.find(m=>m.id===id)?.world||(id==='tidalCrystal'||id==='tideBadge'?'world.ocean':id.startsWith('forest')?'world.pet':'world.fruit');
export function validWorkshop(profile: LocalPlayProfile): boolean {
    if (MATERIALS.some(m => profile.materials?.[m.id] !== undefined && !count(profile.materials[m.id]))) return false;
    const s = profile.workshop; if (s === undefined) return true;
    return !!s && s.version === 1 && count(s.sequence) && s.sequence > 0 && Array.isArray(s.ownedAvatars)
        && new Set(s.ownedAvatars).size === s.ownedAvatars.length && s.ownedAvatars.every(id => EXCLUSIVE_AVATARS.some(a => a.id === id));
}
