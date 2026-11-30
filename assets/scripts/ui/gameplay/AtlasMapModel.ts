import type { LocalPlayProfile } from '../../gameplay/application/LocalPlaySession';
import { GARDEN_WORLDS, gardenIsOpen, worldIsOpen } from '../../gameplay/levels/WorldCatalog';

export const ATLAS_WIDTH = 720;
export const ATLAS_HEIGHT = 7440;
export const ATLAS_LAYOUT_VERSION = 3;
export const ATLAS_REGIONS = [
    { theme: 'fruit', bottom: 0, height: 2160 },
    { theme: 'pet', bottom: 2640, height: 2160 },
    { theme: 'ocean', bottom: 5280, height: 2160 },
] as const;
export const ATLAS_TRANSITIONS = [
    { from: 'fruit', to: 'pet', bottom: 2160, height: 480, name: { zh: '花径入林', en: 'Woodland Passage' } },
    { from: 'pet', to: 'ocean', bottom: 4800, height: 480, name: { zh: '潮汐之门', en: 'Tidal Gateway' } },
] as const;
export const ATLAS_VISIT_KEY = 'guolianmeng.atlas.visit.v1';
export function clearAtlasVisit(storage: { removeItem(key: string): void }): void {
    try { storage.removeItem(ATLAS_VISIT_KEY); } catch { /* A view preference cannot roll back a completed archive reset. */ }
}
/** Positions on one continuous terrain, measured from its lower left. */
export const ATLAS_GARDENS = [
    { id: 'chapter.fruit.intro', x: 345, y: 720 },
    { id: 'chapter.fruit.advanced', x: 396, y: 1360 },
    { id: 'chapter.fruit.master', x: 331, y: 1900 },
    { id: 'chapter.pet.intro', x: 345, y: 3360 },
    { id: 'chapter.pet.advanced', x: 396, y: 3960 },
    { id: 'chapter.pet.master', x: 331, y: 4540 },
    { id: 'chapter.ocean.intro', x: 345, y: 5980 },
    { id: 'chapter.ocean.advanced', x: 396, y: 6530 },
    { id: 'chapter.ocean.master', x: 331, y: 7080 },
];

export function atlasThemeAt(_x: number, y: number): 'fruit' | 'pet' | 'ocean' {
    if (y >= ATLAS_REGIONS[2].bottom) return 'ocean';
    if (y >= ATLAS_REGIONS[1].bottom) return 'pet';
    return 'fruit';
}
export function atlasRegions(profile: LocalPlayProfile) {
    return GARDEN_WORLDS.map(world => {
        const revealed = worldIsOpen(world, profile);
        return { world, revealed, gardens: revealed ? world.districts.map(garden => ({
            garden, open: gardenIsOpen(garden, profile),
        })) : [] };
    });
}
export function discoveryBatch(profile: LocalPlayProfile) {
    const pending = profile.discoveries?.pending || [];
    return atlasRegions(profile).filter(r => r.revealed).flatMap(({ world, gardens }) => {
        const newlyOpened = gardens.filter(g => g.open && pending.includes(g.garden.id)).map(g => g.garden);
        return pending.includes(world.id) || newlyOpened.length ? [{ world, newRegion: pending.includes(world.id), gardens: newlyOpened }] : [];
    });
}
