import { ThemeId } from '../../themes/ThemeCatalog';
import type { WorldUnlockState } from '../application/WorldUnlocks';

/** 正式解锁允许金币购买或探险等级；测试覆盖不写入永久解锁记录。 */
export const GARDEN_PLAYTEST_SAVE_KEY = 'guolianmeng.playtest.v1';
export const BROOK_PREVIEW_SAVE_KEY = 'guolianmeng.brook-preview.v1';
export const ATLAS_PREVIEW_SAVE_KEY = 'guolianmeng.atlas-preview.v1';
export const GARDEN_PLAYTEST = { unlockAll: false, samples: false, challenge: false, brook: false, atlas: false, rescue: false };

export type GardenTier = 'intro' | 'advanced' | 'master';
export interface LocalizedName { zh: string; en: string; }
export interface RoutePoint { x: number; y: number; }
export interface GardenDistrict {
    id: string; worldId: string; tier: GardenTier; name: LocalizedName; journey: LocalizedName;
    levelIds: string[]; unlockLevel: number;
    /** Paths are relative to the owning theme bundle. New districts can supply their own artwork and route. */
    mapPath: string; route: RoutePoint[]; seedOffset: number;
    stageTitles?: LocalizedName[];
}
export interface GardenWorld {
    id: string; themeId: ThemeId; name: LocalizedName; description: LocalizedName;
    color: string; districts: GardenDistrict[]; unlockLevel: number; unlockCoins: number;
    atlasPosition: RoutePoint; travelPath: string;
}
export const TIERS: GardenTier[] = ['intro', 'advanced', 'master'];
export const DEFAULT_ROUTE: RoutePoint[] = [
    {x:.35,y:.84},{x:.59,y:.74},{x:.39,y:.64},{x:.62,y:.54},{x:.45,y:.44},{x:.61,y:.34},
];
// Coordinates belong to each small garden's own scene, not a shared zigzag over unrelated art.
const GARDEN_ROUTES: Record<ThemeId, number[][][]> = {
    fruit: [
        [[.26,.87],[.45,.72],[.64,.58],[.74,.43],[.57,.28],[.70,.13]],
        [[.70,.88],[.48,.73],[.27,.58],[.45,.43],[.70,.28],[.53,.13]],
        [[.30,.88],[.54,.74],[.72,.59],[.53,.43],[.29,.29],[.47,.13]],
    ],
    pet: [
        [[.24,.88],[.37,.73],[.52,.53],[.64,.38],[.56,.23],[.75,.12]],
        [[.68,.88],[.42,.73],[.24,.58],[.50,.43],[.73,.28],[.47,.13]],
        [[.24,.86],[.53,.73],[.76,.58],[.51,.43],[.27,.28],[.57,.13]],
    ],
    ocean: [
        [[.27,.90],[.26,.75],[.46,.60],[.31,.36],[.68,.44],[.78,.21]],
        [[.72,.88],[.48,.73],[.24,.58],[.48,.43],[.74,.28],[.51,.13]],
        [[.28,.88],[.57,.73],[.77,.58],[.52,.43],[.24,.28],[.47,.13]],
    ],
};
const names = [
    {theme:'fruit' as const, unlockLevel:1, unlockCoins:0, name:['晴风果乡','Sunbreeze Orchard'], description:['循着果香，走进晴风与丰收之间','Follow the breeze through sunlit orchards'], color:'#8DBB53',
        position:{x:.31,y:.57}, travel:'', districts:[['晨露果园','Dewdrop Orchard'],['花溪庄园','Blossom Brook Estate'],['金叶秘园','Goldenleaf Sanctuary']]},
    {theme:'pet' as const,unlockLevel:10,unlockCoins:8888,name:['绒绒森境','Fluffwood Haven'],description:['沿着林间足迹，探访温暖的树屋聚落','Follow woodland trails into a cozy treehouse village'],color:'#609986',
        position:{x:.74,y:.37},travel:'travel/forest_gate',districts:[['松果营地','Pinecone Camp'],['树屋聚落','Treehouse Village'],['月光秘林','Moonlight Woods']]},
    {theme:'ocean' as const,unlockLevel:18,unlockCoins:18888,name:['珊瑚幻海','Coral Dreamsea'],description:['穿过珍珠之门，追寻海底的星潮','Beyond the pearl gate, follow the star tides'],color:'#4AA9C2',
        position:{x:.27,y:.25},travel:'travel/ocean_gate',districts:[['珍珠花园','Pearl Gardens'],['珊瑚回廊','Coral Cloister'],['星潮海渊','Star-Tide Depths']]},
];
const ids=(theme:ThemeId,tier:string,count=6):string[]=>Array.from({length:count},(_,index)=>`${theme}.${tier}.${String(index+1).padStart(3,'0')}`);

