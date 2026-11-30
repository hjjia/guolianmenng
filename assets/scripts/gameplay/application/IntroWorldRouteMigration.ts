import type { LocalPlayProfile } from './LocalPlaySession';
import { isRetiredGardenLevel, validWorldRoutes, worldRouteClears } from '../levels/WorldRoutes';
import { natural, STAMINA, validStamina } from './Stamina';
import { GARDEN_APPEARANCE_RULES, rebaseAppearanceVarietyClock } from '../levels/AppearanceVariety';
import { validFruitVariety } from '../levels/fruit/FruitVariety';
import { validForestVariety } from '../levels/forest/ForestVariety';
import { validOceanVariety } from '../levels/ocean/OceanVariety';

export const INTRO_ROUTE_BACKUP_SUFFIX = 'before-intro-routes-v2';
export const ROUTE_CLOCK_BACKUP_SUFFIX = 'before-route-clocks-v1';
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Draft-only migration. The repository backs up original bytes when a later command commits. */
export function migrateIntroWorldRoutes(profile: LocalPlayProfile): string | undefined {
    if (!object(profile) || profile.schemaVersion !== 1 || !validWorldRoutes(profile.worldRoutes)) return;
    let changed = profile.worldRoutes?.version !== 2;
    const refunded = new Set<string>(), removed = new Set<string>();
    const discard = (value: unknown): boolean => {
        if (!object(value) || !object(value.context) || value.context.side
            || typeof value.context.levelId !== 'string' || !isRetiredGardenLevel(value.context.levelId)) return false;
        changed = true;
        const runId = value.context.runId;
        const status = object(value.board) ? value.board.status : undefined;
        const usedBoosters = object(value.boostersUsed) ? value.boostersUsed : {};
        if (typeof runId === 'string') removed.add(runId);
        // Finished results retain their paid assets. Only an abandoned, unsettled attempt is compensated.
        if (typeof runId === 'string' && !refunded.has(runId) && !value.settlement && !value.lossFinalized
            && (status === 'ready' || status === 'lost')) {
            refunded.add(runId);
            if (object(profile.inventory)) for (const id of ['hammer', 'shuffle', 'hint'] as const) {
                const used = id === 'hint' ? value.hintSequence : usedBoosters[id];
                if (natural(used) && natural(profile.inventory[id]) && natural(profile.inventory[id] + used))
                    profile.inventory[id] += used;
            }
            if (value.lifeDebit === 1 && !value.lifeRefunded && profile.stamina && validStamina(profile.stamina))
                profile.stamina.lives = Math.min(STAMINA.maximum, profile.stamina.lives + 1);
        }
        return true;
    };
    if (discard(profile.activeRun)) profile.activeRun = null;
    if (object(profile.suspendedRuns)) for (const [key, run] of Object.entries(profile.suspendedRuns))
        if (discard(run)) delete profile.suspendedRuns[key];
    if (typeof profile.initialBoard?.levelId === 'string' && isRetiredGardenLevel(profile.initialBoard.levelId)) {
        delete profile.initialBoard; changed = true;
    }
    if (profile.adRewards?.pending?.placement === 'continue' && removed.has(profile.adRewards.pending.runId!))
        delete profile.adRewards.pending;
    for (const campaign of [profile.fruitCampaign, profile.otherGardens]) if (object(campaign?.recipes))
        for (const id of Object.keys(campaign!.recipes)) if (isRetiredGardenLevel(id)) {
            delete campaign!.recipes[id]; changed = true;
        }
    let clocksChanged = false;
    if (object(profile.levels)) {
        const fruitClears = worldRouteClears('world.fruit', profile);
        // V2 archives can already contain clocks copied from the former branches.
        // Keep ownership, learned rules and per-attempt references; rebase permanent scheduling only.
        if (profile.fruitCampaign && natural(profile.fruitCampaign.lessonAt) && profile.fruitCampaign.lessonAt > fruitClears) {
            profile.fruitCampaign.lessonAt = fruitClears; clocksChanged = true;
        }
        const fruit = profile.fruitCampaign?.variety, forest = profile.otherGardens?.forestVariety, ocean = profile.otherGardens?.oceanVariety;
        if (fruit && validFruitVariety(fruit)) clocksChanged = rebaseAppearanceVarietyClock(fruit, fruitClears, GARDEN_APPEARANCE_RULES) || clocksChanged;
        if (forest && validForestVariety(forest)) clocksChanged = rebaseAppearanceVarietyClock(forest, worldRouteClears('world.pet', profile), GARDEN_APPEARANCE_RULES) || clocksChanged;
        if (ocean && validOceanVariety(ocean)) clocksChanged = rebaseAppearanceVarietyClock(ocean, worldRouteClears('world.ocean', profile), GARDEN_APPEARANCE_RULES) || clocksChanged;
    }
    if (!changed && !clocksChanged) return;
    profile.worldRoutes = { version: 2 };
    return changed ? INTRO_ROUTE_BACKUP_SUFFIX : ROUTE_CLOCK_BACKUP_SUFFIX;
}
