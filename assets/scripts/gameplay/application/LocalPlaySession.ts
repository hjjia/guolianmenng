import { prepareForestReward, awardForestReward, validForestEconomy, validForestRun } from './ForestEconomy';
import type { ForestReward, ForestRewards } from './ForestEconomy';
import { prepareOceanReward, awardOceanReward, validOceanEconomy, validOceanRun } from './OceanEconomy';
import type { OceanReward, OceanRewards } from './OceanEconomy';
import { completeOtherGardenLesson, migrateForestAppearanceIds, validOtherGardens } from '../levels/OtherGardenCampaign';
import type { OtherGardenCampaignState } from '../levels/OtherGardenCampaign';
import { validWorkshop, avatarOwned, isAvatarId } from './GardenWorkshop';
import { growthCosmetics } from './GrowthCatalog';
import type { AvatarId } from './GardenWorkshop';
import type { WorkshopState } from './GardenWorkshop';
import { ensureGrowth, prepareGrowthDay, prepareGrowthRun, awardGrowthSettlement, growthStatus, craftRegional, redeemCollection, setCollectionTarget, buyGrowthCosmetic, claimCommission, claimGrowthMilestone, claimGrowthOrchardWelcome, buyCoinLife, validGrowth, validGrowthRun, claimFirstJourney } from './GrowthEconomy';
import type { GrowthState, GrowthRun, GrowthReward, CoinLifeQuote } from './GrowthEconomy';
import { prepareCampHome, campHomeStatus, inviteCampFox, buildCampHome, validCampHome, placeCampHouse } from './CampHome';
import type { CampHomeState } from './CampHome';
import { actCampGarden, applyCampGarden, campGardenStatus, validCampGarden } from './CampGarden';
import type { CampGardenAction, CampGardenCommand, CampGardenState } from './CampGarden';
import type { CollectionAvatarId, RegionalMaterialId, GrowthWorld, GrowthCosmeticId } from './GrowthCatalog';
import { STAMINA, spendLife, syncStamina, validStamina } from './Stamina';
import type { StaminaState } from './Stamina';
import { validAdRewards } from './RewardedAds';
import type { AdPlacement, AdRewardState, AdRewardToken } from './RewardedAds';
import { FRUIT_WELCOME, FRUIT_JOURNAL, awardFruitMain, awardOrchardChallenge, claimFruitWelcome, fruitMainReward, orchardStatus, prepareOrchardChallenge, prepareFruitDewScore, fruitDewForScore, validFruitDewRule, validOrchardEconomy } from './OrchardEconomy';
import type { FruitDewScore, OrchardChallenge, OrchardRewards } from './OrchardEconomy';
import type { FruitLevelInfo, FruitRecipeRef } from '../levels/fruit/FruitCampaign';
import { completeFruitLesson, validFruitCampaign } from '../levels/fruit/FruitCampaign';
import type { FruitCampaignState } from '../levels/fruit/FruitCampaign';
import { DeferredBattle } from './DeferredBattle';
import type { BattleResumeInfo } from './DeferredBattle';
import { LevelSession, recoverGloveDeadlock, validateSnapshot } from '../LevelSession';
import { BoardState, CellId, MoveResult, LevelDefinition } from '../model/BoardState';
import { ThemeId, isThemeId } from '../../themes/ThemeCatalog';
import type { PiecePalette } from '../../themes/ThemeCatalog';
import { ProfileReadError, ProfileRepository } from './ProfileRepository';
import type { ProfileIssue } from './ProfileRepository';
import type { GameCommand, GameDraft, GameTransactionPort, CloudRun, RunSummary } from './GameTransactions';
import { durableProfile } from './GameTransactions';
import { GARDEN_PLAYTEST, parseGardenLevelId } from '../levels/WorldCatalog';
import { settledDiscovery, prepareAlbumLegacy, validAlbumLegacy, validDiscoveryReward } from './GardenDiscoveries';
import type { AlbumLegacy, DiscoveryReward } from './GardenDiscoveries';
import { validWorldRoutes, worldRouteNumber, isWorldRouteLevel } from '../levels/WorldRoutes';
import { worldUnlockStatus, purchaseWorldUnlock, rememberWorldUnlocks, validWorldUnlocks } from './WorldUnlocks';
import type { WorldUnlockState, WorldUnlockQuote } from './WorldUnlocks';
import { FEATURE_ECONOMY_VERSION, FEATURE_UNLOCK_CLEARS, FeatureState, InventoryId, MapFeatureId, Reward, SHOP_OFFERS, SIGN_IN_REWARDS, SPIN_PRIZES, SPIN_POOL_VERSION, ShopQuote, SpinResult, firstClears, giftOffers, grantReward, newFeatures, prepareRewardDay, shopPurchase, updateQuestRewards, validFeatures } from './FeatureEconomy';

/** The UI may use Cocos localStorage; the application and rewards do not depend on Cocos. */
export interface LocalStoragePort {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    gameTransactions?: GameTransactionPort;
}

export type BoosterId = 'hammer' | 'shuffle';
const packOffer = (id: InventoryId) => {
    const offer = SHOP_OFFERS.find(o => o.id === id + '.pack')!;
    return { coins: offer.coins, amount: offer.reward[id]! };
};
export const BOOSTER_OFFERS = { hint: packOffer('hint'), hammer: packOffer('hammer'), shuffle: packOffer('shuffle') };
export interface HintRequest { runId: string; boardRevision: number; sequence: number; }
// The original hint SKU now represents gloves, preserving all balances and purchase receipts.
const starterInventory = (): Record<InventoryId, number> => ({ hint: 1, hammer: 3, shuffle: 3 });
export function swapGloveUnlocked(profile: LocalPlayProfile): boolean {
    return Object.keys(profile.levels).filter(id => /^(fruit|pet|ocean)\.(intro|advanced|master)\.\d+$/.test(id) && profile.levels[id].clears > 0).length >= 3;
}
const emptyUsage = (): Record<BoosterId, number> => ({ hammer: 0, shuffle: 0 });

export interface PlayLevel {
    id: string;
    worldId: string;
    chapterId: string;
    prerequisiteLevelId?: string;
    defaultThemeId: ThemeId;
    seed: number;
    /** Stable map identity seed; qualified content may own a different gameplay seed. */
    generationSeed?: number;
    /** Optional daily challenges can retain the same opening across retries. */
    fixedOpening?: boolean;
    /** A separately stored, reward-free introduction to another world. */
    experience?: boolean;
    fruit?: FruitLevelInfo;
    companion?: import('../levels/CompanionCampaign').CompanionLevelInfo;
    brookDifficulty?: 'teaching' | 'normal' | 'hard' | 'trial';
    forestLesson?: 'bridge' | 'bridge-rescue' | 'mushroom' | 'gates' | 'log' | 'treasure';
    piecePalette?: PiecePalette;
    side?: { mode: OrchardChallenge['mode']; key: string; reward: number };
    board: LevelDefinition;
    /** Archive field names stay stable; new runs use replayCoins only as a score-tier increment. */
    rewards: { firstClearCoins: number; replayCoins: number; firstClearExperience: number };
    starScores: [number, number];
}
export interface PlayLevelSource {
    opening: PlayLevel[];
    resolve(id: string, profile?: LocalPlayProfile): PlayLevel | undefined;
    /** Validate historical IDs without reconstructing every completed board on each save. */
    hasLevel?(id: string): boolean;
    prepare?(profile: LocalPlayProfile, level: PlayLevel): void;
    /** Normalize a decoded draft; return the suffix of the backup required before its first write. */
    migrateProfile?(profile: LocalPlayProfile): string | undefined;
    saveKey?: string;
    playtest?: boolean;
    progression?: boolean;
    stamina?: boolean;
    legacy?(id: string, snapshot: BoardState, profile?: LocalPlayProfile): PlayLevel | undefined;
    gardenAccess?(chapterId: string, profile: LocalPlayProfile): boolean;
    /** Stable world/garden IDs currently earned by this campaign. */
    destinations?(profile: LocalPlayProfile): string[];
}

export interface RunContext {
    /** Stable across offline delivery and device-local sequence collisions. */
    syncId?: string;
    runId: string;
    sequence: number;
    levelId: string;
    worldId: string;
    chapterId: string;
    rulesVersion: BoardState['rulesVersion'];
    seed: number;
    themeId: ThemeId;
    rewards: PlayLevel['rewards'];
    starScores: PlayLevel['starScores'];
    side?: PlayLevel['side'];
    fruitDew?: number;
    fruitDewScore?: FruitDewScore;
    forestReward?: ForestReward;
    oceanReward?: OceanReward;
    coinScore?: CoinScore;
    life?: { version: 1; protected: boolean };
    growthRun?: GrowthRun;
}

export interface CoinScore { version: 1; scores: [number, number]; amounts: [number, number, number]; paid: number; }
export interface LevelRecord {
    clears: number;
    bestScore: number;
    bestStars: number;
    coinReward?: CoinScore;
}

export interface RunSettlement {
    runId: string;
    levelId: string;
    outcome: 'won' | 'lost';
    firstClear: boolean;
    score: number;
    stars: number;
    coins: number;
    experience: number;
    fruitDew?: number;
    fruitDewJournal?: number;
    fruitDewWelcome?: true;
    forestEmblem?: number; forestTreasure?: number;
    tidalCrystal?: number;
    growthReward?: GrowthReward;
    discoveryReward?: DiscoveryReward;
}

export interface ActiveRun { context: RunContext; board: BoardState; settlement: RunSettlement | null;
    lossFinalized?: true; continuationAd?: number; lifeDebit?: 0 | 1; lifeRefunded?: true;
    boostersUsed: Record<BoosterId, number>; validConnections: number; boardRevision: number; hintSequence: number; }

export interface LocalPlayProfile {
    schemaVersion: 1;
    wallet: { coins: number };
    equipment?: {avatar: AvatarId; avatarFrame?: GrowthCosmeticId; profileBackground?: GrowthCosmeticId};
    character: { experience: number };
    tutorial?: { firstConnectionComplete: boolean };
    inventory: Record<InventoryId, number>;
    features: FeatureState;
    levels: Record<string, LevelRecord>;
    albumLegacy?: AlbumLegacy;
    worldRoutes?: import('../levels/WorldRoutes').WorldRouteState;
    worldUnlocks?: WorldUnlockState;
    fruitCampaign?: FruitCampaignState;
    otherGardens?: OtherGardenCampaignState;
    materials?: { fruitDew: number; harvestBadge?: number; forestEmblem?: number; forestSeal?: number; tidalCrystal?: number; tideBadge?: number } & Partial<Record<RegionalMaterialId,number>>;
    growth?: GrowthState;
    campHome?: CampHomeState;
    campGarden?: CampGardenState;
    forestRewards?: ForestRewards;
    oceanRewards?: OceanRewards;
    workshop?: WorkshopState;
    orchardRewards?: OrchardRewards;
    stamina?: StaminaState;
    adRewards?: AdRewardState;
    suspendedRuns?: Record<string, ActiveRun>;
    discoveries?: { known: string[]; pending: string[] };
    nextRunSequence: number;
    /** One uncleared main-level opening, independent of the resumable in-progress board. */
    initialBoard?: { levelId: string; seed: number; definition: LevelDefinition; board: BoardState };
    activeRun: ActiveRun | null;
    /** Read-only navigation projection; never persisted. */
    pendingBattle?: BattleResumeInfo;
    pendingMainBattle?: BattleResumeInfo;
    pendingGardenBattles?: BattleResumeInfo[];
}

