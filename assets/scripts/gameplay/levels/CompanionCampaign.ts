import type { LocalPlayProfile, PlayLevel } from '../application/LocalPlaySession';
import type { LocalLevel } from './LocalLevelCatalog';
import type { OtherGardenRecipe } from './OtherGardenCampaign';
import type { PiecePalette } from '../../themes/ThemeCatalog';
import { PET_APPEARANCES } from '../../themes/PetAppearances';
import { OCEAN_APPEARANCES } from '../../themes/OceanAppearances';
import { challengeDifficulty } from './CampaignRhythm';
import { worldRouteClears } from './WorldRoutes';
import { selectForestVariety, validForestVarietySelection } from './forest/ForestVariety';
import { selectOceanVariety, validOceanVarietySelection } from './ocean/OceanVariety';
import { companionCandidate, companionFeatureBit, companionFeatureMask, COMPANION_FEATURES, constructCompanionLevel, CURRENT_COMPANION_CANDIDATES } from './CompanionCandidates';
import type { CompanionWorld, CompanionFeature, CompanionDifficulty } from './CompanionCandidates';
import { SeededRandom } from '../../shared/random/SeededRandom';

export interface CompanionCourseState { version: 1; known: number; lessonAt?: number; lastLesson?: CompanionFeature; }
export interface CompanionRecipe { candidate: string; known: number; lesson?: CompanionFeature; practice?: CompanionFeature; }
export interface CompanionLevelInfo { recipe: CompanionRecipe; difficulty: CompanionDifficulty; }
export const COMPANION_RECIPE_VERSIONS = { pet: 14, ocean: 10 } as const;
// Same long-route milestones as the orchard's first courses. Both worlds own five different rules.
export const COMPANION_LESSON_AT = [9,21,41,71,111] as const;
const mask = (n: unknown): n is number => Number.isInteger(n) && Number(n)>=0 && Number(n)<=31;
const worldOf = (level: PlayLevel): CompanionWorld => level.worldId==='world.pet'?'pet':'ocean';

