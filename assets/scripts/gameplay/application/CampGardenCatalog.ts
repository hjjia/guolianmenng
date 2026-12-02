import type { CoinPrice } from './ShopPricing';

/** Shared local/server rules; native assets own presentation. */
export const CAMP_GARDEN_CATALOG_VERSION = 2;
export const CAMP_CROP_IDS = ['moon', 'daisy', 'bell', 'orchid', 'peony', 'lotus'] as const;
export type CampCropId = typeof CAMP_CROP_IDS[number];
export type CampGardenOrderId = 'welcome' | 'daisy' | 'moon' | 'mixed' | 'bell' | 'overnight' | 'orchid' | 'daylight' | 'peony' | 'frost' | 'lotus';
export type CampGardenProductId = 'garden.seed.moon' | 'garden.seed.daisy' | 'garden.seed.bell' | 'garden.seed.orchid' | 'garden.seed.peony' | 'garden.seed.lotus' | 'garden.fertilizer';
export interface CampCropDefinition { id: CampCropId; name: string; growMs: number; art: string; prerequisite?: CampGardenOrderId; unlockHint: string; }
export const CAMP_CROPS: readonly CampCropDefinition[] = [
    { id: 'moon', name: '月露花', growMs: 2 * 3600_000, art: 'GF-bloom', unlockHint: '邀请小狐后领取花种' },
    { id: 'daisy', name: '晨露雏菊', growMs: 30 * 60_000, art: 'GF-daisy-bloom', prerequisite: 'welcome', unlockHint: '完成「第一束花」后解锁' },
    { id: 'bell', name: '星铃花', growMs: 6 * 3600_000, art: 'GF-bell-bloom', prerequisite: 'mixed', unlockHint: '完成「初见花束」后解锁' },
    { id: 'orchid', name: '玉露兰', growMs: 12 * 3600_000, art: 'GF-orchid-bloom', prerequisite: 'overnight', unlockHint: '完成首单，领取隔夜花种后解锁' },
    { id: 'peony', name: '云霞牡丹', growMs: 20 * 3600_000, art: 'GF-peony-bloom', prerequisite: 'daylight', unlockHint: '完成「云霞初绽」后解锁' },
    { id: 'lotus', name: '霜雪莲', growMs: 36 * 3600_000, art: 'GF-lotus-bloom', prerequisite: 'frost', unlockHint: '完成「霜雪来信」后解锁' },
];
export interface CampGardenOrderDefinition {
    id: CampGardenOrderId; name: string; required: Partial<Record<CampCropId, number>>; coins: number; fertilizer: number;
    prerequisite?: CampGardenOrderId; once?: boolean; rewardSeeds?: Partial<Record<CampCropId, number>>; unlocks?: CampCropId;
    gift?: boolean; grants?: readonly CampGardenOrderId[];
}
export const CAMP_GARDEN_ORDERS: readonly CampGardenOrderDefinition[] = [
    { id: 'welcome', name: '第一束花', required: { moon: 1 }, coins: 60, fertilizer: 1, once: true, rewardSeeds: { daisy: 3 }, unlocks: 'daisy', grants: ['overnight'] },
    { id: 'overnight', name: '领取隔夜花种', required: {}, coins: 0, fertilizer: 0, prerequisite: 'welcome', once: true, rewardSeeds: { orchid: 1 }, unlocks: 'orchid', gift: true },
    { id: 'daisy', name: '晨光小束', required: { daisy: 3 }, coins: 90, fertilizer: 1, prerequisite: 'welcome' },
    { id: 'moon', name: '月露花束', required: { moon: 3 }, coins: 270, fertilizer: 1, prerequisite: 'welcome' },
    { id: 'mixed', name: '初见花束', required: { moon: 2, daisy: 2 }, coins: 300, fertilizer: 2, prerequisite: 'welcome', once: true, rewardSeeds: { bell: 2 }, unlocks: 'bell' },
    { id: 'bell', name: '星夜花束', required: { bell: 2 }, coins: 420, fertilizer: 2, prerequisite: 'mixed' },
    { id: 'orchid', name: '夜露兰香', required: { orchid: 2 }, coins: 800, fertilizer: 1, prerequisite: 'overnight' },
    { id: 'daylight', name: '云霞初绽', required: { orchid: 1, bell: 1 }, coins: 600, fertilizer: 2, prerequisite: 'mixed', once: true, rewardSeeds: { peony: 2 }, unlocks: 'peony' },
    { id: 'peony', name: '满园云霞', required: { peony: 2 }, coins: 1400, fertilizer: 2, prerequisite: 'daylight' },
    { id: 'frost', name: '霜雪来信', required: { peony: 1, orchid: 1 }, coins: 1000, fertilizer: 2, prerequisite: 'daylight', once: true, rewardSeeds: { lotus: 1 }, unlocks: 'lotus' },
    { id: 'lotus', name: '霜雪花束', required: { lotus: 1 }, coins: 1200, fertilizer: 1, prerequisite: 'frost' },
];
export interface CampGardenProduct extends CoinPrice { id: CampGardenProductId; name: string; cropId?: CampCropId; amount: number; art: string; description: string; }
export const CAMP_GARDEN_PRODUCTS: readonly CampGardenProduct[] = [
    { id: 'garden.seed.moon', name: '月露花种', cropId: 'moon', amount: 3, coins: 90, art: 'GF-bloom', description: '每包3粒。普通成长2小时，收获返还花种。' },
    { id: 'garden.seed.daisy', name: '晨露雏菊花种', cropId: 'daisy', amount: 3, coins: 60, art: 'GF-daisy-bloom', description: '每包3粒。成长30分钟，适合短时种植。' },
    { id: 'garden.seed.bell', name: '星铃花种', cropId: 'bell', amount: 3, coins: 180, art: 'GF-bell-bloom', description: '每包3粒。成长6小时，适合白天播种。' },
    { id: 'garden.seed.orchid', name: '玉露兰花种', cropId: 'orchid', amount: 3, coins: 360, art: 'GF-orchid-bloom', description: '每包3粒。成长12小时，适合隔夜种植。' },
    { id: 'garden.seed.peony', name: '云霞牡丹花种', cropId: 'peony', amount: 3, coins: 600, art: 'GF-peony-bloom', description: '每包3粒。成长20小时，适合每天回来收一轮。' },
    { id: 'garden.seed.lotus', name: '霜雪莲花种', cropId: 'lotus', amount: 3, coins: 1080, art: 'GF-lotus-bloom', description: '每包3粒。成长36小时，用于进阶花束。' },
    { id: 'garden.fertilizer', name: '花肥', amount: 3, coins: 90, art: 'GF-seeds', description: '每包3份。每株一次，缩短三分之一成长时间，最多2小时。' },
];
export const campCrop = (id: CampCropId): CampCropDefinition => CAMP_CROPS.find(row => row.id === id)!;
/** New main-stage clears since camp opened, using the original three milestone thresholds. */
export const CAMP_GARDEN_MILESTONES = [
    { id: 'daisy', clears: 1, en: 'Daisy seeds' },
    { id: 'fertilizer', clears: 3, en: 'Fertilizer' },
    { id: 'bell', clears: 7, en: 'Bellflower seeds' },
] as const;
export const isCampCropId = (id: unknown): id is CampCropId => typeof id === 'string' && CAMP_CROP_IDS.includes(id as CampCropId);
export const campFertilizerReductionMs = (growMs: number): number => Math.min(growMs / 3, 2 * 3600_000);
