import type { ForestFeature } from '../mechanics/forest/ForestRescueTypes';
import type { LocalPlayProfile, PlayLevel } from '../application/LocalPlaySession';
import type { LocalLevel } from './LocalLevelCatalog';
import { worldRouteClears, isWorldRouteLevel } from './WorldRoutes';
import { SeededRandom } from '../../shared/random/SeededRandom';
import type { AppearanceVarietySelection } from './AppearanceVariety';
import { forestLevel } from './forest/ForestCampaign';
import { oceanLevel, CURRENT_OCEAN_RECIPE as LEGACY_OCEAN_RECIPE } from './ocean/OceanCampaign';
import { selectForestVariety, validForestVariety, validForestVarietySelection } from './forest/ForestVariety';
import type { ForestVarietyState } from './forest/ForestVariety';
import { selectOceanVariety, validOceanVariety, validOceanVarietySelection } from './ocean/OceanVariety';
import type { OceanVarietyState } from './ocean/OceanVariety';
import { planForestStage, planForestStageV10, validForestStagePlan } from './forest/ForestStagePlanner';
import type { ForestStagePlan, ForestMechanic } from './forest/ForestStagePlanner';
import { planOceanStage, planOceanStageV9, validOceanStagePlan } from './ocean/OceanStagePlanner';
import type { OceanStagePlan } from './ocean/OceanStagePlanner';
import { candidateForestMask, candidateOceanPlan, challengeCandidate, chooseChallengeCandidate } from './ChallengeCandidates';
import { companionCourse, completeCompanionCourse, newCompanionRecipe, validCompanionCourse, validCompanionRecipe } from './CompanionCampaign';
import type { CompanionCourseState, CompanionRecipe } from './CompanionCampaign';
import type { CompanionWorld } from './CompanionCandidates';

