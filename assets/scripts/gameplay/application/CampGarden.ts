import type { LocalPlayProfile } from './LocalPlaySession';
import { campMainClearCount } from './CampHome';
import { CAMP_CROPS, CAMP_CROP_IDS, CAMP_GARDEN_CATALOG_VERSION, CAMP_GARDEN_MILESTONES, CAMP_GARDEN_ORDERS, CAMP_GARDEN_PRODUCTS, campCrop, isCampCropId, campFertilizerReductionMs } from './CampGardenCatalog';
import type { CampCropId, CampGardenOrderId, CampGardenProductId } from './CampGardenCatalog';
import { validLegacyCampGarden } from './CampGardenLegacy';
import { shopPrice, validPurchaseQuantity } from './ShopPricing';

export const CAMP_PLOT_COUNT = 18;
const STARTER_PLOTS = [0, 1, 2], FIRST_GROW_MS = 300_000;
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export interface CampCrop { sequence: number; plantedAt: number; wateredAt?: number; readyAt?: number; fertilizedAt?: number; }
interface GardenBase {
    revision: number; baselineClears: number; claimedClears: number; seeds: number; flowers: number;
    plantedCount: number; harvestedCount: number; ordersCompleted: number; lastActionAt: number;
    opened: number[]; fertilizer: number; fertilizedCount: number;
}
export interface LegacyCampGardenState extends GardenBase { version: 1; plots: (CampCrop | null)[]; }
export interface GardenCrop extends CampCrop { cropId: CampCropId; growMs: number; }
export interface GardenStock { seeds: number; flowers: number; planted: number; harvested: number; }
export interface CampGardenStateV2 extends GardenBase {
    version: 2; plots: (GardenCrop | null)[]; stocks: Record<LegacyCropId, GardenStock>;
    completedOrders: Record<LegacyOrderId, number>; purchases: Record<LegacyProductId, number>;
    legacyPlantCount: number; legacyOrdersCompleted: number;
}
type LegacyCropId = 'moon' | 'daisy' | 'bell';
type LegacyOrderId = 'welcome' | 'moon' | 'daisy' | 'mixed' | 'bell';
type LegacyProductId = 'garden.seed.moon' | 'garden.seed.daisy' | 'garden.seed.bell' | 'garden.fertilizer';
export interface CampGardenStateV3 extends Omit<CampGardenStateV2, 'version' | 'stocks' | 'completedOrders' | 'purchases'> {
    version: 3; stocks: Record<CampCropId, GardenStock>;
    completedOrders: Record<CampGardenOrderId, number>; purchases: Record<CampGardenProductId, number>;
}
export type CampGardenState = LegacyCampGardenState | CampGardenStateV2 | CampGardenStateV3;
export type CampGardenAction = 'seeds' | 'open' | 'plant' | 'water' | 'fertilize' | 'harvest' | 'deliver';
export type CampGardenCommand = { revision: number } & (
    { type: 'claimSeeds' } | { type: 'open' | 'water' | 'fertilize' | 'harvest'; plot: number }
    | { type: 'plant'; plot: number; cropId: CampCropId } | { type: 'deliver'; orderId: CampGardenOrderId }
    | { type: 'buy'; productId: CampGardenProductId; catalogVersion: number; coins: number; quantity?: number }
);
export type CampCropStage = 'locked' | 'empty' | 'dry' | 'sprout' | 'bud' | 'bloom';
const zeroStocks = (): Record<CampCropId, GardenStock> => Object.fromEntries(CAMP_CROP_IDS.map(id => [id, { seeds: 0, flowers: 0, planted: 0, harvested: 0 }])) as Record<CampCropId, GardenStock>;
const zeroOrders = (): Record<CampGardenOrderId, number> => Object.fromEntries(CAMP_GARDEN_ORDERS.map(row => [row.id, 0])) as Record<CampGardenOrderId, number>;
const zeroPurchases = (): Record<CampGardenProductId, number> => Object.fromEntries(CAMP_GARDEN_PRODUCTS.map(row => [row.id, 0])) as Record<CampGardenProductId, number>;