export const LOCAL_PLAY_SAVE_KEY = 'guolianmeng.local.play.v1';
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const count = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const coinEntitlement = (rule: CoinScore, score: number): number => rule.amounts[Number(score >= rule.scores[0]) + Number(score >= rule.scores[1])];
const validCoinScore = (r: CoinScore): boolean => !!r && r.version === 1 && Array.isArray(r.scores) && r.scores.length === 2
    && r.scores.every(count) && r.scores[0] <= r.scores[1] && Array.isArray(r.amounts) && r.amounts.length === 3
    && r.amounts.every(count) && r.amounts[0] <= r.amounts[1] && r.amounts[1] <= r.amounts[2] && count(r.paid) && [0, ...r.amounts].includes(r.paid);
function prepareCoinScore(profile: LocalPlayProfile, level: PlayLevel, scores: [number, number]): CoinScore {
    const record = profile.levels[level.id];
    if (record?.coinReward) return copy(record.coinReward);
    const base = level.rewards.firstClearCoins, increment = level.rewards.replayCoins;
    const rule: CoinScore = { version: 1, scores: copy(scores), amounts: [base, base + increment, base + increment * 2], paid: 0 };
    // Historical victories retain their balances and establish the already-claimed tier, with no back payment.
    if (record) {
        rule.paid = Math.max(rule.amounts[record.bestStars - 1], coinEntitlement(rule, record.bestScore));
        record.coinReward = copy(rule);
    }
    return rule;
}

function blankProfile(): LocalPlayProfile {
    return { schemaVersion: 1, wallet: { coins: 0 }, character: { experience: 0 }, tutorial: { firstConnectionComplete: false }, inventory: starterInventory(), levels: {},
        features: newFeatures(), nextRunSequence: 1, activeRun: null };
}

/** One local archive transaction owns the board, result, wallet, and first-clear record. */
export class LocalPlaySession {
    private recording?: GameCommand[];
    private commandDepth = 0;
    private heldCloudDays: string[] = [];
    holdCloudRuns(runs: readonly CloudRun[]): void { this.heldCloudDays = runs.filter(r=>r.summary.status==='ready').map(r=>r.context.growthRun?.day||'').filter(Boolean); }
    private readonly levels = new Map<string, PlayLevel>();
    private profile: LocalPlayProfile;
    private raw: string | null;
    private readonly repository: ProfileRepository;
    private readonly source?: PlayLevelSource;
    private deferred?: DeferredBattle;
    private browsing = false;
    private recovery: string[] = [];
    private migrationBackup?: string;

    /** Launch, maps and economy pages validate core data without restoring battle snapshots. */
    static browse(storage: LocalStoragePort, catalog: PlayLevel[] | PlayLevelSource, clock: () => number = Date.now, random: () => number = Math.random): LocalPlaySession {
        return new LocalPlaySession(storage, catalog, clock, random, true);
    }
    battleRecovery(): readonly string[] { return [...this.recovery]; }

    constructor(private readonly storage: LocalStoragePort, catalog: PlayLevel[] | PlayLevelSource, private clock: () => number = Date.now, private random: () => number = Math.random, browsing = false) {
        this.browsing = browsing;
        this.repository = new ProfileRepository(storage, Array.isArray(catalog) ? LOCAL_PLAY_SAVE_KEY : catalog.saveKey || LOCAL_PLAY_SAVE_KEY);
        this.source = Array.isArray(catalog) ? undefined : catalog;
        catalog = Array.isArray(catalog) ? catalog : catalog.opening;
        if (catalog.length === 0) throw new Error('至少需要一个已实现的关卡。');
        for (const level of catalog) {
            if (typeof level.id !== 'string' || !level.id || typeof level.worldId !== 'string' || !level.worldId
                || typeof level.chapterId !== 'string' || !level.chapterId || level.id !== level.board.id
                || this.levels.has(level.id) || !isThemeId(level.defaultThemeId)
                || !count(level.seed) || level.seed > 0xFFFFFFFF
                || Object.values(level.rewards).length !== 3 || !Object.values(level.rewards).every(count)
                || !count(level.rewards.firstClearCoins) || !count(level.rewards.replayCoins) || !count(level.rewards.firstClearExperience)
                || level.starScores.length !== 2 || !level.starScores.every(count) || level.starScores[0] > level.starScores[1]) {
                throw new Error('无效的局内关卡目录：' + level.id);
            }
            // Validate actual board content, not just the surrounding campaign metadata.
            new LevelSession(level.board, level.seed);
            this.levels.set(level.id, copy(level));
        }
        const visiting = new Set<string>(), visited = new Set<string>();
        const check = (id: string): void => {
            if (visiting.has(id) || !this.resolveLevel(id)) throw new Error('关卡前置缺失或存在循环：' + id);
            if (visited.has(id)) return;
            visiting.add(id);
            const level = this.resolveLevel(id)!;
            if (level.prerequisiteLevelId) check(level.prerequisiteLevelId);
            visiting.delete(id); visited.add(id);
        };
        for (const id of Array.from(this.levels.keys())) check(id);
        this.raw = this.repository.read();
        this.profile = this.decode(this.raw);
        if (!this.browsing) this.upgradeBattleRuns();
    }

    private upgradeBattleRuns(): void {
        const run = this.profile.activeRun;
        if (run?.board.status === 'ready' && run.board.rulesVersion === 'prototype-v1'
            && this.runLevel(run)?.board.rulesVersion === 'local-v2') {
            const next = copy(this.profile);
            next.activeRun!.board = LevelSession.upgrade(this.runLevel(run)!.board, run.board);
            next.activeRun!.context.rulesVersion = next.activeRun!.board.rulesVersion;
            this.commit(next);
        }
        const current = this.profile.activeRun;
        if (current && current.context.themeId !== this.resolveLevel(current.context.levelId)!.defaultThemeId) {
            // Retire the earlier free-preview skin without turning that preview into a park unlock.
            const next = copy(this.profile);
            next.activeRun!.context.themeId = this.resolveLevel(current.context.levelId)!.defaultThemeId;
            this.commit(next);
        }
        this.upgradeUnfinishedLifeRuns();
    }

    snapshot(): LocalPlayProfile {
        this.refresh(); const profile = copy(this.profile), summary = this.deferred?.summary();
        if (summary) profile.pendingBattle = summary;
        const main = this.deferred?.mainRun();
        if (main) profile.pendingMainBattle = main;
        const gardens = this.deferred?.gardenRuns();
        if (gardens?.length) profile.pendingGardenBattles = gardens;
        return profile;
    }

    get transactionPort(): GameTransactionPort | undefined {
        return !this.source?.playtest && (!this.source?.saveKey || this.source.saveKey === LOCAL_PLAY_SAVE_KEY) ? this.storage.gameTransactions : undefined;
    }
    async transact<T>(action: () => T): Promise<T> {
        return this.transactionPort ? this.transactionPort.execute(this, action) : action();
    }
    async clearLocalCache(): Promise<void> {
        if (this.transactionPort) { await this.transactionPort.clearCache(); return; }
        this.refresh();
        const next: LocalPlayProfile = { ...durableProfile(this.profile), activeRun: null };
        if (next.adRewards?.pending?.placement === 'continue') delete next.adRewards.pending;
        const parked = this.deferred; this.deferred = undefined;
        try { this.commit(next); } catch (error) { this.deferred = parked; throw error; }
    }
    setEquipment(patch: {avatar?: AvatarId; avatarFrame?: GrowthCosmeticId | null; profileBackground?: GrowthCosmeticId | null}): boolean {
        return this.command('setEquipment', [patch], () => {
            this.refresh(); const next=copy(this.profile), equipment=next.equipment ||= {avatar:'boy'};
            if (patch.avatar !== undefined) { if (!isAvatarId(patch.avatar) || !avatarOwned(next,patch.avatar)) return false; equipment.avatar=patch.avatar; }
            for (const field of ['avatarFrame','profileBackground'] as const) {
                const id=patch[field];if(id===undefined)continue;
                if(id===null){delete equipment[field];continue;}
                const cosmetic=growthCosmetics.find(c=>c.id===id);
                if(!cosmetic||cosmetic.kind!==(field==='avatarFrame'?'frame':'background')||!next.growth?.cosmetics.includes(id))return false;
                equipment[field]=id;
            }
            this.commit(next); return true;
        });
    }
    private command<T>(name: string, args: unknown[], action: () => T): T {
        if (this.transactionPort && !this.recording) throw new Error('请等待云端确认后继续操作。');
        const outer = this.commandDepth++ === 0;
        try { return action(); }
        finally { this.commandDepth--; if (outer && this.recording) this.recording.push({ name, args: JSON.parse(JSON.stringify(args)) }); }
    }
    draft<T>(action: () => T, timeline?: { now: number; random: number }): GameDraft<T> {
        if (this.recording) throw new Error('已有正在提交的操作。');
        this.refresh();
        const saved = { raw: this.raw, profile: this.profile, deferred: this.deferred, browsing: this.browsing, migration: this.migrationBackup, recovery: this.recovery, clock: this.clock, random: this.random };
        if (timeline) { this.clock = () => timeline.now; this.random = () => timeline.random; }
        this.recording = [];
        try {
            const staged = this.repository.stage(action);
            return { ...staged, previous: saved.raw, commands: this.recording };
        } finally {
            this.raw = saved.raw; this.profile = saved.profile; this.deferred = saved.deferred; this.browsing = saved.browsing;
            this.migrationBackup = saved.migration; this.recovery = saved.recovery; this.recording = undefined;
            this.clock = saved.clock; this.random = saved.random;
        }
    }

