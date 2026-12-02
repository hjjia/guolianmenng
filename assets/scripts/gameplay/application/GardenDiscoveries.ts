import { FRUIT_APPEARANCES } from '../../themes/FruitAppearances';
import { PET_APPEARANCES } from '../../themes/PetAppearances';
import { OCEAN_APPEARANCES } from '../../themes/OceanAppearances';
import type { GrowthWorld } from './GrowthCatalog';
import type { LocalPlayProfile, LevelRecord } from './LocalPlaySession';
import { worldRouteGarden, worldRouteLevelId } from '../levels/WorldRoutes';
import { parseGardenLevelId } from '../levels/WorldCatalog';

interface AlbumSpecies { id: string; name: string; english: string; }

// Receipts identify species by slot. Preserve the original five, then append the rest in catalogue order.
function albumOrder(catalog: readonly AlbumSpecies[], first: readonly string[], names: Record<string, string> = {}): AlbumSpecies[] {
    const byId = new Map(catalog.map(species => [species.id, species]));
    const opening = first.map(id => {
        const species = byId.get(id);
        if (!species) throw new Error('缺少图鉴物种：' + id);
        return names[id] ? { ...species, name: names[id] } : species;
    });
    return [...opening, ...catalog.filter(species => !first.includes(species.id))];
}

const gardens: Record<GrowthWorld, AlbumSpecies[]> = {
    'world.fruit': albumOrder(FRUIT_APPEARANCES, ['apple', 'strawberry', 'blueberry', 'watermelon', 'starfruit']),
    'world.pet': albumOrder(PET_APPEARANCES, ['rabbit', 'squirrel', 'fox', 'hedgehog', 'raccoon'], { rabbit: '小兔', fox: '小狐' }),
    'world.ocean': albumOrder(OCEAN_APPEARANCES, ['clownfish', 'seahorse', 'sea_turtle', 'manta_ray', 'dolphin']),
};
const openingCosts = [1, 1, 2, 3, 5] as const;
const starterCount = 2;
const DISCOVERY_GROUP_SIZE = 5;
const DISCOVERY_GROUP_STARS = 12;

export type AlbumLegacy = Partial<Record<GrowthWorld, { held: number[]; credited: number }>>;
type AlbumProfile = Pick<LocalPlayProfile, 'levels' | 'albumLegacy'>;
export interface DiscoveryReward { pieces: number; slots: number[]; bonusStarsNeeded?: number; }
interface Group { cleared: number; stars: number; }

function groupAwards(group: Group): number {
    return group.cleared === DISCOVERY_GROUP_SIZE ? 1 + Number(group.stars >= DISCOVERY_GROUP_STARS) : 0;
}

function discoveryGroups(profile: AlbumProfile, world: GrowthWorld) {
    const groups = new Map<number, Group>(), route = worldRouteGarden(world);
    for (const [id, record] of Object.entries(profile.levels)) {
        const level = parseGardenLevelId(id);
        if (!record.clears || level?.gardenId !== route) continue;
        const index = Math.floor((level.stage - 1) / DISCOVERY_GROUP_SIZE);
        const group = groups.get(index) || { cleared: 0, stars: 0 };
        group.cleared++;
        group.stars += record.bestStars;
        groups.set(index, group);
    }
    return groups;
}

function earnedPieces(groups: Map<number, Group>): number {
    let pieces = 0;
    for (const group of groups.values()) pieces += groupAwards(group);
    return pieces;
}

// Snapshot only the previous fixed-level awards. New victories always use group results.
export function prepareAlbumLegacy(profile: LocalPlayProfile): void {
    if (profile.albumLegacy !== undefined) return;
    const legacy: AlbumLegacy = {};
    const formerSources = [[3, 4], [6, 8, 10], [12, 14, 16, 18, 20]];
    for (const world of Object.keys(gardens) as GrowthWorld[]) {
        const held = formerSources.map(stages => stages.filter(n => profile.levels[worldRouteLevelId(world, n)]?.clears).length);
        const total = held.reduce((sum, n) => sum + n, 0);
        if (total) legacy[world] = { held, credited: Math.min(total, earnedPieces(discoveryGroups(profile, world))) };
    }
    profile.albumLegacy = legacy;
}

export function validAlbumLegacy(legacy: AlbumLegacy | undefined): boolean {
    if (legacy === undefined) return true;
    return !!legacy && typeof legacy === 'object' && !Array.isArray(legacy) && Object.entries(legacy).every(([world, entry]) =>
        Object.prototype.hasOwnProperty.call(gardens, world) && entry && Array.isArray(entry.held)
        && entry.held.length === openingCosts.length - starterCount
        && entry.held.every((n, i) => Number.isInteger(n) && n >= 0 && n <= openingCosts[starterCount + i])
        && Number.isInteger(entry.credited) && entry.credited >= 0 && entry.credited <= entry.held.reduce((sum, n) => sum + n, 0));
}

export function gardenAlbum(profile: AlbumProfile, world: GrowthWorld) {
    return albumRows(profile, world, earnedPieces(discoveryGroups(profile, world)));
}