/** A read-only migration projection. Only a successful player transaction stores version 3. */
export function projectCampGarden(value: CampGardenState): CampGardenStateV3 {
    if (value.version === 3) return copy(value);
    if (value.version === 2) return { ...copy(value), version: 3, stocks: { ...zeroStocks(), ...copy(value.stocks) },
        completedOrders: { ...zeroOrders(), ...value.completedOrders }, purchases: { ...zeroPurchases(), ...value.purchases } };
    const stocks = zeroStocks();
    stocks.moon = { seeds: value.seeds, flowers: value.flowers, planted: value.plantedCount, harvested: value.harvestedCount };
    return { ...copy(value), version: 3, stocks, completedOrders: zeroOrders(), purchases: zeroPurchases(),
        legacyPlantCount: value.plantedCount, legacyOrdersCompleted: value.ordersCompleted,
        plots: value.plots.map(crop => crop ? { ...crop, cropId: 'moon', growMs: crop.sequence === 1 ? FIRST_GROW_MS : 1_800_000 } : null) };
}
export function campGardenStocks(p: LocalPlayProfile): Record<CampCropId, GardenStock> { return p.campGarden ? projectCampGarden(p.campGarden).stocks : zeroStocks(); }
function gardenMilestones(p: LocalPlayProfile, s: CampGardenStateV3 | undefined) {
    const home = p.campHome;
    const earned = home ? Math.max(0, campMainClearCount(p) - home.baselineClears) : 0;
    return CAMP_GARDEN_MILESTONES.map(row => {
        const crop = row.id === 'fertilizer' ? undefined : campCrop(row.id);
        const productId = crop ? 'garden.seed.' + crop.id : 'garden.fertilizer';
        const name = CAMP_GARDEN_PRODUCTS.find(product => product.id === productId)!.name;
        const byGarden = crop ? !!(crop.prerequisite && s?.completedOrders[crop.prerequisite])
            : !!(s?.completedOrders.welcome || s?.legacyOrdersCompleted || s?.purchases['garden.fertilizer']);
        return { ...row, name, progress: Math.min(earned, row.clears), remaining: Math.max(0, row.clears - earned),
            unlocked: !!home?.invited && (earned >= row.clears || byGarden),
            reachedThisClear: !!home?.invited && earned === row.clears && !byGarden };
    });
}
type GardenMilestones = ReturnType<typeof gardenMilestones>;
const cropUnlocked = (s: CampGardenStateV3 | undefined, id: CampCropId, milestones: GardenMilestones): boolean => {
    const required = campCrop(id).prerequisite;
    return !required || !!s?.completedOrders[required] || milestones.some(row => row.id === id && row.unlocked);
};
const orderUnlocked = (s: CampGardenStateV3 | undefined, id: CampGardenOrderId): boolean => {
    const order = CAMP_GARDEN_ORDERS.find(row => row.id === id)!;
    return !!s && (!order.prerequisite || s.completedOrders[order.prerequisite] > 0) && (!order.once || s.completedOrders[id] === 0);
};