/** Worlds contain any number of districts. Tier expresses difficulty, not a hard limit of three districts. */
export const GARDEN_WORLDS:GardenWorld[]=names.map(item=>{
    const worldId='world.'+item.theme;
    const districts:GardenDistrict[]=item.districts.map((pair,at)=>({
        id:`chapter.${item.theme}.${TIERS[at]}`,worldId,tier:TIERS[at],name:{zh:pair[0],en:pair[1]},journey:{zh:pair[0],en:pair[1]},
        levelIds:ids(item.theme,TIERS[at]),unlockLevel:item.unlockLevel,
        mapPath:`maps/district_${at}`,route:GARDEN_ROUTES[item.theme][at].map(([x,y])=>({x,y})),seedOffset:at*1009,
    }));
    return {id:worldId,themeId:item.theme,name:{zh:item.name[0],en:item.name[1]},description:{zh:item.description[0],en:item.description[1]},
        color:item.color,districts,unlockLevel:item.unlockLevel,unlockCoins:item.unlockCoins,atlasPosition:item.position,travelPath:item.travel};
});
export const gardenWorld=(id:string):GardenWorld=>GARDEN_WORLDS.find(world=>world.id===id)!;
export const gardenDistrict=(id:string):GardenDistrict=>GARDEN_WORLDS.flatMap(world=>world.districts).find(district=>district.id===id)!;
export interface GardenProgress {
    levels: Record<string,{clears:number}>;
    character?: { experience:number };
    worldUnlocks?: WorldUnlockState;
}
/** Earned access excludes development overrides so previews never grant permanent discoveries. */
export const earnedGardenAccess=(garden:GardenDistrict,progress:GardenProgress):boolean=>
    !!progress.worldUnlocks?.opened.includes(garden.worldId)
    || journeyExperience(progress.character?.experience||0).level>=gardenWorld(garden.worldId).unlockLevel;
export const earnedWorldAccess=(world:GardenWorld,progress:GardenProgress):boolean=>world.districts.some(d=>earnedGardenAccess(d,progress));
export const gardenIsOpen=(garden:GardenDistrict,progress:GardenProgress):boolean=>
    GARDEN_PLAYTEST.unlockAll || GARDEN_PLAYTEST.samples || earnedGardenAccess(garden,progress);
export const worldIsOpen=(world:GardenWorld,progress:GardenProgress):boolean=>
    GARDEN_PLAYTEST.unlockAll || GARDEN_PLAYTEST.samples || earnedWorldAccess(world,progress);
export function gardenLevelId(gardenId:string,stage:number):string {
    if(!gardenDistrict(gardenId)||!Number.isSafeInteger(stage)||stage<1)throw new Error('无效的小园关号。');
    return `${gardenId.slice(8)}.${String(stage).padStart(3,'0')}`;
}
export function parseGardenLevelId(id:string):{gardenId:string;stage:number}|undefined {
    const match=/^(fruit|pet|ocean)\.(intro|advanced|master)\.(\d{3,})$/.exec(id);
    if(!match)return;
    const gardenId=`chapter.${match[1]}.${match[2]}`,stage=Number(match[3]);
    return Number.isSafeInteger(stage)&&stage>0&&gardenLevelId(gardenId,stage)===id?{gardenId,stage}:undefined;
}
export function gardenFrontier(id:string,records:Record<string,{clears:number}>):number {
    let stage=1;while(records[gardenLevelId(id,stage)]?.clears>0)stage++;return stage;
}
export const districtClears=(district:GardenDistrict,records:Record<string,{clears:number}>):number=>district.levelIds.filter(id=>records[id]?.clears>0).length;

export interface GardenJourneyEntry { district: GardenDistrict; index: number; open: boolean; distance: number; }
/** All earned gardens remain visitable; only the nearest two unearned gardens are exposed. */
export function gardenJourney(world:GardenWorld,progress:GardenProgress):GardenJourneyEntry[]{
    let hidden=0;
    return world.districts.flatMap((district,index)=>{
        const open=gardenIsOpen(district,progress);
        if(!open&&++hidden>2)return [];
        return [{district,index,open,distance:open?0:hidden}];
    });
}
/** Select a real playable garden. Returning players can still explicitly revisit earlier gardens. */
export function currentGarden(world:GardenWorld,progress:GardenProgress,activeId?:string):GardenDistrict{
    const active=world.districts.find(d=>d.id===activeId&&gardenIsOpen(d,progress));
    if(active)return active;
    return world.districts.find(d=>gardenIsOpen(d,progress)&&districtClears(d,progress.levels)<d.levelIds.length)
        ||world.districts.filter(d=>gardenIsOpen(d,progress)).slice(-1)[0]||world.districts[0];
}
/** Resample a configured route when a later district has a different number of stages. */
export function districtRoute(district:GardenDistrict,index:number):RoutePoint{
    const points=district.route.length?district.route:DEFAULT_ROUTE;
    const at=district.levelIds.length<=1?0:index*(points.length-1)/(district.levelIds.length-1),lower=Math.floor(at),upper=Math.min(points.length-1,lower+1),mix=at-lower;
    return {x:points[lower].x*(1-mix)+points[upper].x*mix,y:points[lower].y*(1-mix)+points[upper].y*mix};
}
export function journeyExperience(total:number):{level:number;earned:number;needed:number;progress:number;nextTotal:number}{
    let level=Math.max(1,Math.floor((1+Math.sqrt(1+total*4/30))/2)),floor=30*level*(level-1);
    if(total<floor){level--;floor=30*level*(level-1);}
    const needed=level*60,earned=total-floor;return {level,earned,needed,progress:earned/needed,nextTotal:floor+needed};
}
