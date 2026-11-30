const test = require('node:test'), assert = require('node:assert/strict');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { currentRunInfo } = require('../../temp/gameplay-tests/gameplay/application/DeferredBattle.js');
const now = Date.parse('2026-11-19T04:00:00Z');
function disk() {
    const data = new Map(); return { fail: false, writes: 0, getItem: k => data.get(k) ?? null,
        setItem(k, v) { if (this.fail) throw Error('quota'); this.writes++; data.set(k, v); } };
}
function fixture(objective = 12) {
    const levels = Array.from({ length: 9 }, (_, i) => {
        const id = 'fruit.intro.' + String(i + 1).padStart(3, '0');
        return { id, worldId: 'world.fruit', chapterId: 'chapter.fruit.intro', defaultThemeId: 'fruit', seed: 21,
            rewards: { firstClearCoins: 100, replayCoins: 20, firstClearExperience: 30 }, starScores: [100, 300],
            board: { id, rulesVersion: 'local-v5', rows: 2, cols: 3, steps: 3, kinds: ['red'], inactiveCells: [], bridgeCells: [],
                bridgeThreshold: 99, objectives: [{ kind: 'red', count: objective }] } };
    });
    const source = { opening: levels, stamina: true, resolve: id => levels.find(l => l.id === id) }, store = disk();
    const app = new LocalPlaySession(store, source, () => now), p = app.snapshot();
    for (const l of levels.slice(0, 8)) p.levels[l.id] = { clears: 1, bestScore: 3000, bestStars: 2 };
    p.wallet.coins = 10000; store.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); app.start(levels[8].id);
    app.submit(['r0c0', 'r0c1', 'r0c2']);
    return { store, source, app, id: levels[8].id };
}
function core(p) {
    const n = structuredClone(p); for (const k of ['activeRun', 'initialBoard', 'suspendedRuns', 'pendingBattle']) delete n[k];
    return n;
}
const write = (s, p) => s.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
test('browsing healthy saves exposes only navigation metadata and preserves the exact playable run across purchases', () => {
    const { store, source, app, id } = fixture(), p = app.snapshot(), raw = store.getItem(LOCAL_PLAY_SAVE_KEY), writes = store.writes;
    const map = LocalPlaySession.browse(store, source, () => now);
    assert.equal(map.snapshot().activeRun, null); assert.equal(currentRunInfo(map.snapshot()).context.levelId, id);
    assert.equal('cells' in currentRunInfo(map.snapshot()).board, false);
    assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw); assert.equal(store.writes, writes);
    assert.equal(map.purchaseOffer('hammer.single'), true);
    assert.deepEqual(JSON.parse(store.getItem(LOCAL_PLAY_SAVE_KEY)).activeRun, p.activeRun);
    assert.equal('pendingBattle' in JSON.parse(store.getItem(LOCAL_PLAY_SAVE_KEY)), false);
    const afterPurchase = core(map.snapshot()); map.resumeOrStart(id);
    assert.deepEqual(map.snapshot().activeRun, p.activeRun); assert.deepEqual(core(map.snapshot()), afterPurchase);
    assert.deepEqual(new LocalPlaySession(store, source, () => now).snapshot(), map.snapshot());
});
test('broken boards, frozen openings, suspended payloads and invalid per-level recipes cannot block core purchases', () => {
    for (const damage of [p => p.activeRun.board.cells = [], p => p.activeRun = 42, p => p.activeRun.board = null,
        p => p.initialBoard.board.turn = 99, p => p.suspendedRuns = { broken: null }, p => p.suspendedRuns = 42,
        p => p.fruitCampaign = { version: 1, learned: 7, recipes: { 'fruit.intro.009': { version: 999 } } },
        p => p.otherGardens = { version: 1, forestBridgeLearned: true, recipes: null }]) {
        const { store, source, app } = fixture(), p = app.snapshot(); damage(p); write(store, p);
        const raw = store.getItem(LOCAL_PLAY_SAVE_KEY), map = LocalPlaySession.browse(store, source, () => now);
        assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw);
        assert.equal(map.purchaseOffer('hammer.single'), true); const saved = JSON.parse(store.getItem(LOCAL_PLAY_SAVE_KEY));
        for (const key of ['activeRun', 'initialBoard', 'suspendedRuns', 'fruitCampaign', 'otherGardens']) assert.deepEqual(saved[key], p[key]);
        assert.equal(saved.wallet.coins < p.wallet.coins, true); assert.equal(saved.inventory.hammer, p.inventory.hammer + 1);
    }
});
test('an invalid active run restarts only after explicit entry, with core balances, life and paid allowances intact', () => {
    const { store, source, app, id } = fixture(), p = app.snapshot(); p.activeRun.board.cells = []; write(store, p);
    const map = LocalPlaySession.browse(store, source, () => now), before = core(map.snapshot());
    map.resumeOrStart(id); const restarted = map.snapshot();
    assert.equal(restarted.activeRun.context.sequence, p.nextRunSequence); assert.equal(restarted.activeRun.board.turn, 0);
    assert.deepEqual(restarted.initialBoard, p.initialBoard); assert.deepEqual(restarted.stamina, p.stamina);
    for (const k of ['wallet', 'character', 'inventory', 'levels', 'features']) assert.deepEqual(restarted[k], before[k]);
    assert.ok(map.battleRecovery().includes('activeRun'));
    const writes = store.writes, resumed = LocalPlaySession.browse(store, source, () => now); resumed.resumeOrStart(id);
    assert.deepEqual(resumed.snapshot(), restarted); assert.equal(store.writes, writes);
});
test('an incompatible generated definition uses a valid frozen definition, while missing definitions restart just that run', () => {
    for (const keepFrozen of [true, false]) {
        const { store, source, app, id } = fixture(), p = app.snapshot();
        if (!keepFrozen) delete p.initialBoard; write(store, p); source.opening[8].board.steps += 7;
        const map = LocalPlaySession.browse(store, source, () => now), before = core(map.snapshot()); map.resumeOrStart(id);
        assert.equal(map.snapshot().activeRun.board.turn, keepFrozen ? 1 : 0);
        assert.deepEqual(map.snapshot().wallet, before.wallet); assert.deepEqual(map.snapshot().stamina, before.stamina);
    }
});
test('a failed recovery write leaves the original save and parked snapshot intact, then succeeds on retry', () => {
    const { store, source, app, id } = fixture(), p = app.snapshot(); p.activeRun.board.cells = null; write(store, p);
    const map = LocalPlaySession.browse(store, source, () => now), before = map.snapshot(), raw = store.getItem(LOCAL_PLAY_SAVE_KEY);
    store.fail = true; assert.throws(() => map.resumeOrStart(id), /quota/);
    assert.deepEqual(map.snapshot(), before); assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    store.fail = false; map.resumeOrStart(id); assert.equal(map.snapshot().activeRun.board.turn, 0);
});
test('invalid cached recipes are cleaned on battle entry without resetting learned campaign progress or a valid board', () => {
    const { store, source, app, id } = fixture(), p = app.snapshot();
    p.fruitCampaign = { version: 1, learned: 7, recipes: { [id]: { version: 999 }, 'fruit.intro.004': { version: 1, ordinal: 4, learned: 0 } } };
    p.otherGardens = { version: 1, forestBridgeLearned: true, recipes: { 'pet.intro.001': { version: 999 } } }; write(store, p);
    const map = LocalPlaySession.browse(store, source, () => now); map.resumeOrStart(id);
    assert.deepEqual(map.snapshot().activeRun, p.activeRun); assert.equal(map.snapshot().fruitCampaign.learned, 7);
    assert.equal(map.snapshot().otherGardens.forestBridgeLearned, true);
    assert.equal(map.snapshot().fruitCampaign.recipes[id], undefined);
    assert.deepEqual(map.snapshot().fruitCampaign.recipes['fruit.intro.004'], p.fruitCampaign.recipes['fruit.intro.004']);
    assert.doesNotThrow(() => new LocalPlaySession(store, source, () => now));
});
test('corrupt settled display data cannot grant a second first-clear payout or alter prior XP and ledgers', () => {
    const { store, source, app, id } = fixture(3), p = app.snapshot(); assert.equal(p.activeRun.board.status, 'won');
    const paid = p.wallet.coins, xp = p.character.experience; p.activeRun.settlement.coins++; write(store, p);
    const map = LocalPlaySession.browse(store, source, () => now); map.resumeOrStart(id);
    assert.equal(map.snapshot().wallet.coins, paid); assert.equal(map.snapshot().character.experience, xp);
    map.submit(['r0c0', 'r0c1', 'r0c2']); assert.equal(map.snapshot().activeRun.board.status, 'won');
    assert.equal(map.settlement().coins, 0); // The new replay can independently complete a daily quest.
    assert.equal(map.snapshot().wallet.coins, paid + 10); assert.equal(map.snapshot().character.experience, xp);
    const settled = map.snapshot(); map.settlement(); assert.deepEqual(map.snapshot(), settled);
});
test('a broken resumed run clears only its continuation proof; it never refunds or charges a life twice', () => {
    const { store, source, app, id } = fixture(), p = app.snapshot();
    p.activeRun.board.cells = []; p.stamina.lives = 4;
    p.adRewards = { version: 1, nextSequence: 2, staminaDay: '2026-11-19', staminaClaims: 1,
        pending: { sequence: 1, placement: 'continue', day: '2026-11-19', runId: p.activeRun.context.runId } };
    p.activeRun.lifeDebit = 1; write(store, p);
    const map = LocalPlaySession.browse(store, source, () => now); map.resumeOrStart(id);
    assert.equal(map.snapshot().stamina.lives, 4); assert.equal(map.snapshot().adRewards.pending, undefined);
    assert.equal(map.snapshot().adRewards.staminaClaims, 1); assert.equal(map.snapshot().adRewards.nextSequence, 2);
});
test('whole-archive, wallet, inventory, permanent recipe progress and reward ledger errors still preserve original bytes', () => {
    const { store, source, app } = fixture(), base = app.snapshot();
    for (const damage of [p => p.wallet.coins = -1, p => p.inventory.hammer = null,
        p => p.fruitCampaign = { version: 999, learned: 0, recipes: {} }, p => p.levels['fruit.intro.001'].coinReward = { paid: -1 }]) {
        const p = structuredClone(base); damage(p); write(store, p); const raw = store.getItem(LOCAL_PLAY_SAVE_KEY), writes = store.writes;
        assert.throws(() => LocalPlaySession.browse(store, source, () => now));
        assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw); assert.equal(store.writes, writes);
    }
    for (const raw of ['{broken', 'null', '{}']) { store.setItem(LOCAL_PLAY_SAVE_KEY, raw); assert.throws(() => LocalPlaySession.browse(store, source)); assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw); }
});
test('valid main and harvest runs survive deferred loading and switching; only a bad suspended run is removed', () => {
    const store = disk(), app = new LocalPlaySession(store, LOCAL_CAMPAIGN, () => now), p = app.snapshot();
    for (let i = 1; i <= 70; i++) p.levels['fruit.intro.' + String(i).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
    p.fruitCampaign = { version: 1, learned: 7, recipes: {} }; write(store, p);
    app.start('fruit.intro.071'); app.submit(app.hint()); const main = app.snapshot().activeRun;
    app.startOrchardChallenge('harvest'); app.submit(app.hint()); const harvest = app.snapshot().activeRun;
    let map = LocalPlaySession.browse(store, LOCAL_CAMPAIGN, () => now); map.startOrchardChallenge('harvest');
    assert.deepEqual(map.snapshot().activeRun, harvest); map.leaveOrchardChallenge(); assert.deepEqual(map.snapshot().activeRun, main);
    const next = map.snapshot(); next.suspendedRuns[harvest.context.levelId].board.cells = []; write(store, next);
    map = LocalPlaySession.browse(store, LOCAL_CAMPAIGN, () => now); map.resumeOrStart(main.context.levelId);
    assert.deepEqual(map.snapshot().activeRun, main); assert.equal(map.snapshot().suspendedRuns[harvest.context.levelId], undefined);
    assert.deepEqual(map.snapshot().wallet, next.wallet); assert.deepEqual(map.snapshot().stamina, next.stamina);
});
test('broken orchard challenge geometry is repaired separately from its claimed rewards and main run', () => {
    const store = disk(), app = new LocalPlaySession(store, LOCAL_CAMPAIGN, () => now), p = app.snapshot();
    for (let i = 1; i <= 70; i++) p.levels['fruit.intro.' + String(i).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
    p.fruitCampaign = { version: 1, learned: 7, recipes: {} }; p.wallet.coins = 10000; write(store, p);
    app.start('fruit.intro.071'); const main = app.snapshot().activeRun; app.startOrchardChallenge('harvest'); app.leaveOrchardChallenge();
    const broken = app.snapshot(), challengeId = Object.keys(broken.orchardRewards.challenges)[0];
    broken.orchardRewards.challenges[challengeId].recipe = null; write(store, broken);
    const map = LocalPlaySession.browse(store, LOCAL_CAMPAIGN, () => now); assert.equal(map.purchaseOffer('hint.single'), true);
    assert.equal(JSON.parse(store.getItem(LOCAL_PLAY_SAVE_KEY)).orchardRewards.challenges[challengeId].recipe, null);
    const paid = map.snapshot().orchardRewards.challenges[challengeId]; map.resumeOrStart(main.context.levelId);
    const restored = map.snapshot(); assert.deepEqual(restored.activeRun, main);
    for (const key of ['claimed', 'paid', 'scoreReward', 'awarded', 'legacyAwarded']) assert.deepEqual(restored.orchardRewards.challenges[challengeId][key], paid[key]);
    assert.doesNotThrow(() => new LocalPlaySession(store, LOCAL_CAMPAIGN, () => now));
    restored.orchardRewards.challenges[challengeId].paid = -1; write(store, restored);
    assert.throws(() => LocalPlaySession.browse(store, LOCAL_CAMPAIGN, () => now));
});
test('core purchases on the next day retain commissions referenced by an unfinished deferred run', () => {
    const store = disk(), app = new LocalPlaySession(store, LOCAL_CAMPAIGN, () => now), p = app.snapshot();
    for (let i = 1; i <= 70; i++) p.levels['fruit.intro.' + String(i).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
    p.fruitCampaign = { version: 1, learned: 7, recipes: {} }; p.wallet.coins = 10000; write(store, p);
    app.start('fruit.intro.071'); const saved = app.snapshot(); assert.ok(saved.activeRun.context.growthRun.commissions.length);
    saved.stamina.lives = 4; write(store, saved);
    const map = LocalPlaySession.browse(store, LOCAL_CAMPAIGN, () => now + 86400000), status = map.growthStatus();
    // A full day recovers life, so use a normal collection transaction to persist the new calendar.
    const { COLLECTION_AVATARS } = require('../../temp/gameplay-tests/gameplay/application/GrowthCatalog.js');
    assert.equal(map.setCollectionTarget(COLLECTION_AVATARS[0].id), true);
    const persisted = JSON.parse(store.getItem(LOCAL_PLAY_SAVE_KEY));
    for (const id of saved.activeRun.context.growthRun.commissions) assert.ok(persisted.growth.commissions.some(c => c.id === id));
    map.resumeOrStart('fruit.intro.071'); assert.deepEqual(map.snapshot().activeRun, saved.activeRun);
});
test('separate map and shop sessions refresh the latest core transaction before recovering a battle', () => {
    const { store, source, app, id } = fixture(), p = app.snapshot(); p.activeRun.board = null; write(store, p);
    const map = LocalPlaySession.browse(store, source, () => now), shop = LocalPlaySession.browse(store, source, () => now);
    assert.equal(shop.purchaseOffer('hint.single'), true); const purchased = core(shop.snapshot());
    map.resumeOrStart(id);
    for (const key of ['wallet', 'inventory', 'levels', 'features']) assert.deepEqual(map.snapshot()[key], purchased[key]);
    assert.equal(map.snapshot().activeRun.board.turn, 0);
    assert.equal(shop.purchaseOffer('hint.single'), true);
    assert.deepEqual(JSON.parse(store.getItem(LOCAL_PLAY_SAVE_KEY)).activeRun, map.snapshot().activeRun);
});
test('stamina ad rewards save and retry while a bad battle stays deferred, without consuming a claim twice', () => {
    const { store, source, app, id } = fixture(), p = app.snapshot(); p.activeRun.board.cells = []; p.stamina.lives = 4; write(store, p);
    const map = LocalPlaySession.browse(store, source, () => now), token = map.prepareAdReward('stamina');
    const before = map.snapshot(), raw = store.getItem(LOCAL_PLAY_SAVE_KEY); store.fail = true;
    assert.throws(() => map.redeemAdReward(token), /quota/); assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    assert.deepEqual(map.snapshot(), before); store.fail = false;
    assert.equal(map.redeemAdReward(token), true); assert.equal(map.redeemAdReward(token), false);
    assert.equal(map.staminaStatus().lives, 5); assert.equal(map.staminaStatus().adRemaining, 4);
    assert.deepEqual(JSON.parse(store.getItem(LOCAL_PLAY_SAVE_KEY)).activeRun, p.activeRun);
    map.resumeOrStart(id); assert.equal(map.staminaStatus().lives, 5); assert.equal(map.staminaStatus().adRemaining, 4);
});
