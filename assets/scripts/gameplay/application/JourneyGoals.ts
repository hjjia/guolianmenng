import type { LocalPlayProfile } from './LocalPlaySession';
import { COLLECTION_AVATARS, JOURNEY_STAMPS, JOURNEY_STAMP_STEPS, REGIONAL_CRAFT_COINS, REGIONAL_RECIPE_UNITS, craftedForWorld } from './GrowthCatalog';
import type { GrowthWorld } from './GrowthCatalog';
import { GARDEN_MATERIAL_UNLOCK_CLEARS } from './GardenMaterialAccess';
import { MATERIALS, avatarOwned, materialBalance } from './GardenWorkshop';
import { regionalDrop } from './RegionalDrops';
import { worldRouteClears, worldRouteFrontier } from '../levels/WorldRoutes';
import { WORLD_EXPERIENCE_UNLOCK_CLEARS, pendingWorldExperiences } from './WorldExperience';
import type { WorldExperienceReminderState } from './WorldExperience';
import { gardenWorld } from '../levels/WorldCatalog';

export interface JourneyGoal {kind:'experience'|'milestone'|'collection'|'complete';title:string;detail:string;}
export interface JourneyGoalOptions {experienceState?:WorldExperienceReminderState;prioritizeExperience?:boolean;}

/** A read-only goal shared by the map and result. No grants, selections, or UI geometry. */
export function journeyGoal(profile:LocalPlayProfile,world:GrowthWorld,en=false,options:JourneyGoalOptions={}):JourneyGoal {
    const clears=worldRouteClears(world,profile),next=JOURNEY_STAMP_STEPS.find(step=>!profile.growth?.milestones.includes(world+':'+step));
    const visits=pendingWorldExperiences(profile,options.experienceState||{});
    if(visits.length&&(options.prioritizeExperience||world==='world.fruit'&&clears>=WORLD_EXPERIENCE_UNLOCK_CLEARS&&clears<5)){
        const name=visits.length===2?(en?'Forest and ocean':'森林与海洋'):gardenWorld(visits[0]).name[en?'en':'zh'];
        return {kind:'experience',title:en?`${name} · Free visit available`:`${name} · 可免费体验`,
            detail:en?'Tap a locked world entrance to try one level for free':'点击未开放的园区入口，免费体验一关'};
    }
    if(next!==undefined&&(clears<GARDEN_MATERIAL_UNLOCK_CLEARS||clears>=next||next-clears<=3)){
        const index=JOURNEY_STAMP_STEPS.indexOf(next),name=JOURNEY_STAMPS[world][index].name;
        return {kind:'milestone',title:en?`Journey stamp ${Math.min(clears,next)}/${next}`:`旅途纪念 · ${name} ${Math.min(clears,next)}/${next}`,
            detail:clears>=next?(en?'Ready to collect in Camp':'已达成，前往营地收录永久纪念')
                :en?`${next-clears} first clears to your next stamp`:`再首通${next-clears}关收录纪念${clears<GARDEN_MATERIAL_UNLOCK_CLEARS?' · 20关开放工坊':''}`};
    }
    const selected=COLLECTION_AVATARS.find(a=>a.id===profile.growth?.target&&a.world===world&&!avatarOwned(profile,a.id));
    const avatar=selected||COLLECTION_AVATARS.find(a=>a.world===world&&!avatarOwned(profile,a.id));
    if(avatar){
        const crafted=craftedForWorld(world),held=materialBalance(profile,crafted),m=regionalDrop(world,worldRouteFrontier(world,profile));
        const raw=materialBalance(profile,m.id),unit=REGIONAL_RECIPE_UNITS[1];
        return {kind:'collection',title:en?`${avatar.name} · badges ${held}/${avatar.cost}`:`收藏目标 · ${avatar.name} ${held}/${avatar.cost}`,
            detail:held>=avatar.cost?(en?'Ready to redeem in Collection':'已备齐，前往收藏兑换永久头像')
                :en?`Single-material craft: ${raw}/${unit} ${m.name}, ${REGIONAL_CRAFT_COINS} coins`
                    :`单料合成：${m.name}${raw}/${unit} · ${REGIONAL_CRAFT_COINS}金币换1枚${MATERIALS.find(item=>item.id===crafted)!.name.zh}`};
    }
    return {kind:'complete',title:en?'Journey collection complete':'本园旅途收藏已集齐',detail:en?'Continue exploring new stages':'继续探索新关，留下新的旅途记录'};
}
