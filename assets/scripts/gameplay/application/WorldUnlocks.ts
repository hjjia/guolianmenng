import { GARDEN_WORLDS, earnedWorldAccess, journeyExperience, parseGardenLevelId } from '../levels/WorldCatalog';
import type { GardenProgress } from '../levels/WorldCatalog';
import type { LocalPlayProfile } from './LocalPlaySession';

/** Permanent access, whether bought, earned through XP, or retained from an older archive. */
export interface WorldUnlockState { version: 1; opened: string[]; nextSequence: number; }
export interface WorldUnlockQuote { version: 1; worldId: string; coins: number; sequence: number; }
export interface WorldUnlockStatus {
    worldId: string; open: boolean; unlockLevel: number; currentLevel: number;
    coins: number; balance: number; missingCoins: number; canPurchase: boolean; quote: WorldUnlockQuote;
}
const paidWorld = (id: string): boolean => GARDEN_WORLDS.some(world => world.id === id && world.unlockCoins > 0);
const natural = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

export function validWorldUnlocks(value: WorldUnlockState | undefined): boolean {
    return value === undefined || !!value && value.version === 1 && natural(value.nextSequence) && value.nextSequence > 0
        && Array.isArray(value.opened) && value.opened.length <= GARDEN_WORLDS.filter(w => w.unlockCoins > 0).length
        && new Set(value.opened).size === value.opened.length && value.opened.every(id => typeof id === 'string' && paidWorld(id));
}

/** Normalize only a validated draft. Merely opening a map never writes the player's archive. */
export function rememberWorldUnlocks(profile: GardenProgress, known: readonly string[] = []): void {
    const history = new Set(Object.entries(profile.levels).flatMap(([id, record]) => {
        const parsed = record?.clears > 0 && parseGardenLevelId(id);
        return parsed ? ['world.' + parsed.gardenId.split('.')[1]] : [];
    }));
    for (const world of GARDEN_WORLDS) {
        if (!world.unlockCoins || profile.worldUnlocks?.opened.includes(world.id)) continue;
        if (!earnedWorldAccess(world, profile) && !history.has(world.id)
            && !known.includes(world.id) && !world.districts.some(d => known.includes(d.id))) continue;
        profile.worldUnlocks ||= { version: 1, opened: [], nextSequence: 1 };
        profile.worldUnlocks.opened.push(world.id);
    }
}

export function worldUnlockStatus(profile: LocalPlayProfile, worldId: string): WorldUnlockStatus {
    const world = GARDEN_WORLDS.find(item => item.id === worldId);
    if (!world) throw new Error('未知大园。');
    const open = earnedWorldAccess(world, profile), balance = profile.wallet.coins;
    return { worldId, open, unlockLevel: world.unlockLevel, currentLevel: journeyExperience(profile.character.experience).level,
        coins: world.unlockCoins, balance, missingCoins: Math.max(0, world.unlockCoins - balance),
        canPurchase: !open && world.unlockCoins > 0 && balance >= world.unlockCoins,
        quote: { version: 1, worldId, coins: world.unlockCoins, sequence: profile.worldUnlocks?.nextSequence || 1 } };
}

/** The caller persists this draft together with the coin debit in one archive transaction. */
export function purchaseWorldUnlock(profile: LocalPlayProfile, quote: WorldUnlockQuote): boolean {
    if (!quote || quote.version !== 1 || !paidWorld(quote.worldId)) return false;
    const status = worldUnlockStatus(profile, quote.worldId);
    if (!status.canPurchase || quote.coins !== status.coins || quote.sequence !== status.quote.sequence
        || !natural(quote.sequence + 1)) return false;
    profile.worldUnlocks ||= { version: 1, opened: [], nextSequence: 1 };
    profile.wallet.coins -= status.coins;
    profile.worldUnlocks.opened.push(quote.worldId);
    profile.worldUnlocks.nextSequence++;
    return true;
}
