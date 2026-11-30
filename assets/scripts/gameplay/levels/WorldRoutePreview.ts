import type { LocalPlayProfile } from '../application/LocalPlaySession';
import type { LocalLevel } from './LocalLevelCatalog';
import { fruitRef, FRUIT_LESSONS, lessonBit } from './fruit/FruitCampaign';
import { newOtherGardenRef, FOREST_FEATURES } from './OtherGardenCampaign';
import { selectFruitVariety } from './fruit/FruitVariety';
import { selectForestVariety } from './forest/ForestVariety';
import { selectOceanVariety } from './ocean/OceanVariety';
import { GARDEN_APPEARANCE_RULES } from './AppearanceVariety';
import type { AppearanceVarietyState } from './AppearanceVariety';
import { FRUIT_APPEARANCES } from '../../themes/FruitAppearances';
import { PET_APPEARANCES } from '../../themes/PetAppearances';
import { OCEAN_APPEARANCES } from '../../themes/OceanAppearances';
import { worldRouteNumber } from './WorldRoutes';
import { migrateIntroWorldRoutes } from '../application/IntroWorldRouteMigration';
import { migrateForestRescue } from '../application/ForestRescueMigration';
import { COMPANION_LESSON_AT } from './CompanionCampaign';
import { COMPANION_FEATURES } from './CompanionCandidates';

/** Build content for the selected stage without granting real clears, XP or learned rules. */
function previewVariety(theme: string, ordinal: number): AppearanceVarietyState | undefined {
    let state: AppearanceVarietyState | undefined;
    const count = theme === 'fruit' ? FRUIT_APPEARANCES.length : theme === 'pet' ? PET_APPEARANCES.length : OCEAN_APPEARANCES.length;
    const rules = GARDEN_APPEARANCE_RULES;
    const limit = rules.firstAt + (count - rules.initialCount) * rules.laterGap + rules.hold;
    const select = (n: number) => theme === 'fruit' ? selectFruitVariety(state, n, { familiar: true, plant: false })
        : theme === 'pet' ? selectForestVariety(state, n, true) : selectOceanVariety(state, n, true);
    for (let n = 1; n <= Math.min(ordinal, limit); n++) state = select(n).state;
    if (ordinal > limit) state = select(ordinal).state;
    return state;
}
export function worldRoutePreviewRecipe(level: LocalLevel, profile?: LocalPlayProfile, freshForest = false) {
    const n = level.stage;
    if (level.worldId === 'world.fruit') {
        const saved = profile?.fruitCampaign?.recipes[level.id];
        if (saved?.ordinal === n) return { fruit: saved };
        const learned = FRUIT_LESSONS.filter(item => item.minimum + 1 < n), last = learned[learned.length - 1];
        const draft = { ...profile, levels: profile?.levels || {}, fruitCampaign: { version: 1, recipes: {},
            learned: learned.reduce((mask, item) => mask | lessonBit(item.id), 0), variety: previewVariety('fruit', n - 1),
            ...(last ? { lastLesson: last.id, lessonAt: last.minimum + 1 } : {}) } } as LocalPlayProfile;
        return { fruit: fruitRef(level, draft, false, n) };
    }
    const saved = profile?.otherGardens?.recipes[level.id];
    if (saved?.ordinal === n && !(freshForest && level.worldId==='world.pet' && saved.version===13)) return { other: saved };
    const world=level.worldId==='world.pet'?'pet':'ocean',learned=COMPANION_LESSON_AT.map((at,i)=>({at,i})).filter(x=>x.at<n),last=learned[learned.length-1];
    const draft = { ...profile, levels: profile?.levels || {}, otherGardens: { version: 1, recipes: {},
        forestBridgeLearned: n > 4, forestBridgePracticed: n > 5,
        forestDevicesLearned: FOREST_FEATURES.reduce((mask, _, i) => n > 6 + i ? mask | (1 << i) : mask, 0),
        companionCourses:{[world]:{version:1,known:learned.reduce((m,x)=>m|(1<<x.i),0),...(last?{lessonAt:last.at,lastLesson:COMPANION_FEATURES[world][last.i]}:{})}},
        ...(level.worldId === 'world.pet' ? { forestVariety: previewVariety('pet', n - 1) } : { oceanVariety: previewVariety('ocean', n - 1) }) } } as LocalPlayProfile;
    return { other: newOtherGardenRef(level, draft, n) };
}

/** Only the isolated all-stage preview retires earlier previews generated with the wrong ordinal. */
export function migrateWorldRoutePreview(profile: LocalPlayProfile): string | undefined {
    const previous = migrateIntroWorldRoutes(profile), rescue = migrateForestRescue(profile), backup = previous || rescue;
    if (!profile || profile.schemaVersion !== 1) return backup;
    const invalid = new Set<string>();
    for (const state of [profile.fruitCampaign, profile.otherGardens]) if (state?.recipes && typeof state.recipes === 'object')
        for (const [id, ref] of Object.entries(state.recipes)) {
            const ordinal = worldRouteNumber(id);
            if (ordinal !== undefined && ref?.ordinal !== ordinal) { invalid.add(id); delete state.recipes[id]; }
        }
    if (!invalid.size) return backup;
    if (invalid.has(profile.activeRun?.context?.levelId || '')) profile.activeRun = null;
    if (profile.suspendedRuns) for (const [key, run] of Object.entries(profile.suspendedRuns))
        if (invalid.has(run?.context?.levelId)) delete profile.suspendedRuns[key];
    if (invalid.has(profile.initialBoard?.levelId || '')) delete profile.initialBoard;
    return backup || 'before-route-preview-stages';
}
