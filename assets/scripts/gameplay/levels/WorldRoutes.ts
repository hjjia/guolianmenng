import type { LocalPlayProfile } from '../application/LocalPlaySession';
import { gardenDistrict, gardenLevelId, gardenWorld, parseGardenLevelId } from './WorldCatalog';

/** V1 aliases are readable history; V2 progress uses only the world's original intro route. */
export type WorldRouteState = { version: 1; aliases: Record<string, string> } | { version: 2 };
export function worldRouteGarden(id: string): string {
    const world = id.startsWith('world.') ? gardenWorld(id) : gardenWorld(gardenDistrict(id)?.worldId);
    if (!world) throw new Error('未知大园。');
    return `chapter.${world.themeId}.intro`;
}
export function isWorldRouteLevel(id: string): boolean {
    const parsed = parseGardenLevelId(id);
    return !!parsed && gardenDistrict(parsed.gardenId).tier === 'intro';
}
export function isRetiredGardenLevel(id: string): boolean {
    return !!parseGardenLevelId(id) && !isWorldRouteLevel(id);
}
export function worldRouteLevelId(id: string, number: number, _profile?: LocalPlayProfile): string {
    return gardenLevelId(worldRouteGarden(id), number);
}
export function worldRouteNumber(id: string, _profile?: LocalPlayProfile): number | undefined {
    return isWorldRouteLevel(id) ? parseGardenLevelId(id)!.stage : undefined;
}
export function worldRouteClears(id: string, profile?: Pick<LocalPlayProfile, 'levels'>): number {
    const root = worldRouteGarden(id);
    return Object.entries(profile?.levels || {}).filter(([levelId, record]) =>
        parseGardenLevelId(levelId)?.gardenId === root && record?.clears > 0).length;
}
export function worldRouteFrontier(id: string, profile: LocalPlayProfile): number {
    const root = worldRouteGarden(id);
    let number = 1;
    while (profile.levels[gardenLevelId(root, number)]?.clears) number++;
    return number;
}
export function worldReadyBattle(id: string, profile: LocalPlayProfile) {
    const root = worldRouteGarden(id), current = profile.pendingBattle || profile.activeRun;
    return [current, profile.pendingMainBattle, ...(profile.pendingGardenBattles || []), ...Object.values(profile.suspendedRuns || {})]
        .find(candidate => candidate?.board.status === 'ready' && !candidate.context.side &&
            candidate.context.chapterId === root && isWorldRouteLevel(candidate.context.levelId));
}
export function worldContinueId(id: string, profile: LocalPlayProfile): string {
    return worldReadyBattle(id,profile)?.context.levelId || worldRouteLevelId(id, worldRouteFrontier(id,profile));
}
export function prepareWorldRoutes(profile: LocalPlayProfile): void {
    profile.worldRoutes = { version: 2 };
}
export function validWorldRoutes(value: WorldRouteState | undefined): boolean {
    if (value === undefined) return true;
    if (value?.version === 2) return !Object.prototype.hasOwnProperty.call(value, 'aliases');
    if (!value || value.version !== 1 || !value.aliases || typeof value.aliases !== 'object' || Array.isArray(value.aliases)) return false;
    const ids = Object.values(value.aliases);
    return new Set(ids).size === ids.length && Object.entries(value.aliases).every(([key, id]) => {
        const target = parseGardenLevelId(key), source = typeof id === 'string' && parseGardenLevelId(id);
        return !!target && !!source && gardenDistrict(target.gardenId).tier === 'intro'
            && gardenDistrict(source.gardenId).tier !== 'intro' && worldRouteGarden(source.gardenId) === target.gardenId;
    });
}