export function campGardenStatus(p: LocalPlayProfile, now: number) {
    const s = p.campGarden && projectCampGarden(p.campGarden), stocks = s?.stocks || zeroStocks(), time = Math.max(now, s?.lastActionAt || 0);
    const milestones = gardenMilestones(p, s);
    const crops = CAMP_CROPS.map(row => {
        const milestone = milestones.find(item => item.id === row.id);
        return { ...row, ...stocks[row.id], unlocked: cropUnlocked(s, row.id, milestones),
            unlockHint: milestone?.remaining ? '再首通' + milestone.remaining + '关，或' + row.unlockHint : row.unlockHint };
    });
    const plots = Array.from({ length: CAMP_PLOT_COUNT }, (_, index) => {
        const crop = s?.plots[index], remainingMs = crop?.readyAt === undefined ? 0 : Math.max(0, crop.readyAt - time);
        const stage: CampCropStage = !(s?.opened || STARTER_PLOTS).includes(index) ? 'locked' : !crop ? 'empty' : crop.wateredAt === undefined ? 'dry'
            : !remainingMs ? 'bloom' : remainingMs <= crop.growMs / 2 ? 'bud' : 'sprout';
        return { index, stage, remainingMs, first: crop?.sequence === 1, cropId: crop?.cropId, cropName: crop && campCrop(crop.cropId).name,
            canFertilize: !!crop && crop.wateredAt !== undefined && remainingMs > 0 && crop.fertilizedAt === undefined && !!s?.fertilizer };
    });
    const orderIds: CampGardenOrderId[] = [!s?.completedOrders.welcome ? 'welcome' : !s.completedOrders.overnight ? 'overnight' : 'moon', 'daisy', s?.completedOrders.mixed ? 'bell' : 'mixed', 'orchid', s?.completedOrders.daylight ? 'peony' : 'daylight', s?.completedOrders.frost ? 'lotus' : 'frost'];
    const orders = orderIds.map(id => {
        const row = CAMP_GARDEN_ORDERS.find(order => order.id === id)!, unlocked = orderUnlocked(s, id);
        const required = CAMP_CROP_IDS.filter(cropId => !!row.required[cropId]).map(cropId => ({ cropId, name: campCrop(cropId).name, art: campCrop(cropId).art, have: stocks[cropId].flowers, need: row.required[cropId]! }));
        const giftSeeds = { ...row.rewardSeeds };
        for (const grantId of row.grants || []) for (const [cropId, amount] of Object.entries(CAMP_GARDEN_ORDERS.find(order => order.id === grantId)!.rewardSeeds || {})) {
            const key = cropId as CampCropId; giftSeeds[key] = (giftSeeds[key] || 0) + amount;
        }
        const prerequisiteName = row.prerequisite && CAMP_GARDEN_ORDERS.find(order => order.id === row.prerequisite)!.name;
        return { ...row, required, giftSeeds, prerequisiteName, unlocked, canDeliver: unlocked && required.every(item => item.have >= item.need) };
    });
    const fertilizerMilestone = milestones.find(row => row.id === 'fertilizer')!;
    const products = CAMP_GARDEN_PRODUCTS.map(row => {
        const crop = crops.find(item => item.id === row.cropId);
        const unlocked = crop ? crop.unlocked : fertilizerMilestone.unlocked;
        const unlockHint = crop ? crop.unlockHint : '再首通' + fertilizerMilestone.remaining + '关，或完成「第一束花」';
        return { ...row, available: !!p.campHome?.invited && !!s && unlocked,
            hint: !p.campHome?.invited ? '先邀请小狐照料花圃' : !s ? '先领取小狐送的花种' : unlocked ? row.description : unlockHint,
            owned: crop ? crop.seeds : s?.fertilizer || 0 };
    });
    const pendingSeeds = s ? Math.max(0, campMainClearCount(p) - s.claimedClears) : 3, first = orders[0];
    return { unlocked: !!p.campHome?.invited, started: !!s, revision: s?.revision || 0, seeds: s?.seeds || 0, flowers: s?.flowers || 0,
        pendingSeeds, plots, orders, products, crops, milestones,
        orderSize: first.required.reduce((n, item) => n + item.need, 0), orderCoins: first.coins, canDeliver: orders.some(order => order.canDeliver),
        harvested: s?.harvestedCount || 0, opened: s?.opened.length || 3, openCost: 100 + 50 * ((s?.opened.length || 3) - 3), coins: p.wallet.coins, fertilizer: s?.fertilizer || 0 };
}
export type CampGardenStatus = ReturnType<typeof campGardenStatus>;

