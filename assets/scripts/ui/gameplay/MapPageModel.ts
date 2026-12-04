import { currentRunInfo } from '../../gameplay/application/DeferredBattle';
import type { LocalPlayProfile } from '../../gameplay/application/LocalPlaySession';
import { localLevel, recommendedLevel } from '../../gameplay/levels/LocalLevelCatalog';
import { GARDEN_PLAYTEST, GARDEN_WORLDS, currentGarden, gardenDistrict, gardenIsOpen, worldIsOpen } from '../../gameplay/levels/WorldCatalog';
import { PARK_THEMES, ParkTheme } from './ParkMapThemes';
import type { GameLanguage } from './GameText';
import type { AdventurePreferences } from './controllers/AdventurePreferences';
import { worldRouteGarden } from '../../gameplay/levels/WorldRoutes';

export interface MapDestination { theme: ParkTheme; worldId: string; gardenId: string; }
export function mapDestination(profile: LocalPlayProfile, worldId?: string): MapDestination {
    const canEnter = (id: string): boolean => {
        const level = localLevel(id,profile);
        return !!level && (GARDEN_PLAYTEST.unlockAll || (!level.prerequisiteLevelId || profile.levels[level.prerequisiteLevelId]?.clears > 0)
            && gardenIsOpen(gardenDistrict(level.chapterId), profile));
    };
    const active = currentRunInfo(profile)?.context.levelId;
    const next = recommendedLevel(profile.levels, canEnter, active, currentRunInfo(profile)?.board.status==='ready',profile);
    const world = GARDEN_WORLDS.find(item => item.id === (worldId || next.worldId));
    if (!world || !worldIsOpen(world, profile)) throw new Error('大园尚未开放。');
    const theme = (Object.keys(PARK_THEMES) as ParkTheme[]).find(key => PARK_THEMES[key].worldId === world.id)!;
    return { theme, worldId: world.id, gardenId: worldRouteGarden(world.id) };
}

/** Old releases could save a main run or clears without ever writing a garden preference. */
export function returningGarden(preferences: AdventurePreferences, profile?: LocalPlayProfile): string {
    const saved = preferences.homeWorldId || preferences.mapWorldId || preferences.mapDistrictId;
    if (saved) return worldRouteGarden(saved);
    if (profile) {
        const current = currentRunInfo(profile);
        const main = current?.context.side ? profile.pendingMainBattle || profile.suspendedRuns?.main : current;
        if (main && gardenDistrict(main.context.chapterId)) return worldRouteGarden(main.context.chapterId);
        // With only historical clears left, use the same recommendation as the map.
        return mapDestination({ ...profile, activeRun: null, pendingBattle: undefined }).gardenId;
    }
    return worldRouteGarden('world.fruit');
}

export function gardenGateHint(gardenId: string, profile: LocalPlayProfile, language: GameLanguage): string {
    const world = GARDEN_WORLDS.find(item => item.districts.some(garden => garden.id === gardenId));
    if (!world) throw new Error('未知小园。');
    if(worldIsOpen(world,profile)) return language==='en'?'Open':'已开放';
    const level = world.unlockLevel;
    if (!world.unlockCoins) return language === 'en' ? `Explorer level ${level}: unlock for free` : `探险等级达到 ${level} 级免费开放`;
    return language === 'en' ? `Unlock for ${world.unlockCoins} coins, or free at explorer level ${level}`
        : `${world.unlockCoins}金币解锁，或探险${level}级免费开放`;
}