    /** Server settlement consumes only an authenticated, frozen run context and bounded summary. */
    applyRunSummary(run: CloudRun, summary: RunSummary): { profile: LocalPlayProfile; run: CloudRun } {
        this.refresh(); const next = copy(this.profile), old = run.summary;
        const fields = new Set(['runId','status','score','turn','steps','validConnections','boardRevision','hintSequence','boostersUsed','adSteps','lossFinalized']);
        if (Object.keys(summary).some(key=>!fields.has(key)) || !summary.boostersUsed || Object.keys(summary.boostersUsed).some(key=>key!=='hammer'&&key!=='shuffle')
            || summary.lossFinalized!==undefined&&(summary.lossFinalized!==true||summary.status!=='lost')) throw new Error('对局摘要包含未支持字段。');
        const natural = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
        if (summary.runId !== run.context.runId || !['ready','won','lost'].includes(summary.status)
            || ![summary.score,summary.turn,summary.steps,summary.validConnections,summary.boardRevision,summary.hintSequence,summary.boostersUsed?.hammer,summary.boostersUsed?.shuffle].every(natural)
            || summary.score > 50000000 || summary.turn > 10000 || summary.validConnections > summary.turn || summary.boardRevision > 20000
            || summary.score < old.score || summary.validConnections < old.validConnections || summary.turn < old.turn
            || summary.hintSequence < old.hintSequence || summary.hintSequence - old.hintSequence > 1
            || summary.boostersUsed.hammer < old.boostersUsed.hammer || summary.boostersUsed.shuffle < old.boostersUsed.shuffle
            || summary.boostersUsed.hammer-old.boostersUsed.hammer+summary.boostersUsed.shuffle-old.boostersUsed.shuffle > 1
            || (summary.adSteps || 0) !== (old.adSteps || 0)) throw new Error('对局摘要不一致。');
        if (run.settlement || old.lossFinalized) throw new Error('对局已经结算。');
        for (const id of ['hint','hammer','shuffle'] as const) {
            const amount = id === 'hint' ? summary.hintSequence-old.hintSequence : summary.boostersUsed[id]-old.boostersUsed[id];
            if (next.inventory[id] < amount) throw new Error('道具不足。');
            next.inventory[id] -= amount;
        }
        prepareRewardDay(next, this.clock());
        next.features.daily.connections += summary.validConnections-old.validConnections;
        if (summary.validConnections > 0 && run.context.levelId === this.levels.keys().next().value && next.tutorial) next.tutorial.firstConnectionComplete = true;
        const level = this.resolveLevel(run.context.levelId, next);
        if (!level) throw new Error('关卡不存在。');
        const minimal = { context: copy(run.context), board: { status: summary.status, score: summary.score, turn: summary.turn, steps: summary.steps,
            adSteps: summary.adSteps, mechanic: level.board.mechanic }, settlement: null, boostersUsed: copy(summary.boostersUsed), validConnections: summary.validConnections,
            boardRevision: summary.boardRevision, hintSequence: summary.hintSequence, ...(summary.lossFinalized ? { lossFinalized: true } : {}),
            ...(run.lifeDebit !== undefined ? {lifeDebit: run.lifeDebit} : {}), ...(run.lifeRefunded ? {lifeRefunded: true} : {}), ...(run.continuationAd ? {continuationAd: run.continuationAd} : {}) } as ActiveRun;
        next.activeRun = minimal;
        this.settle(next); updateQuestRewards(next);
        const updated: CloudRun = { context: copy(minimal.context), summary: copy(summary), settlement: copy(minimal.settlement),
            ...(minimal.lifeDebit !== undefined ? {lifeDebit:minimal.lifeDebit} : {}), ...(minimal.lifeRefunded ? {lifeRefunded:true} : {}), ...(minimal.continuationAd ? {continuationAd:minimal.continuationAd} : {}) };
        if (minimal.lossFinalized) updated.summary.lossFinalized = true;
        next.activeRun = null; this.commit(next);
        return { profile: this.snapshot(), run: updated };
    }

    /** Call only after scene/assets are available. Resource errors never enter this recovery path. */
    resumeOrStart(levelId: string): RunContext {
        return this.command('start', [levelId], () => {
        return this.activateBattle(() => {
            const run = this.profile.activeRun;
            const parked = Object.entries(this.profile.suspendedRuns || {}).find(([, battle]) =>
                !battle.context.side && battle.context.levelId === levelId && battle.board.status === 'ready');
            if (parked) {
                const next = copy(this.profile), slots = next.suspendedRuns!;
                const restored = slots[parked[0]];
                delete slots[parked[0]];
                if (run?.board.status === 'ready' && (run.context.side || run.context.worldId !== restored.context.worldId)) {
                    slots[run.context.side ? run.context.levelId : run.context.worldId] = next.activeRun!;
                }
                next.activeRun = restored;
                this.commit(next); return copy(restored.context);
            }
            return run?.board.status === 'ready' && run.context.levelId === levelId ? copy(run.context)
                : this.startPrepared(levelId, copy(this.profile));
        });
        });
    }
    restoreBattle(): void {
        this.activateBattle(() => {
            if (!this.profile.activeRun) {
                const id = this.deferredRestoreId;
                const level = id && this.resolveLevel(id);
                // Cloud-backed recovery may restore local board data, but a new
                // economic attempt must go through the explicit async start.
                if (level && this.enterable(level, this.profile) && !this.transactionPort) this.start(level.id);
            }
        });
    }
    private deferredRestoreId?: string;
    private activateBattle<T>(action: () => T): T {
        this.refresh();
        if (!this.deferred) return action();
        const parked = this.deferred, before = this.profile, raw = this.raw, browsing = this.browsing;
        const next = parked.merge(copy(before), false), issues = [...parked.issues];
        this.restoreGloveLinks(next);
        const valid = (draft: LocalPlayProfile): boolean => { try { return this.isProfile(draft); } catch { return false; } };
        // The permanent state has already passed validation. Isolate every transient section independently.
        const active = next.activeRun, suspended = next.suspendedRuns;
        next.activeRun = null; delete next.suspendedRuns;
        if (!valid(next)) { delete next.initialBoard; issues.push('initialBoard'); }
        const accepted: Record<string, ActiveRun> = {};
        if (suspended !== undefined) {
            if (!suspended || typeof suspended !== 'object' || Array.isArray(suspended)) issues.push('suspendedRuns');
            else for (const [key, run] of Object.entries(suspended)) {
                const draft = { ...next, suspendedRuns: { ...accepted, [key]: run } };
                if (valid(draft)) accepted[key] = run; else issues.push('suspendedRuns.' + key);
            }
            next.suspendedRuns = accepted;
        }
        next.activeRun = active;
        if (!valid(next)) {
            // A duplicated parked run is discarded before sacrificing a valid current run.
            const unique = Object.fromEntries(Object.entries(accepted).filter(([, run]) => run.context.runId !== active?.context?.runId));
            next.suspendedRuns = unique;
            if (!valid(next)) { next.activeRun = null; issues.push('activeRun'); }
            else issues.push('suspendedRuns.duplicate');
        }
        if (next.adRewards?.pending?.placement === 'continue' && next.adRewards.pending.runId !== next.activeRun?.context.runId)
            delete next.adRewards.pending;
        if (!valid(next)) throw new ProfileReadError({ code: 'S13', section: 'battle-recovery' });
        this.deferredRestoreId = parked.summary()?.context.levelId;
        this.profile = next; this.deferred = undefined; this.browsing = false;
        try {
            const result = action();
            if (this.raw === raw && (this.migrationBackup || JSON.stringify(parked.merge(before)) !== JSON.stringify(next))) this.commit(next);
            this.upgradeBattleRuns();
            this.recovery = issues;
            return result;
        } catch (error) {
            if (this.raw === raw) { this.profile = before; this.deferred = parked; this.browsing = browsing; }
            throw error;
        } finally { this.deferredRestoreId = undefined; }
    }

