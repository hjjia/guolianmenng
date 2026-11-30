import type { LocalPlayProfile } from './LocalPlaySession';
import { gardenWorld } from '../levels/WorldCatalog';
import { worldRouteClears } from '../levels/WorldRoutes';

export const GARDEN_MATERIAL_UNLOCK_CLEARS = 20;
/** Only the original first garden advances workshop access and world milestones. */
export function gardenMaterialClears(profile: Pick<LocalPlayProfile, 'levels'>, worldId: string): number {
    return gardenWorld(worldId) ? worldRouteClears(worldId, profile) : 0;
}
export const gardenMaterialsUnlocked = (profile: Pick<LocalPlayProfile, 'levels'>, worldId: string): boolean =>
    gardenMaterialClears(profile, worldId) >= GARDEN_MATERIAL_UNLOCK_CLEARS;
/** Battle entry checks permanent or XP access. Earning has no separate clear-count gate. */
export const gardenMaterialDropsUnlocked = (_profile:LocalPlayProfile,worldId:string):boolean => !!gardenWorld(worldId);
