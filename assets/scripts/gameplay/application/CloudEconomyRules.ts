import { swapGloveUnlocked, LocalPlaySession, LOCAL_PLAY_SAVE_KEY } from './LocalPlaySession';
import type { LocalPlayProfile } from './LocalPlaySession';
import { LOCAL_CAMPAIGN } from '../levels/LocalLevelCatalog';
import { validDiscoveryReward } from './GardenDiscoveries';
import { durableProfile, runSummary } from './GameTransactions';
import type { DurableProfile, GameCommand, CloudRun, RunSummary } from './GameTransactions';
import { prepareRewardDay } from './FeatureEconomy';
import { STAMINA } from './Stamina';
import { campGardenStocks, projectCampGarden } from './CampGarden';
import { CAMP_CROP_IDS, CAMP_GARDEN_ORDERS } from './CampGardenCatalog';

export interface EconomyInput {
    mode: 'initialize' | 'command'; profile?: DurableProfile; runs?: Record<string, CloudRun>;
    currentRun?: string; command?: GameCommand & { before?: RunSummary }; now: number; random: number;
    legacyRuns?: Record<string, CloudRun>; legacyCurrent?: string;
}
export interface EconomyOutput { profile: DurableProfile; runs: Record<string, CloudRun>; currentRun: string; result: unknown; assets: Record<string, number>; entitlements: Record<string, number>; }
const ordinary = new Set(['acknowledgeDiscoveries','purchaseWorldUnlock','claimFruitWelcome','inviteCampFox','buildCampHome','placeCampHouse','campGardenAction','campGardenCommand',
    'craftRegional','redeemCollection','setCollectionTarget','buyGrowthCosmetic','claimCommission','claimGrowthMilestone','claimFirstJourney','buyCoinLife',
    'purchaseBooster','purchaseOffer','claimSignIn','spin','claimGifts','prepareAdReward','cancelAdReward','redeemAdReward','setEquipment']);
const boardCommands = new Set(['submit','useBooster','useHint', 'swapPieces','finishExploration','finalizeLoss']);
const forbidden = new Set(['activeRun','initialBoard','suspendedRuns','pendingBattle','pendingMainBattle','pendingGardenBattles','cells','board']);
function validateProjection(value: unknown): void {
    let count = 0;
    const visit = (node: unknown, depth: number): void => {
        if (depth > 28 || ++count > 180000) throw new Error('档案结构过大。');
        if (typeof node === 'number' && (!Number.isFinite(node) || Math.abs(node) > Number.MAX_SAFE_INTEGER)) throw new Error('档案数值超出迁移范围。');
        if (node && typeof node === 'object') for (const [key, child] of Object.entries(node)) {
            if (forbidden.has(key)) throw new Error('云端不接收棋盘或操作轨迹。');
            visit(child, depth + 1);
        }
    };
    visit(value, 0);
    const projected = durableProfile({ ...(value as DurableProfile), activeRun: null });
    if (Object.keys(value as object).some(key => !Object.prototype.hasOwnProperty.call(projected, key))) throw new Error('档案包含未支持字段。');
}
function session(profile: DurableProfile | undefined, now: number, random: number, runs: readonly CloudRun[] = []): { app: LocalPlaySession; read: () => LocalPlayProfile } {
    let raw = profile ? JSON.stringify({ ...profile, activeRun: null }) : null;
    const storage = { getItem: (key: string) => key === LOCAL_PLAY_SAVE_KEY ? raw : null, setItem: (key: string, value: string) => { if (key === LOCAL_PLAY_SAVE_KEY) raw = value; } };
    const app = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, () => now, () => random);
    app.holdCloudRuns(runs);
    return { app, read: () => raw ? JSON.parse(raw) : app.snapshot() };
}
function assets(profile: DurableProfile): Record<string, number> {
    const result: Record<string, number> = { 'coins': profile.wallet.coins, 'experience': profile.character.experience, 'spinTickets': profile.features.tickets };
    for (const [key, amount] of Object.entries(profile.inventory)) result['item.' + key] = amount;
    for (const [key, amount] of Object.entries(profile.materials || {})) if (typeof amount === 'number') result['material.' + key] = amount;
    if (profile.stamina) result.lives = profile.stamina.lives;
    if (profile.campGarden) {
        const stocks = campGardenStocks({ ...profile, activeRun: null });
        // Existing asset IDs continue to mean moon flowers/seeds. Never log the aggregate twice.
        result['garden.seeds'] = stocks.moon.seeds; result['garden.flowers'] = stocks.moon.flowers;
        result['garden.fertilizer'] = profile.campGarden.fertilizer;
        for (const id of CAMP_CROP_IDS.filter(id => id !== 'moon')) {
            result['garden.seeds.'+id] = stocks[id].seeds;
            result['garden.flowers.'+id] = stocks[id].flowers;
        }
    }
    return result;
}
function entitlements(p: DurableProfile): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [id, record] of Object.entries(p.levels)) {
        result['first-clear:' + id] = 1;
        if (record.coinReward) result['coins:' + id] = record.coinReward.paid;
    }
    for (const id of p.features.gifts) result['gift:' + id] = 1;
    result['sign-in:claimed'] = p.features.signIn.claimed;
    for (const id of p.growth?.milestones || []) result['milestone:' + id] = 1;
    for (const id of p.workshop?.ownedAvatars || []) result['avatar:' + id] = 1;
    for (const id of p.growth?.cosmetics || []) result['cosmetic:' + id] = 1;
    if (p.campGarden) {
        const garden = projectCampGarden(p.campGarden);
        for (const order of CAMP_GARDEN_ORDERS) if (order.once && garden.completedOrders[order.id]) result['garden-order-v2:'+order.id] = 1;
    }
    return result;
}

