import type { LocalPlayProfile, PlayLevel } from './LocalPlaySession';
import { shopPrice } from './ShopPricing';
import type { CoinPrice } from './ShopPricing';
export { MAX_SHOP_PURCHASE_QUANTITY } from './ShopPricing';

export type InventoryId = 'hint' | 'hammer' | 'shuffle';
export type Reward = Partial<Record<InventoryId | 'coins' | 'spinTickets', number>>;
export interface ShopOffer extends CoinPrice { title?: string; id: string; reward: Reward; }
export const FEATURE_ECONOMY_VERSION = 2;
export interface ShopQuote { version: number; coins: number; }
// 106 ordinary first clears on the formal three-garden route: mean 180.566, rounded to tens.
export const SHOP_REFERENCE_COINS = 180;
const price = (units: number): number => Math.round(SHOP_REFERENCE_COINS * units / 5) * 5;
export const FEATURE_UNLOCK_CLEARS = { shop: 0, signin: 0, gifts: 1, quests: 2, spin: 3 } as const;
export type MapFeatureId = keyof typeof FEATURE_UNLOCK_CLEARS;
export const SHOP_OFFERS: readonly ShopOffer[] = [
    { id: 'hint.single', coins: price(.5), reward: { hint: 1 } }, { id: 'hint.pack', coins: price(2.25), reward: { hint: 5 } },
    { id: 'hammer.single', coins: price(6), reward: { hammer: 1 } }, { id: 'hammer.pack', coins: price(16), reward: { hammer: 3 } },
    { id: 'shuffle.single', coins: price(2), reward: { shuffle: 1 } }, { id: 'shuffle.pack', coins: price(9), reward: { shuffle: 5 } },
    { id: 'explorer.pack', coins: price(24), reward: { hammer: 3, shuffle: 5 } },
];
/** Quantity counts offer packs; discounts change the coin charge, never the pack contents. */
export function shopPurchase(offer: ShopOffer, quantity = 1, now = Date.now()): { unitCoins: number; coins: number; reward: Reward } | undefined {
    const price = shopPrice(offer, quantity, now);
    if (!price) return;
    const reward: Reward = {};
    for (const key of Object.keys(offer.reward) as (keyof Reward)[]) {
        const amount = offer.reward[key]! * quantity;
        if (!Number.isSafeInteger(amount) || amount < 0) return;
        reward[key] = amount;
    }
    return { unitCoins: price.unitCoins, coins: price.totalCoins, reward };
}
export const SIGN_IN_REWARDS: readonly Reward[] = [{ coins: 40 }, { hint: 1 }, { coins: 60 }, { shuffle: 1 }, { coins: 60, hint: 2 }, { hammer: 1 }, { coins: 90 }];
const LEGACY_SPIN_PRIZES = [
    { weight: 2500, reward: { coins: 30 } }, { weight: 2500, reward: { coins: 60 } },
    { weight: 2000, reward: { coins: 100 } }, { weight: 500, reward: { coins: 200 } },
    { weight: 1200, reward: { shuffle: 1 } }, { weight: 800, reward: { hammer: 1 } },
    { weight: 400, reward: { shuffle: 2 } }, { weight: 100, reward: { hammer: 2 } },
] as const;
export const SPIN_POOL_VERSION = 2;
export const SPIN_PRIZES = [
    { weight: 3100, reward: { coins: 20 } }, { weight: 3000, reward: { coins: 40 } },
    { weight: 2000, reward: { coins: 80 } }, { weight: 500, reward: { coins: 150 } },
    { weight: 900, reward: { shuffle: 1 } }, { weight: 300, reward: { hammer: 1 } },
    { weight: 150, reward: { shuffle: 2 } }, { weight: 50, reward: { hammer: 2 } },
] as const;
export const STAR_GIFTS: readonly { stars: number; reward: Reward }[] = [
    { stars: 12, reward: { coins: 80 } }, { stars: 30, reward: { coins: 150, shuffle: 1 } },
    { stars: 60, reward: { coins: 200, hammer: 1 } }, { stars: 90, reward: { coins: 250, shuffle: 2 } },
    { stars: 120, reward: { coins: 300, hammer: 1 } }, { stars: 150, reward: { coins: 400, hammer: 1, shuffle: 2 } },
];
export const DAILY_QUESTS = [
    { id: 'completed', target: 2, coins: 10 }, { id: 'wins', target: 3, coins: 15 }, { id: 'connections', target: 12, coins: 25 },
] as const;
export interface SpinResult { sequence: number; index: number; day: string; reward: Reward; poolVersion?: 1 | 2; }
export interface FeatureState {
    version: 1; lastDay: string; purchaseSequence: number; tickets: number;
    signIn: { lastDay: string; claimed: number };
    spin: { day: string; freeUsed: boolean; ticketUsed: boolean; sequence: number; result: SpinResult | null };
    gifts: string[];
    daily: { day: string; completed: number; wins: number; connections: number; rewarded: string[] };
}
export interface GiftOffer { id: string; kind: 'welcome' | 'garden' | 'stars'; gardenId?: string; target: number; progress: number; reward: Reward; claimed: boolean; ready: boolean; }
export function newFeatures(): FeatureState {
    return { version: 1, lastDay: '', purchaseSequence: 1, tickets: 0,
        signIn: { lastDay: '', claimed: 0 }, spin: { day: '', freeUsed: false, ticketUsed: false, sequence: 0, result: null }, gifts: [],
        daily: { day: '', completed: 0, wins: 0, connections: 0, rewarded: [] } };
}
const count = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0;
const day = (x: unknown): x is string => typeof x === 'string' && (x === '' || /^\d{4}-\d{2}-\d{2}$/.test(x));
const uniqueStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every(v => typeof v === 'string') && new Set(x).size === x.length;
export function validFeatures(value: FeatureState): boolean {
    const v = value;
    if (!v || v.version !== 1 || !day(v.lastDay) || !count(v.purchaseSequence) || v.purchaseSequence < 1 || !count(v.tickets)
        || !v.signIn || !day(v.signIn.lastDay) || !count(v.signIn.claimed) || !v.spin || !day(v.spin.day)
        || typeof v.spin.freeUsed !== 'boolean' || typeof v.spin.ticketUsed !== 'boolean' || !count(v.spin.sequence)
        || !uniqueStrings(v.gifts) || !v.daily || !day(v.daily.day) || !count(v.daily.completed) || !count(v.daily.wins)
        || !count(v.daily.connections) || !uniqueStrings(v.daily.rewarded)
        || v.daily.rewarded.some(x => !['completed', 'wins', 'connections', 'all'].includes(x))) return false;
    const result = v.spin.result;
    const pool = result?.poolVersion === undefined || result.poolVersion === 1 ? LEGACY_SPIN_PRIZES
        : result.poolVersion === SPIN_POOL_VERSION ? SPIN_PRIZES : null;
    return result === null || !!result && count(result.sequence) && result.sequence > 0 && result.sequence <= v.spin.sequence
        && !!pool && count(result.index) && result.index < pool.length && day(result.day)
        && JSON.stringify(result.reward) === JSON.stringify(pool[result.index].reward);
}
export function prepareRewardDay(profile: LocalPlayProfile, now: number): void {
    if (!Number.isFinite(now)) throw new Error('奖励时间无效。');
    const today = new Date(now + 8 * 3600000).toISOString().slice(0, 10), f = profile.features;
    // Local time rollback cannot mint another reward day. Server time can replace this calendar later.
    const effective = today > f.lastDay ? today : f.lastDay;
    f.lastDay = effective;
    if (f.spin.day !== effective) { f.spin.day = effective; f.spin.freeUsed = false; f.spin.ticketUsed = false; }
    if (f.daily.day !== effective) f.daily = { day: effective, completed: 0, wins: 0, connections: 0, rewarded: [] };
}
export function firstClears(profile: LocalPlayProfile): number { return Object.values(profile.levels).filter(x => x.clears > 0).length; }
export function grantReward(profile: LocalPlayProfile, reward: Reward): void {
    for (const [key, amount] of Object.entries(reward) as [keyof Reward, number][]) {
        if (!count(amount)) throw new Error('奖励配置无效。');
        const old = key === 'coins' ? profile.wallet.coins : key === 'spinTickets' ? profile.features.tickets : profile.inventory[key];
        if (!count(old + amount)) throw new Error('资产数量超出有效范围。');
        if (key === 'coins') profile.wallet.coins += amount;
        else if (key === 'spinTickets') profile.features.tickets += amount;
        else profile.inventory[key] += amount;
    }
}
export function updateQuestRewards(profile: LocalPlayProfile): void {
    if (firstClears(profile) < FEATURE_UNLOCK_CLEARS.quests) return;
    const d = profile.features.daily;
    for (const q of DAILY_QUESTS) if (d[q.id] >= q.target && !d.rewarded.includes(q.id)) {
        grantReward(profile, { coins: q.coins }); d.rewarded.push(q.id);
    }
    if (DAILY_QUESTS.every(q => d.rewarded.includes(q.id)) && !d.rewarded.includes('all')) {
        grantReward(profile, { spinTickets: 1 }); d.rewarded.push('all');
    }
}
export function giftOffers(profile: LocalPlayProfile, catalog: PlayLevel[]): GiftOffer[] {
    const cleared = firstClears(profile), stars = Object.values(profile.levels).reduce((n, r) => n + r.bestStars, 0);
    const out: Omit<GiftOffer, 'ready' | 'claimed'>[] = [{ id: 'welcome', kind: 'welcome', target: 1, progress: Math.min(1, cleared), reward: { coins: 100 } }];
    for (const gardenId of new Set(catalog.map(l => l.chapterId))) {
        const opening = catalog.filter(l => l.chapterId === gardenId).slice(0, 6);
        if (opening.length === 6) out.push({ id: 'garden.' + gardenId, kind: 'garden', gardenId, target: 6,
            progress: opening.filter(l => profile.levels[l.id]?.clears > 0).length, reward: { coins: 150, shuffle: 1 } });
    }
    for (const g of STAR_GIFTS) out.push({ id: 'stars.' + g.stars, kind: 'stars', target: g.stars, progress: Math.min(stars, g.stars), reward: g.reward });
    return out.map(g => ({ ...g, claimed: profile.features.gifts.includes(g.id), ready: cleared >= FEATURE_UNLOCK_CLEARS.gifts && g.progress >= g.target && !profile.features.gifts.includes(g.id) }));
}
