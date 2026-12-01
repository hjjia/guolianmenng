import { backpackItems } from '../../gameplay/application/BackpackCatalog';
import { COLLECTION_AVATARS, REGIONAL_MATERIALS, growthCosmetics } from '../../gameplay/application/GrowthCatalog';
import type { GrowthWorld, GrowthCosmeticId, RegionalMaterialId } from '../../gameplay/application/GrowthCatalog';
import type { AvatarId, MaterialId } from '../../gameplay/application/GardenWorkshop';
import type { LocalPlayProfile } from '../../gameplay/application/LocalPlaySession';
import type { HubState } from './GrowthHubState';
import { campGardenStocks } from '../../gameplay/application/CampGarden';
import { CAMP_CROPS } from '../../gameplay/application/CampGardenCatalog';

export interface OwnedGrowthItem {
    id: string; name: string; art: string; quantity: number; category: 'avatars'|'tools'|'materials'|'frames'|'backgrounds'|'special';
    source: string; description: string; equipped: boolean; permanent: boolean; world?: GrowthWorld;
    material?: MaterialId; regional?: RegionalMaterialId; avatar?: AvatarId; cosmetic?: GrowthCosmeticId;
    campGarden?: boolean;
}
interface InventoryPreferences { avatar: AvatarId; avatarFrame?: string; profileBackground?: string; }
const retiredRawMaterials = new Set<MaterialId>(['fruitDew','forestEmblem','tidalCrystal']);
const craftedWorld: Record<string, GrowthWorld> = { harvestBadge:'world.fruit', forestSeal:'world.pet', tideBadge:'world.ocean' };
const materialArt: Record<string, string> = { harvestBadge:'BD-01', forestSeal:'BD-02', tideBadge:'BD-03' };

/** Read-only view data. Never grants, spends, or invents ownership. */
export function ownedGrowthItems(profile: LocalPlayProfile, preferences: InventoryPreferences): OwnedGrowthItem[] {
    const items: OwnedGrowthItem[] = backpackItems(profile, preferences.avatar).filter(i=>i.quantity>0&&!(i.category==='materials'&&retiredRawMaterials.has(i.material))).map(i=>{
        if(i.category==='avatars')return {id:i.id,name:i.name.zh,art:COLLECTION_AVATARS.find(a=>a.id===i.avatar)?.art||'avatar:'+i.avatar,quantity:1,category:'avatars',avatar:i.avatar,source:'旅途收藏',description:i.description.zh,equipped:i.equipped,permanent:true};
        if(i.category==='tools')return {id:i.id,name:i.name.zh,art:{hint:'BT-01',hammer:'BT-02',shuffle:'BT-03'}[i.tool],quantity:i.quantity,category:'tools',source:'旅途奖励与商店',description:i.description.zh,equipped:false,permanent:false};
        const regional=REGIONAL_MATERIALS.find(m=>m.id===i.material),world=regional?.world||craftedWorld[i.material];
        return {id:i.id,name:i.name.zh,art:regional?.art||materialArt[i.material],quantity:i.quantity,category:'materials',source:regional?regional.world==='world.fruit'?'果园主线':regional.world==='world.pet'?'森林主线':'海洋主线':'合成工坊',description:i.description.zh,equipped:false,permanent:false,world,material:i.material,regional:regional?.id};
    });
    for(const c of growthCosmetics.filter(c=>profile.growth?.cosmetics.includes(c.id)))items.push({id:c.id,name:c.name,art:c.art,quantity:1,category:c.kind==='frame'?'frames':'backgrounds',source:c.coins?'旅途商店':'旅途纪念',description:'永久收藏，可以随时更换使用。',equipped:preferences.avatarFrame===c.id||preferences.profileBackground===c.id,permanent:true,cosmetic:c.id});
    if(profile.features?.tickets)items.push({id:'ticket.wheel',name:'花轮券',art:'CU-04',quantity:profile.features.tickets,category:'special',source:'每日任务与旅途奖励',description:'在营地幸运花轮中使用，每日可使用一张花轮券。',equipped:false,permanent:false});
    const gardenStocks = campGardenStocks(profile);
    for (const crop of CAMP_CROPS) for (const kind of ['seeds','flowers'] as const) {
        const quantity = gardenStocks[crop.id][kind]; if (!quantity) continue;
        const id = 'garden.' + kind + (crop.id === 'moon' ? '' : '.' + crop.id);
        items.push({ id, name: crop.name + (kind === 'seeds' ? '种' : ''), art: kind === 'seeds' ? 'UN-seed-' + crop.id : crop.art, quantity,
            description: kind === 'seeds' ? '在营地选择此花种后播种，浇水开始成长，收获会返还花种。商店也可购买。' : '交付对应花束订单，换取金币、花肥与新品种花种。',
            category:'materials',source:'营地花圃',equipped:false,permanent:false,campGarden:true });
    }
    if (profile.campGarden?.fertilizer) items.push({ id:'garden.fertilizer',name:'花肥',art:'GF-seeds',quantity:profile.campGarden.fertilizer,
        description:'花束订单或商店获得。每株可施肥一次，缩短三分之一成长时间，最多2小时。',category:'materials',source:'营地花圃',equipped:false,permanent:false,campGarden:true });
    return items;
}
export function filterGrowthItems(items: readonly OwnedGrowthItem[], state: Pick<HubState,'bagTab'|'bagWorld'|'bagCosmetic'|'bagSort'>): OwnedGrowthItem[] {
    let rows=items.filter(i=>state.bagTab==='all'||state.bagTab==='cosmetics'&&['avatars','frames','backgrounds'].includes(i.category)||i.category===state.bagTab);
    if(state.bagTab==='materials')rows=rows.filter(i=>(state.bagWorld==='all'||!state.bagWorld||i.world===state.bagWorld));
    if(state.bagTab==='cosmetics'&&state.bagCosmetic&&state.bagCosmetic!=='all')rows=rows.filter(i=>i.category===state.bagCosmetic);
    if(state.bagSort==='quantity')rows.sort((a,b)=>b.quantity-a.quantity);
    return rows;
}
export const compactItemQuantity=(quantity:number):string=>quantity>=10000?Math.floor(quantity/1000)/10+'万':String(quantity);
export const signDayClaimed=(day:number,index:number,signed:boolean):boolean=>day<index||day===index&&signed;