export const FOREST_FEATURES: readonly ForestFeature[] = ['mushroom', 'gates', 'log', 'treasure'];
export type ForestLesson = 'bridge' | 'bridge-rescue' | ForestFeature;
export interface OtherGardenRecipe { version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; companion?: CompanionRecipe; candidate?: string; colorSeed?: number; ordinal: number; layout?: number; lesson?: ForestLesson; bridgeReady?: boolean; featureReady?: number; treasureClaimed?: true; variety?: AppearanceVarietySelection; forestPlan?: ForestStagePlan; oceanPlan?: OceanStagePlan; }
export interface OtherGardenCampaignState {
    version: 1; recipes: Record<string, OtherGardenRecipe>;
    forestBridgeLearned?: boolean; forestBridgePracticed?: boolean; forestDevicesLearned?: number;
    forestVariety?: ForestVarietyState;
    oceanVariety?: OceanVarietyState;
    companionCourses?: Partial<Record<CompanionWorld,CompanionCourseState>>;
}
/** Preserve saved forest unlock palettes when the starter art roster is updated. */
export function migrateForestAppearanceIds(state: OtherGardenCampaignState | undefined): void {
    if (!state || typeof state !== 'object') return;
    const migratePalette = (palette: Record<string, string> | undefined): void => {
        if (!palette || typeof palette !== 'object' || Array.isArray(palette)) return;
        for (const slot of Object.keys(palette)) {
            if (palette[slot] === 'calf') palette[slot] = 'guinea_pig';
            else if (palette[slot] === 'koala') palette[slot] = 'chinchilla';
        }
    };
    const migrate = (variety: AppearanceVarietySelection | undefined): void => {
        if (!variety || typeof variety !== 'object') return;
        migratePalette(variety.state?.palette as Record<string, string> | undefined);
        if (variety.discovery?.id === 'calf') variety.discovery.id = 'guinea_pig';
        if (variety.discovery?.id === 'koala') variety.discovery.id = 'chinchilla';
    };
    migratePalette(state.forestVariety?.palette as Record<string, string> | undefined);
    if (state.recipes && typeof state.recipes === 'object' && !Array.isArray(state.recipes))
        for (const recipe of Object.values(state.recipes)) migrate(recipe?.variety);
}
const isMain = (id: string) => /^(pet|ocean)\.(intro|advanced|master)\.[0-9]+$/.test(id);
const clears = (level: PlayLevel, p?: LocalPlayProfile) => worldRouteClears(level.worldId, p);
function routeRef(level: PlayLevel, p: LocalPlayProfile | undefined, ordinal: number): OtherGardenRecipe {
    if (ordinal <= 3) return { version: 2, ordinal, layout: ordinal - 1 };
    const recent = Object.entries(p?.otherGardens?.recipes || {}).filter(([id, ref]) => id !== level.id
        && isWorldRouteLevel(id) && id.split('.')[0] === level.id.split('.')[0] && p?.levels[id]?.clears && ref.version >= 2)
        .sort((a, b) => b[1].ordinal - a[1].ordinal).slice(0, 3).map(([, ref]) => ref.layout!);
    const random = new SeededRandom((level.seed ^ Math.imul(ordinal, 7919)) >>> 0), candidates = Array.from({ length: 12 }, (_, i) => i);
    random.shuffle(candidates);
    const layout = candidates.find(i => !recent.includes(i) && (recent.length === 0 || i % 3 !== recent[0] % 3)) ?? candidates[0];
    return { version: 2, ordinal, layout };
}
function qualifiedRef(ref: OtherGardenRecipe, level: PlayLevel, p?: LocalPlayProfile): OtherGardenRecipe {
    const world = level.worldId === 'world.pet' ? 'pet' : 'ocean';
    const plan = world === 'pet' ? ref.forestPlan : ref.oceanPlan;
    if (!plan || ref.forestPlan?.practice) return ref;
    const learned = world === 'pet' ? candidateForestMask([...(ref.bridgeReady ? ['bridge' as const] : []), ...FOREST_FEATURES.filter((_, i) => (ref.featureReady || 0) & (1 << i))]) : 0;
    const recent = Object.entries(p?.otherGardens?.recipes || {}).filter(([id]) => isWorldRouteLevel(id) && id.startsWith(world + '.'))
        .sort((a, b) => a[1].ordinal - b[1].ordinal).slice(-8).map(([, r]) => r.candidate || '');
    const c = chooseChallengeCandidate(world, plan.difficulty as 'normal' | 'hard' | 'trial', plan.mechanics.join('-'), learned, level.seed, recent,
        { unlocked: ref.variety?.state.unlocked, pressure: plan.pressure });
    if (!c) throw new Error('缺少符合已学规则的乐园验证关卡。');
    {
        ref.candidate = c.id;
        ref.colorSeed = (level.seed ^ 0x51EED) >>> 0;
        if (world === 'pet') ref.forestPlan = { difficulty: c.difficulty, route: c.route as ForestStagePlan['route'], symmetry: c.symmetry, pressure: c.pressure,
            mechanics: (c.family ? c.family.split('-') : []) as ForestMechanic[], ...(c.rescues ? { rescues: c.rescues } : {}) };
        else ref.oceanPlan = candidateOceanPlan(c);
    }
    return ref;
}
export function newOtherGardenRef(level: PlayLevel, p?: LocalPlayProfile, ordinal = clears(level, p) + 1): OtherGardenRecipe {
    if (level.generationSeed !== undefined) level = { ...level, seed: level.generationSeed };
    if(isWorldRouteLevel(level.id)&&!p?.levels[level.id]?.clears)return newCompanionRecipe(level,p,ordinal);
    const ref = routeRef(level, p, ordinal);
    if (level.worldId === 'world.ocean') {
        const variety = selectOceanVariety(p?.otherGardens?.oceanVariety, ordinal, !p?.levels[level.id]?.clears && ordinal > 7);
        const recent=Object.entries(p?.otherGardens?.recipes||{}).filter(([id,r])=>isWorldRouteLevel(id)&&id!==level.id&&id.startsWith('ocean.')&&r.ordinal<ordinal&&p?.levels[id]?.clears&&r.oceanPlan)
            .sort((a,b)=>a[1].ordinal-b[1].ordinal).slice(-12).map(([,r])=>r.oceanPlan!);
        const oceanPlan=ordinal>12?planOceanStageV9(ordinal,level.seed,recent,Number(level.id.split('.').pop())):undefined;
        if(oceanPlan&&variety.discovery){oceanPlan.difficulty='normal';oceanPlan.route='bend';oceanPlan.mechanics=['shell'];}
        return qualifiedRef({ ...ref, version: LEGACY_OCEAN_RECIPE, variety, ...(oceanPlan?{oceanPlan}:{}) }, level, p);
    }
    const state = p?.otherGardens, fresh = !p?.levels[level.id]?.clears;
    const lesson: ForestLesson | undefined = fresh && ordinal >= 4
        ? !state?.forestBridgeLearned ? 'bridge' : !state.forestBridgePracticed ? 'bridge-rescue' : FOREST_FEATURES.find((_, i) => !((state.forestDevicesLearned || 0) & (1 << i))) : undefined;
    const learned: ForestMechanic[] = [...(state?.forestBridgePracticed ? ['bridge' as const] : []),
        ...FOREST_FEATURES.filter((_, index) => (state?.forestDevicesLearned || 0) & (1 << index))];
    // Old cleared levels without curriculum records keep the compatible basic rescue factory.
    // A fresh level still receives the missing lesson before it enters the qualified mature pool.
    if (!fresh && !learned.length && ordinal > 9) return { ...ref, version: 8, featureReady: 0,
        variety: selectForestVariety(state?.forestVariety, ordinal, false),
        ...(p?.forestRewards?.levels[level.id]?.treasurePaid ? { treasureClaimed: true as const } : {}) };
    const completed = Object.entries(state?.recipes || {}).filter(([id, recipe]) => isWorldRouteLevel(id) && id !== level.id && id.startsWith('pet.')
        && p?.levels[id]?.clears && recipe.ordinal < ordinal).sort((a, b) => a[1].ordinal - b[1].ordinal);
    const recent = completed.filter(([, recipe]) => recipe.forestPlan).slice(-12).map(([, recipe]) => recipe.forestPlan!);
    const forestPlan = ordinal > 9 && !lesson ? planForestStageV10(ordinal, level.seed, learned, recent, Number(level.id.split('.').pop())) : undefined;
    const lastLesson = completed.filter(([, recipe]) => recipe.lesson).slice(-1)[0]?.[1];
    if (forestPlan && fresh && lastLesson && lastLesson.ordinal > 9 && ordinal - lastLesson.ordinal <= 2) {
        const feature = ['bridge', 'bridge-rescue'].includes(lastLesson.lesson!) ? 'bridge' : lastLesson.lesson as ForestFeature;
        forestPlan.practice = true; forestPlan.difficulty = 'normal';
        forestPlan.route = 'short'; forestPlan.mechanics = [feature];
    }
    const variety = selectForestVariety(state?.forestVariety, ordinal, fresh && !lesson
        && (!forestPlan || forestPlan.difficulty === 'normal' || forestPlan.difficulty === 'rest'));
    return qualifiedRef({ ...ref, version: forestPlan ? 10 : 8, ...(forestPlan ? { forestPlan } : {}), featureReady: state?.forestDevicesLearned || 0, variety, ...(lesson ? { lesson } : {}), ...(state?.forestBridgePracticed ? { bridgeReady: true } : {}),
        ...(p?.forestRewards?.levels[level.id]?.treasurePaid ? { treasureClaimed: true as const } : {}) }, level, p);
}
export function forestGardenRecipe(level: LocalLevel, profile?: LocalPlayProfile): LocalLevel {
    const ref = profile?.otherGardens?.recipes[level.id] || newOtherGardenRef(level, profile);
    return forestLevel(level, ref);
}
export function oceanGardenRecipe(level: LocalLevel, profile?: LocalPlayProfile): LocalLevel {
    const ref = profile?.otherGardens?.recipes[level.id] || newOtherGardenRef(level, profile);
    return oceanLevel(level, ref);
}
/** Compatibility dispatcher for callers that receive either companion garden. */
export function otherGardenRecipe(level: LocalLevel, profile?: LocalPlayProfile): LocalLevel {
    return level.worldId === 'world.pet' ? forestGardenRecipe(level, profile) : oceanGardenRecipe(level, profile);
}
export function prepareOtherGarden(profile: LocalPlayProfile, level: PlayLevel): void {
    if (!isMain(level.id)) return;
    profile.otherGardens ||= { version: 1, recipes: {} };
    // Keep the established explicit-restart migration boundary for older rule engines.
    // V13 active boards resume through migration; a deliberate new attempt uses independent vines.
    const previous = profile.otherGardens.recipes[level.id], version = level.worldId === 'world.pet'
        ? previous && (previous.ordinal <= 9 || previous.lesson) ? 8 : 10 : LEGACY_OCEAN_RECIPE;
    if (previous?.version === 13 && previous.companion && level.worldId === 'world.pet')
        profile.otherGardens.recipes[level.id] = newCompanionRecipe(level, profile, previous.ordinal);
    else if (!previous || previous.version < version && !profile.levels[level.id]?.clears)
        profile.otherGardens.recipes[level.id] = newOtherGardenRef(level, profile, isWorldRouteLevel(level.id) ? undefined : previous?.ordinal);
    else if (previous.version < 10 && level.worldId === 'world.pet' && profile.forestRewards?.levels[level.id]?.treasurePaid)
        profile.otherGardens.recipes[level.id] = { ...previous, treasureClaimed: true };
    if(profile.otherGardens.recipes[level.id].companion){const world=level.worldId==='world.pet'?'pet':'ocean';
        profile.otherGardens.companionCourses||={};profile.otherGardens.companionCourses[world]||=companionCourse(profile,world);}
}
export function completeOtherGardenLesson(profile: LocalPlayProfile, level: PlayLevel): void {
    if (!profile.otherGardens) return;
    if(profile.otherGardens.recipes[level.id]?.companion){completeCompanionCourse(profile,level);return;}
    const recipe = profile.otherGardens.recipes[level.id], next = recipe?.variety?.state;
    if (level.worldId === 'world.ocean') {
        const current = profile.otherGardens.oceanVariety;
        if (next && (!current || next.unlocked >= current.unlocked && next.lastChangedAt >= current.lastChangedAt))
            profile.otherGardens.oceanVariety = { ...next, palette: { ...next.palette } };
        return;
    }
    if (level.worldId !== 'world.pet') return;
    const current = profile.otherGardens.forestVariety;
    if (next && (!current || next.unlocked >= current.unlocked && next.lastChangedAt >= current.lastChangedAt))
        profile.otherGardens.forestVariety = { ...next, palette: { ...next.palette } };
    if (!level.forestLesson) return;
    if (level.forestLesson === 'bridge') profile.otherGardens.forestBridgeLearned = true;
    else if (level.forestLesson === 'bridge-rescue') { profile.otherGardens.forestBridgeLearned = true; profile.otherGardens.forestBridgePracticed = true; }
    else profile.otherGardens.forestDevicesLearned = (profile.otherGardens.forestDevicesLearned || 0) | (1 << FOREST_FEATURES.indexOf(level.forestLesson));
}
export function validOtherGardens(value: OtherGardenCampaignState | undefined): boolean {
    return value === undefined || !!value && value.version === 1 && !!value.recipes && typeof value.recipes === 'object' && !Array.isArray(value.recipes)
        && [value.forestBridgeLearned, value.forestBridgePracticed].every(flag => flag === undefined || typeof flag === 'boolean')
        && (value.forestVariety === undefined || validForestVariety(value.forestVariety))
        && (value.oceanVariety === undefined || validOceanVariety(value.oceanVariety))
        &&(value.companionCourses===undefined||!!value.companionCourses&&typeof value.companionCourses==='object'&&!Array.isArray(value.companionCourses)
            &&Object.keys(value.companionCourses).every(k=>k==='pet'||k==='ocean')
            &&validCompanionCourse(value.companionCourses.pet,'pet')&&validCompanionCourse(value.companionCourses.ocean,'ocean'))
        && (value.forestDevicesLearned === undefined || Number.isInteger(value.forestDevicesLearned) && value.forestDevicesLearned >= 0 && value.forestDevicesLearned <= 15 && (!value.forestDevicesLearned || value.forestBridgePracticed === true))
        && (!value.forestBridgePracticed || value.forestBridgeLearned === true)
        && Object.entries(value.recipes).every(([id, ref]) => {
            if (!isMain(id) || !ref) return false;
            if (ref.companion || id.startsWith('pet.') && (ref.version === 11 || ref.version === 12 || ref.version === 13 || ref.version === 14) || id.startsWith('ocean.') && ref.version === 10)
                return isWorldRouteLevel(id) && validCompanionRecipe(ref,id);
            return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(ref.version)
            && (ref.colorSeed === undefined || !!ref.candidate && Number.isSafeInteger(ref.colorSeed) && ref.colorSeed >= 0 && ref.colorSeed <= 0xFFFFFFFF)
            && (ref.candidate === undefined || challengeCandidate(ref.candidate)?.world === id.split('.')[0]
                && (id.startsWith('pet.') ? ref.version === 10 : ref.version === 9)
                && challengeCandidate(ref.candidate)?.family === (ref.forestPlan || ref.oceanPlan)?.mechanics.join('-')
                && challengeCandidate(ref.candidate)?.difficulty === (ref.forestPlan || ref.oceanPlan)?.difficulty
                && challengeCandidate(ref.candidate)?.route === (ref.forestPlan || ref.oceanPlan)?.route
                && challengeCandidate(ref.candidate)?.symmetry === (ref.forestPlan || ref.oceanPlan)?.symmetry
                && challengeCandidate(ref.candidate)?.pressure === (ref.forestPlan || ref.oceanPlan)?.pressure
                && challengeCandidate(ref.candidate)?.rescues === ref.forestPlan?.rescues
                && (!challengeCandidate(ref.candidate)?.colors || (ref.variety?.state.unlocked || 0) >= 7))
            && Number.isSafeInteger(ref.ordinal) && ref.ordinal > 0
            && (ref.version === 1 || Number.isInteger(ref.layout) && ref.layout! >= 0 && ref.layout! < 12)
            && (ref.lesson === undefined || ref.version >= 3 && id.startsWith('pet.') && (['bridge', 'bridge-rescue'].includes(ref.lesson) || ref.version >= 4 && FOREST_FEATURES.includes(ref.lesson as ForestFeature)))
            && (ref.bridgeReady === undefined || ref.version >= 3 && id.startsWith('pet.') && typeof ref.bridgeReady === 'boolean')
            && (ref.featureReady === undefined || ref.version >= 4 && Number.isInteger(ref.featureReady) && ref.featureReady >= 0 && ref.featureReady <= 15)
            && (ref.variety === undefined || id.startsWith('pet.') && ref.version >= 8 && validForestVarietySelection(ref.variety, ref.ordinal)
                || id.startsWith('ocean.') && ref.version >= 4 && validOceanVarietySelection(ref.variety, ref.ordinal))
            && (ref.treasureClaimed === undefined || ref.version >= 7 && id.startsWith('pet.') && ref.treasureClaimed === true)
            && (ref.version >= 9 && id.startsWith('pet.') ? ref.ordinal > 9 && !ref.lesson && validForestStagePlan(ref.forestPlan)
                && ref.forestPlan!.mechanics.every(feature => feature === 'bridge' ? ref.bridgeReady === true
                    : !!((ref.featureReady || 0) & (1 << FOREST_FEATURES.indexOf(feature)))) : ref.forestPlan === undefined)
            && (id.startsWith('ocean.')&&ref.version>=7&&ref.ordinal>12?validOceanStagePlan(ref.oceanPlan):ref.oceanPlan===undefined)
            && (ref.version < 3 || id.startsWith('pet.') || id.startsWith('ocean.') && ref.version <= LEGACY_OCEAN_RECIPE);
        });
}
function otherGardenSampleRef(level: LocalLevel): OtherGardenRecipe {
    const ref = routeRef(level, undefined, level.stage);
    if (level.stage === 9) ref.layout = level.worldId === 'world.pet' ? 8 : 5;
    if (level.worldId === 'world.pet') {
        ref.version = 7; ref.bridgeReady = true;
        ref.featureReady = level.stage === 9 && level.tier !== 'intro' ? 0 : 15;
        if (level.tier === 'intro' && level.stage >= 6 && level.stage <= 9) ref.lesson = FOREST_FEATURES[level.stage - 6];
        if (level.stage === 4 || level.stage === 5) ref.lesson = level.stage === 4 ? 'bridge' : 'bridge-rescue';
    } else {
        // Keep the named double-coral visual fixture stable while other sample stages exercise V7.
        ref.version = level.stage===49?6:8;
        if(ref.version>=7&&level.stage>12)ref.oceanPlan=planOceanStage(level.stage,level.seed);
        ref.variety = selectOceanVariety(undefined, level.stage, level.stage > 7);
    }
    return ref;
}
export function forestGardenSample(level: LocalLevel): LocalLevel {
    const ref = otherGardenSampleRef(level);
    return forestLevel(level, ref);
}
export function oceanGardenSample(level: LocalLevel): LocalLevel {
    return oceanLevel(level, otherGardenSampleRef(level));
}
export function otherGardenSample(level: LocalLevel): LocalLevel {
    return level.worldId === 'world.pet' ? forestGardenSample(level) : oceanGardenSample(level);
}
/** Freeze replay policy only when starting, preserving existing developer saves as well. */
export function prepareOtherGardenSample(profile: LocalPlayProfile, level: PlayLevel): void {
    if (level.worldId !== 'world.pet' || !profile.forestRewards?.levels[level.id]?.treasurePaid) return;
    profile.otherGardens ||= { version: 1, recipes: {} };
    profile.otherGardens.forestBridgeLearned = profile.otherGardens.forestBridgePracticed = true;
    profile.otherGardens.recipes[level.id] = { ...otherGardenSampleRef(level as LocalLevel), treasureClaimed: true };
}
/** Restore immutable recipes, including older developer samples without references. */
export function historicalOtherGardens(level: LocalLevel, profile?: LocalPlayProfile): LocalLevel[] {
    if (!['world.pet', 'world.ocean'].includes(level.worldId)) return [];
    const ordinals = new Set([profile?.otherGardens?.recipes[level.id]?.ordinal || 1, level.stage, clears(level, profile) + 1]);
    const levels = Array.from(ordinals).flatMap(ordinal => [{ version: 1 as const, ordinal },
        ...Array.from({ length: 12 }, (_, layout) => ({ version: 2 as const, ordinal, layout }))]
        .map(ref => (level.worldId === 'world.pet' ? forestLevel : oceanLevel)(level, ref)));
    if (level.worldId === 'world.pet') {
        const ref = routeRef(level, undefined, level.stage);
        if (level.stage === 9) ref.layout = 8;
        ref.version = level.stage === 9 && level.tier !== 'intro' ? 3 : 4; ref.bridgeReady = true;
        if (ref.version === 4) ref.featureReady = 15;
        if (level.tier === 'intro' && level.stage >= 6 && level.stage <= 9) ref.lesson = FOREST_FEATURES[level.stage - 6];
        if (level.stage === 4 || level.stage === 5) ref.lesson = level.stage === 4 ? 'bridge' : 'bridge-rescue';
        levels.push(forestLevel(level, ref));
        const previous: OtherGardenRecipe = { ...ref, version: 3 }; delete previous.featureReady;
        if (previous.lesson && FOREST_FEATURES.includes(previous.lesson as ForestFeature)) delete previous.lesson;
        levels.push(forestLevel(level, previous));
        const targetRecipe: OtherGardenRecipe = { ...ref, version: 5, featureReady: level.stage === 9 && level.tier !== 'intro' ? 0 : 15 };
        levels.push(forestLevel(level, targetRecipe));
        levels.push(forestLevel(level, { ...targetRecipe, version: 6 }));
    } else {
        const current = routeRef(level, undefined, level.stage);
        current.version = 4;
        current.variety = selectOceanVariety(undefined, level.stage, level.stage > 7);
        levels.push(oceanLevel(level, current));
        levels.push(oceanLevel(level, { ...current, version: 5 }));
        levels.push(oceanLevel(level, { ...current, version: 6 }));
        levels.push(oceanLevel(level, { ...current, version: 7, ...(level.stage>12?{oceanPlan:planOceanStage(level.stage,level.seed)}:{}) }));
    }
    return levels;
}