/** Legacy knowledge is projected once from the original intro route; no new lessons are granted by retries. */
export function companionCourse(profile: LocalPlayProfile | undefined, world: CompanionWorld): CompanionCourseState {
    const saved=profile?.otherGardens?.companionCourses?.[world];
    if(saved)return {...saved};
    let known=0;
    const stages=world==='pet'?[4,6,7,8,9]:[2,3,7,6,10];
    for(const [i,stage]of stages.entries())if(profile?.levels[`${world}.intro.${String(stage).padStart(3,'0')}`]?.clears){
        const old=profile.otherGardens;
        if(world==='ocean'||i===0&&old?.forestBridgeLearned||i>0&&((old?.forestDevicesLearned||0)&(1<<(i-1))))known|=1<<i;
    }
    const legacyLesson=world==='pet'?Object.entries(profile?.otherGardens?.recipes||{})
        .filter(([id,r])=>id.startsWith('pet.intro.')&&profile?.levels[id]?.clears&&r.lesson&&r.ordinal>9)
        .sort((a,b)=>Number(b[0].split('.').pop())-Number(a[0].split('.').pop()))[0]:undefined;
    const feature=legacyLesson?.[1].lesson==='bridge-rescue'?'bridge':legacyLesson?.[1].lesson;
    // Old ordinals could include retired districts. Translate practice into intro-only clears.
    const lessonStage=Number(legacyLesson?.[0].split('.').pop()),lessonAt=Object.entries(profile?.levels||{})
        .filter(([id,p])=>id.startsWith('pet.intro.')&&p.clears&&Number(id.split('.').pop())<=lessonStage).length;
    return{version:1,known,...(feature&&!!(known&companionFeatureBit(world,feature))?{lessonAt,lastLesson:feature}:{})};
}
export function validCompanionCourse(state: CompanionCourseState | undefined, world: CompanionWorld): boolean {
    return state===undefined||!!state&&state.version===1&&mask(state.known)
        &&(state.lessonAt===undefined||Number.isSafeInteger(state.lessonAt)&&state.lessonAt>0)
        &&(state.lastLesson===undefined||COMPANION_FEATURES[world].includes(state.lastLesson)&&!!(state.known&companionFeatureBit(world,state.lastLesson))&&state.lessonAt!==undefined);
}
export function newCompanionRecipe(level: PlayLevel, profile: LocalPlayProfile | undefined, ordinal=worldRouteClears(level.worldId,profile)+1): OtherGardenRecipe {
    const world=worldOf(level),course=companionCourse(profile,world),fresh=!profile?.levels[level.id]?.clears;
    const missing=COMPANION_FEATURES[world].findIndex((_,i)=>!(course.known&(1<<i)));
    const lesson=fresh&&missing>=0&&ordinal>=COMPANION_LESSON_AT[missing]
        &&(course.lessonAt===undefined||ordinal-course.lessonAt>=4)?COMPANION_FEATURES[world][missing]:undefined;
    const practice=!lesson&&course.lastLesson&&course.lessonAt!==undefined&&ordinal>course.lessonAt&&ordinal-course.lessonAt<=2?course.lastLesson:undefined;
    let difficulty: CompanionDifficulty=ordinal<=8||lesson||practice?'normal':challengeDifficulty(Number(level.id.split('.').pop()));
    const familiar=!lesson&&!practice&&ordinal>8&&difficulty==='normal'&&fresh;
    const variety=world==='pet'?selectForestVariety(profile?.otherGardens?.forestVariety,ordinal,familiar):selectOceanVariety(profile?.otherGardens?.oceanVariety,ordinal,familiar);
    if(variety.discovery)difficulty='normal';
    const colors:5|6|7=ordinal<=8||lesson||practice?5:difficulty!=='normal'&&ordinal>=31&&variety.state.unlocked>=7&&(difficulty==='trial'||level.seed%2===0)?7:6;
    const allowed=course.known|(lesson?companionFeatureBit(world,lesson):0),focus=lesson||practice;
    const desired=focus?1:ordinal<21?1:difficulty==='normal'?2:ordinal<61?2:3;
    const pressure=Math.min(2,Math.floor((ordinal-1)/40));
    const eligible=CURRENT_COMPANION_CANDIDATES.filter(c=>c.world===world&&c.difficulty===difficulty&&c.colors===colors&&c.pressure<=pressure
        &&(companionFeatureMask(world,c.features)&allowed)===companionFeatureMask(world,c.features)
        &&(!focus||c.features.length===1&&c.features[0]===focus));
    if(!eligible.length)throw Error('缺少符合已学机关及棋子数量的验证关卡：'+world+'/'+difficulty+'/'+colors);
    const distance=Math.min(...eligible.map(c=>Math.abs(c.features.length-desired)));
    const recent=Object.entries(profile?.otherGardens?.recipes||{}).filter(([id,r])=>id!==level.id&&id.startsWith(world+'.intro.')&&r.companion&&profile?.levels[id]?.clears)
        .sort((a,b)=>a[1].ordinal-b[1].ordinal).slice(-8).map(([,r])=>r.companion!.candidate);
    const random=new SeededRandom(level.generationSeed??level.seed);
    const recentShapes = recent.map(id => companionCandidate(id)?.forestShape).filter(shape => shape !== undefined);
    const chosen=eligible.filter(c=>Math.abs(c.features.length-desired)===distance).map(c=>({c,rank:Number(recent.includes(c.id))*100
        +Number(recent[recent.length-1]===c.id)*100
        +(c.forestShape === undefined ? 0 : Number(recentShapes[recentShapes.length-1]===c.forestShape)*30+recentShapes.filter(shape=>shape===c.forestShape).length*3)
        +random.next()})).sort((a,b)=>a.rank-b.rank)[0].c;
    return{version:COMPANION_RECIPE_VERSIONS[world],ordinal,layout:0,variety,colorSeed:((level.generationSeed??level.seed)^0x51eed)>>>0,
        companion:{candidate:chosen.id,known:course.known,...(lesson?{lesson}:{}),...(practice?{practice}:{})}};
}
export function companionLevel(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const recipe=ref.companion!,c=companionCandidate(recipe.candidate);if(!c)throw Error('未知森林海洋验证关卡。');
    const palette:PiecePalette={...ref.variety!.state.palette};
    if(c.colors===7){const catalog=c.world==='pet'?PET_APPEARANCES:OCEAN_APPEARANCES;
        const spare=catalog.slice(0,ref.variety!.state.unlocked).find(a=>!Object.values(palette).includes(a.id));
        if(!spare)throw Error('七色关卡缺少已解锁外观。');palette.blue=spare.id;}
    const level=constructCompanionLevel(base,c,palette,ref.colorSeed),discovery=ref.variety?.discovery;
    if(discovery){const a=(c.world==='pet'?PET_APPEARANCES:OCEAN_APPEARANCES).find(a=>a.id===discovery.id)!;level.title={zh:a.name+'初见',en:'Meet '+a.english};}
    return{...level,companion:{recipe,difficulty:c.difficulty}};
}
export function completeCompanionCourse(profile: LocalPlayProfile, level: PlayLevel): void {
    const world=worldOf(level),ref=profile.otherGardens?.recipes[level.id],recipe=ref?.companion;if(!recipe)return;
    const state=profile.otherGardens!,course=companionCourse(profile,world);
    state.companionCourses||={};
    if(recipe.lesson&&!(course.known&companionFeatureBit(world,recipe.lesson))){course.known|=companionFeatureBit(world,recipe.lesson);course.lastLesson=recipe.lesson;
        course.lessonAt=worldRouteClears(level.worldId,profile)+Number(!profile.levels[level.id]?.clears);}
    state.companionCourses[world]=course;
    const next=ref?.variety?.state,current=world==='pet'?state.forestVariety:state.oceanVariety;
    if(next&&(!current||next.unlocked>=current.unlocked&&next.lastChangedAt>=current.lastChangedAt)){
        const copy={...next,palette:{...next.palette}};if(world==='pet')state.forestVariety=copy;else state.oceanVariety=copy;}
    // Compatibility projection for historical forest recipes. New course state owns future scheduling.
    if(world==='pet'){state.forestBridgeLearned=state.forestBridgePracticed=!!(course.known&1);state.forestDevicesLearned=course.known&1?course.known>>1:0;}
}
export function validCompanionRecipe(ref: OtherGardenRecipe, id: string): boolean {
    const world=id.startsWith('pet.')?'pet':'ocean',r=ref.companion,c=r&&companionCandidate(r.candidate);
    const version = world === 'pet' ? c?.forestShape === undefined ? 11 : c.forestRescue ? 14 : c.forestRocks ? 13 : 12 : 10;
    if(!r||!c||c.world!==world||ref.version!==version||!mask(r.known)||!Number.isSafeInteger(ref.ordinal)||ref.ordinal<1
        ||ref.layout!==0||!Number.isSafeInteger(ref.colorSeed)||ref.colorSeed!<0||ref.colorSeed!>0xffffffff
        ||ref.candidate!==undefined||ref.forestPlan!==undefined||ref.oceanPlan!==undefined||ref.lesson!==undefined)return false;
    if(!ref.variety||(world==='pet'?!validForestVarietySelection(ref.variety,ref.ordinal):!validOceanVarietySelection(ref.variety,ref.ordinal)))return false;
    if(c.colors===7&&ref.variety.state.unlocked<7)return false;
    if(r.lesson!==undefined&&!COMPANION_FEATURES[world].includes(r.lesson)||r.practice!==undefined&&!COMPANION_FEATURES[world].includes(r.practice)||r.lesson&&r.practice)return false;
    const focus=r.lesson||r.practice;
    if(focus&&(!COMPANION_FEATURES[world].includes(focus)||c.features.length!==1||c.features[0]!==focus||c.colors!==5||c.difficulty!=='normal'))return false;
    if(r.practice&&!(r.known&companionFeatureBit(world,r.practice)))return false;
    const allowed=r.known|(r.lesson?companionFeatureBit(world,r.lesson):0);
    return(companionFeatureMask(world,c.features)&allowed)===companionFeatureMask(world,c.features);
}
