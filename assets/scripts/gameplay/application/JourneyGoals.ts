import type { LocalPlayProfile } from './LocalPlaySession';
import { gardenAlbum, discoveryHint } from './GardenDiscoveries';
import type { GrowthWorld } from './GrowthCatalog';
import type { WorldExperienceReminderState } from './WorldExperience';

export interface JourneyGoal {kind:'experience'|'milestone'|'collection'|'complete';title:string;detail:string;}
export interface JourneyGoalOptions {experienceState?:WorldExperienceReminderState;prioritizeExperience?:boolean; stage?:number;}

/** A read-only goal shared by the map and result. No grants, selections, or UI geometry. */
export function journeyGoal(profile:LocalPlayProfile,world:GrowthWorld,en=false,options:JourneyGoalOptions={}):JourneyGoal {
    const next=gardenAlbum(profile,world).find(row=>!row.owned);
    if(next)return {kind:'collection',title:en?'Mystery discovery · '+next.held+'/'+next.total:'神秘收藏 · '+next.held+'/'+next.total,
        detail:discoveryHint(profile, world, next.starter, en, options.stage)};
    return {kind:'complete',title:en?'Garden album complete':'本园图鉴已集齐',detail:en?'Keep exploring new levels':'继续探索后续关卡'};
}
