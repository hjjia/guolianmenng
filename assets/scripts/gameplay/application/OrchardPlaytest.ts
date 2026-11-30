import { FRUIT_PRESSURE } from '../levels/fruit/FruitStagePlanner';
import type { FruitFamily } from '../levels/fruit/FruitStagePlanner';
import { CURRENT_FRUIT_RECIPE, FruitDifficulty } from '../levels/fruit/FruitCampaign';
import { initialFruitVariety, selectFruitVariety } from '../levels/fruit/FruitVariety';
import { LocalPlaySession, LocalStoragePort } from './LocalPlaySession';
import { readStoredProfile } from './ProfileRepository';
import { PLAYTEST_CAMPAIGN } from '../levels/LocalLevelCatalog';
import { chooseChallengeCandidate } from '../levels/ChallengeCandidates';
import { CHALLENGE_CANDIDATES } from '../levels/ChallengeCandidateData';

/** Explicit development entry. All fixtures, progress and purchases live in the test archive. */
export function openOrchardPlaytest(storage: LocalStoragePort, name: string): void {
    let app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN);
    const fresh = readStoredProfile(storage, PLAYTEST_CAMPAIGN.saveKey!) === null;
    const profile = app.snapshot(), previous = JSON.stringify(profile);
    for (let ordinal = 1; ordinal <= 170; ordinal++) {
        const levelId = 'fruit.intro.' + String(ordinal).padStart(3, '0');
        profile.levels[levelId] ||= { clears: 1, bestScore: 3000, bestStars: 2 };
    }
    profile.fruitCampaign ||= { version: 1, learned: 127, recipes: {} };
    profile.fruitCampaign.learned = 127;
    profile.materials ||= { fruitDew: 200 };
    profile.orchardRewards ||= { version: 1, introduced: true, harvestIssued: 3, harvestCompleted: 0, nextHarvestAt: 175,
        challenges: {}, journalDates: [], journalPages: 0, purchaseSequence: 1, exchanges: {} };
    if (fresh) {
        profile.wallet.coins = 1500; profile.inventory = { hint: 9, shuffle: 9, hammer: 9 };
    }
    const initialized = JSON.stringify(profile);
    if (initialized !== previous) {
        storage.setItem(PLAYTEST_CAMPAIGN.saveKey!, initialized); app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN);
    }
    const triples: Record<string, FruitFamily> = { triple: 'crate-bridge-plant', 'triple-ice': 'ice-crate-bridge',
        'triple-growth': 'ice-crate-plant', 'triple-bridge-growth': 'ice-bridge-plant',
        'triple-hard': 'crate-bridge-plant', 'triple-trial': 'ice-bridge-plant' };
    const triple = Object.prototype.hasOwnProperty.call(triples, name) ? triples[name] : undefined;
    if (['normal', 'hard', 'trial', 'variety', 'seven', 'frozen'].includes(name) || triple) {
        const p = app.snapshot(), difficulty: FruitDifficulty = name === 'frozen' || name === 'triple-hard' ? 'hard' : name === 'triple-trial' ? 'trial' : name === 'hard' || name === 'trial' ? name : 'normal';
        const family: FruitFamily = triple || (name === 'frozen' ? 'ice-crate' : name === 'variety' ? 'crate' : name === 'seven' ? 'crate-bridge' : 'crate-plant');
        const ordinal = name === 'variety' ? 27 : 171, id = 'fruit.' + (name === 'seven' || triple ? 'advanced.' : 'intro.') + String(ordinal).padStart(3, '0');
        if (p.activeRun?.context.levelId === id
            && p.fruitCampaign?.recipes[id]?.version === (name === 'seven' ? 10 : CURRENT_FRUIT_RECIPE)
            && p.fruitCampaign.recipes[id].plan?.family === family && p.fruitCampaign.recipes[id].plan?.difficulty === difficulty) return;
        p.activeRun = null; p.suspendedRuns = {};
        const selection = selectFruitVariety(undefined, ordinal, { familiar: true, plant: family.includes('plant') });
        p.fruitCampaign!.recipes[id] = { version: name === 'seven' ? 10 : CURRENT_FRUIT_RECIPE, calibration: 1, ordinal, learned: 127,
            variety: triple ? { state: selection.state } : name === 'variety' || name === 'seven' ? selection : { state: initialFruitVariety() },
            plan: { family, difficulty, shape: 5, pressure: FRUIT_PRESSURE[difficulty] } };
        if (name !== 'seven') {
            const ref = p.fruitCampaign!.recipes[id];
            const c = name === 'frozen' ? CHALLENGE_CANDIDATES.find(c => c.world === 'fruit' && c.family === 'ice-crate' && c.difficulty === 'hard' && (c.learned & 64))
                : chooseChallengeCandidate('fruit', difficulty as 'normal' | 'hard' | 'trial', family, 127, ordinal, [], { goal: ref.variety?.discovery?.slot });
            if (!c) throw new Error('缺少试玩验证关卡。');
            ref.candidate = c.id; ref.plan = { family: c.family as FruitFamily, difficulty: c.difficulty, shape: c.shape, pressure: FRUIT_PRESSURE[c.difficulty] };
            ref.colorSeed = (ordinal ^ 0x51EED) >>> 0;
        }
        storage.setItem(PLAYTEST_CAMPAIGN.saveKey!, JSON.stringify(p));
        new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).start(id); return;
    }
    if (name === 'harvest' || name === 'daily') {
        if (name === 'daily' && !app.orchardStatus().dailyUnlocked) {
            const p = app.snapshot(), s = p.orchardRewards!;
            s.harvestCompleted = 2;
            for (let n = 1; n <= 2; n++) s.challenges['fruit.harvest.' + n] = { mode: 'harvest', key: String(n),
                recipe: { version: 1, ordinal: 170, learned: 127 }, seed: n, reward: 18, claimed: true, awarded: 18 };
            storage.setItem(PLAYTEST_CAMPAIGN.saveKey!, JSON.stringify(p)); app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN);
        }
        app.startOrchardChallenge(name); return;
    }
    const stages: Record<string, number> = { crate: 7, plant: 8, blocked: 9, dual: 10, ice: 11, 'double-ice': 12, mixed: 13, bridge: 14 };
    const id = 'fruit.intro.' + String(stages[name] || 7).padStart(3, '0');
    if (app.snapshot().activeRun?.context.levelId !== id) app.start(id);
}