function albumRows(profile: AlbumProfile, world: GrowthWorld, groupPieces: number, omitStarter?: number) {
    const legacy = profile.albumLegacy?.[world];
    let pieces = Math.max(0, groupPieces - (legacy?.credited || 0));
    return gardens[world].map((species, index) => {
        const total = openingCosts[Math.min(index, openingCosts.length - 1)], starter = index < starterCount ? index + 1 : undefined;
        let held = legacy?.held[index - starterCount] || 0;
        if (starter) held = Number(starter !== omitStarter && !!profile.levels[worldRouteLevelId(world, starter)]?.clears);
        else {
            const applied = Math.min(total - held, pieces);
            held += applied;
            pieces -= applied;
        }
        const owned = held === total;
        return { starter, held, total, owned, name: owned ? species.name : '神秘收藏', en: owned ? species.english : 'Mystery discovery',
            art: owned ? 'species:' + world.slice(6) + '/' + species.id : 'AT-GIFT-CLOSED' };
    });
}

// Called after a main-line victory updates the record. All other records are identical on both sides of this settlement.
export function settledDiscovery(profile: AlbumProfile, world: GrowthWorld, stage: number, previous?: LevelRecord): DiscoveryReward | undefined {
    const current = profile.levels[worldRouteLevelId(world, stage)];
    if (!current?.clears || (previous?.clears && previous.bestStars >= current.bestStars)) return;
    const groups = discoveryGroups(profile, world);
    const group = groups.get(Math.floor((stage - 1) / DISCOVERY_GROUP_SIZE))!;
    const firstClear = !previous?.clears;
    const beforeGroup = { cleared: group.cleared - Number(firstClear), stars: group.stars - current.bestStars + (previous?.bestStars || 0) };
    const groupGain = groupAwards(group) - groupAwards(beforeGroup);
    const newStarter = firstClear && stage <= starterCount;
    const pieces = groupGain + Number(newStarter);
    if (!pieces) return;
    const earned = earnedPieces(groups);
    const after = albumRows(profile, world, earned);
    const before = albumRows(profile, world, earned - groupGain, newStarter ? stage : undefined);
    const slots = after.map((row, i) => row.held > before[i].held ? i : -1).filter(i => i >= 0);
    if (slots.length) return { pieces, slots, ...(groupGain && group.stars < DISCOVERY_GROUP_STARS ? {bonusStarsNeeded: DISCOVERY_GROUP_STARS - group.stars} : {}) };
}

export function validDiscoveryReward(reward: DiscoveryReward, world: string): boolean {
    const catalog = Object.prototype.hasOwnProperty.call(gardens, world) && gardens[world as GrowthWorld];
    return !!catalog && !!reward && Number.isInteger(reward.pieces) && reward.pieces >= 1 && reward.pieces <= 3
        && (reward.bonusStarsNeeded === undefined || Number.isInteger(reward.bonusStarsNeeded)
            && reward.bonusStarsNeeded >= 1 && reward.bonusStarsNeeded <= DISCOVERY_GROUP_STARS - DISCOVERY_GROUP_SIZE)
        && Array.isArray(reward.slots) && reward.slots.length >= 1 && reward.slots.length <= reward.pieces
        && reward.slots.every((slot, i) => Number.isInteger(slot) && slot >= 0 && slot < catalog.length && (!i || reward.slots[i - 1] < slot));
}

/** Suggest the earliest outstanding reward, or show the group just played on a victory. */
export function discoveryHint(profile: AlbumProfile, world: GrowthWorld, starter?: number, en = false, stage?: number): string {
    if (starter) return en ? 'Clear level ' + starter + ' to discover' : '首通第 ' + starter + ' 关即可点亮';
    const groups = discoveryGroups(profile, world);
    let index = stage ? Math.floor((stage - 1) / DISCOVERY_GROUP_SIZE) : 0;
    while (groups.has(index) && groupAwards(groups.get(index)!) === 2) index++;
    const group = groups.get(index) || { cleared: 0, stars: 0 };
    const first = index * DISCOVERY_GROUP_SIZE + 1, last = first + DISCOVERY_GROUP_SIZE - 1;
    const range = (en ? 'Lv ' : '第') + first + '–' + last + (en ? ' · ' : '关 · ');
    if (group.cleared === DISCOVERY_GROUP_SIZE) {
        const missing = DISCOVERY_GROUP_STARS - group.stars;
        return range + (en ? 'Earn ' + missing + ' more ★ for 1 piece' : '再补 ' + missing + ' 星得 1 片');
    }
    return range + (en ? group.cleared + '/' + DISCOVERY_GROUP_SIZE + ' cleared · ' + group.stars + '/' + DISCOVERY_GROUP_STARS + '★ · 1 piece each'
        : '已过 ' + group.cleared + '/' + DISCOVERY_GROUP_SIZE + '，已得 ' + group.stars + '/' + DISCOVERY_GROUP_STARS + ' 星，各奖1片');
}

export function discoveryGroupRule(en = false): string {
    return en ? 'Clear all ' + DISCOVERY_GROUP_SIZE + ' for 1 piece; reach ' + DISCOVERY_GROUP_STARS + '★ for another'
        : '每 ' + DISCOVERY_GROUP_SIZE + ' 关全过得 1 片，历史最高星合计满 ' + DISCOVERY_GROUP_STARS + ' 星再得 1 片';
}
