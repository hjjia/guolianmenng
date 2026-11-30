const test = require('node:test'), assert = require('node:assert/strict');
const root = '../../temp/gameplay-tests/';
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require(root + 'gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require(root + 'gameplay/levels/LocalLevelCatalog.js');
const { GARDEN_WORLDS } = require(root + 'gameplay/levels/WorldCatalog.js');
const { atlasRegions } = require(root + 'ui/gameplay/AtlasMapModel.js');
const { mapDestination } = require(root + 'ui/gameplay/MapPageModel.js');
const { readParkProgress, parkAvailability } = require(root + 'ui/gameplay/ParkMapThemes.js');
const now = () => Date.parse('2026-11-22T08:00:00Z');
function fixture(balance = 50000) {
    const data = new Map(), storage = { fail: false, writes: 0, getItem: key => data.get(key) ?? null,
        setItem(key, value) { if (this.fail) throw Error('quota'); this.writes++; data.set(key, value); } };
    let app = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now), p = app.snapshot();
    p.wallet.coins = balance; storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
    app = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now);
    return { app, storage };
}
const write = (storage, p) => storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
const raw = storage => storage.getItem(LOCAL_PLAY_SAVE_KEY);

test('new free gates are level 10 and 18; first stages have no extra world prerequisite', () => {
    assert.deepEqual(GARDEN_WORLDS.map(w => [w.unlockLevel, w.unlockCoins]), [[1, 0], [10, 8888], [18, 18888]]);
    for (const [worldId, id, level] of [['world.pet', 'pet.intro.001', 10], ['world.ocean', 'ocean.intro.001', 18]]) {
        const { storage, app } = fixture(0), p = app.snapshot();
        p.character.experience = 30 * level * (level - 1) - 1; write(storage, p);
        assert.equal(app.canEnter(id), false);
        p.character.experience++; write(storage, p);
        assert.equal(app.canEnter(id), true); assert.equal(app.worldUnlockStatus(worldId).open, true);
        assert.equal(app.worldUnlockStatus(worldId).canPurchase, false);
        const before = raw(storage); assert.equal(app.purchaseWorldUnlock(app.worldUnlockStatus(worldId).quote), false);
        assert.equal(raw(storage), before); assert.equal(app.snapshot().wallet.coins, 0);
    }
});

for (const [worldId, theme, price] of [['world.pet', 'forest', 8888], ['world.ocean', 'ocean', 18888]]) {
    test(`${worldId}: one coin transaction unlocks every access projection and preserves core progress`, () => {
        const { storage, app } = fixture(price), before = app.snapshot(), writes = storage.writes;
        const status = app.worldUnlockStatus(worldId);
        assert.equal(status.canPurchase, true); assert.equal(status.balance, price);
        assert.equal(app.purchaseWorldUnlock(status.quote), true);
        const after = app.snapshot(); assert.equal(storage.writes, writes + 1); assert.equal(after.wallet.coins, 0);
        assert.deepEqual(after.worldUnlocks.opened, [worldId]);
        for (const key of ['character', 'inventory', 'levels', 'activeRun', 'initialBoard', 'stamina', 'materials', 'growth'])
            assert.deepEqual(after[key], before[key], key);
        const prefix = worldId.slice(6);
        assert.equal(app.canEnter(prefix + '.intro.001'), true); assert.equal(app.canEnter(prefix + '.intro.002'), false);
        assert.equal(app.canEnter(prefix + '.advanced.001'), false);
        assert.equal(atlasRegions(after).find(r => r.world.id === worldId).revealed, true);
        assert.equal(mapDestination(after, worldId).worldId, worldId);
        assert.equal(parkAvailability(theme, readParkProgress(storage)).open, true);
        const restored = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now);
        assert.equal(restored.canEnter(prefix + '.intro.001'), true);
        const bytes = raw(storage); assert.equal(restored.purchaseWorldUnlock(status.quote), false); assert.equal(raw(storage), bytes);
        assert.deepEqual(after.discoveries.pending, [worldId, `chapter.${prefix}.intro`]);
    });
}

test('insufficient coins, altered prices, stale sequences and invalid targets never spend or write', () => {
    const { app, storage } = fixture(8887), quote = app.worldUnlockStatus('world.pet').quote, bytes = raw(storage), before = app.snapshot(), writes = storage.writes;
    assert.equal(app.worldUnlockStatus('world.pet').missingCoins, 1);
    for (const q of [quote, { ...quote, coins: 1 }, { ...quote, coins: NaN }, { ...quote, sequence: 0 },
        { ...quote, sequence: Number.MAX_SAFE_INTEGER }, { ...quote, worldId: 'world.fruit', coins: 0 },
        { ...quote, worldId: 'world.unknown' }, null]) assert.equal(app.purchaseWorldUnlock(q), false);
    assert.deepEqual(app.snapshot(), before); assert.equal(raw(storage), bytes); assert.equal(storage.writes, writes);
});

