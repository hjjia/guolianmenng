import type { LocalPlayProfile, PlayLevel } from './LocalPlaySession';
import { FRUIT_LESSONS, knowsFruit } from '../levels/fruit/FruitCampaign';
import { FOREST_FEATURES } from '../levels/OtherGardenCampaign';
import { parseGardenLevelId } from '../levels/WorldCatalog';
import { worldRouteClears } from '../levels/WorldRoutes';
import { companionCourse } from '../levels/CompanionCampaign';
import { companionFeatureBit } from '../levels/CompanionCandidates';

const keys = new Set(['fruit.basics', 'pet.basics', 'pet.rescue-vines', 'ocean.basics', 'pet.bridge',
    ...FRUIT_LESSONS.map(item => 'fruit.' + item.id), ...FOREST_FEATURES.map(id => 'pet.' + id),
    'ocean.reef', 'ocean.tide', 'ocean.shell', 'ocean.bubble', 'ocean.coral']);
export const validBattleLessonKey = (key: unknown): key is string => typeof key === 'string' && keys.has(key);

/** Explaining an unfamiliar rule is separate from difficulty, practice and appearance discovery. */
export function battleLessonKey(level: PlayLevel, profile: LocalPlayProfile): string | undefined {
    if (level.side || profile.levels[level.id]?.clears) return;
    const parsed = parseGardenLevelId(level.id);
    if (!parsed || !parsed.gardenId.endsWith('.intro')) return;
    if(level.companion?.recipe.lesson){const world=level.worldId==='world.pet'?'pet':'ocean',lesson=level.companion.recipe.lesson;
        return companionCourse(profile,world).known&companionFeatureBit(world,lesson)?undefined:world+'.'+lesson;}
    if(level.board.mechanic?.kind==='forest-rescue'&&level.board.mechanic.animals.some(animal=>animal.vines!==undefined))return 'pet.rescue-vines';
    if(level.companion)return parsed.stage===1&&worldRouteClears(level.worldId,profile)===0?level.worldId.slice(6)+'.basics':undefined;
    const fruit = level.fruit?.recipe.lesson;
    if (fruit && !knowsFruit(profile.fruitCampaign?.learned || 0, fruit)) return 'fruit.' + fruit;
    const forest = level.forestLesson;
    if (forest === 'bridge' && !profile.otherGardens?.forestBridgeLearned) return 'pet.bridge';
    const feature = FOREST_FEATURES.indexOf(forest as typeof FOREST_FEATURES[number]);
    if (feature >= 0 && !((profile.otherGardens?.forestDevicesLearned || 0) & (1 << feature))) return 'pet.' + forest;
    if (level.worldId === 'world.ocean') {
        const lesson = ({ 2: 'reef', 3: 'tide', 7: 'shell', 10: 'coral' } as Record<number, string>)[parsed.stage];
        if (lesson) return 'ocean.' + lesson;
    }
    if (parsed.stage === 1 && worldRouteClears(level.worldId, profile) === 0) return level.worldId.slice(6) + '.basics';
}
export function shouldExplainBattle(level: PlayLevel, profile: LocalPlayProfile, seen: readonly string[] = [], basicGuideSeen = false): boolean {
    const key = battleLessonKey(level, profile);
    return !!key && !seen.includes(key) && !(key === 'fruit.basics' && basicGuideSeen);
}
