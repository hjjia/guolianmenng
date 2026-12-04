import { isAvatarId, avatarOwned } from '../../../gameplay/application/GardenWorkshop';
import type { AvatarId } from '../../../gameplay/application/GardenWorkshop';
import { LOCAL_PLAY_SAVE_KEY } from '../../../gameplay/application/LocalPlaySession';
import type { LocalStoragePort } from '../../../gameplay/application/LocalPlaySession';
import { GARDEN_WORLDS, GARDEN_PLAYTEST, GARDEN_PLAYTEST_SAVE_KEY } from '../../../gameplay/levels/WorldCatalog';
import type { GameLanguage } from '../GameText';
import type { GrowthCosmeticId } from '../../../gameplay/application/GrowthCatalog';
import { growthCosmetics } from '../../../gameplay/application/GrowthCatalog';
import { validBattleLessonKey } from '../../../gameplay/application/BattleLessons';
import type { WorldExperienceReminderState } from '../../../gameplay/application/WorldExperience';
export function portraitChoiceKey(profile: { game_id: string; player_id: string }): string {
    return 'guolianmeng.avatar-source.v1:' + profile.game_id + ':' + profile.player_id;
}
export const SETTINGS_KEY = 'guolianmeng.ui.preferences.v1';
export interface AdventurePreferences extends WorldExperienceReminderState {
    language: GameLanguage;
    sound: boolean;
    vibration: boolean;
    avatar: AvatarId;
    avatarFrame?:GrowthCosmeticId;
    profileBackground?:GrowthCosmeticId;
    introRunId: string;
    resultRunId: string;
    gloveSeen: boolean;
    guideSeen: boolean;
    battleGuideSeen: boolean;
    seenBattleLessons: string[];
    location: 'game' | 'map';
    gardenMapHintSeen?: boolean;
    homeWorldId?: string;
    mapWorldId: string;
    mapDistrictId: string;
}
export function defaultPreferences(): AdventurePreferences {
    return { language: 'zh', sound: true, vibration: true, avatar: 'boy', introRunId: '', resultRunId: '', gloveSeen: false, guideSeen: false, battleGuideSeen: false, seenBattleLessons: [],
        location: 'map', mapWorldId: '', mapDistrictId: '' };
}
/** Preferences can recover independently; gameplay archives remain application-owned. */
export function loadPreferences(storage: LocalStoragePort): AdventurePreferences {
    const value = defaultPreferences();
    try {
        const saved = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}');
        if (saved.language === 'zh' || saved.language === 'en')
            value.language = saved.language;
        if (typeof saved.sound === 'boolean')
            value.sound = saved.sound;
        if (typeof saved.vibration === 'boolean') value.vibration = saved.vibration;
        // Existing players who already entered battle do not receive a first-entry tutorial again.
        value.battleGuideSeen = typeof saved.battleGuideSeen === 'boolean' ? saved.battleGuideSeen
            : saved.guideSeen === true || typeof saved.introRunId === 'string' && saved.introRunId.length > 0;
        if(Array.isArray(saved.seenBattleLessons))value.seenBattleLessons=Array.from(new Set<string>(saved.seenBattleLessons.filter(validBattleLessonKey)));
        if(typeof saved.worldExperienceInviteSeen==='boolean')value.worldExperienceInviteSeen=saved.worldExperienceInviteSeen;
        if(typeof saved.worldExperienceInviteDay==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(saved.worldExperienceInviteDay))value.worldExperienceInviteDay=saved.worldExperienceInviteDay;
        if(Array.isArray(saved.worldExperienceVisits))value.worldExperienceVisits=Array.from(new Set(saved.worldExperienceVisits.filter((world:unknown)=>world==='world.pet'||world==='world.ocean')));
        const selectedAvatar = GARDEN_PLAYTEST.samples ? saved.playtestAvatar || (saved.avatar === 'girl' ? 'girl' : 'boy') : saved.avatar;
        if (isAvatarId(selectedAvatar)) {
            const key = GARDEN_PLAYTEST.samples ? GARDEN_PLAYTEST_SAVE_KEY : LOCAL_PLAY_SAVE_KEY;
            const owner = selectedAvatar === 'boy' || selectedAvatar === 'girl' ? {} : JSON.parse(storage.getItem(key) || '{}');
            if (avatarOwned(owner, selectedAvatar)) value.avatar = selectedAvatar;
        }
        if(saved.avatarFrame||saved.profileBackground){
            const owner=JSON.parse(storage.getItem(GARDEN_PLAYTEST.samples?GARDEN_PLAYTEST_SAVE_KEY:LOCAL_PLAY_SAVE_KEY)||'{}'),owned=owner.growth?.cosmetics;
            if(Array.isArray(owned))for(const key of ['avatarFrame','profileBackground'] as const){const c=growthCosmetics.find(c=>c.id===saved[key]);if(c&&owned.includes(c.id)&&(key==='avatarFrame'?c.kind==='frame':c.kind==='background'))value[key]=c.id;}
        }
        if (typeof saved.introRunId === 'string')
            value.introRunId = saved.introRunId;
        if (typeof saved.resultRunId === 'string')
            value.resultRunId = saved.resultRunId;
        value.gloveSeen = saved.gloveSeen === true;
        if (typeof saved.guideSeen === 'boolean')
            value.guideSeen = saved.guideSeen;
        if (saved.location === 'game' || saved.location === 'map')
            value.location = saved.location;
        if (saved.gardenMapHintSeen === true) value.gardenMapHintSeen = true;
        if (GARDEN_WORLDS.some(world => world.id === saved.homeWorldId)) value.homeWorldId = saved.homeWorldId;
        if (typeof saved.mapWorldId === 'string' && GARDEN_WORLDS.some(world => world.id === saved.mapWorldId))
            value.mapWorldId = saved.mapWorldId;
        if (typeof saved.mapDistrictId === 'string' && GARDEN_WORLDS.some(world => world.districts.some(d => d.id === saved.mapDistrictId)))
            value.mapDistrictId = saved.mapDistrictId;
    }
    catch { /* Keep defaults without reading or replacing gameplay progress. */ }
    return value;
}
export function rememberGarden(value: AdventurePreferences, worldId: string, districtId: string): void {
    value.mapWorldId = worldId;
    value.mapDistrictId = districtId;
    delete value.homeWorldId;
}

export function savePreferences(storage: LocalStoragePort, value: AdventurePreferences): boolean {
    try {
        let previous: { avatar?: unknown; playtestAvatar?: unknown } = {};
        try { previous = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}') || {}; } catch { /* Recover only UI preferences. */ }
        const saved = GARDEN_PLAYTEST.samples
            ? { ...value, avatar: isAvatarId(previous.avatar) ? previous.avatar : 'boy', playtestAvatar: value.avatar }
            : isAvatarId(previous.playtestAvatar) ? { ...value, playtestAvatar: previous.playtestAvatar } : value;
        storage.setItem(SETTINGS_KEY, JSON.stringify(saved));
        return true;
    }
    catch (error) {
        console.warn('[GameplayScreen] 偏好设置暂时不能保存。', error);
        return false;
    }
}
