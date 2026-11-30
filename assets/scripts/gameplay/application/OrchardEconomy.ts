import type { LocalPlayProfile, PlayLevel } from './LocalPlaySession';
import type { FruitRecipeRef } from '../levels/fruit/FruitCampaign';
import { fruitClears, isFruitMain, knowsFruit } from '../levels/fruit/FruitCampaign';
import { prepareRewardDay } from './FeatureEconomy';
import { materialScoreReward } from './MaterialScoreReward';
import { gardenMaterialsUnlocked, gardenMaterialDropsUnlocked } from './GardenMaterialAccess';

export interface FruitDewRule { version: 1 | 2 | 3; scores: [number, number]; amounts: [number, number, number]; }
export interface FruitDewScore { rule: FruitDewRule; paid: number; }
export const FRUIT_WELCOME = 3;
export const FRUIT_JOURNAL = 3;
const SIDE_AMOUNTS: Record<'harvest' | 'daily', [number, number, number]> = { harvest: [4, 5, 6], daily: [2, 3, 4] };
export const DAILY_ORCHARD_UNLOCK_CLEARS = 5;
export const fruitDewForScore = (rule: FruitDewRule, score: number): number =>
    materialScoreReward(rule.scores, rule.amounts, score);
export function validFruitDewRule(rule: FruitDewRule): boolean {
    return !!rule && [1, 2, 3].includes(rule.version) && Array.isArray(rule.scores) && rule.scores.length === 2
        && rule.scores.every(n => Number.isSafeInteger(n) && n > 0) && rule.scores[0] < rule.scores[1]
        && Array.isArray(rule.amounts) && rule.amounts.length === 3 && rule.amounts.every(n => Number.isSafeInteger(n) && n > 0 && n <= (rule.version === 3 ? 6 : 24))
        && rule.amounts[0] <= rule.amounts[1] && rule.amounts[1] <= rule.amounts[2];
}
export interface OrchardChallenge {
    scoreReward?: FruitDewRule; paid?: number; legacyAwarded?: number; layout?: 1 | 2 | 3; mode: 'harvest' | 'daily'; key: string; recipe: FruitRecipeRef; seed: number; reward: number; claimed: boolean; awarded?: number; bestScore?: number; bestStars?: number;
}
export interface OrchardRewards {
    mainDew?: Record<string, FruitDewScore>; version: 1; introduced: boolean; harvestIssued: number; harvestCompleted: number; nextHarvestAt: number;
    challenges: Record<string, OrchardChallenge>; journalLastDay?: string; journalDates: string[]; journalPages: number;
    purchaseSequence: number; exchanges: Record<string, { period: string; count: number }>;
}
// Retain historical exchange records for archive validation; these goods are no longer sold for materials.
const LEGACY_MATERIAL_OFFERS = [{ id: 'fruit.hint', limit: 1 }, { id: 'fruit.shuffle', limit: 1 }, { id: 'fruit.hammer', limit: 2 }];
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const dailyId = /^fruit\.daily\.\d{4}-\d{2}-\d{2}$/;
const harvestId = /^fruit\.harvest\.[1-9][0-9]*$/;
export const isOrchardChallengeId = (id: string): boolean => dailyId.test(id) || harvestId.test(id);
/** Both map deferral and full battle reads accept the same frozen challenge contracts. */
export function validOrchardChallengeConfig(value:unknown):boolean {
    const c=value as OrchardChallenge;
    return !!c&&typeof c==='object'&&(c.layout===undefined||c.layout===1||c.layout===2||c.layout===3&&c.mode==='daily')
        &&count(c.seed)&&c.seed<=0xFFFFFFFF&&!!c.recipe&&[1,2,3,4].includes(c.recipe.version)
        &&count(c.recipe.ordinal)&&c.recipe.ordinal>0&&count(c.recipe.learned)&&c.recipe.learned<128;
}
function ensure(profile: LocalPlayProfile): OrchardRewards {
    profile.materials ||= { fruitDew: 0 };
    return profile.orchardRewards ||= { version: 1, introduced: false, harvestIssued: 0, harvestCompleted: 0, nextHarvestAt: 0,
        challenges: {}, journalDates: [], journalPages: 0, purchaseSequence: 1, exchanges: {} };
}
export function creditFruit(profile: LocalPlayProfile, amount: number): void {
    ensure(profile);
    if (!count(amount) || !count(profile.materials!.fruitDew + amount)) throw new Error('果露数量超出有效范围。');
    profile.materials!.fruitDew += amount;
}
export function syncOrchard(profile: LocalPlayProfile): void {
    const clears = fruitClears(profile), learned = profile.fruitCampaign?.learned || 0;
    if (clears < 20 && !profile.orchardRewards) return;
    const state = ensure(profile);
    if (clears < 40 || !knowsFruit(learned, 'plant')) return;
    if (!state.harvestIssued) { state.harvestIssued = 1; state.nextHarvestAt = clears + 5; }
    else if (clears >= state.nextHarvestAt) {
        const earned = Math.floor((clears - state.nextHarvestAt) / 5) + 1;
        state.harvestIssued += earned; state.nextHarvestAt += earned * 5;
        if (!count(state.harvestIssued) || !count(state.nextHarvestAt)) throw new Error('丰收进度超出有效范围。');
    }
}
export function fruitMainReward(profile: LocalPlayProfile, level: PlayLevel): number {
    if (!isFruitMain(level.id) || !gardenMaterialDropsUnlocked(profile, 'world.fruit')) return 0;
    const difficulty = level.fruit?.difficulty ?? level.brookDifficulty;
    return difficulty === 'trial' || difficulty === 'hard' ? 2 : 1;
}
/** Freeze score thresholds and the already-paid allowance before entering a new attempt. */
export function prepareFruitDewScore(profile: LocalPlayProfile, level: PlayLevel): FruitDewScore | undefined {
    if (level.side) {
        const c = profile.orchardRewards?.challenges[level.id];
        if (c && c.scoreReward?.version !== 3) {
            if (c.awarded !== undefined) { c.legacyAwarded = c.awarded; delete c.awarded; }
            c.scoreReward = { version: 3, scores: c.scoreReward?.scores || (c.mode === 'harvest' ? [18000, 21000] : [12000, 16000]),
                amounts: [...SIDE_AMOUNTS[c.mode]] };
            c.reward = c.scoreReward.amounts[0];
            // Old payouts already exceed the new cap. Never reissue them on upgrade.
            c.paid = c.claimed ? c.scoreReward.amounts[2] : 0;
        }
        return c?.scoreReward ? { rule: c.scoreReward, paid: c.paid || 0 } : undefined;
    }
    const difficulty = level.fruit?.difficulty ?? level.brookDifficulty;
    const base = fruitMainReward(profile, level); if (!base || !difficulty) return;
    const state = ensure(profile); state.mainDew ||= {};
    if (!state.mainDew[level.id] || state.mainDew[level.id].rule.version !== 3) {
        const steps = level.board.steps;
        const rule: FruitDewRule = { version: 3, scores: [Math.max(3000, steps * 650), Math.max(5000, steps * 900)],
            amounts: difficulty === 'trial' ? [2, 3, 4] : difficulty === 'hard' ? [2, 2, 3] : [1, 1, 2] };
        // Historical clears (including pre-material levels) do not gain a new claim on migration.
        state.mainDew[level.id] = { rule, paid: profile.levels[level.id]?.clears ? rule.amounts[2] : 0 };
    }
    return state.mainDew[level.id];
}
export function awardFruitMain(profile: LocalPlayProfile, firstClear: boolean, amount: number,
    scoring?: { levelId: string; score: number; allowance: FruitDewScore }, legacy = false): number {
    syncOrchard(profile);
    const state = profile.orchardRewards; if (!state || !firstClear && !scoring) return 0;
    if (scoring) {
        const entry = state.mainDew?.[scoring.levelId];
        if (!entry) throw new Error('关卡果露额度未准备。');
        const entitlement = fruitDewForScore(scoring.allowance.rule, scoring.score);
        amount = scoring.allowance.rule.version === 2 ? entitlement : Math.max(0, entitlement - entry.paid);
        entry.paid = scoring.allowance.rule.version === 2 ? 0 : Math.max(entry.paid, entitlement);
    }
    if (!state.introduced && firstClear) {
        state.introduced = true;
        amount = legacy || scoring && scoring.allowance.rule.version !== 3 ? 12 : amount + FRUIT_WELCOME;
    }
    creditFruit(profile, amount); return amount;
}
export function claimFruitWelcome(profile: LocalPlayProfile): boolean {
    if (fruitClears(profile) < 20 || profile.orchardRewards?.introduced) return false;
    const state = ensure(profile); state.introduced = true; creditFruit(profile, FRUIT_WELCOME); syncOrchard(profile); return true;
}
export function orchardStatus(profile: LocalPlayProfile, now: number, deferredDaily?: { context: { levelId: string; side?: { key: string } } }) {
    prepareRewardDay(profile, now); syncOrchard(profile);
    const clears = fruitClears(profile), state = profile.orchardRewards;
    const unfinished = [profile.activeRun, ...Object.values(profile.suspendedRuns || {})]
        .find(run => run?.context.side?.mode === 'daily' && run.board.status === 'ready') || deferredDaily;
    const bestHarvest = Object.values(state?.challenges || {}).filter(c => c.mode === 'harvest').reduce((best, c) => Math.max(best, c.bestScore || 0), 0);
    const pendingHarvest = state?.challenges['fruit.harvest.' + ((state?.harvestCompleted || 0) + Number((state?.harvestIssued || 0) > (state?.harvestCompleted || 0)))];
    const pendingDaily = state?.challenges[unfinished?.context.levelId || 'fruit.daily.' + profile.features.lastDay];
    const harvestAmounts = pendingHarvest?.scoreReward?.version === 3 ? pendingHarvest.scoreReward.amounts : SIDE_AMOUNTS.harvest;
    const dailyAmounts = pendingDaily?.scoreReward?.version === 3 ? pendingDaily.scoreReward.amounts : SIDE_AMOUNTS.daily;
    return { harvestAmounts, dailyAmounts, welcomeReward: FRUIT_WELCOME, journalReward: FRUIT_JOURNAL, bestHarvest, dailyResume: unfinished?.context.levelId, dailyResumeDate: unfinished?.context.side?.key, clears, balance: profile.materials?.fruitDew || 0, materialUnlocked: clears >= 20,
        welcome: clears >= 20 && !state?.introduced, harvestUnlocked: !!state?.harvestIssued,
        harvestPending: state ? state.harvestIssued - state.harvestCompleted : 0,
        nextHarvest: state?.nextHarvestAt || 0, dailyUnlockClears: DAILY_ORCHARD_UNLOCK_CLEARS,
        dailyUnlocked: clears >= DAILY_ORCHARD_UNLOCK_CLEARS || !!unfinished,
        dailyClaimed: !!state?.challenges['fruit.daily.' + profile.features.lastDay]?.claimed,
        dailyBalance:profile.materials?.gardenFruitDew||0,
        day: profile.features.lastDay, journal: state?.journalDates.length || 0, pages: state?.journalPages || 0 };
}
export function prepareOrchardChallenge(profile: LocalPlayProfile, mode: OrchardChallenge['mode'], now: number): string {
    const status = orchardStatus(profile, now);
    if (mode === 'harvest' ? !status.harvestUnlocked : !status.dailyUnlocked) throw new Error('挑战尚未开放或奖励已领取。');
    const state = ensure(profile), key = mode === 'harvest' ? String(state.harvestCompleted + Number(status.harvestPending > 0)) : status.day;
    const id = 'fruit.' + mode + '.' + key;
    if (!state.challenges[id]) {
        let seed = 20261113; for (const c of id) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
        state.challenges[id] = { layout: mode === 'daily' ? 3 : 2, mode, key, seed, reward: SIDE_AMOUNTS[mode][0], claimed: false,
            recipe: { version: 4, ordinal: status.clears + 1, learned: (profile.fruitCampaign?.learned || 0) & 127 },
            scoreReward: { version: 3, scores: mode === 'harvest' ? [18000, 21000] : [12000, 16000],
                amounts: [...SIDE_AMOUNTS[mode]] }, paid: 0 };
    }
    return id;
}
export function awardOrchardChallenge(profile: LocalPlayProfile, id: string, score: number, stars: number): number {
    const state = profile.orchardRewards!, challenge = state?.challenges[id];
    if (!challenge) return 0;
    if (!count(score) || !count(stars) || stars < 1 || stars > 3) throw new Error('挑战成绩无效。');
    challenge.bestScore = Math.max(challenge.bestScore || 0, score); challenge.bestStars = Math.max(challenge.bestStars || 0, stars);
    const entitlement = challenge.scoreReward ? fruitDewForScore(challenge.scoreReward, score) : challenge.reward;
    let amount = challenge.scoreReward?.version === 2 ? entitlement
        : challenge.scoreReward ? Math.max(0, entitlement - (challenge.paid || 0)) : challenge.claimed ? 0 : challenge.reward;
    if (challenge.scoreReward) challenge.paid = Math.max(challenge.paid || 0, entitlement);
    const credit=(value:number):void=>{
        if(challenge.layout!==3){creditFruit(profile,value);return;}
        const next=(profile.materials?.gardenFruitDew||0)+value;
        if(!count(next))throw new Error('果露数量超出有效范围。');
        profile.materials ||= {fruitDew:0};profile.materials.gardenFruitDew=next;
    };
    if (challenge.claimed) { credit(amount); return amount; }
    challenge.claimed = true;
    if (challenge.mode === 'harvest') state.harvestCompleted++;
    else if (state.journalLastDay !== profile.features.lastDay && !state.journalDates.includes(profile.features.lastDay)) {
        state.journalLastDay = profile.features.lastDay;
        state.journalDates.push(profile.features.lastDay);
        if (state.journalDates.length === 3) { state.journalDates = []; state.journalPages++; amount += challenge.scoreReward?.version === 3 ? FRUIT_JOURNAL : 15; }
    }
    challenge.awarded = amount;
    credit(amount); return amount;
}
export function validOrchardEconomy(profile: LocalPlayProfile): boolean {
    if (profile.materials !== undefined && (!profile.materials || !count(profile.materials.fruitDew))) return false;
    const s = profile.orchardRewards; if (s === undefined) return true;
    return !!s && !!profile.materials && s.version === 1 && typeof s.introduced === 'boolean'
        && count(s.harvestIssued) && count(s.harvestCompleted) && s.harvestCompleted <= s.harvestIssued && count(s.nextHarvestAt)
        && (s.mainDew === undefined || !!s.mainDew && !Array.isArray(s.mainDew) && Object.entries(s.mainDew).every(([id, entry]) =>
            isFruitMain(id) && !!entry && validFruitDewRule(entry.rule) && count(entry.paid) && [0, ...entry.rule.amounts].includes(entry.paid)))
        && count(s.purchaseSequence) && s.purchaseSequence > 0 && count(s.journalPages)
        && (s.journalLastDay === undefined || /^\d{4}-\d{2}-\d{2}$/.test(s.journalLastDay))
        && Array.isArray(s.journalDates) && s.journalDates.length < 3 && new Set(s.journalDates).size === s.journalDates.length
        && s.journalDates.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
        && !!s.challenges && !Array.isArray(s.challenges) && Object.entries(s.challenges).every(([id, c]) =>
            isOrchardChallengeId(id) && validOrchardChallengeConfig(c) && id === 'fruit.' + c.mode + '.' + c.key && typeof c.claimed === 'boolean'
            && (c.mode === 'harvest' ? count(Number(c.key)) && Number(c.key) > 0 && Number(c.key) <= s.harvestIssued : c.mode === 'daily')
            && c.reward === (c.scoreReward?.version === 3 ? SIDE_AMOUNTS[c.mode][0] : c.mode === 'harvest' ? 18 : 10)
            && (c.scoreReward === undefined ? c.paid === undefined : validFruitDewRule(c.scoreReward)
                && c.scoreReward.amounts[0] === c.reward && count(c.paid) && [0, ...c.scoreReward.amounts].includes(c.paid!)
                && (c.claimed ? c.paid! >= c.reward : c.paid === 0))
            && (c.bestScore === undefined || count(c.bestScore)) && (c.bestStars === undefined || count(c.bestStars) && c.bestStars <= 3)
            && (c.awarded === undefined || count(c.awarded) && c.claimed && c.awarded >= c.reward && c.awarded <= (c.scoreReward?.amounts[2] || c.reward) + (c.scoreReward?.version === 3 ? FRUIT_JOURNAL : 15))
            && (c.legacyAwarded === undefined || c.scoreReward?.version === 3 && c.claimed && count(c.legacyAwarded)
                && c.legacyAwarded >= (c.mode === 'harvest' ? 18 : 10) && c.legacyAwarded <= 39)
            )
        && !!s.exchanges && !Array.isArray(s.exchanges) && Object.entries(s.exchanges).every(([id, used]) => {
            const offer = LEGACY_MATERIAL_OFFERS.find(o => o.id === id); return !!offer && !!used && /^\d{4}-\d{2}-\d{2}$/.test(used.period) && count(used.count) && used.count <= offer.limit;
        });
}
