import { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } from './LocalPlaySession';
import type { LocalStoragePort } from './LocalPlaySession';
import { LOCAL_CAMPAIGN } from '../levels/LocalLevelCatalog';
import { GARDEN_WORLDS, earnedGardenAccess, gardenDistrict } from '../levels/WorldCatalog';
import { GARDEN_MATERIAL_UNLOCK_CLEARS, gardenMaterialClears, gardenMaterialsUnlocked } from './GardenMaterialAccess';
import { worldRouteGarden } from '../levels/WorldRoutes';

export const GARDEN_PREVIEW_BACKUP_KEY = 'guolianmeng.local.preview.before-garden-access.v1';
export const GARDEN_MATERIAL_PREVIEW_BACKUP_KEY = 'guolianmeng.local.preview.before-material-access.v1';
/** Local browser DEBUG entry; optional collection fixtures preserve recorded levels, running boards and balances. */
export function openLocalGardens(storage: LocalStoragePort, href: string): {
    href: string; gardenId: string; experience: number; openGardens: number; ticket: string; report?: string;
    materialClears: Record<string, number>; materialsUnlocked: boolean;
} | null {
    const url = new URL(href);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
        || url.searchParams.get('unlockGardens') !== '1') return null;
    const raw = storage.getItem(LOCAL_PLAY_SAVE_KEY);
    const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN), profile = app.snapshot();
    const level = Math.max(...GARDEN_WORLDS.map(w => w.unlockLevel));
    const required = 30 * level * (level - 1);
    const before = JSON.stringify(profile), collectMaterials = url.searchParams.get('collectMaterials') === '1';
    profile.character.experience = Math.max(profile.character.experience, required);
    if (collectMaterials) {
        const running = new Set([profile.activeRun, ...Object.values(profile.suspendedRuns || {})]
            .filter(run => run?.board.status === 'ready').map(run => run!.context.levelId));
        for (const world of GARDEN_WORLDS) {
            let missing = Math.max(0, GARDEN_MATERIAL_UNLOCK_CLEARS - gardenMaterialClears(profile, world.id));
            for (let stage = 1; missing > 0; stage++) {
                const id = world.themeId + '.intro.' + String(stage).padStart(3, '0');
                if (profile.levels[id] || running.has(id)) continue;
                profile.levels[id] = { clears: 1, bestScore: 0, bestStars: 1 };
                missing--;
            }
        }
    }
    if (JSON.stringify(profile) !== before) {
        if (raw && storage.getItem(GARDEN_PREVIEW_BACKUP_KEY) === null) storage.setItem(GARDEN_PREVIEW_BACKUP_KEY, raw);
        if (collectMaterials && raw && storage.getItem(GARDEN_MATERIAL_PREVIEW_BACKUP_KEY) === null)
            storage.setItem(GARDEN_MATERIAL_PREVIEW_BACKUP_KEY, raw);
        storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    }
    const requested = url.searchParams.get('previewGarden') || 'chapter.pet.intro';
    const gardenId = gardenDistrict(requested) ? worldRouteGarden(requested) : 'chapter.pet.intro';
    const ticket = url.searchParams.get('unlockTicket') || '';
    let report: string | undefined;
    try {
        const target = new URL(url.searchParams.get('unlockReport') || '');
        if (target.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(target.hostname)
            && target.pathname === '/garden-preview-receipt') report = target.href;
    } catch { /* Optional local acknowledgement. */ }
    for (const key of ['unlockGardens', 'collectMaterials', 'previewGarden', 'unlockTicket', 'unlockReport', 'orchardTest', 'gardenTest']) url.searchParams.delete(key);
    return { href: url.href, gardenId, experience: profile.character.experience,
        materialClears: Object.fromEntries(GARDEN_WORLDS.map(w => [w.id, gardenMaterialClears(profile, w.id)])),
        materialsUnlocked: GARDEN_WORLDS.every(w => gardenMaterialsUnlocked(profile, w.id)),
        openGardens: GARDEN_WORLDS.filter(w => earnedGardenAccess(w.districts[0], profile)).length, ticket, ...(report ? { report } : {}) };
}
