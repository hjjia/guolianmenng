import { LOCAL_PLAY_SAVE_KEY, LocalStoragePort } from '../../gameplay/application/LocalPlaySession';
import { readStoredProfile } from '../../gameplay/application/ProfileRepository';
import { GARDEN_WORLDS, GardenProgress, gardenIsOpen, worldIsOpen, parseGardenLevelId } from '../../gameplay/levels/WorldCatalog';
import { rememberWorldUnlocks, validWorldUnlocks } from '../../gameplay/application/WorldUnlocks';

export type ParkTheme = 'fruit' | 'forest' | 'ocean';
export const PARK_THEMES: Record<ParkTheme, { worldId: string; configUuid: string }> = {
    fruit: { worldId: 'world.fruit', configUuid: '9c27b54f-0f6a-5131-81f7-e34ebd4c65b9' },
    forest: { worldId: 'world.pet', configUuid: 'd2f191b5-6827-50bb-ab45-8f8d1ad92ae9' },
    ocean: { worldId: 'world.ocean', configUuid: '1bdaedd8-7089-5254-802b-cd92627dff89' },
};
export interface ParkMapConfig {
    worldId: string; name: string;
    main: string; mainUuid: string; future: string; futureUuid: string;
    entries: { gardenId: string; name: string; iconOpen: string; iconOpenUuid: string;
        iconLocked: string; iconLockedUuid: string }[];
}
export interface ParkProgress extends GardenProgress { }

/** Read only the progress projection; map previews never migrate or write gameplay saves. */
export function readParkProgress(storage: Pick<LocalStoragePort, 'getItem'>): ParkProgress {
    const saved = readStoredProfile(storage, LOCAL_PLAY_SAVE_KEY);
    if (saved === null) return {levels:{}};
    const profile = JSON.parse(saved);
    if (!profile || profile.schemaVersion !== 1 || !profile.levels
        || typeof profile.levels !== 'object' || Array.isArray(profile.levels)) throw new Error('关卡进度无法读取。');
    const records: ParkProgress['levels'] = {};
    for (const id of Object.keys(profile.levels)) {
        if(!parseGardenLevelId(id))continue;
        const record = profile.levels[id];
        if (record === undefined) continue;
        if (!record || !Number.isSafeInteger(record.clears) || record.clears < 0) throw new Error('关卡进度无法读取：' + id);
        records[id] = { clears: record.clears };
    }
    const experience=profile.character?.experience ?? 0;
    if(!Number.isSafeInteger(experience)||experience<0)throw new Error('探险经验无法读取。');
    if (!validWorldUnlocks(profile.worldUnlocks)) throw new Error('大园解锁记录无法读取。');
    const progress: ParkProgress = {levels:records,character:{experience},
        ...(profile.worldUnlocks ? {worldUnlocks:JSON.parse(JSON.stringify(profile.worldUnlocks))} : {})};
    const known = profile.discoveries?.known;
    rememberWorldUnlocks(progress, Array.isArray(known) && known.every(id => typeof id === 'string') ? known : []);
    return progress;
}

export function parkAvailability(theme: ParkTheme, progress: ParkProgress): { open: boolean; gardens: boolean[]; hint: string } {
    const world = GARDEN_WORLDS.find(item => item.id === PARK_THEMES[theme].worldId)!;
    const open=worldIsOpen(world,progress);
    return { open,
        gardens: world.districts.map(item => gardenIsOpen(item, progress)),
        hint: open ? '已开放' : `${world.unlockCoins}金币解锁，或探险${world.unlockLevel}级免费开放` };
}

/** Reject mismatched artwork before replacing anything on screen. */
export function validateParkConfig(value: unknown, theme: ParkTheme): ParkMapConfig {
    const config = value as ParkMapConfig;
    const world = GARDEN_WORLDS.find(item => item.id === PARK_THEMES[theme].worldId)!;
    if (!config || config.worldId !== world.id || typeof config.name !== 'string'
        || !Array.isArray(config.entries) || config.entries.length !== 3) throw new Error('大园配置不匹配：' + theme);
    const strings: unknown[] = [config.main, config.mainUuid, config.future, config.futureUuid];
    config.entries.forEach((entry, index) => {
        if (!entry || entry.gardenId !== world.districts[index].id) throw new Error('小园顺序不匹配：' + theme);
        strings.push(entry.name, entry.iconOpen, entry.iconOpenUuid, entry.iconLocked, entry.iconLockedUuid);
    });
    if (strings.some(item => typeof item !== 'string' || !item.length)) throw new Error('大园素材配置缺失：' + theme);
    return config;
}
