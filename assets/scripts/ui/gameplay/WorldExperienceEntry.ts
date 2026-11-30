import { gameTransaction } from '../../gameplay/application/GameTransactions';
import { gameStorage } from './GameAccountRuntime';
import { sys } from 'cc';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { recordWorldExperienceVisit, worldExperienceCampaign } from '../../gameplay/application/WorldExperience';
import type { ExperienceWorld } from '../../gameplay/application/WorldExperience';
import type { AdventurePreferences } from './controllers/AdventurePreferences';
import { loadPreferences, savePreferences } from './controllers/AdventurePreferences';
import { loadAdventureScene, preloadAdventureScene, prepareBattle } from './SceneNavigation';

interface ExperienceEntry {app:LocalPlaySession;preferences:AdventurePreferences;worldId:ExperienceWorld;started:boolean;}
let active:ExperienceEntry|null=null;
export function activeWorldExperience():ExperienceEntry|null{return active;}
export function closeWorldExperience(app:LocalPlaySession):void {if(active?.app===app)active=null;}
/** Called only after the destination battle and its resources are ready for play. */
export function confirmWorldExperienceStarted(app:LocalPlaySession):void {
    if(!active||active.app!==app||active.started)return;
    active.started=true;
    const preferences=loadPreferences(sys.localStorage);
    recordWorldExperienceVisit(preferences,active.worldId);
    active.preferences.worldExperienceVisits=[...preferences.worldExperienceVisits!];
    savePreferences(sys.localStorage,preferences);
}

export async function enterWorldExperience(worldId:ExperienceWorld,preferences:AdventurePreferences,isCurrent:()=>boolean):Promise<void>{
    const campaign=worldExperienceCampaign(worldId),app=new LocalPlaySession(gameStorage(),campaign);
    const level=app.previewLevel(campaign.opening[0].id)!;
    await Promise.all([preloadAdventureScene('Battle'),prepareBattle(level.id,level,['Intro'])]);
    if(!isCurrent())return;
    await gameTransaction(app, () => app.start(level.id));
    const entry:ExperienceEntry={app,worldId,started:false,preferences:{...preferences,seenBattleLessons:[...preferences.seenBattleLessons],introRunId:'',resultRunId:'',location:'game'}};
    try{await loadAdventureScene('Battle',()=>{
        if(!isCurrent())throw new Error('World visit was cancelled');
        active=entry;
    });}
    catch(error){if(active===entry)active=null;throw error;}
}