export function isCampGardenCommand(value: unknown): value is CampGardenCommand {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const command = value as CampGardenCommand;
    if (!count(command.revision) || !count(command.revision + 1)) return false;
    const keys: Record<string, string[]> = { claimSeeds: [], open: ['plot'], water: ['plot'], fertilize: ['plot'], harvest: ['plot'], plant: ['plot', 'cropId'], deliver: ['orderId'], buy: ['productId', 'catalogVersion', 'coins'] };
    const fields = Object.prototype.hasOwnProperty.call(keys, command.type) ? keys[command.type] : undefined;
    if (!fields || Object.keys(command).some(key => !['type', 'revision', ...fields, ...(command.type === 'buy' ? ['quantity'] : [])].includes(key))) return false;
    if ('plot' in command && (!count(command.plot) || command.plot >= CAMP_PLOT_COUNT)) return false;
    if (command.type === 'plant' && !isCampCropId(command.cropId)) return false;
    if (command.type === 'deliver' && !CAMP_GARDEN_ORDERS.some(row => row.id === command.orderId)) return false;
    if (command.type === 'buy' && (!CAMP_GARDEN_PRODUCTS.some(row => row.id === command.productId) || !count(command.catalogVersion) || !count(command.coins))) return false;
    if (command.type === 'buy' && command.quantity !== undefined && !validPurchaseQuantity(command.quantity)) return false;
    return fields.every(field => Object.prototype.hasOwnProperty.call(command, field));
}
function freshGarden(p: LocalPlayProfile, now: number): CampGardenStateV3 {
    const clears = campMainClearCount(p), stocks = zeroStocks(); stocks.moon.seeds = 3;
    return { version: 3, revision: 1, baselineClears: clears, claimedClears: clears, seeds: 3, flowers: 0, plantedCount: 0, harvestedCount: 0,
        ordersCompleted: 0, lastActionAt: now, plots: Array(CAMP_PLOT_COUNT).fill(null), opened: [...STARTER_PLOTS], fertilizer: 0, fertilizedCount: 0,
        stocks, completedOrders: zeroOrders(), purchases: zeroPurchases(), legacyPlantCount: 0, legacyOrdersCompleted: 0 };
}

/** One named intent and one revision. The application/server supplies the time and commits atomically. */
export function applyCampGarden(p: LocalPlayProfile, command: CampGardenCommand, now: number): boolean {
    if (!isCampGardenCommand(command) || !p.campHome?.invited || !count(now) || (p.campGarden?.revision || 0) !== command.revision) return false;
    if (!p.campGarden) {
        if (command.type !== 'claimSeeds') return false;
        p.campGarden = freshGarden(p, now); return true;
    }
    const s = projectCampGarden(p.campGarden), status = campGardenStatus(p, now), time = Math.max(now, s.lastActionAt);
    let coins = p.wallet.coins;
    if (command.type === 'claimSeeds') {
        if (!status.pendingSeeds) return false;
        s.stocks.moon.seeds += status.pendingSeeds; s.claimedClears = campMainClearCount(p);
    } else if (command.type === 'buy') {
        const offer = status.products.find(row => row.id === command.productId)!;
        const quantity = command.quantity ?? 1, price = shopPrice(offer, quantity, now);
        if (!offer.available || !price || command.catalogVersion !== CAMP_GARDEN_CATALOG_VERSION || command.coins !== price.unitCoins || coins < price.totalCoins) return false;
        coins -= price.totalCoins; s.purchases[offer.id] += quantity;
        if (offer.cropId) s.stocks[offer.cropId].seeds += offer.amount * quantity; else s.fertilizer += offer.amount * quantity;
    } else if (command.type === 'deliver') {
        const offer = status.orders.find(row => row.id === command.orderId);
        if (!offer?.canDeliver) return false;
        for (const item of offer.required) s.stocks[item.cropId].flowers -= item.need;
        const rewards = [offer, ...(offer.grants || []).map(id => CAMP_GARDEN_ORDERS.find(row => row.id === id)!)];
        for (const reward of rewards) {
            if (reward !== offer && !orderUnlocked(s, reward.id)) continue;
            coins += reward.coins; s.fertilizer += reward.fertilizer; s.completedOrders[reward.id]++;
            if (!reward.gift) s.ordersCompleted++;
            for (const id of CAMP_CROP_IDS) s.stocks[id].seeds += reward.rewardSeeds?.[id] || 0;
        }
    } else {
        const plot = command.plot, crop = s.plots[plot];
        if (command.type === 'open') {
            if (s.opened.includes(plot) || coins < status.openCost) return false;
            s.opened.push(plot); coins -= status.openCost;
        } else if (!s.opened.includes(plot)) return false;
        else if (command.type === 'plant') {
            const stock = s.stocks[command.cropId];
            if (crop || !status.crops.find(row => row.id === command.cropId)?.unlocked || stock.seeds < 1) return false;
            stock.seeds--; stock.planted++; s.plantedCount++;
            s.plots[plot] = { sequence: s.plantedCount, cropId: command.cropId, growMs: s.plantedCount === 1 ? FIRST_GROW_MS : campCrop(command.cropId).growMs, plantedAt: time };
        } else if (command.type === 'water') {
            if (!crop || crop.wateredAt !== undefined) return false;
            crop.wateredAt = time; crop.readyAt = time + crop.growMs;
        } else if (command.type === 'harvest') {
            if (!crop || status.plots[plot].stage !== 'bloom') return false;
            const stock = s.stocks[crop.cropId]; stock.seeds++; stock.flowers++; stock.harvested++; s.harvestedCount++; s.plots[plot] = null;
        } else if (command.type === 'fertilize') {
            if (!crop || !status.plots[plot].canFertilize) return false;
            crop.fertilizedAt = time; crop.readyAt! -= campFertilizerReductionMs(crop.growMs); s.fertilizer--; s.fertilizedCount++;
        }
    }
    s.seeds = CAMP_CROP_IDS.reduce((n, id) => n + s.stocks[id].seeds, 0);
    s.flowers = CAMP_CROP_IDS.reduce((n, id) => n + s.stocks[id].flowers, 0);
    s.revision++; s.lastActionAt = time;
    const next = { ...p, campGarden: s, wallet: { ...p.wallet, coins } };
    if (!count(coins) || !validCampGarden(next)) return false;
    p.campGarden = s; p.wallet.coins = coins; return true;
}

