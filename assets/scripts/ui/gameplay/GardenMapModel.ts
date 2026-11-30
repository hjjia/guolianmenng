import { currentRunInfo } from '../../gameplay/application/DeferredBattle';
import type { LocalPlayProfile, LocalStoragePort } from '../../gameplay/application/LocalPlaySession';
import { localLevel, LocalLevel } from '../../gameplay/levels/LocalLevelCatalog';
import { worldRouteGarden, worldRouteLevelId, worldRouteNumber, worldRouteFrontier, worldContinueId } from '../../gameplay/levels/WorldRoutes';
import { GARDEN_PLAYTEST, GARDEN_WORLDS, gardenDistrict, gardenIsOpen, gardenFrontier, gardenLevelId, parseGardenLevelId } from '../../gameplay/levels/WorldCatalog';

export const GARDEN_START_HEIGHT=2090; // Leave one level pitch below the first point for the fixed footer.
export const GARDEN_LOOP_HEIGHT=1800;
export const GARDEN_LAYOUT_VERSION=10;
export const GARDEN_ROUTE_LAYOUT_VERSION=14;
export const GARDEN_PREVIEW_AHEAD=20;
export const GARDEN_LOOP_STEP=1520; // Eight level points at 190 units, independent of background images.
export const GARDEN_VIEW_KEY = 'guolianmeng.garden.map.view.v1';
const GARDEN_ROUTE_VIEW_KEY = 'guolianmeng.garden.route.preview.view.v1';
export const GARDEN_BATTLE_RETURN_KEY = 'guolianmeng.garden.map.battle.v1';
const GARDEN_ART:Record<string,string> = {
    'chapter.fruit.intro':'fruit_dew','chapter.fruit.advanced':'fruit_brook','chapter.fruit.master':'fruit_golden',
    'chapter.pet.intro':'forest_pine','chapter.pet.advanced':'forest_treehouse','chapter.pet.master':'forest_moon',
    'chapter.ocean.intro':'ocean_pearl','chapter.ocean.advanced':'ocean_coral','chapter.ocean.master':'ocean_abyss',
};
export const GARDEN_IDS = GARDEN_WORLDS.flatMap(world => world.districts.map(garden => garden.id));
export interface GardenVisit { currentNumber: number; offset: number; layoutVersion?: number; }
export interface GardenLevelItem { id: string; number: number; state: 'passed' | 'current' | 'unlocked' | 'locked'; stars: number; }
export interface GardenMapModel {
    gardenId: string; currentNumber: number; maxPreview: number; readonly continueId: string;
    complete: boolean; levels: GardenLevelItem[]; records?: LocalPlayProfile['levels']; unlockAll?: boolean; continuousRoute?: boolean;
}
export function gardenRouteRoot(gardenId: string): string {
    return worldRouteGarden(gardenId);
}
export function gardenRouteLevelId(gardenId: string, number: number, profile?:LocalPlayProfile): string {
    return worldRouteLevelId(gardenId,number,profile);
}
export function gardenRouteNumber(levelId: string, profile?:LocalPlayProfile): number | undefined {
    return worldRouteNumber(levelId,profile);
}
export function gardenRouteModel(gardenId: string, profile: LocalPlayProfile, canEnter: (id: string) => boolean): GardenMapModel {
    const root = gardenRouteRoot(gardenId);
    const run = currentRunInfo(profile);
    const active = run?.board.status === 'ready' && !run.context.side && gardenRouteRoot(run.context.chapterId) === root ? run.context.levelId : '';
    const continuation = worldContinueId(root,profile);
    const currentNumber = GARDEN_PLAYTEST.unlockAll && active && canEnter(active) ? gardenRouteNumber(active,profile) ?? worldRouteFrontier(root,profile) : worldRouteFrontier(root,profile);
    const maxPreview = currentNumber + GARDEN_PREVIEW_AHEAD;
    const model: GardenMapModel = { gardenId: root, continuousRoute: true, currentNumber, maxPreview,
        continueId: canEnter(continuation) ? continuation : gardenRouteLevelId(root, currentNumber,profile), complete: false, levels: [], records: profile.levels,
        unlockAll: GARDEN_PLAYTEST.unlockAll };
    for (let number = Math.max(1, currentNumber - 30); number <= maxPreview; number++) {
        model.levels.push(gardenMapItem(model, number)!);
    }
    return model;
}
export function gardenArtKey(id: string): string {
    const key = GARDEN_ART[id];
    if (!key) throw new Error('小园尚未配置地图模板：' + id);
    return key;
}
export function gardenLevels(id:string,from=1,to=6):LocalLevel[] {
    return Array.from({length:Math.max(0,to-from+1)},(_,i)=>localLevel(gardenLevelId(id,from+i))!);
}
export function gardenMapModel(id:string,profile:LocalPlayProfile,canEnter:(id:string)=>boolean):GardenMapModel {
    const garden=gardenDistrict(id);
    if(!garden)throw new Error('小园没有可用的关卡数据。');
    if(!gardenIsOpen(garden,profile))throw new Error('小园尚未开放。');
    // Sample entry permits isolated trials; it must not pretend every level was unlocked.
    const unlockAll=GARDEN_PLAYTEST.unlockAll,currentNumber=gardenFrontier(id,profile.levels);
    const maxPreview=currentNumber+GARDEN_PREVIEW_AHEAD;
    const resume=currentRunInfo(profile);
    const active=resume?.board.status==='ready'&&resume.context.chapterId===id?resume.context.levelId:'';
    // The footer follows the actual unfinished run or frontier, never a remembered click.
    const continueId=active&&canEnter(active)?active:gardenLevelId(id,currentNumber);
    // Keep a small projection around the frontier; the scrolling view reads historical records on demand.
    const first=Math.max(1,currentNumber-30),levels=gardenLevels(id,first,maxPreview);
    return {gardenId:id,currentNumber,maxPreview,continueId,complete:false,records:profile.levels,unlockAll,
        levels:levels.map(level=>({id:level.id,number:level.stage,state:profile.levels[level.id]?.clears?'passed':level.stage===currentNumber?'current':unlockAll?'unlocked':'locked',stars:profile.levels[level.id]?.bestStars||0}))};
}
export function gardenMapItem(model:GardenMapModel,number:number):GardenLevelItem|undefined {
    if(!Number.isSafeInteger(number)||number<1||number>model.maxPreview)return;
    if(!model.records)return model.levels.find(level=>level.number===number);
    const id=gardenLevelId(model.gardenId,number),record=model.records[id];
    return {id,number,state:record?.clears?'passed':number===model.currentNumber?'current':model.unlockAll?'unlocked':'locked',stars:record?.bestStars||0};
}
export function gardenLoopWindow(centerFromBottom:number,loopCount:number,loopStep=GARDEN_LOOP_STEP,startHeight=GARDEN_START_HEIGHT):number[] {
    const center=Math.floor((centerFromBottom-startHeight)/loopStep);
    const start=Math.max(0,Math.min(Math.max(0,loopCount-3),center-1));
    return Array.from({length:Math.min(3,loopCount)},(_,i)=>start+i);
}
export function readGardenVisit(storage: LocalStoragePort, id: string, layoutVersion?: number): GardenVisit | undefined {
    const key = layoutVersion === GARDEN_ROUTE_LAYOUT_VERSION ? GARDEN_ROUTE_VIEW_KEY : GARDEN_VIEW_KEY;
    try { const saved = JSON.parse(storage.getItem(key) || '{}')[id];
        if (saved && Number.isSafeInteger(saved.currentNumber) && saved.currentNumber > 0 && Number.isFinite(saved.offset) && saved.offset >= 0)
            return layoutVersion !== undefined && saved.layoutVersion !== layoutVersion ? undefined : {currentNumber:saved.currentNumber,offset:saved.offset,...(Number.isSafeInteger(saved.layoutVersion)&&saved.layoutVersion>0?{layoutVersion:saved.layoutVersion}:{})};
    } catch { /* View preferences never replace gameplay archives. */ }
    return undefined;
}
export function saveGardenVisit(storage: LocalStoragePort, id: string, visit: GardenVisit): void {
    if (!GARDEN_IDS.includes(id)) return;
    const preview = visit.layoutVersion === GARDEN_ROUTE_LAYOUT_VERSION;
    const values: Record<string,GardenVisit> = {};
    for (const key of GARDEN_IDS) { const value=readGardenVisit(storage,key,preview ? GARDEN_ROUTE_LAYOUT_VERSION : undefined); if(value) values[key]=value; }
    values[id]={currentNumber:visit.currentNumber,offset:visit.offset,...(visit.layoutVersion?{layoutVersion:visit.layoutVersion}:{})};
    storage.setItem(preview ? GARDEN_ROUTE_VIEW_KEY : GARDEN_VIEW_KEY,JSON.stringify(values));
}
export function markGardenBattle(storage: LocalStoragePort, profile: LocalPlayProfile): void {
    const run=currentRunInfo(profile);
    storage.setItem(GARDEN_BATTLE_RETURN_KEY,JSON.stringify(run?{runId:run.context.runId,gardenId:run.context.chapterId}:null));
}
export function gardenBattleOrigin(storage: LocalStoragePort, profile: LocalPlayProfile): string | null {
    try { const value=JSON.parse(storage.getItem(GARDEN_BATTLE_RETURN_KEY)||'null'),run=currentRunInfo(profile);
        return run && value?.runId===run.context.runId && value?.gardenId===run.context.chapterId && GARDEN_IDS.includes(value.gardenId)?value.gardenId:null;
    } catch { return null; }
}
