import type { LocalPlayProfile, PlayLevelSource } from './LocalPlaySession';
import { LOCAL_CAMPAIGN } from '../levels/LocalLevelCatalog';
import { GARDEN_WORLDS, earnedWorldAccess } from '../levels/WorldCatalog';
import { fruitClears } from '../levels/fruit/FruitCampaign';

export const WORLD_EXPERIENCE_UNLOCK_CLEARS = 3;
export type ExperienceWorld = 'world.pet' | 'world.ocean';
export interface WorldExperienceReminderState {
    worldExperienceInviteSeen?:boolean;
    worldExperienceInviteDay?:string;
    worldExperienceVisits?:ExperienceWorld[];
}

export function worldExperienceStatus(profile:LocalPlayProfile,worldId:string) {
    const world=GARDEN_WORLDS.find(item=>item.id===worldId);
    const supported=worldId==='world.pet'||worldId==='world.ocean';
    return {available:!!world&&supported&&!earnedWorldAccess(world,profile)&&fruitClears(profile)>=WORLD_EXPERIENCE_UNLOCK_CLEARS,
        unlockClears:WORLD_EXPERIENCE_UNLOCK_CLEARS};
}
export function availableWorldExperiences(profile:LocalPlayProfile):ExperienceWorld[] {
    return (['world.pet','world.ocean'] as ExperienceWorld[]).filter(world=>worldExperienceStatus(profile,world).available);
}
/** Invitations omit visited worlds; their manual map entrances remain available. */
export function pendingWorldExperiences(profile:LocalPlayProfile,state:WorldExperienceReminderState):ExperienceWorld[] {
    return availableWorldExperiences(profile).filter(world=>!state.worldExperienceVisits?.includes(world));
}
export function worldExperienceDay(now:number):string {
    return new Date(now+8*3600000).toISOString().slice(0,10);
}
export function worldExperienceInvitationDue(profile:LocalPlayProfile,state:WorldExperienceReminderState,
    entry:'first'|'map',now=Date.now()):boolean {
    if(!pendingWorldExperiences(profile,state).length)return false;
    if(state.worldExperienceInviteDay&&state.worldExperienceInviteDay>=worldExperienceDay(now))return false;
    return entry==='map'||!state.worldExperienceInviteSeen;
}
export function recordWorldExperienceInvitation(state:WorldExperienceReminderState,now=Date.now()):void {
    state.worldExperienceInviteSeen=true;
    state.worldExperienceInviteDay=worldExperienceDay(now);
}
export function recordWorldExperienceVisit(state:WorldExperienceReminderState,world:ExperienceWorld):void {
    state.worldExperienceVisits=Array.from(new Set([...(state.worldExperienceVisits||[]),world]));
}

/** Only the experience archive is writable; permanent access and main rewards are untouched. */
export function worldExperienceCampaign(worldId:ExperienceWorld):PlayLevelSource {
    if(worldId!=='world.pet'&&worldId!=='world.ocean')throw Error('体验园区无效。');
    const theme=worldId.slice(6),id=theme+'.intro.001';
    const resolve:PlayLevelSource['resolve']=(levelId,profile)=>{
        if(levelId!==id)return;
        const level=LOCAL_CAMPAIGN.resolve(id,profile);
        return level?{...level,experience:true,prerequisiteLevelId:undefined,
            board:{...level.board,steps:Math.max(12,level.board.steps+3)},
            rewards:{firstClearCoins:0,replayCoins:0,firstClearExperience:0}}:undefined;
    };
    return {opening:[resolve(id)!],resolve,hasLevel:levelId=>levelId===id,
        prepare:LOCAL_CAMPAIGN.prepare,saveKey:'guolianmeng.world-experience.v1.'+theme,
        playtest:true,stamina:false,gardenAccess:()=>true};
}