    /** Only acknowledge the batch actually displayed. Other newly earned destinations remain queued. */
    acknowledgeDiscoveries(ids: string[]): void {
        return this.command('acknowledgeDiscoveries', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        if (!this.profile.discoveries?.pending.some(id => ids.includes(id))) return;
        const next = copy(this.profile);
        next.discoveries!.pending = next.discoveries!.pending.filter(id => !ids.includes(id));
        this.commit(next);

        });
    }

    level(id: string): PlayLevel | undefined {
        this.refresh();
        const run = this.profile.activeRun;
        const level = run?.context.levelId === id ? this.runLevel(run) : this.resolveLevel(id);
        return level && copy(level);
    }
    /** Resolve the next recipe on a copy so resource loading never starts or changes a run. */
    previewLevel(id: string): PlayLevel | undefined {
        this.refresh(); const draft = copy(this.profile), level = this.resolveLevel(id, draft);
        if (!level) return;
        this.source?.prepare?.(draft, level);
        const prepared = this.resolveLevel(id, draft); return prepared && copy(prepared);
    }
    private resolveLevel(id: string, profile = this.profile): PlayLevel | undefined {
        return this.source?.resolve(id, profile) || this.levels.get(id);
    }
    private frozenOpeningLevel(level: PlayLevel, opening: LocalPlayProfile['initialBoard'], seed: number): PlayLevel | undefined {
        if (opening?.levelId !== level.id || opening.seed !== seed || opening.definition?.id !== level.id
            || opening.board?.turn !== 0 || opening.board?.score !== 0 || opening.board?.status !== 'ready'
            || opening.board.steps !== opening.definition.steps) return;
        try {
            new LevelSession(opening.definition, opening.seed, opening.board);
            return { ...level, seed: opening.seed, board: copy(opening.definition) };
        } catch { /* An invalid opening never bypasses restoration checks. */ }
        return;
    }
    private runLevel(run: NonNullable<LocalPlayProfile['activeRun']>, profile = this.profile): PlayLevel | undefined {
        const level = this.resolveLevel(run.context.levelId, profile);
        if (level && validateSnapshot(run.board, level.board)) return level;
        // The saved opening owns the definition of this attempt even if current generation has changed.
        const frozen = level && this.frozenOpeningLevel(level, profile?.initialBoard, run.context.seed);
        if (frozen && validateSnapshot(run.board, frozen.board)) return frozen;
        const legacy = this.source?.legacy?.(run.context.levelId,run.board,profile);
        return legacy && validateSnapshot(run.board, legacy.board) ? legacy : undefined;
    }

    /** Explicit local reset API; a failed write preserves the entire prior profile. Old product archives are untouched. */
    resetProgress(): void {
        return this.command('resetProgress', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        const next = blankProfile();
        this.source?.migrateProfile?.(next);
        next.nextRunSequence = this.profile.nextRunSequence;
        const parked = this.deferred; this.deferred = undefined;
        try { this.commit(next); } catch (error) { this.deferred = parked; throw error; }

        });
    }

    private enterable(level: PlayLevel, profile: LocalPlayProfile): boolean {
        if (level.side) return !!profile.orchardRewards?.challenges[level.id];
        if ((this.source?.playtest || GARDEN_PLAYTEST.unlockAll) && parseGardenLevelId(level.id)?.gardenId === level.chapterId) return true;
        return (!level.prerequisiteLevelId || profile.levels[level.prerequisiteLevelId]?.clears > 0)
            && (!this.source?.gardenAccess || this.source.gardenAccess(level.chapterId, profile));
    }
    canEnter(levelId: string): boolean {
        this.refresh(); const level = this.resolveLevel(levelId); return !!level && this.enterable(level, this.profile);
    }
    worldUnlockStatus(worldId: string) { this.refresh(); return worldUnlockStatus(this.profile, worldId); }
    purchaseWorldUnlock(quote: WorldUnlockQuote): boolean {
        return this.command('purchaseWorldUnlock', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        const next = copy(this.profile);
        if (!purchaseWorldUnlock(next, quote)) return false;
        this.queueDiscoveries(next);
        this.commit(next); return true;

        });
    }
    start(levelId: string, themeId?: ThemeId): RunContext {
        return this.command('start', Array.prototype.slice.call(arguments), () => {
        return this.activateBattle(() => this.startPrepared(levelId, copy(this.profile), themeId));

        });
    }
    private startPrepared(levelId: string, next: LocalPlayProfile, themeId?: ThemeId): RunContext {
        prepareRewardDay(next,this.clock());
        if(this.source?.destinations&&!this.source.playtest)prepareGrowthDay(next,this.source.destinations(next),this.heldCloudDays);
        let level = this.resolveLevel(levelId, next);
        if (!level || !this.enterable(level, next)) throw new Error('关卡尚未开放。');
        const theme = themeId ?? level.defaultThemeId;
        if (!isThemeId(theme) || theme !== level.defaultThemeId) throw new Error('主题随所属乐园开放。');
        const current = next.activeRun;
        const ending = current && (current.board.status === 'lost' || current.context.levelId === levelId || !current.context.side && !level.side && current.context.worldId === level.worldId);
        const finished = ending ? this.finishLossDraft(next, true) : false;
        const protectedRun = firstClears(next) < STAMINA.protectedClears;
        if (this.source?.stamina && !this.source.playtest) {
            next.stamina = syncStamina(next.stamina, this.clock());
            if (!protectedRun && next.stamina.lives === 0) {
                if (finished) this.commit(next);
                throw new Error('体力不足，请等待恢复或补充体力。');
            }
        }
        this.source?.prepare?.(next, level); level = this.resolveLevel(levelId, next)!;
        if (current?.board.status === 'ready' && current.context.levelId !== levelId && (level.side || current.context.side || current.context.worldId !== level.worldId)) {
            next.suspendedRuns ||= {};
            next.suspendedRuns[current.context.side ? current.context.levelId : level.side ? 'main' : current.context.worldId] = current;
        }
        if (!level.side && next.suspendedRuns) {
            const previousMain = next.suspendedRuns.main;
            if (previousMain && previousMain.context.worldId !== level.worldId) next.suspendedRuns[previousMain.context.worldId] = previousMain;
            delete next.suspendedRuns.main;
            delete next.suspendedRuns[level.worldId];
        }
        if (next.suspendedRuns) delete next.suspendedRuns[levelId];
        const sequence = next.nextRunSequence;
        if (!count(sequence + 1)) throw new Error('本地尝试序号超出有效范围。');
        // Run IDs deduplicate rewards; they must never change a main level's random stream.
        const seed = level.side && !level.fixedOpening ? (level.seed ^ Math.imul(sequence, 0x9E3779B1)) >>> 0 : level.seed;
        const opening = next.initialBoard;
        const board = !level.side && opening?.levelId === levelId && opening.seed === seed && validateSnapshot(opening.board, level.board)
            ? copy(opening.board) : new LevelSession(level.board, seed).snapshot();
        if (!level.side) {
            if (!next.levels[levelId]?.clears) next.initialBoard = { levelId, seed, definition: copy(level.board), board: copy(board) };
            else delete next.initialBoard;
        }
        const dewScore = prepareFruitDewScore(next, level);
        if (level.side) level = this.resolveLevel(levelId, next)!;
        const scores = dewScore?.rule.scores || level.starScores;
        const forestReward = this.source && board.rulesVersion === 'local-v7' ? prepareForestReward(next, level, scores) : undefined;
        const oceanReward = this.source && board.rulesVersion === 'local-v7' ? prepareOceanReward(next, level, scores) : undefined;
        const growthRun=this.source?.destinations&&!this.source.playtest?prepareGrowthRun(next,level):undefined;
        const context: RunContext = { runId: (this.source?.playtest ? 'playtest.' : 'local.') + sequence, sequence, levelId,
            worldId: level.worldId, chapterId: level.chapterId, rulesVersion: board.rulesVersion, seed, themeId: theme,
            rewards: copy(level.rewards), starScores: copy(scores),
            ...(!level.side ? { coinScore: prepareCoinScore(next, level, scores) } : {}),
            ...(this.source?.stamina && !this.source.playtest ? { life: { version: 1 as const, protected: protectedRun } } : {}),
            ...(forestReward ? { forestReward } : {}),
            ...(oceanReward ? { oceanReward } : {}),
            ...(growthRun ? {growthRun} : {}),
            ...(dewScore ? { fruitDewScore: copy(dewScore) } : {}),
            ...(level.side ? { side: copy(level.side) } : {}),
            ...(level.fruit || level.brookDifficulty ? { fruitDew: fruitMainReward(next, level) } : {}) };
        next.activeRun = { context, board, settlement: null, boostersUsed: emptyUsage(), validConnections: 0, boardRevision: 0, hintSequence: 0 };
        next.nextRunSequence++; this.commit(next); return copy(context);
    }
    orchardStatus() { return orchardStatus(copy(this.snapshot()), this.clock(), this.deferred?.dailyRun()); }
    claimFruitWelcome(): boolean {
        return this.command('claimFruitWelcome', Array.prototype.slice.call(arguments), () => {
        const next = this.featureDraft();
        if(next.growth){if(!claimGrowthOrchardWelcome(next))return false;}
        else if (!claimFruitWelcome(next)) return false;
        this.commit(next); return true;

        });
    }
    private growthDraft():LocalPlayProfile {const next=this.featureDraft();prepareGrowthDay(next,this.source?.destinations?.(next)||[],this.deferred?.heldGrowthDays()||this.heldCloudDays);return next;}
    growthStatus(world:GrowthWorld='world.fruit') {const next=this.growthDraft();return growthStatus(next,world,this.source?.destinations?.(next)||[]);}
    campHomeStatus() { return campHomeStatus(this.featureDraft()); }
    inviteCampFox(revision:number):boolean {
        return this.command('inviteCampFox', Array.prototype.slice.call(arguments), () => {const next=this.featureDraft();if(!inviteCampFox(next,revision))return false;this.commit(next);return true;
        });
    }
    buildCampHome(revision:number):boolean {
        return this.command('buildCampHome', Array.prototype.slice.call(arguments), () => {const next=this.featureDraft();if(!buildCampHome(next,revision))return false;this.commit(next);return true;
        });
    }
    placeCampHouse(point:NonNullable<CampHomeState['housePlacement']>,revision:number):boolean {
        return this.command('placeCampHouse', Array.prototype.slice.call(arguments), () => {const next=this.featureDraft();if(!placeCampHouse(next,point,revision))return false;this.commit(next);return true;
        });
    }
    campGardenStatus() {return campGardenStatus(this.featureDraft(),this.clock());}
    campGardenCommand(command:CampGardenCommand):boolean {
        return this.command('campGardenCommand', [command], () => {
            const next=this.featureDraft();
            if(!applyCampGarden(next,command,this.clock()))return false;
            this.commit(next);return true;
        });
    }
    campGardenAction(action:CampGardenAction,plot:number,revision:number):boolean {
        return this.command('campGardenAction', Array.prototype.slice.call(arguments), () => {const next=this.featureDraft();if(!actCampGarden(next,action,plot,revision,this.clock()))return false;this.commit(next);return true;
        });
    }
    craftRegional(world:GrowthWorld,inputs:RegionalMaterialId[],quantity:number,expected:number):boolean {
        return this.command('craftRegional', Array.prototype.slice.call(arguments), () => {const next=this.growthDraft();if(!craftRegional(next,world,inputs,quantity,expected))return false;this.commit(next);return true;
        });
    }
    redeemCollection(id:CollectionAvatarId,expected:number):boolean {
        return this.command('redeemCollection', Array.prototype.slice.call(arguments), () => {const next=this.growthDraft();if(!redeemCollection(next,id,expected))return false;this.commit(next);return true;
        });
    }
    setCollectionTarget(id:CollectionAvatarId):boolean {
        return this.command('setCollectionTarget', Array.prototype.slice.call(arguments), () => {const next=this.growthDraft();if(!setCollectionTarget(next,id))return false;this.commit(next);return true;
        });
    }
    buyGrowthCosmetic(id:GrowthCosmeticId,expected:number):boolean {
        return this.command('buyGrowthCosmetic', Array.prototype.slice.call(arguments), () => {const next=this.growthDraft();if(!buyGrowthCosmetic(next,id,expected))return false;this.commit(next);return true;
        });
    }
    claimCommission(id:string,expected:number):boolean {
        return this.command('claimCommission', Array.prototype.slice.call(arguments), () => {const next=this.growthDraft();if(!claimCommission(next,id,expected))return false;this.commit(next);return true;
        });
    }
    claimGrowthMilestone(world:GrowthWorld,n:number,expected:number):boolean {
        return this.command('claimGrowthMilestone', Array.prototype.slice.call(arguments), () => {const next=this.growthDraft();if(!claimGrowthMilestone(next,world,n,expected))return false;this.commit(next);return true;
        });
    }
    claimFirstJourney(expected:number):boolean {
        return this.command('claimFirstJourney', Array.prototype.slice.call(arguments), () => {const next=this.growthDraft();if(!claimFirstJourney(next,expected))return false;this.commit(next);return true;
        });
    }
    buyCoinLife(quote:CoinLifeQuote):boolean {
        return this.command('buyCoinLife', Array.prototype.slice.call(arguments), () => {if(!this.source?.stamina||this.source.playtest)return false;const next=this.growthDraft();if(!buyCoinLife(next,quote,this.clock()))return false;this.commit(next);return true;
        });
    }
    startOrchardChallenge(mode: OrchardChallenge['mode']): RunContext {
        return this.command('startOrchardChallenge', Array.prototype.slice.call(arguments), () => {
        if (this.deferred) return this.activateBattle(() => this.startOrchardChallenge(mode));
        this.finalizeLoss();
        const next = this.featureDraft(), resume = mode === 'daily' ? orchardStatus(next, this.clock()).dailyResume
            : [next.activeRun, ...Object.values(next.suspendedRuns || {})].find(run => run?.context.side?.mode === 'harvest' && run.board.status === 'ready')?.context.levelId;
        const id = resume || prepareOrchardChallenge(next, mode, this.clock());
        if (next.activeRun?.context.levelId === id && next.activeRun.board.status === 'ready') return copy(next.activeRun.context);
        const stored = next.suspendedRuns?.[id];
        if (stored?.board.status === 'ready') {
            if (next.activeRun?.board.status === 'ready') {
                next.suspendedRuns![next.activeRun.context.side ? next.activeRun.context.levelId : 'main'] = next.activeRun;
            }
            delete next.suspendedRuns![id]; next.activeRun = stored; this.commit(next); return copy(stored.context);
        }
        return this.startPrepared(id, next);

        });
    }
    leaveOrchardChallenge(): void {
        return this.command('leaveOrchardChallenge', Array.prototype.slice.call(arguments), () => {
        if (this.deferred) return this.activateBattle(() => this.leaveOrchardChallenge());
        this.finalizeLoss();
        this.refresh(); if (!this.profile.activeRun?.context.side) return;
        const next = copy(this.profile), run = next.activeRun!; next.suspendedRuns ||= {};
        if (run.board.status === 'ready') next.suspendedRuns[run.context.levelId] = run;
        next.activeRun = next.suspendedRuns.main || null; delete next.suspendedRuns.main; this.commit(next);

        });
    }

    switchTheme(themeId: ThemeId): void {
        return this.command('switchTheme', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        if (!isThemeId(themeId)) throw new Error('主题不存在。');
        const next = copy(this.profile);
        if (!next.activeRun) throw new Error('没有正在进行的关卡。');
        if (themeId !== this.resolveLevel(next.activeRun.context.levelId)!.defaultThemeId) throw new Error('主题随所属乐园开放，不能在局内切换。');
        next.activeRun.context.themeId = themeId;
        this.commit(next);

        });
    }

    hint(): CellId[] | null {
        this.refresh();
        return this.profile.activeRun?.board.status === 'ready' ? this.restoreBoard().hint() : null;
    }

    submit(path: CellId[]): MoveResult {
        return this.command('submit', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        const session = this.restoreBoard();
        const result = session.submit(path);
        if (!result.accepted) return result;
        const victory = session.finishVictory();
        if (victory) result.victory = victory;
        const next = copy(this.profile);
        if (next.tutorial && next.activeRun!.context.levelId === this.levels.keys().next().value) next.tutorial.firstConnectionComplete = true;
        next.activeRun!.board = session.snapshot();
        next.activeRun!.validConnections++;
        next.activeRun!.boardRevision++;
        prepareRewardDay(next, this.clock());
        next.features.daily.connections++;
        this.settle(next);
        updateQuestRewards(next);
        this.commit(next);
        return result;

        });
    }

    canFinishExploration(): boolean { return !!this.profile.activeRun && this.restoreBoard().canFinishExploration(); }
    finishExploration(): MoveResult {
        return this.command('finishExploration', Array.prototype.slice.call(arguments), () => {
        this.refresh(); const session = this.restoreBoard(), result = session.finishExploration();
        if (!result.accepted) return result;
        const victory = session.finishVictory(); if (victory) result.victory = victory;
        const next = copy(this.profile); next.activeRun!.board = session.snapshot(); next.activeRun!.boardRevision++;
        prepareRewardDay(next, this.clock()); this.settle(next); updateQuestRewards(next); this.commit(next); return result;

        });
    }

    useBooster(id: BoosterId, target?: CellId): MoveResult {
        return this.command('useBooster', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        const rejected = (reason: string): MoveResult => ({ accepted: false, reason, cleared: [], activated: [], moves: [], reshuffled: false, score: 0 });
        const run = this.profile.activeRun;
        if (id !== 'hammer' && id !== 'shuffle' || !run || run.board.status !== 'ready') return rejected('当前不能使用道具');
        if (this.profile.inventory[id] < 1) return rejected('道具不足');
        const session = this.restoreBoard();
        let result: MoveResult;
        if (id === 'hammer') {
            if (!target) return rejected('需要选择棋子');
            result = session.hammer(target);
        } else {
            if (!session.shuffle()) return rejected('当前不能重排');
            const positions = new Map(run.board.cells.filter(cell => cell.piece).map(cell => [cell.piece!.id, cell.id]));
            result = { accepted: true, cleared: [], activated: [], reshuffled: true, score: 0,
                moves: session.snapshot().cells.filter(cell => cell.piece && positions.get(cell.piece.id) !== cell.id)
                    .map(cell => ({ pieceId: cell.piece!.id, from: positions.get(cell.piece!.id)!, to: cell.id, kind: cell.piece!.kind })) };
        }
        if (!result.accepted) return result;
        const victory = session.finishVictory();
        if (victory) result.victory = victory;
        const next = copy(this.profile);
        next.activeRun!.board = session.snapshot();
        next.activeRun!.boardRevision++;
        next.activeRun!.boostersUsed[id]++;
        next.inventory[id]--;
        prepareRewardDay(next, this.clock());
        this.settle(next);
        updateQuestRewards(next);
        this.commit(next);
        return result;

        });
    }

    swapPieces(first: CellId, second: CellId, request: HintRequest): MoveResult {
        return this.command('swapPieces', Array.prototype.slice.call(arguments), () => {
            this.refresh();
            const run = this.profile.activeRun;
            if (!run || run.board.status !== 'ready' || this.profile.inventory.hint < 1 || !swapGloveUnlocked(this.profile)
                || !request || request.runId !== run.context.runId || request.boardRevision !== run.boardRevision || request.sequence !== run.hintSequence)
                return { accepted: false, reason: '当前不能换位', cleared: [], activated: [], moves: [], reshuffled: false, score: 0 };
            const session = this.restoreBoard(), result = session.swapPieces(first, second);
            if (!result.accepted) return result;
            const next = copy(this.profile);
            next.inventory.hint--;
            next.activeRun!.board = session.snapshot();
            next.activeRun!.hintSequence++;
            next.activeRun!.boardRevision++;
            this.commit(next);
            return result;
        });
    }

    /** Kept for historical clients/receipts. Passive hints never call this command. */
    useHint(request?: HintRequest): CellId[] | null {
        return this.command('useHint', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        const run = this.profile.activeRun;
        if (!run || run.board.status !== 'ready' || this.profile.inventory.hint < 1
            || request && (request.runId !== run.context.runId || request.boardRevision !== run.boardRevision || request.sequence !== run.hintSequence)) return null;
        const path = this.restoreBoard().hint();
        if (!path) return null;
        const next = copy(this.profile); next.inventory.hint--; next.activeRun!.hintSequence++;
        this.commit(next); return path;

        });
    }

    purchaseBooster(id: InventoryId): boolean {
        return this.command('purchaseBooster', Array.prototype.slice.call(arguments), () => { return this.purchaseOffer(id + '.pack');
        });
    }
    purchaseOffer(id: string, expectedSequence?: number, quote?: ShopQuote, quantity = 1): boolean {
        return this.command('purchaseOffer', Array.prototype.slice.call(arguments), () => {
        this.refresh();
        const offer = SHOP_OFFERS.find(o => o.id === id);
        const order = offer && shopPurchase(offer, quantity, this.clock());
        if (!offer || !order || this.profile.wallet.coins < order.coins
            || quote && (quote.version !== FEATURE_ECONOMY_VERSION || quote.coins !== order.unitCoins)
            || expectedSequence !== undefined && expectedSequence !== this.profile.features.purchaseSequence) return false;
        const next = this.featureDraft(); next.wallet.coins -= order.coins;
        grantReward(next, order.reward); next.features.purchaseSequence++;
        if (!count(next.features.purchaseSequence)) throw new Error('购买序号超出范围。');
        this.commit(next); return true;

        });
    }
    featureStatus() {
        const next = this.featureDraft(), f = next.features, clears = firstClears(next);
        const signed = f.signIn.lastDay === f.lastDay, index = (f.signIn.claimed + (signed ? 6 : 0)) % 7;
        const unlocked = {} as Record<MapFeatureId, boolean>;
        for (const id of Object.keys(FEATURE_UNLOCK_CLEARS) as MapFeatureId[]) unlocked[id] = clears >= FEATURE_UNLOCK_CLEARS[id];
        return { day: f.lastDay, clears, unlocked, orchard: orchardStatus(next, this.clock(), this.deferred?.dailyRun()),
            signIn: { index, signed, claimed: f.signIn.claimed, reward: SIGN_IN_REWARDS[index] },
            spin: copy(f.spin), tickets: f.tickets, daily: copy(f.daily), gifts: giftOffers(next, Array.from(this.levels.values())) };
    }
    claimSignIn(): Reward | null {
        return this.command('claimSignIn', Array.prototype.slice.call(arguments), () => {
        const next = this.featureDraft(), f = next.features;
        if (firstClears(next) < FEATURE_UNLOCK_CLEARS.signin || f.signIn.lastDay === f.lastDay) return null;
        const reward = copy(SIGN_IN_REWARDS[f.signIn.claimed % 7]);
        grantReward(next, reward); f.signIn.claimed++; f.signIn.lastDay = f.lastDay;
        if (!count(f.signIn.claimed)) throw new Error('签到记录超出范围。');
        this.commit(next); return reward;

        });
    }
    spin(): SpinResult | null {
        return this.command('spin', Array.prototype.slice.call(arguments), () => {
        const next = this.featureDraft(), f = next.features;
        if (firstClears(next) < FEATURE_UNLOCK_CLEARS.spin) return null;
        if (!f.spin.freeUsed) f.spin.freeUsed = true;
        else if (!f.spin.ticketUsed && f.tickets > 0) { f.tickets--; f.spin.ticketUsed = true; }
        else return null;
        const random = this.random();
        if (!Number.isFinite(random) || random < 0 || random >= 1) throw new Error('随机结果无效。');
        let roll = Math.floor(random * 10000), index = SPIN_PRIZES.length - 1;
        for (let i = 0; i < SPIN_PRIZES.length; i++) { roll -= SPIN_PRIZES[i].weight; if (roll < 0) { index = i; break; } }
        const reward: Reward = copy(SPIN_PRIZES[index].reward);
        grantReward(next, reward); f.spin.sequence++;
        if (!count(f.spin.sequence)) throw new Error('花轮记录超出范围。');
        f.spin.result = { sequence: f.spin.sequence, index, day: f.lastDay, reward, poolVersion: SPIN_POOL_VERSION };
        this.commit(next); return copy(f.spin.result);

        });
    }
    claimGifts(ids?: string[]): Reward | null {
        return this.command('claimGifts', Array.prototype.slice.call(arguments), () => {
        const next = this.featureDraft(), eligible = giftOffers(next, Array.from(this.levels.values())).filter(g => g.ready && (!ids || ids.includes(g.id)));
        if (!eligible.length) return null;
        const reward: Reward = {};
        for (const g of eligible) {
            for (const [key, n] of Object.entries(g.reward) as [keyof Reward, number][]) reward[key] = (reward[key] || 0) + n;
            next.features.gifts.push(g.id);
        }
        grantReward(next, reward); this.commit(next); return reward;

        });
    }
    private featureDraft(): LocalPlayProfile { this.refresh(); const next = copy(this.profile); prepareRewardDay(next, this.clock()); return next; }

    /** Safe to call after animation, after reload, or repeatedly from a result button. */
    settlement(): RunSettlement | null {
        this.refresh(); const run = this.profile.activeRun;
        if (run?.board.status === 'lost' && run.context.life && !run.lossFinalized && !run.settlement)
            return { runId: run.context.runId, levelId: run.context.levelId, outcome: 'lost', firstClear: false, score: run.board.score, stars: 0, coins: 0, experience: 0 };
        return copy(run?.settlement ?? null);
    }

    staminaStatus() {
        this.refresh(); const now = this.clock(), s = syncStamina(this.profile.stamina && copy(this.profile.stamina), now);
        // The one-second UI clock must not copy an ever-growing level history.
        const calendar = { ...this.profile, features: copy(this.profile.features) };
        prepareRewardDay(calendar, now); const day = calendar.features.lastDay;
        const used = this.profile.adRewards?.staminaDay === day ? this.profile.adRewards.staminaClaims : 0;
        return { enabled: !!this.source?.stamina && !this.source.playtest, lives: s.lives, maximum: STAMINA.maximum,
            recoveryMs: s.lives === STAMINA.maximum ? 0 : STAMINA.recoveryMs - (s.lastAt - s.recoveryAt), adRemaining: STAMINA.dailyAds - used };
    }
    canContinueWithAd(): boolean {
        this.refresh(); const r = this.profile.activeRun;
        return !!r?.context.life && r.board.status === 'lost' && !r.lossFinalized && !r.board.adSteps && !r.settlement;
    }
    /** Final abandonment owns the debit; retain older paid-run markers to prevent a second charge. */
    private chargeLifeDraft(profile: LocalPlayProfile, run: ActiveRun): void {
        if (!run.context.life || run.lifeDebit !== undefined) return;
        profile.stamina = syncStamina(profile.stamina, this.clock());
        run.lifeDebit = !run.context.life.protected && profile.stamina.lives > 0 ? 1 : 0;
        if (run.lifeDebit) spendLife(profile.stamina);
    }
    private upgradeUnfinishedLifeRuns(): void {
        if (this.deferred || !this.source?.stamina || this.source.playtest) return;
        const unfinished = (r: ActiveRun | null | undefined): boolean => !!r && !r.settlement && !r.lossFinalized;
        const runs = [this.profile.activeRun, ...Object.values(this.profile.suspendedRuns || {})];
        if (!runs.some(r => unfinished(r) && !r!.context.life)) return;
        const next = copy(this.profile);
        next.stamina = syncStamina(next.stamina, this.clock());
        for (const run of [next.activeRun, ...Object.values(next.suspendedRuns || {})]) {
            if (!unfinished(run) || !run) continue;
            run.context.life ||= { version: 1, protected: !run.context.side && firstClears(next) < STAMINA.protectedClears };
        }
        this.commit(next);
    }
    private finishLossDraft(next: LocalPlayProfile, abandon = false): boolean {
        const run = next.activeRun;
        if (!run || run.lossFinalized || run.board.status === 'won' || run.board.status === 'ready' && (!abandon || !run.boardRevision)) return false;
        if (run.board.status === 'ready') {
            const game = new LevelSession(this.runLevel(run, next)!.board, run.context.seed, run.board);
            if (game.canFinishExploration()) { game.finishExploration(); game.finishVictory(); run.board = game.snapshot(); run.boardRevision++; prepareRewardDay(next, this.clock()); this.settle(next); updateQuestRewards(next); return true; }
            if (!run.context.life) return false;
            game.abandon(); run.board = game.snapshot();
        }
        if (!run.context.life) return false;
        next.stamina = syncStamina(next.stamina, this.clock());
        this.chargeLifeDraft(next, run);
        run.lossFinalized = true; prepareRewardDay(next, this.clock()); this.settle(next); updateQuestRewards(next); return true;
    }
    finalizeLoss(): boolean {
        return this.command('finalizeLoss', Array.prototype.slice.call(arguments), () => {
        this.refresh(); const next = copy(this.profile); if (!this.finishLossDraft(next)) return false; this.commit(next); return true;

        });
    }
    prepareAdReward(placement: AdPlacement): AdRewardToken {
        return this.command('prepareAdReward', Array.prototype.slice.call(arguments), () => {
        const next = this.featureDraft();
        if (placement !== 'stamina' && placement !== 'continue') throw new Error('未知广告奖励。');
        if (placement === 'continue' ? !this.canContinueWithAd() : !this.staminaStatus().enabled || this.staminaStatus().lives >= STAMINA.maximum || !this.staminaStatus().adRemaining)
            throw new Error('当前不能领取这项广告奖励。');
        next.adRewards ||= { version: 1, nextSequence: 1, staminaDay: '', staminaClaims: 0 };
        const s = next.adRewards;
        if (!count(s.nextSequence + 1)) throw new Error('广告序号超出范围。');
        const token: AdRewardToken = { sequence: s.nextSequence++, placement, day: next.features.lastDay,
            ...(placement === 'continue' ? { runId: next.activeRun!.context.runId } : {}) };
        s.pending = token; this.commit(next); return copy(token);

        });
    }
    cancelAdReward(token: AdRewardToken): void {
        return this.command('cancelAdReward', Array.prototype.slice.call(arguments), () => {
        this.refresh(); if (JSON.stringify(this.profile.adRewards?.pending) !== JSON.stringify(token)) return;
        const next = copy(this.profile); delete next.adRewards!.pending; this.commit(next);

        });
    }
    redeemAdReward(token: AdRewardToken): boolean {
        return this.command('redeemAdReward', Array.prototype.slice.call(arguments), () => {
        const next = this.featureDraft();
        if (JSON.stringify(next.adRewards?.pending) !== JSON.stringify(token)) return false;
        const s = next.adRewards!;
        if (token.placement === 'continue') {
            if (!this.canContinueWithAd() || next.activeRun!.context.runId !== token.runId) throw new Error('续玩对局已经变化。');
            const run = next.activeRun!, game = new LevelSession(this.runLevel(run, next)!.board, run.context.seed, run.board);
            game.continueWithAd(STAMINA.continueSteps); run.board = game.snapshot(); run.continuationAd = token.sequence; run.boardRevision++;
        } else {
            next.stamina = syncStamina(next.stamina, this.clock());
            if (next.stamina.lives < STAMINA.maximum) {
                if (s.staminaDay < token.day) { s.staminaDay = token.day; s.staminaClaims = 0; }
                if (s.staminaDay === token.day && s.staminaClaims >= STAMINA.dailyAds) throw new Error('今日广告补充次数已用完。');
                next.stamina.lives = Math.min(STAMINA.maximum, next.stamina.lives + STAMINA.adLives);
                if (next.stamina.lives === STAMINA.maximum) next.stamina.recoveryAt = next.stamina.lastAt;
                if (s.staminaDay === token.day) s.staminaClaims++;
            }
        }
        delete s.pending; this.commit(next); return true;

        });
    }

    private restoreBoard(): LevelSession {
        const run = this.profile.activeRun;
        if (!run) throw new Error('没有正在进行的关卡。');
        return new LevelSession(this.runLevel(run)!.board, run.context.seed, run.board);
    }

    private settle(profile: LocalPlayProfile): void {
        const run = profile.activeRun!;
        if (run.board.status === 'ready' || run.settlement) return;
        if (run.board.status === 'lost' && run.context.life) {
            // The first defeat is a saved continuation offer. Exhausting the one continuation is final.
            if (!run.lossFinalized && !run.board.adSteps) return;
            run.lossFinalized = true;
            this.chargeLifeDraft(profile, run);
        }
        if (run.board.status === 'won' && run.lifeDebit === 1 && !run.lifeRefunded) {
            profile.stamina = syncStamina(profile.stamina, this.clock());
            profile.stamina.lives = Math.min(STAMINA.maximum, profile.stamina.lives + 1);
            if (profile.stamina.lives === STAMINA.maximum) profile.stamina.recoveryAt = profile.stamina.lastAt;
            run.lifeRefunded = true;
        }
        if (run.validConnections > 0) { profile.features.daily.completed++; if (run.board.status === 'won') profile.features.daily.wins++; }
        const level = this.resolveLevel(run.context.levelId)!;
        const { rewards, starScores } = run.context;
        const previous = profile.levels[level.id];
        const won = run.board.status === 'won';
        if (won && profile.initialBoard?.levelId === level.id) delete profile.initialBoard;
        const firstClear = won && (run.context.side ? !profile.orchardRewards?.challenges[level.id]?.claimed : !previous?.clears);
        const stars = won ? 1 + Number(run.board.score >= starScores[0]) + Number(run.board.score >= starScores[1]) : 0;
        const coinRule = run.context.coinScore;
        const coins = won ? coinRule ? Math.max(0, coinEntitlement(coinRule, run.board.score) - coinRule.paid)
            : firstClear ? rewards.firstClearCoins : rewards.replayCoins : 0;
        const experience = firstClear ? rewards.firstClearExperience : 0;
        if (!count(profile.wallet.coins + coins) || !count(profile.character.experience + experience)
            || !count((previous?.clears ?? 0) + Number(won))) throw new Error('结算数量超出有效范围。');
        run.settlement = { runId: run.context.runId, levelId: level.id, outcome: run.board.status as 'won' | 'lost',
            firstClear, score: run.board.score, stars, coins, experience };
        profile.wallet.coins += coins;
        profile.character.experience += experience;
        if (won && !run.context.side && this.source && (!this.source.playtest || this.source.progression)) {
            completeFruitLesson(profile, level); completeOtherGardenLesson(profile, level);
        }
        if (won && run.context.forestReward) {
            const reward = awardForestReward(profile, run);
            if (reward.amount) run.settlement.forestEmblem = reward.amount;
            if (reward.treasure) run.settlement.forestTreasure = reward.treasure;
        }
        if (won && run.context.oceanReward) {
            const amount=awardOceanReward(profile,run);if(amount)run.settlement.tidalCrystal=amount;
        }
        if (won && !run.context.side) profile.levels[level.id] = { clears: (previous?.clears ?? 0) + 1,
            bestScore: Math.max(previous?.bestScore ?? 0, run.board.score), bestStars: Math.max(previous?.bestStars ?? 0, stars),
            ...(coinRule ? { coinReward: { ...copy(coinRule), paid: Math.max(coinRule.paid, coinEntitlement(coinRule, run.board.score)) } } : {}) };
        const stage = won && !run.context.side && !level.experience && this.source?.destinations && !this.source.playtest && worldRouteNumber(level.id);
        if (stage) {
            const reward = settledDiscovery(profile, level.worldId as GrowthWorld, stage, previous);
            if (reward) run.settlement.discoveryReward = reward;
        }
        if (won) {
            const pages = profile.orchardRewards?.journalPages || 0, welcome = !profile.orchardRewards?.introduced;
            const amount = run.context.side ? awardOrchardChallenge(profile, level.id, run.board.score, stars)
                : level.worldId === 'world.fruit' && (level.fruit || run.board.mechanic?.kind === 'brook-irrigation') ? awardFruitMain(profile, firstClear, run.context.fruitDew || 0,
                    run.context.fruitDewScore ? { levelId: level.id, score: run.board.score, allowance: run.context.fruitDewScore } : undefined, !run.context.coinScore) : 0;
            if (amount) run.settlement.fruitDew = amount;
            if ((profile.orchardRewards?.journalPages || 0) > pages) run.settlement.fruitDewJournal = run.context.fruitDewScore?.rule.version === 3 ? FRUIT_JOURNAL : 15;
            if (!run.context.side && welcome && profile.orchardRewards?.introduced) run.settlement.fruitDewWelcome = true;
        }
        awardGrowthSettlement(profile,run);
        if (won && !run.context.side) this.queueDiscoveries(profile);
    }

    private queueDiscoveries(profile: LocalPlayProfile): void {
        if (this.source?.destinations && profile.discoveries) {
            const earned = this.source.destinations(profile).filter(id => !profile.discoveries!.known.includes(id));
            profile.discoveries.known.push(...earned);
            profile.discoveries.pending.push(...earned);
        }
    }

    private prepareDiscoveries(profile: LocalPlayProfile): LocalPlayProfile {
        prepareCampHome(profile);
        if (this.source?.destinations && !this.source.playtest) rememberWorldUnlocks(profile, profile.discoveries?.known);
        if (this.source?.destinations && !this.source.playtest) {
            ensureGrowth(profile);
            prepareAlbumLegacy(profile);
        }
        // Existing archives start with their earned destinations acknowledged, avoiding a backlog on upgrade.
        if (this.source?.destinations && !profile.discoveries)
            profile.discoveries = { known: this.source.destinations(profile), pending: [] };
        return profile;
    }

    private restoreGloveLinks(profile: LocalPlayProfile): void {
        const restore = (run: ActiveRun): ActiveRun => {
            if (!(run?.hintSequence > 0) || run.board?.status !== 'ready' || !run.context?.levelId) return run;
            try {
                const opening = profile.initialBoard;
                const frozen = opening?.levelId === run.context.levelId && opening.seed === run.context.seed ? opening.definition : undefined;
                const level = this.resolveLevel(run.context.levelId, profile)?.board;
                for (const definition of new Set([level, frozen])) {
                    const board = definition && recoverGloveDeadlock(run.board, definition);
                    if (board) return { ...run, board };
                }
            } catch { /* Malformed archives still go through normal validation and recovery. */ }
            return run;
        };
        if (profile.activeRun) profile.activeRun = restore(profile.activeRun);
        if (profile.suspendedRuns && typeof profile.suspendedRuns === 'object' && !Array.isArray(profile.suspendedRuns)) {
            profile.suspendedRuns = Object.fromEntries(Object.entries(profile.suspendedRuns).map(([key, run]) => [key, restore(run)]));
        }
    }

    private decode(raw: string | null): LocalPlayProfile {
        if (raw === null) {
            const value = this.prepareDiscoveries(blankProfile());
            this.source?.migrateProfile?.(value);
            this.migrationBackup = undefined;
            this.deferred = this.browsing ? new DeferredBattle(value) : undefined;
            return value;
        }
        let value: LocalPlayProfile;
        try { value = JSON.parse(raw) as LocalPlayProfile; }
        catch (error) { throw new ProfileReadError({ code: 'S02', section: 'json' }, error); }
        if (value && value.schemaVersion === 1) {
            delete value.pendingBattle;
            delete value.pendingMainBattle; delete value.pendingGardenBattles;
            migrateForestAppearanceIds(value.otherGardens);
            const legacy = !Object.prototype.hasOwnProperty.call(value, 'features');
            if (legacy && !Object.prototype.hasOwnProperty.call(value, 'inventory')) value.inventory = starterInventory();
            if (legacy && value.inventory && !Object.prototype.hasOwnProperty.call(value.inventory, 'hint')) value.inventory.hint = 3;
            if (legacy) value.features = newFeatures();
            if (value.activeRun && typeof value.activeRun === 'object' && !Array.isArray(value.activeRun)) {
                if (!Object.prototype.hasOwnProperty.call(value.activeRun, 'boostersUsed')) value.activeRun.boostersUsed = emptyUsage();
                if (!Object.prototype.hasOwnProperty.call(value.activeRun, 'validConnections')) value.activeRun.validConnections = 0;
                if (!Object.prototype.hasOwnProperty.call(value.activeRun, 'boardRevision')) value.activeRun.boardRevision = 0;
                if (!Object.prototype.hasOwnProperty.call(value.activeRun, 'hintSequence')) value.activeRun.hintSequence = 0;
            }
        }
        const migrationBackup = this.source?.migrateProfile?.(value);
        const deferred = this.browsing && value && typeof value === 'object' ? new DeferredBattle(value) : undefined;
        if (!deferred && value?.schemaVersion === 1) this.restoreGloveLinks(value);
        if (validFruitCampaign(value?.fruitCampaign)) {
            const recipes = value?.fruitCampaign?.recipes;
            const draftRecipe = (recipe: FruitRecipeRef): boolean => recipe.version === 9 || recipe.version === 10 && recipe.calibration === undefined;
            const unpublished = (run: ActiveRun | null | undefined): boolean => !!run && !!recipes?.[run.context?.levelId] && draftRecipe(recipes[run.context.levelId]);
            if (recipes && Object.values(recipes).some(draftRecipe)) {
                // Unreleased V9 test boards can be retired without spending a life or resetting earned assets.
                // Validate the rest of the archive first; an invalid archive must never be silently repaired.
                const draft = copy(value);
                if (unpublished(draft.activeRun)) draft.activeRun = null;
                if (draft.suspendedRuns) for (const [key, run] of Object.entries(draft.suspendedRuns)) {
                    if (unpublished(run)) delete draft.suspendedRuns[key];
                }
                if (this.isProfile(draft)) {
                    for (const recipe of Object.values(recipes)) if (draftRecipe(recipe)) { recipe.version = 10; recipe.calibration = 1; }
                    value.activeRun = draft.activeRun;
                    if (draft.suspendedRuns) value.suspendedRuns = draft.suspendedRuns;
                }
            }
        }
        let issue: ProfileIssue = { code: 'S03', section: 'base' };
        try {
            if (!this.isProfile(value, next => { issue = next; })) throw new ProfileReadError(issue);
        } catch (error) {
            if (error instanceof ProfileReadError) throw error;
            throw new ProfileReadError(issue, error);
        }
        if (!Object.prototype.hasOwnProperty.call(JSON.parse(raw), 'features')) this.repository.backupLegacy(raw);
        this.deferred = deferred;
        this.migrationBackup = migrationBackup;
        return copy(this.prepareDiscoveries(value));
    }
    private refresh(): void {
        const raw = this.repository.read();
        if (raw !== this.raw) { const next = this.decode(raw); this.profile = next; this.raw = raw; this.upgradeUnfinishedLifeRuns(); }
    }
    private commit(next: LocalPlayProfile): void {
        // One synchronous write owns all gameplay, purchase and reward changes. Never publish before saving.
        this.prepareDiscoveries(next);
        delete next.pendingBattle;
        delete next.pendingMainBattle; delete next.pendingGardenBattles;
        let issue: ProfileIssue = { code: 'S03', section: 'base' };
        if (!this.isProfile(next, value => { issue = value; }))
            throw new Error(`事务产生了无效档案，未保存。 [${issue.code}:${issue.section}]`);
        this.raw = this.repository.save(this.raw, this.deferred ? this.deferred.merge(next) : next, this.migrationBackup);
        this.migrationBackup = undefined;
        this.profile = next;
    }

    private isProfile(value: unknown, onIssue?: (issue: ProfileIssue) => void): value is LocalPlayProfile {
        const reject = (code: string, section: string, levelId?: string): false => { onIssue?.({ code, section, ...(levelId ? { levelId } : {}) }); return false; };
        if (!value || typeof value !== 'object') return reject('S03', 'base');
        const profile = value as LocalPlayProfile;
        if (!validGrowth(profile)) return reject('S04', 'growth');
        if (!validForestEconomy(profile)) return reject('S05', 'forest-economy');
        if (!validOceanEconomy(profile)) return reject('S05', 'ocean-economy');
        if (!validStamina(profile.stamina)) return reject('S06', 'stamina');
        if (!validAdRewards(profile.adRewards)) return reject('S06', 'ad-rewards');
        if (!validWorkshop(profile)) return reject('S05', 'workshop');
        if (profile.equipment && (!isAvatarId(profile.equipment.avatar) || !avatarOwned(profile,profile.equipment.avatar)
            || (['avatarFrame','profileBackground'] as const).some(field=>profile.equipment![field]!==undefined&&(!profile.growth?.cosmetics.includes(profile.equipment![field]!)
                || !growthCosmetics.some(c=>c.id===profile.equipment![field]&&c.kind===(field==='avatarFrame'?'frame':'background')))))) return reject('S05','equipment');
        if (!validOrchardEconomy(profile)) return reject('S05', 'orchard-economy');
        if (!validFruitCampaign(profile.fruitCampaign)) return reject('S07', 'fruit-recipes');
        if (!validOtherGardens(profile.otherGardens)) return reject('S08', 'other-recipes');
        if (!validAlbumLegacy(profile.albumLegacy)) return reject('S08', 'garden-album');
        if (!validWorldRoutes(profile.worldRoutes)) return reject('S08', 'world-routes');
        if (!validWorldUnlocks(profile.worldUnlocks)) return reject('S08', 'world-unlocks');
        if (profile.schemaVersion !== 1) return reject('S03', 'schema');
        if (!profile.wallet || !count(profile.wallet.coins)) return reject('S03', 'wallet');
        if (profile.tutorial !== undefined && (!profile.tutorial || typeof profile.tutorial.firstConnectionComplete !== 'boolean')) return reject('S03', 'tutorial');
        if (!profile.inventory || !count(profile.inventory.hammer) || !count(profile.inventory.shuffle) || !count(profile.inventory.hint)) return reject('S03', 'inventory');
        if (!validFeatures(profile.features)) return reject('S09', 'features');
        if (!profile.character || !count(profile.character.experience)) return reject('S03', 'character');
        if (!count(profile.nextRunSequence) || profile.nextRunSequence < 1) return reject('S03', 'run-sequence');
        if (!profile.levels || typeof profile.levels !== 'object' || Array.isArray(profile.levels)) return reject('S03', 'level-table');
        if (profile.discoveries !== undefined) {
            const d = profile.discoveries;
            const valid = (ids: unknown): ids is string[] => Array.isArray(ids) && ids.length <= 128
                && ids.every(id => typeof id === 'string' && id.length > 0 && id.length <= 100) && new Set(ids).size === ids.length;
            if (!d || !valid(d.known) || !valid(d.pending) || d.pending.some(id => !d.known.includes(id))) return reject('S09', 'discoveries');
        }
        for (const [id, record] of Object.entries(profile.levels)) {
            if (!(this.levels.has(id) || (this.source?.hasLevel ? this.source.hasLevel(id) : this.resolveLevel(id))) || !record || !count(record.clears) || record.clears < 1
                || !count(record.bestScore) || !count(record.bestStars) || record.bestStars < 1 || record.bestStars > 3
                || record.coinReward !== undefined && !validCoinScore(record.coinReward)) return reject('S10', 'level-record', id);
        }
        if (!validCampHome(profile)) return reject('S04', 'camp-home');
        if (!validCampGarden(profile)) return reject('S04', 'camp-garden');
        if (profile.initialBoard !== undefined) {
            onIssue?.({ code: 'S11', section: 'frozen-opening', levelId: profile.initialBoard?.levelId });
            const opening = profile.initialBoard, level = opening && this.resolveLevel(opening.levelId, profile);
            if (!level || level.side || !opening.definition || opening.definition.id !== opening.levelId || !count(opening.seed) || opening.seed > 0xFFFFFFFF
                || !validateSnapshot(opening.board, opening.definition) || opening.board.turn !== 0 || opening.board.status !== 'ready'
                || opening.board.steps !== opening.definition.steps || opening.board.score !== 0) return reject('S11', 'frozen-opening', opening?.levelId);
        }
        if (profile.suspendedRuns !== undefined) {
            if (!profile.suspendedRuns || Array.isArray(profile.suspendedRuns)) return reject('S12', 'suspended-runs');
            const runs = Object.entries(profile.suspendedRuns);
            if (new Set(runs.map(([, run]) => run?.context?.runId)).size !== runs.length) return reject('S12', 'suspended-runs');
            for (const [id, run] of runs) {
                if (!run || run.board.status !== 'ready' || (run.context.side ? id !== run.context.levelId : id !== 'main' && id !== run.context.worldId)
                    || run.context.runId === profile.activeRun?.context.runId
                    || !this.isProfile({ ...profile, suspendedRuns: undefined, activeRun: run }, onIssue)) return reject('S12', 'suspended-runs', run?.context?.levelId);
            }
        }
        if (profile.activeRun === null) return true;
        const run = profile.activeRun;
        const context = run?.context;
        onIssue?.({ code: 'S13', section: 'active-definition', levelId: context?.levelId });
        const level = context && this.runLevel(run, profile);
        if (!level || !context) return reject('S13', 'active-definition', context?.levelId);
        if (!count(context.sequence) || context.sequence < 1
            || context.syncId !== undefined && !/^[A-Za-z0-9_-]{12,96}$/.test(context.syncId)
            || !run.boostersUsed || !count(run.boostersUsed.hammer) || !count(run.boostersUsed.shuffle)
            || !count(run.validConnections) || !count(run.boardRevision) || !count(run.hintSequence)
            || context.sequence >= profile.nextRunSequence || (context.runId !== (this.source?.playtest ? 'playtest.' : 'local.') + context.sequence && !(this.source?.playtest && context.runId === 'local.' + context.sequence))
            || context.worldId !== level.worldId || context.chapterId !== level.chapterId
            || context.rulesVersion !== run.board?.rulesVersion || !isThemeId(context.themeId)
            || !count(context.seed) || context.seed > 0xFFFFFFFF || !context.rewards
            || !Object.values(context.rewards).every(count) || Object.values(context.rewards).length !== 3
            || !count(context.rewards.firstClearCoins) || !count(context.rewards.replayCoins) || !count(context.rewards.firstClearExperience)
            || !Array.isArray(context.starScores) || context.starScores.length !== 2 || !context.starScores.every(count)
            || context.starScores[0] > context.starScores[1]
            || (context.life !== undefined && (!context.life || context.life.version !== 1 || typeof context.life.protected !== 'boolean' || !profile.stamina))
            || (run.lifeDebit !== undefined && (!context.life || ![0, 1].includes(run.lifeDebit) || run.board.status === 'ready' && !run.board.adSteps))
            || (run.lifeRefunded !== undefined && (run.lifeRefunded !== true || run.lifeDebit !== 1 || run.board.status !== 'won' || !run.board.adSteps))
            || (run.lifeDebit === 1 && run.board.status === 'won' && !run.lifeRefunded)
            || (run.lossFinalized !== undefined && (run.lossFinalized !== true || !context.life || run.board.status !== 'lost'))
            || (run.continuationAd !== undefined && (!context.life || !count(run.continuationAd) || !run.continuationAd || run.continuationAd >= (profile.adRewards?.nextSequence || 0) || run.board.adSteps !== 3))
            || (!!run.board.adSteps !== !!run.continuationAd)
            || (context.coinScore !== undefined && (context.side || !validCoinScore(context.coinScore)))
            || (context.fruitDewScore !== undefined && (!context.fruitDewScore || !validFruitDewRule(context.fruitDewScore.rule)
                || !count(context.fruitDewScore.paid) || ![0, ...context.fruitDewScore.rule.amounts].includes(context.fruitDewScore.paid)
                || JSON.stringify(context.starScores) !== JSON.stringify(context.fruitDewScore.rule.scores)))
            || (context.fruitDew !== undefined && (!count(context.fruitDew) || ![0, 1, 2, 4, 6].includes(context.fruitDew)))
            || (context.side ? !level.side || context.side.mode !== level.side.mode || context.side.key !== level.side.key || context.side.reward !== level.side.reward : !!level.side)
            || !validateSnapshot(run.board, level.board)) return reject('S14', 'active-context', context.levelId);
        if (context.fruitDewScore) {
            const receipt = context.fruitDewScore, c = profile.orchardRewards?.challenges[level.id];
            const entry = context.side ? c?.scoreReward && { rule: c.scoreReward, paid: c.paid! } : profile.orchardRewards?.mainDew?.[level.id];
            if (!entry || JSON.stringify(entry.rule) !== JSON.stringify(receipt.rule) || entry.paid < receipt.paid
                || receipt.rule.version !== 2 && run.board.status === 'ready' && entry.paid !== receipt.paid
                || receipt.rule.version === 2 && receipt.paid !== 0) return reject('S15', 'dew-allowance', context.levelId);
        }
        if (context.coinScore) {
            const receipt = context.coinScore, entry = profile.levels[level.id]?.coinReward;
            if (entry ? JSON.stringify({ ...entry, paid: receipt.paid }) !== JSON.stringify(receipt) || entry.paid < receipt.paid
                || run.board.status === 'ready' && entry.paid !== receipt.paid : receipt.paid !== 0) return reject('S15', 'coin-allowance', context.levelId);
        }
        if (!validForestRun(profile, run)) return reject('S16', 'forest-run', context.levelId);
        if (!validOceanRun(profile, run)) return reject('S16', 'ocean-run', context.levelId);
        if (!validGrowthRun(profile,run)) return reject('S16', 'growth-run', context.levelId);
        onIssue?.({ code: 'S17', section: 'settlement', levelId: context.levelId });
        if (run.board.status === 'ready') return run.settlement === null;
        if (run.board.status === 'lost' && context.life && !run.lossFinalized) return run.settlement === null;
        const result = run.settlement;
        if (!result || result.runId !== context.runId || result.levelId !== level.id
            || result.outcome !== run.board.status || result.score !== run.board.score || typeof result.firstClear !== 'boolean'
            || !count(result.stars) || !count(result.coins) || !count(result.experience)
            || (result.discoveryReward !== undefined && (result.outcome !== 'won' || !!context.side || !isWorldRouteLevel(level.id) || !validDiscoveryReward(result.discoveryReward, context.worldId)))
            || (result.fruitDewWelcome !== undefined && result.fruitDewWelcome !== true)
            || (result.fruitDewJournal !== undefined && (result.fruitDewJournal !== (context.fruitDewScore?.rule.version === 3 ? FRUIT_JOURNAL : 15) || context.side?.mode !== 'daily'))
            || (result.fruitDew !== undefined && (!count(result.fruitDew) || result.fruitDew > 29))) return false;
        const won = run.board.status === 'won';
        const stars = won ? 1 + Number(result.score >= context.starScores[0]) + Number(result.score >= context.starScores[1]) : 0;
        const coins = won ? context.coinScore ? Math.max(0, coinEntitlement(context.coinScore, result.score) - context.coinScore.paid)
            : result.firstClear ? context.rewards.firstClearCoins : context.rewards.replayCoins : 0;
        const experience = result.firstClear ? context.rewards.firstClearExperience : 0;
        const record = profile.levels[level.id];
        if (won && context.coinScore && record?.coinReward?.paid !== Math.max(context.coinScore.paid, coinEntitlement(context.coinScore, result.score))) return false;
        if (context.fruitDewScore) {
            const receipt = context.fruitDewScore, earned = fruitDewForScore(receipt.rule, result.score);
            const normal = Math.max(0, earned - receipt.paid) + (result.fruitDewJournal || 0);
            const amount = result.fruitDewWelcome ? receipt.rule.version === 3 ? normal + FRUIT_WELCOME : 12 : normal;
            if (result.stars !== stars || result.coins !== coins || result.experience !== experience
                || (won ? (result.fruitDew || 0) !== amount : !!result.fruitDew || !!result.fruitDewJournal || !!result.fruitDewWelcome)
                || result.fruitDewWelcome && (!result.firstClear || !!context.side)) return false;
            if (context.side) {
                const c = profile.orchardRewards?.challenges[level.id];
                return !!c && (won ? c.claimed && c.paid! >= earned
                    && (result.firstClear ? c.awarded === result.fruitDew : !result.fruitDewJournal) : !result.firstClear);
            }
            const entry = profile.orchardRewards?.mainDew?.[level.id];
            return !!entry && JSON.stringify(entry.rule) === JSON.stringify(receipt.rule)
                && (receipt.rule.version === 2 ? entry.paid === 0 : entry.paid >= (won ? earned : receipt.paid))
                && (won ? !!record && record.bestScore >= result.score && record.bestStars >= stars && (!result.firstClear || record.clears === 1) : !result.firstClear);
        }
        if (context.side) {
            const c = profile.orchardRewards?.challenges[level.id];
            return !!c && result.stars === stars && result.coins === coins && result.experience === experience
                && (won ? c.claimed && (result.fruitDew || 0) === (result.firstClear ? c.awarded : 0) : !result.firstClear && !result.fruitDew);
        }
        if (result.fruitDew && (!won || !result.firstClear || !level.fruit && !level.brookDifficulty || ![3, 12, context.fruitDew].includes(result.fruitDew))) return false;
        return result.stars === stars && result.coins === coins && result.experience === experience
            && (won ? Boolean(record && record.bestScore >= result.score && record.bestStars >= stars
                && (!result.firstClear || record.clears === 1)) : !result.firstClear);
    }
}