/** Compatibility entry for the original operation; all active rules are shared above. */
export function actCampGarden(p: LocalPlayProfile, action: CampGardenAction, plot: number, revision: number, now: number): boolean {
    let command: CampGardenCommand;
    if (action === 'seeds') command = { type: 'claimSeeds', revision };
    else if (action === 'plant') command = { type: 'plant', plot, cropId: 'moon', revision };
    else if (action === 'deliver') command = { type: 'deliver', orderId: campGardenStatus(p, now).orders[0].id, revision };
    else if (['open', 'water', 'fertilize', 'harvest'].includes(action)) command = { type: action as 'open' | 'water' | 'fertilize' | 'harvest', plot, revision };
    else return false;
    return applyCampGarden(p, command, now);
}
function exactCounts(value: unknown, keys: readonly string[]): boolean {
    return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length
        && keys.every(key => Object.prototype.hasOwnProperty.call(value, key) && count((value as Record<string, unknown>)[key]));
}
export function validCampGarden(p: LocalPlayProfile): boolean {
    const s = p.campGarden;
    if (s === undefined) return true;
    if (s?.version === 1) return validLegacyCampGarden(p, s);
    if (s?.version === 2) {
        if (!exactCounts(s.completedOrders, ['welcome', 'moon', 'daisy', 'mixed', 'bell'])
            || !exactCounts(s.purchases, ['garden.seed.moon', 'garden.seed.daisy', 'garden.seed.bell', 'garden.fertilizer'])
            || !s.stocks || Object.keys(s.stocks).length !== 3 || !['moon','daisy','bell'].every(id => Object.prototype.hasOwnProperty.call(s.stocks, id))) return false;
        return validCampGarden({ ...p, campGarden: projectCampGarden(s) });
    }
    if (!s || s.version !== 3 || !p.campHome?.invited || ![s.revision, s.baselineClears, s.claimedClears, s.seeds, s.flowers,
        s.plantedCount, s.harvestedCount, s.ordersCompleted, s.lastActionAt, s.fertilizer, s.fertilizedCount, s.legacyPlantCount, s.legacyOrdersCompleted].every(count)
        || s.revision < 1 || s.claimedClears < s.baselineClears || s.claimedClears > campMainClearCount(p) || s.legacyPlantCount > s.plantedCount
        || !exactCounts(s.completedOrders, CAMP_GARDEN_ORDERS.map(row => row.id)) || !exactCounts(s.purchases, CAMP_GARDEN_PRODUCTS.map(row => row.id))
        || !s.stocks || Object.keys(s.stocks).length !== CAMP_CROP_IDS.length || !CAMP_CROP_IDS.every(id => exactCounts(s.stocks[id], ['seeds', 'flowers', 'planted', 'harvested']))
        || !Array.isArray(s.plots) || s.plots.length !== CAMP_PLOT_COUNT || !Array.isArray(s.opened) || s.opened.length < 3 || s.opened.length > CAMP_PLOT_COUNT
        || !STARTER_PLOTS.every(i => s.opened.includes(i)) || new Set(s.opened).size !== s.opened.length || s.opened.some(i => !count(i) || i >= CAMP_PLOT_COUNT)) return false;
    for (const order of CAMP_GARDEN_ORDERS) {
        if (order.once && s.completedOrders[order.id] > 1 || s.completedOrders[order.id] && order.prerequisite && !s.completedOrders[order.prerequisite]) return false;
    }
    const milestones = gardenMilestones(p, s);
    const legacyDelivered = s.legacyOrdersCompleted ? 1 + 3 * (s.legacyOrdersCompleted - 1) : 0;
    for (const id of CAMP_CROP_IDS) {
        const stock = s.stocks[id], initial = id === 'moon' ? 3 + s.claimedClears - s.baselineClears : 0;
        const bought = CAMP_GARDEN_PRODUCTS.reduce((n, row) => n + (row.cropId === id ? row.amount * s.purchases[row.id] : 0), 0);
        const rewarded = CAMP_GARDEN_ORDERS.reduce((n, row) => n + (row.rewardSeeds?.[id] || 0) * s.completedOrders[row.id], 0);
        const delivered = (id === 'moon' ? legacyDelivered : 0) + CAMP_GARDEN_ORDERS.reduce((n, row) => n + (row.required[id] || 0) * s.completedOrders[row.id], 0);
        if (stock.seeds !== initial + bought + rewarded + stock.harvested - stock.planted || stock.flowers !== stock.harvested - delivered
            || stock.harvested > stock.planted || s.plots.filter(crop => crop?.cropId === id).length !== stock.planted - stock.harvested
            || !cropUnlocked(s, id, milestones) && (stock.seeds || stock.flowers || stock.planted || stock.harvested)) return false;
    }
    const total = (key: keyof GardenStock): number => CAMP_CROP_IDS.reduce((n, id) => n + s.stocks[id][key], 0);
    const orderFertilizer = CAMP_GARDEN_ORDERS.reduce((n, row) => n + row.fertilizer * s.completedOrders[row.id], 0);
    if (s.seeds !== total('seeds') || s.flowers !== total('flowers') || s.plantedCount !== total('planted') || s.harvestedCount !== total('harvested')
        || s.ordersCompleted !== s.legacyOrdersCompleted + CAMP_GARDEN_ORDERS.reduce((n, row) => n + (row.gift ? 0 : s.completedOrders[row.id]), 0)
        || s.fertilizer !== s.legacyOrdersCompleted + orderFertilizer + s.purchases['garden.fertilizer'] * 3 - s.fertilizedCount
        || s.fertilizedCount > s.plantedCount || s.plots.filter(c => c?.fertilizedAt !== undefined).length > s.fertilizedCount) return false;
    const sequences = new Set<number>();
    return s.plots.every((crop, index) => {
        if (crop === null) return true;
        if (!crop || !s.opened.includes(index) || !isCampCropId(crop.cropId) || !count(crop.sequence) || crop.sequence < 1 || crop.sequence > s.plantedCount
            || sequences.has(crop.sequence) || !count(crop.plantedAt) || crop.plantedAt > s.lastActionAt || !cropUnlocked(s, crop.cropId, milestones)) return false;
        sequences.add(crop.sequence);
        const expected = crop.sequence === 1 ? FIRST_GROW_MS : crop.sequence <= s.legacyPlantCount ? 1_800_000 : campCrop(crop.cropId).growMs;
        if (crop.growMs !== expected || crop.sequence <= s.legacyPlantCount && crop.cropId !== 'moon') return false;
        if (crop.wateredAt === undefined) return crop.readyAt === undefined && crop.fertilizedAt === undefined;
        if (!count(crop.wateredAt) || crop.wateredAt < crop.plantedAt || crop.wateredAt > s.lastActionAt || !count(crop.readyAt)
            || crop.readyAt !== crop.wateredAt + crop.growMs - (crop.fertilizedAt === undefined ? 0 : campFertilizerReductionMs(crop.growMs))) return false;
        return crop.fertilizedAt === undefined || count(crop.fertilizedAt) && crop.fertilizedAt >= crop.wateredAt && crop.fertilizedAt <= s.lastActionAt
            && crop.fertilizedAt < crop.wateredAt + crop.growMs;
    });
}