/** The embedded server executes this exact game source, not client-supplied balances. */
export function evaluate(input: EconomyInput): EconomyOutput {
    if (!Number.isSafeInteger(input.now) || !Number.isFinite(input.random) || input.random < 0 || input.random >= 1) throw new Error('服务端时间或随机源无效。');
    if (input.profile) validateProjection(input.profile);
    const runs = JSON.parse(JSON.stringify(input.runs || {})) as Record<string, CloudRun>;
    let currentRun = input.currentRun || '', result: unknown = null;
    let active = session(input.profile, input.now, input.random,Object.values(runs));
    if(input.legacyRuns){
        if(Object.keys(input.legacyRuns).length>16)throw new Error('历史挂起对局数量超出迁移范围。');
        const p=active.app.snapshot();
        const noBoard=(value:unknown,depth=0):void=>{if(depth>24)throw Error('历史对局结构无效。');if(value&&typeof value==='object')for(const[key,child]of Object.entries(value)){if(forbidden.has(key))throw Error('历史迁移不接收棋盘。');noBoard(child,depth+1);}};
        for(const[id,candidate]of Object.entries(input.legacyRuns)){
            noBoard(candidate);
            const only=(value:object,keys:string[]):boolean=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
            if(!only(candidate,['context','summary','settlement','lifeDebit','lifeRefunded','continuationAd'])
                ||!only(candidate.context,['runId','sequence','levelId','worldId','chapterId','rulesVersion','seed','themeId','rewards','starScores','side','fruitDew','fruitDewScore','forestReward','oceanReward','coinScore','life','growthRun','syncId'])
                ||!only(candidate.summary,['runId','status','score','turn','steps','validConnections','boardRevision','hintSequence','boostersUsed','adSteps','lossFinalized'])
                ||!only(candidate.summary.boostersUsed,['hammer','shuffle'])
                ||candidate.settlement!==null&&!only(candidate.settlement,['runId','levelId','outcome','firstClear','score','stars','coins','experience','fruitDew','fruitDewJournal','fruitDewWelcome','forestEmblem','forestTreasure','tidalCrystal','growthReward','discoveryReward']))throw Error('历史对局包含未支持字段。');
            const reward = candidate.settlement?.discoveryReward;
            if (reward !== undefined && (!validDiscoveryReward(reward, candidate.context.worldId) || candidate.settlement?.outcome !== 'won' || candidate.context.side))
                throw Error('历史图鉴结算无效。');
            const c=candidate.context, level=c&&LOCAL_CAMPAIGN.resolve(c.levelId,p), s=candidate.summary;
            if(!level||id!==c.runId||id!=='local.'+c.sequence||!Number.isSafeInteger(c.sequence)||c.sequence<1||c.sequence>=p.nextRunSequence
                ||c.worldId!==level.worldId||c.chapterId!==level.chapterId||c.themeId!==level.defaultThemeId||!c.rewards||!Array.isArray(c.starScores)||c.starScores.length!==2
                ||Object.values(c.rewards).length!==3||Object.values(c.rewards).some(n=>!Number.isSafeInteger(n)||n<0||n>100000)
                ||c.starScores.some(n=>!Number.isSafeInteger(n)||n<0||n>50000000)||!s||s.runId!==id||!['ready','won','lost'].includes(s.status)
                ||c.syncId!==undefined&&!/^[A-Za-z0-9_-]{12,96}$/.test(c.syncId)
                ||![s.score,s.turn,s.steps,s.boardRevision,s.validConnections,s.hintSequence,s.boostersUsed?.hammer,s.boostersUsed?.shuffle].every(n=>Number.isSafeInteger(n)&&n>=0)
                ||s.score>50000000||s.turn>10000||s.validConnections>s.turn)throw Error('历史对局与关键档案不匹配。');
            runs[id]=candidate;
        }
        currentRun=input.legacyCurrent||'';
        if(currentRun&&!runs[currentRun])throw Error('历史当前局标识无效。');
    }
    if (input.mode === 'command') {
        const command = input.command && JSON.parse(JSON.stringify(input.command)) as EconomyInput['command'];
        if (!command || !Array.isArray(command.args) || command.args.length > 8) throw new Error('业务操作无效。');
        for (const id of [command.attemptId, command.beforeAttemptId]) if (id !== undefined && !/^[A-Za-z0-9_-]{12,96}$/.test(id)) throw new Error('对局同步标识无效。');
        const starting = command.name === 'start' || command.name === 'startOrchardChallenge';
        const targetRun = command.attemptId ? Object.values(runs).find(run => run.context.syncId === command.attemptId) : undefined;
        const previous = command.beforeAttemptId ? Object.values(runs).find(run => run.context.syncId === command.beforeAttemptId) : undefined;
        if (starting && targetRun && (targetRun.settlement || targetRun.summary.lossFinalized || targetRun.summary.status !== 'ready')) throw new Error('已结束的对局标识不能用于创建新对局。');
        if (command.before && previous) command.before.runId = previous.context.runId;
        if (command.attemptId && !starting) {
            if (!targetRun) throw new Error('待同步操作对应的对局不存在。');
            currentRun = targetRun.context.runId;
            if (command.summary) command.summary.runId = currentRun;
            if (command.before && !previous) command.before.runId = currentRun;
            const token = command.args[0] as { runId?: string } | undefined;
            if (command.name === 'redeemAdReward' && token?.runId) token.runId = currentRun;
        }
        let current: CloudRun | undefined = runs[currentRun];
        if (starting && command.attemptId) { current = previous || targetRun; if (current) currentRun = current.context.runId; }
        if (!boardCommands.has(command.name) && current && !current.settlement && !current.summary.lossFinalized && command.before?.runId === current.context.runId
            && JSON.stringify(command.before) !== JSON.stringify(current.summary)) {
            current = active.app.applyRunSummary(current, command.before).run; runs[currentRun] = current;
        }
        if (boardCommands.has(command.name)) {
            if (!current || !command.summary) throw new Error('没有已确认开局的对局。');
            const summary = command.summary, previous = current.summary;
            const hint = summary.hintSequence-previous.hintSequence, hammer = summary.boostersUsed.hammer-previous.boostersUsed.hammer, shuffle = summary.boostersUsed.shuffle-previous.boostersUsed.shuffle;
            if (command.name === 'swapPieces') {
                const before = command.before;
                if (!before || !swapGloveUnlocked(active.app.snapshot()) || previous.status !== 'ready'
                    || before.runId !== summary.runId || before.status !== 'ready' || summary.status !== 'ready'
                    || summary.boardRevision !== before.boardRevision + 1 || summary.boardRevision <= previous.boardRevision
                    || before.steps !== summary.steps || before.turn !== summary.turn || before.score !== summary.score
                    || before.validConnections !== summary.validConnections) throw new Error('换位进度无效。');
            }
            if ((command.name === 'useHint' || command.name === 'swapPieces') ? hint !== 1 || hammer !== 0 || shuffle !== 0
                : command.name === 'useBooster' ? hint !== 0 || (command.args[0] === 'hammer' ? hammer !== 1 || shuffle !== 0 : shuffle !== 1 || hammer !== 0)
                : hint !== 0 || hammer !== 0 || shuffle !== 0) throw new Error('道具变更与业务操作不一致。');
            const applied = active.app.applyRunSummary(current, summary);
            runs[currentRun] = applied.run; result = command.name==='finalizeLoss'?!!applied.run.settlement:applied.run.settlement;
        } else if (command.name === 'start' || command.name === 'startOrchardChallenge') {
            const resumed=command.attemptId ? targetRun : command.summary&&runs[command.summary.runId];
            if(resumed&&!resumed.settlement&&resumed.summary.status==='ready'
                &&(command.name==='startOrchardChallenge'?resumed.context.side?.mode===command.args[0]:resumed.context.levelId===command.args[0])){
                currentRun=resumed.context.runId;result=resumed.context;
                const profile=durableProfile(active.read());return{profile,runs,currentRun,result,assets:assets(profile),entitlements:entitlements(profile)};
            }
            const target = command.name === 'start' ? active.app.level(command.args[0] as string) : undefined;
            const targetSide = command.name === 'startOrchardChallenge' || !!target?.side;
            if (current && !current.settlement && !current.summary.lossFinalized && (current.summary.status === 'lost' || !current.context.side && !targetSide && current.context.worldId === target?.worldId || current.context.levelId === command.args[0])) {
                const before = command.before?.runId === current.context.runId ? command.before : current.summary;
                if (!before.boardRevision) current.lifeDebit = 0;
                runs[currentRun] = active.app.applyRunSummary(current, { ...before, status: 'lost', lossFinalized: true }).run;
            }
            result = (active.app as any)[command.name](...command.args);
            const profile = active.read(), run = profile.activeRun!;
            if (!run) throw new Error('开局未生成有效对局。');
            if (command.attemptId) { run.context.syncId = command.attemptId; (result as typeof run.context).syncId = command.attemptId; }
            currentRun = run.context.runId;
            runs[currentRun] = { context: run.context, summary: runSummary(profile)!, settlement: run.settlement };
        } else if (command.name === 'leaveOrchardChallenge') {
            const side = previous?.context.side ? previous : current?.context.side ? current : undefined;
            if (side && command.before && !side.settlement && command.before.status === 'lost') {
                runs[side.context.runId] = active.app.applyRunSummary(side, { ...command.before, lossFinalized: true }).run;
            }
            currentRun = targetRun && !targetRun.context.side ? targetRun.context.runId
                : command.beforeAttemptId ? '' : Object.keys(runs).find(id => !runs[id].context.side && !runs[id].settlement && !runs[id].summary.lossFinalized) || '';
        } else if (command.name === 'switchTheme') {
            if (!current || command.args[0] !== current.context.themeId) throw new Error('主题随所属乐园开放。');
        } else if (ordinary.has(command.name)) {
            if (command.name === 'prepareAdReward' && command.args[0] === 'continue') {
                if (!current || current.summary.status !== 'lost' || current.summary.adSteps || current.summary.lossFinalized) throw new Error('当前不能续玩。');
                const profile = active.app.snapshot(); prepareRewardDay(profile, input.now);
                profile.adRewards ||= {version:1,nextSequence:1,staminaDay:'',staminaClaims:0};
                result = {sequence:profile.adRewards.nextSequence++, placement:'continue',day:profile.features.lastDay,runId:currentRun};
                profile.adRewards.pending = result as any;
                active = session(durableProfile(profile), input.now, input.random);
            } else if (command.name === 'redeemAdReward' && (command.args[0] as any)?.placement === 'continue') {
                const profile = active.app.snapshot(), token = command.args[0] as any;
                if (!current || JSON.stringify(profile.adRewards?.pending) !== JSON.stringify(token) || token.runId !== currentRun || current.summary.status !== 'lost' || current.summary.adSteps || current.summary.lossFinalized) throw new Error('续玩奖励凭据无效。');
                delete profile.adRewards!.pending;
                current.summary.status = 'ready'; current.summary.steps += STAMINA.continueSteps; current.summary.adSteps = STAMINA.continueSteps;
                current.summary.boardRevision++; current.continuationAd = token.sequence;
                runs[currentRun] = current; result = true; active = session(durableProfile(profile), input.now, input.random);
            } else {
                result = (active.app as any)[command.name](...command.args);
            }
        } else throw new Error('未支持的业务操作。');
    }
    const profile = durableProfile(active.read());
    validateProjection(profile);
    return { profile, runs, currentRun, result, assets: assets(profile), entitlements: entitlements(profile) };
}

/** String boundary keeps Go/JS number and JSON semantics explicit. */
export function evaluateJSON(input: string): string { return JSON.stringify(evaluate(JSON.parse(input))); }
