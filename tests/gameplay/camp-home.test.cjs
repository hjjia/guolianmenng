const test = require('node:test'), assert = require('node:assert/strict');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { campHomeStatus, prepareCampHome, validCampHome } = require('../../temp/gameplay-tests/gameplay/application/CampHome.js');

function fixture() {
    const values = new Map(), disk = { writes: 0, fail: false, getItem: k => values.get(k) ?? null,
        setItem(k, value) { if (this.fail) throw Error('quota'); values.set(k, value); this.writes++; } };
    const levels = ['fruit.intro.001', 'fruit.intro.002', 'fruit.intro.003', 'pet.intro.001', 'ocean.intro.001',
        'fruit.intro.004', 'fruit.intro.005', 'fruit.intro.006', 'fruit.intro.007'].map(id => ({
        id, worldId: 'world.' + id.split('.')[0], chapterId: 'chapter.' + id.split('.').slice(0, 2).join('.'),
        defaultThemeId: id.split('.')[0], seed: 1, starScores: [100, 200],
        rewards: { firstClearCoins: 100, replayCoins: 20, firstClearExperience: 30 },
        board: { id, rulesVersion: 'local-v7', rows: 3, cols: 3, steps: 5, kinds: ['red'],
            inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 3 }] },
    }));
    const app = new LocalPlaySession(disk, levels);
    const win = id => { app.start(id); assert.equal(app.submit(app.hint()).accepted, true); assert.equal(app.settlement().outcome, 'won'); };
    return { app, disk, levels, win };
}

test('first orchard victory opens an empty camp; invitation is free, durable and rejects repeat clicks', () => {
    const f = fixture(); assert.equal(f.app.campHomeStatus().unlocked, false); assert.equal(f.app.inviteCampFox(0), false);
    f.win('fruit.intro.001'); const before = f.app.snapshot(), status = f.app.campHomeStatus();
    assert.equal(status.unlocked, true); assert.equal(status.invited, false); assert.equal(status.earned, 0);
    assert.equal(f.app.inviteCampFox(status.revision), true); const after = f.app.snapshot(), writes = f.disk.writes;
    for (const key of ['wallet', 'inventory', 'levels', 'character', 'activeRun']) assert.deepEqual(after[key], before[key]);
    assert.equal(f.app.inviteCampFox(status.revision), false); assert.equal(f.disk.writes, writes);
    assert.deepEqual(new LocalPlaySession(f.disk, f.levels).snapshot(), after);
});

test('all three main worlds advance construction; replay does not count and accumulated progress carries forward', () => {
    const f = fixture(); f.win('fruit.intro.001'); f.app.inviteCampFox(f.app.campHomeStatus().revision);
    f.win('fruit.intro.002'); assert.equal(f.app.campHomeStatus().ready, true);
    f.win('fruit.intro.002'); assert.equal(f.app.campHomeStatus().earned, 1);
    f.win('pet.intro.001'); f.win('ocean.intro.001');
    assert.equal(f.app.campHomeStatus().earned, 3);
    const inventory = f.app.snapshot().inventory, before = f.app.campHomeStatus();
    assert.equal(f.app.buildCampHome(before.revision), true); assert.equal(f.app.campHomeStatus().level, 1);
    assert.equal(f.app.buildCampHome(before.revision), false);
    assert.equal(f.app.campHomeStatus().ready, true); f.app.buildCampHome(f.app.campHomeStatus().revision);
    assert.equal(f.app.campHomeStatus().level, 2); assert.equal(f.app.campHomeStatus().remaining, 4);
    assert.deepEqual(f.app.snapshot().inventory, inventory);
});

test('early and incomplete projects cannot build, and the published home finishes at its configured frontier', () => {
    const f = fixture(); f.win('fruit.intro.001'); assert.equal(f.app.buildCampHome(f.app.campHomeStatus().revision), false);
    f.app.inviteCampFox(f.app.campHomeStatus().revision); assert.equal(f.app.buildCampHome(f.app.campHomeStatus().revision), false);
    for (const level of f.levels.slice(1, 8)) f.win(level.id);
    for (let i = 0; i < 3; i++) assert.equal(f.app.buildCampHome(f.app.campHomeStatus().revision), true);
    const status = f.app.campHomeStatus(); assert.equal(status.completed, true); assert.equal(status.earned, 7);
    assert.equal(f.app.buildCampHome(status.revision), false); assert.equal(validCampHome(f.app.snapshot()), true);
});

test('old players keep existing assets and begin new construction from their existing main frontier', () => {
    const f = fixture(); for (const level of f.levels.slice(0, 4)) f.win(level.id);
    const old = f.app.snapshot(); delete old.campHome;
    f.disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(old));
    const app = new LocalPlaySession(f.disk, f.levels), next = app.snapshot();
    assert.equal(app.campHomeStatus().earned, 0); assert.equal(next.campHome.baselineClears, 4);
    for (const key of ['wallet', 'inventory', 'levels', 'character', 'activeRun']) assert.deepEqual(next[key], old[key]);
    assert.equal(app.inviteCampFox(app.campHomeStatus().revision), true);
    assert.equal(new LocalPlaySession(f.disk, f.levels).campHomeStatus().earned, 0);
});

