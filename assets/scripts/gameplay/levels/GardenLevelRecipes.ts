import { forestGardenRecipe, oceanGardenRecipe, prepareOtherGarden, forestGardenSample, oceanGardenSample } from './OtherGardenCampaign';
import type { LocalLevel } from './LocalLevelCatalog';
import type { LocalPlayProfile, PlayLevel } from '../application/LocalPlaySession';
import { fruitLevelRecipe, legacyFruitLevelRecipe } from './fruit/FruitLevelRecipes';
import { formalFruitRecipe, fruitRef, prepareFruitRecipe } from './fruit/FruitCampaign';
import { BROOK_CHAPTER, brookLevel } from './fruit/BrookCampaign';
import { GARDEN_PLAYTEST } from './WorldCatalog';

/** Each world owns its campaign policy and frozen recipe references. */
const campaigns: Record<string, {
    resolve(level: LocalLevel, profile?: LocalPlayProfile): LocalLevel;
    prepare(profile: LocalPlayProfile, level: PlayLevel): void;
}> = {
    'world.pet': { resolve: forestGardenRecipe, prepare: prepareOtherGarden },
    'world.ocean': { resolve: oceanGardenRecipe, prepare: prepareOtherGarden },
    'world.fruit': { resolve: (level, profile) => formalFruitRecipe(level, fruitRef(level, profile)), prepare: prepareFruitRecipe },
};
export function formalGardenLevelRecipe(level: LocalLevel, profile?: LocalPlayProfile): LocalLevel {
    // A published orchard recipe still owns its historical level and saved attempts.
    // Retired IDs still restore their original Brook content; the unified main route only creates intro IDs.
    if (level.chapterId === BROOK_CHAPTER && !profile?.fruitCampaign?.recipes[level.id]) return brookLevel(level);
    return Object.prototype.hasOwnProperty.call(campaigns, level.worldId) ? campaigns[level.worldId].resolve(level, profile) : level;
}
export function prepareGardenLevelRecipe(profile: LocalPlayProfile, level: PlayLevel): void {
    if (level.board.mechanic?.kind === 'brook-irrigation' && !level.fruit) return;
    if (Object.prototype.hasOwnProperty.call(campaigns, level.worldId)) campaigns[level.worldId].prepare(profile, level);
}

const recipes: Record<string, { current: (level: LocalLevel) => LocalLevel; legacy: (level: LocalLevel, assist?: number) => LocalLevel | undefined }> = {
    'world.pet': { current: forestGardenSample, legacy: level => level },
    'world.ocean': { current: oceanGardenSample, legacy: level => level },
    'world.fruit': { current: fruitLevelRecipe, legacy: legacyFruitLevelRecipe },
};

/** Garden catalog routing is explicit; each garden owns its recipes and authored progression. */
export function gardenLevelRecipe(level: LocalLevel, legacy = false, savedAssist?: number): LocalLevel | undefined {
    const recipe = Object.prototype.hasOwnProperty.call(recipes, level.worldId) ? recipes[level.worldId] : undefined;
    return recipe ? legacy ? recipe.legacy(level, savedAssist) : recipe.current(level) : level;
}
