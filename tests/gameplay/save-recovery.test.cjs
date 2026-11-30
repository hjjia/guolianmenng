const test = require('node:test'), assert = require('node:assert/strict');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { ProfileReadError, readStoredProfile, profileReadDiagnostic } = require('../../temp/gameplay-tests/gameplay/application/ProfileRepository.js');
function disk() {
    const values = new Map(); return { writes: [], getItem: key => values.get(key) ?? null,
        setItem(key, value) { this.writes.push(key); values.set(key, value); } };
}
function level() {
    const id = 'fruit.intro.001';
    return { id, worldId: 'world.fruit', chapterId: 'chapter.fruit.intro', defaultThemeId: 'fruit', seed: 21,
        rewards: { firstClearCoins: 100, replayCoins: 20, firstClearExperience: 30 }, starScores: [100, 300],
        board: { id, rulesVersion: 'local-v5', rows: 2, cols: 3, steps: 3, kinds: ['red'], inactiveCells: [], bridgeCells: [],
            bridgeThreshold: 99, objectives: [{ kind: 'red', count: 12 }] } };
}
const path = ['r0c0', 'r0c1', 'r0c2'];
function started() {
    const store = disk(), def = level(), app = new LocalPlaySession(store, [def]); app.start(def.id);
    return { store, def, app };
}
test('a valid frozen definition restores an unfinished board after generation changes, without rewriting or losing assets', () => {
    const { store, def, app } = started(), opening = app.snapshot().activeRun.board;
    app.submit(path); const before = app.snapshot(), raw = store.getItem(LOCAL_PLAY_SAVE_KEY), writes = store.writes.length;
    const changed = structuredClone(def); changed.board.steps = 8; changed.board.objectives[0].count = 99;
    const resumed = new LocalPlaySession(store, [changed]);
    assert.deepEqual(resumed.snapshot(), before);
    assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw); assert.equal(store.writes.length, writes);
    resumed.submit(path); resumed.submit(path); assert.equal(resumed.snapshot().activeRun.board.status, 'lost');
    const balances = resumed.snapshot(); resumed.start(def.id);
    assert.equal(resumed.snapshot().activeRun.board.steps, changed.board.steps);
    assert.equal(resumed.snapshot().activeRun.board.objectives[0].required, 99);
    assert.deepEqual(resumed.snapshot().wallet, balances.wallet); assert.deepEqual(resumed.snapshot().inventory, balances.inventory);
    assert.deepEqual(new LocalPlaySession(store, [changed]).snapshot(), resumed.snapshot());
});
test('missing or damaged frozen definitions cannot silently discard an incompatible saved run', () => {
    for (const corrupt of [p => delete p.initialBoard, p => p.initialBoard.board.turn = 1]) {
        const { store, def, app } = started(), profile = app.snapshot(); corrupt(profile);
        const raw = JSON.stringify(profile); store.setItem(LOCAL_PLAY_SAVE_KEY, raw); const writes = store.writes.length;
        const changed = structuredClone(def); changed.board.steps++;
        assert.throws(() => new LocalPlaySession(store, [changed]), error => error instanceof ProfileReadError && ['S11', 'S13'].includes(error.issue.code));
        assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw); assert.equal(store.writes.length, writes);
    }
});
test('frozen restoration cannot bypass invalid balances, wrong run identity or invalid reward settlement', () => {
    for (const corrupt of [p => p.wallet.coins = -1, p => p.activeRun.context.worldId = 'world.ocean', p => p.activeRun.settlement = { coins: 999 }]) {
        const { store, def, app } = started(), profile = app.snapshot(); corrupt(profile);
        const raw = JSON.stringify(profile); store.setItem(LOCAL_PLAY_SAVE_KEY, raw); const writes = store.writes.length;
        const changed = structuredClone(def); changed.board.steps++;
        assert.throws(() => new LocalPlaySession(store, [changed]));
        assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw); assert.equal(store.writes.length, writes);
    }
});
test('read, storage type, JSON, base profile and recipe failures have distinct diagnoses and preserve original bytes', () => {
    assert.throws(() => readStoredProfile({ getItem() { throw Error('device read error'); } }, 'save'), error => error instanceof ProfileReadError && error.issue.code === 'S01' && error.issue.section === 'storage-read');
    assert.throws(() => readStoredProfile({ getItem: () => ({}) }, 'save'), error => error instanceof ProfileReadError && error.issue.section === 'storage-type');
    const original = started();
    for (const [raw, code] of [['{invalid', 'S02'], ['null', 'S03'], ['{}', 'S03'],
        [JSON.stringify({ ...original.app.snapshot(), wallet: { coins: -1 } }), 'S03'],
        [JSON.stringify({ ...original.app.snapshot(), fruitCampaign: { version: 999 } }), 'S07']]) {
        const store = disk(); store.setItem(LOCAL_PLAY_SAVE_KEY, raw); const writes = store.writes.length;
        assert.throws(() => new LocalPlaySession(store, [level()]), error => error instanceof ProfileReadError && error.issue.code === code);
        assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw); assert.equal(store.writes.length, writes);
    }
});
test('copied diagnostics are bounded summaries without wallet, inventory, full board or original archive content', () => {
    const { app } = started(), profile = app.snapshot(); profile.wallet.coins = 1987654321; profile.inventory.hammer = 1234567890;
    const raw = JSON.stringify(profile), error = new ProfileReadError({ code: 'S13', section: 'active-definition', levelId: profile.activeRun.context.levelId });
    const text = profileReadDiagnostic(error, raw), diagnostic = JSON.parse(text);
    assert.equal(diagnostic.code, 'S13'); assert.equal(diagnostic.activeLevel, profile.activeRun.context.levelId);
    assert.equal(diagnostic.characters, raw.length); assert.equal(diagnostic.hasFrozenOpening, true);
    assert.ok(text.length < 2500); for (const sensitive of ['1987654321', '1234567890', 'wallet', 'inventory', 'cells']) assert.ok(!text.includes(sensitive));
    assert.equal(JSON.parse(profileReadDiagnostic(error, '{broken')).code, 'S13');
});