test('failed invitation/build writes preserve the complete archive and stale revisions cannot upgrade twice', () => {
    const f = fixture(); f.win('fruit.intro.001'); let before = f.app.snapshot(), raw = f.disk.getItem(LOCAL_PLAY_SAVE_KEY);
    f.disk.fail = true; assert.throws(() => f.app.inviteCampFox(before.campHome.revision), /quota/);
    assert.deepEqual(f.app.snapshot(), before); assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    f.disk.fail = false; f.app.inviteCampFox(before.campHome.revision); f.win('fruit.intro.002');
    before = f.app.snapshot(); raw = f.disk.getItem(LOCAL_PLAY_SAVE_KEY); f.disk.fail = true;
    assert.throws(() => f.app.buildCampHome(before.campHome.revision), /quota/);
    assert.deepEqual(f.app.snapshot(), before); assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    f.disk.fail = false; const second = new LocalPlaySession(f.disk, f.levels);
    assert.equal(second.buildCampHome(before.campHome.revision), true);
    assert.equal(f.app.buildCampHome(before.campHome.revision), false); assert.equal(f.app.campHomeStatus().level, 1);
});

test('explicit corrupt home data is rejected without being reset or overwriting the source archive', () => {
    const f = fixture(); f.win('fruit.intro.001');
    const good = f.app.snapshot();
    for (const bad of [null, { ...good.campHome, houseLevel: 99 },
        { ...good.campHome, invited: true, houseLevel: 2 }]) {
        const profile = structuredClone(good); profile.campHome = bad;
        const raw = JSON.stringify(profile); f.disk.setItem(LOCAL_PLAY_SAVE_KEY, raw);
        assert.throws(() => new LocalPlaySession(f.disk, f.levels), /S04/); assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    }
});

test('only a new main-stage identity counts; side-game records and extra stars do not create construction', () => {
    const f = fixture(), p = f.app.snapshot();
    p.levels['fruit.intro.001'] = { clears: 1, bestScore: 100, bestStars: 1 }; prepareCampHome(p);
    p.levels['fruit.intro.001'].clears = 5; p.levels['fruit.intro.001'].bestStars = 3;
    p.levels['orchard.daily.20261125'] = { clears: 1, bestScore: 100, bestStars: 3 };
    assert.equal(campHomeStatus(p).earned, 0);
    p.levels['pet.intro.001'] = { clears: 1, bestScore: 100, bestStars: 1 };
    assert.equal(campHomeStatus(p).earned, 1);
});

test('new camp invitations and construction do not create decoration inventory or layouts', () => {
    const f = fixture(); f.win('fruit.intro.001');
    f.app.inviteCampFox(f.app.campHomeStatus().revision);
    f.win('fruit.intro.002'); const before = f.app.snapshot();
    assert.equal(f.app.buildCampHome(f.app.campHomeStatus().revision), true);
    const after = f.app.snapshot();
    assert.equal(after.campInventory, undefined);
    assert.equal(after.campHome.placement, undefined);
    assert.equal(after.campHome.foxPlacement, undefined);
    for (const key of ['wallet', 'inventory', 'levels', 'character', 'activeRun']) assert.deepEqual(after[key], before[key]);
});

test('retired development decoration data does not change the active board, block loading or write during browsing', () => {
    const f = fixture(); f.win('fruit.intro.001'); f.app.inviteCampFox(f.app.campHomeStatus().revision);
    f.win('fruit.intro.002'); f.app.buildCampHome(f.app.campHomeStatus().revision); f.app.start('pet.intro.001');
    const previous = f.app.snapshot();
    previous.campHome.placement = { u: .22, v: .76, space: 'courtyard' };
    previous.campHome.foxPlacement = { u: .55, v: .4, space: 'courtyard', frame: 'open-camp' };
    previous.campInventory = { version: 1, revision: 3, nextId: 2, firstHomeGift: true,
        owned: { 'camp.leaf-ball': 0, 'camp.little-bell': 1, 'camp.flower-lantern': 0, 'camp.little-flowerpot': 1 },
        placements: [{ id: 1, product: 'camp.little-bell', position: { u: .2, v: .3 } }] };
    const raw = JSON.stringify(previous); f.disk.setItem(LOCAL_PLAY_SAVE_KEY, raw); const writes = f.disk.writes;
    const browsing = LocalPlaySession.browse(f.disk, f.levels);
    assert.equal(browsing.campHomeStatus().level, 1);
    const viewed = browsing.snapshot();
    for (const key of ['wallet', 'inventory', 'levels', 'character', 'campHome', 'campInventory']) assert.deepEqual(viewed[key], previous[key]);
    assert.equal(viewed.pendingBattle.context.runId, previous.activeRun.context.runId);
    assert.equal(f.disk.writes, writes); assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    const restored = new LocalPlaySession(f.disk, f.levels);
    assert.deepEqual(restored.snapshot(), previous);
    const accepted = restored.submit(restored.hint()); assert.equal(accepted.accepted, true);
    assert.deepEqual(restored.snapshot().campInventory, previous.campInventory);
    assert.deepEqual(restored.snapshot().campHome, previous.campHome);
});