test('separate sessions and repeated clicks cannot duplicate the debit or replay a stale quote', () => {
    const { app, storage } = fixture(), other = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now);
    const forest = app.worldUnlockStatus('world.pet').quote, ocean = other.worldUnlockStatus('world.ocean').quote;
    assert.equal(app.purchaseWorldUnlock(forest), true); const bytes = raw(storage);
    assert.equal(other.purchaseWorldUnlock(forest), false); assert.equal(other.purchaseWorldUnlock(ocean), false);
    assert.equal(raw(storage), bytes);
    assert.equal(other.purchaseWorldUnlock(other.worldUnlockStatus('world.ocean').quote), true);
    assert.equal(app.snapshot().wallet.coins, 50000 - 8888 - 18888);
    assert.deepEqual(app.snapshot().worldUnlocks.opened, ['world.pet', 'world.ocean']);
});

test('gaining the free level while the purchase dialog is open never charges its displayed quote', () => {
    const { app, storage } = fixture(), quote = app.worldUnlockStatus('world.pet').quote, p = app.snapshot();
    p.character.experience = 30 * 10 * 9; write(storage, p); const bytes = raw(storage);
    assert.equal(app.purchaseWorldUnlock(quote), false); assert.equal(raw(storage), bytes);
    assert.equal(app.snapshot().wallet.coins, 50000); assert.equal(app.canEnter('pet.intro.001'), true);
});

test('a failed save leaves both coins and access unchanged; retry commits exactly one purchase', () => {
    const { app, storage } = fixture(), quote = app.worldUnlockStatus('world.pet').quote, bytes = raw(storage), before = app.snapshot();
    storage.fail = true; assert.throws(() => app.purchaseWorldUnlock(quote), /quota/);
    assert.equal(raw(storage), bytes); assert.deepEqual(app.snapshot(), before); assert.equal(app.canEnter('pet.intro.001'), false);
    storage.fail = false; assert.equal(app.purchaseWorldUnlock(quote), true);
    assert.equal(app.purchaseWorldUnlock(quote), false); assert.equal(app.snapshot().wallet.coins, 50000 - 8888);
});

test('purchases keep a corrupt battle deferred and the purchased world can subsequently start normally', () => {
    const { app, storage } = fixture(); app.start('fruit.intro.001');
    const p = app.snapshot(); p.activeRun.board = null; write(storage, p);
    const map = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now);
    assert.equal(map.purchaseWorldUnlock(map.worldUnlockStatus('world.pet').quote), true);
    assert.deepEqual(JSON.parse(raw(storage)).activeRun, p.activeRun);
    map.resumeOrStart('pet.intro.001'); assert.equal(map.snapshot().activeRun.board.status, 'ready');
    assert.equal(map.snapshot().activeRun.context.worldId, 'world.pet');
    assert.equal(map.snapshot().wallet.coins, p.wallet.coins - 8888);
});

test('legacy XP, cleared gardens and recorded discoveries retain access without charging or writing on read', () => {
    for (const proof of ['xp', 'clears', 'discovery']) {
        const { app, storage } = fixture(0), p = app.snapshot();
        if (proof === 'xp') p.character.experience = 30 * 56 * 55;
        if (proof === 'clears') for (const prefix of ['pet', 'ocean']) p.levels[prefix + '.master.001'] = { clears: 1, bestScore: 3000, bestStars: 3 };
        if (proof === 'discovery') p.discoveries = { known: ['world.fruit', 'world.pet', 'chapter.ocean.intro'], pending: [] };
        write(storage, p); const bytes = raw(storage), writes = storage.writes;
        const restored = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now);
        for (const [id, theme] of [['world.pet', 'forest'], ['world.ocean', 'ocean']]) {
            assert.equal(restored.worldUnlockStatus(id).open, true, proof);
            assert.equal(restored.purchaseWorldUnlock(restored.worldUnlockStatus(id).quote), false);
            assert.equal(parkAvailability(theme, readParkProgress(storage)).open, true);
        }
        assert.equal(restored.snapshot().wallet.coins, 0); assert.equal(raw(storage), bytes); assert.equal(storage.writes, writes);
    }
});

test('free access persists with the next core transaction and explicit progress reset removes bought access', () => {
    const { app, storage } = fixture(), p = app.snapshot(); p.character.experience = 30 * 10 * 9; write(storage, p);
    app.start('fruit.intro.001'); const paid = app.snapshot();
    assert.ok(paid.worldUnlocks.opened.includes('world.pet'));
    paid.character.experience = 0; write(storage, paid);
    const restored = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now); assert.equal(restored.canEnter('pet.intro.001'), true);
    restored.purchaseWorldUnlock(restored.worldUnlockStatus('world.ocean').quote); restored.resetProgress();
    assert.equal(restored.canEnter('pet.intro.001'), false); assert.equal(restored.canEnter('ocean.intro.001'), false);
    assert.equal(restored.snapshot().worldUnlocks, undefined);
});

test('invalid permanent access receipts preserve the original archive and report a core error', () => {
    for (const receipt of [{ version: 99, opened: [] }, { version: 1, opened: ['world.unknown'], nextSequence: 1 },
        { version: 1, opened: ['world.pet', 'world.pet'], nextSequence: 1 }, { version: 1, opened: ['world.pet'], nextSequence: 0 }]) {
        const { app, storage } = fixture(), p = app.snapshot(); p.worldUnlocks = receipt; write(storage, p); const bytes = raw(storage);
        assert.throws(() => LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now), /档案无效/); assert.equal(raw(storage), bytes);
    }
});
