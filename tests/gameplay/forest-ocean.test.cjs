const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, localLevel, sampleLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { oceanLevel } = require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const { generateGardenLevel, generateLegacyGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { getCell, areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const disk = () => ({ raw: null, fail: false, getItem() { return this.raw; }, setItem(k, v) { if (this.fail) throw Error('quota'); this.raw = v; } });
function forest(extra = {}) { return { id: 'forest-test', rulesVersion: 'local-v6', rows: 5, cols: 5, steps: 8, kinds: ['red', 'pink'],
    inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 999 }],
    obstacles: [{ kind: 'fence', cell: 'r2c2', hp: 2 }], mechanic: { kind: 'forest-rescue', camp: 'r0c2',
        trails: ['r0c2', 'r1c2', 'r2c2', 'r3c2', 'r4c2'], animals: [{ id: 'fox', cell: 'r4c2', appearance: 'red' }] }, ...extra }; }
function ocean(extra = {}) { return { id: 'ocean-test', rulesVersion: 'local-v6', rows: 5, cols: 5, steps: 8, kinds: ['red', 'pink'],
    inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 999 }], mechanic: {
        kind: 'ocean-delivery', pearls: [{ id: 'pearl', cell: 'r3c2' }], exits: ['r0c2'], tides: [] }, ...extra }; }
function red(def) { const b = new LevelSession(def, 1).snapshot(); for (const c of b.cells) if (c.piece) c.piece.kind = 'red'; return new LevelSession(def, 0, b); }
const beside = ['r1c1', 'r1c2', 'r1c3'];

test('forest fences damage once per action and rescue uses only marked orthogonal trails', () => {
    const def = forest(), s = red(def), b = s.snapshot();
    assert.equal(getCell(b, 'r0c2').piece, null); assert.equal(s.hammer('r4c2').accepted, false);
    s.submit(['r0c0', 'r1c0', 'r2c0']); assert.deepEqual(s.snapshot().mechanic.rescued, []);
    s.submit(beside); assert.equal(getCell(s.snapshot(), 'r2c2').obstacle.hp, 1); assert.deepEqual(s.snapshot().mechanic.rescued, []);
    const mid = s.snapshot(), restored = new LevelSession(def, 0, mid);
    const result = restored.hammer('r2c2'); assert.deepEqual(result.mechanicProgress, [{ id: 'fox', from: 0, to: 1, required: 1, completed: true }]);
    assert.deepEqual(restored.snapshot().mechanic.rescued, ['fox']); assert.equal(validateSnapshot(restored.snapshot(), def), true);
    assert.equal(restored.hammer('r2c2').mechanicProgress, undefined);
});

test('forest alternative routes need only one opening; an unrelated opening cannot rescue a second animal', () => {
    const base = forestLevel(generateGardenLevel('chapter.pet.intro', 2), { version: 1, ordinal: 2 }), s = new LevelSession(base.board, base.seed);
    const fence = base.board.obstacles[0].cell; s.hammer(fence);
    assert.deepEqual(s.snapshot().mechanic.rescued, ['fox']); assert.ok(s.snapshot().cells.some(c => c.obstacle));
    const dual = forestLevel(generateGardenLevel('chapter.pet.intro', 3), { version: 1, ordinal: 3 }), both = new LevelSession(dual.board, dual.seed);
    both.hammer(dual.board.obstacles[0].cell); assert.equal(both.snapshot().mechanic.rescued.length, 1);
    both.hammer(dual.board.obstacles[1].cell); assert.equal(both.snapshot().mechanic.rescued.length, 2);
});

test('forest final-step rescue wins before loss and forged or diagonal-only routes are rejected', () => {
    const def = forest({ steps: 1, objectives: [{ kind: 'red', count: 3 }], obstacles: [{ kind: 'fence', cell: 'r2c2', hp: 1 }] });
    const s = red(def); s.submit(beside); assert.equal(s.snapshot().status, 'won'); assert.equal(validateSnapshot(s.snapshot(), def), true);
    const forged = red(forest()).snapshot(); forged.mechanic.rescued = ['fox']; assert.equal(validateSnapshot(forged, forest()), false);
    const bad = forest(); bad.mechanic.trails = ['r0c2', 'r1c1', 'r2c2', 'r3c3', 'r4c2']; assert.throws(() => new LevelSession(bad, 1), /unreachable/);
});

test('pearls spawn at their authored positions and cannot link, be hammered, shuffle or clear as a special', () => {
    const def = ocean(), s = red(def), before = s.snapshot();
    assert.equal(getCell(before, 'r3c2').cargo, 'pearl'); assert.equal(getCell(before, 'r3c2').piece, null);
    assert.equal(s.hammer('r3c2').accepted, false); assert.equal(s.submit(['r3c1', 'r3c2', 'r3c3']).accepted, false);
    s.shuffle(); assert.equal(getCell(s.snapshot(), 'r3c2').cargo, 'pearl');
    const b = s.snapshot(); for (const c of b.cells) if (c.piece) c.piece.kind = 'red'; getCell(b, 'r3c1').piece.effect = 'horizontal';
    const special = new LevelSession(def, 0, b), result = special.submit(['r3c0', 'r3c1', 'r4c1']);
    assert.ok(!result.cleared.includes('r3c2')); assert.equal(special.snapshot().mechanic.delivered.length, 0);
    assert.equal(special.snapshot().cells.filter(c => c.cargo).length, 1); assert.equal(validateSnapshot(special.snapshot(), def), true);
});

test('clearing below a pearl delivers once and refills its exit in the same stable transaction', () => {
    const def = ocean(), s = red(def), result = s.submit(['r0c2', 'r1c2', 'r2c2']);
    assert.deepEqual(s.snapshot().mechanic.delivered, ['pearl']); assert.ok(result.mechanicProgress.some(p => p.id === 'pearl'));
    assert.ok(s.snapshot().cells.filter(c => c.active).every(c => c.piece)); assert.equal(validateSnapshot(s.snapshot(), def), true);
    const restored = new LevelSession(def, 0, s.snapshot()); restored.hammer('r0c2'); assert.deepEqual(restored.snapshot().mechanic.delivered, ['pearl']);
});

test('several stacked pearls can settle through one exit without duplicates or extra player moves', () => {
    const def = ocean(); def.mechanic.pearls.push({ id: 'pearl-2', cell: 'r4c2' }); const s = red(def);
    s.submit(['r0c2', 'r1c2', 'r2c2']); const b = s.snapshot();
    assert.deepEqual(b.mechanic.delivered, ['pearl', 'pearl-2']); assert.equal(b.turn, 1); assert.equal(b.steps, 7); assert.equal(validateSnapshot(b, def), true);
});

test('tides count accepted links only, forecast exact permanent openings and restore without changing the schedule', () => {
    const def = ocean({ inactiveCells: ['r1c2'] }); def.mechanic.tides = [{ id: 'tide', turn: 3, cells: ['r1c2'] }]; const s = red(def);
    s.submit(['r0c0']); s.hammer('r4c4'); s.shuffle(); assert.equal(s.snapshot().mechanic.elapsed, 0);
    const path = ['r0c0', 'r1c0', 'r2c0'];
    // A fixed legal opening isolates the tide counter from random refill colors.
    function move(game) { const b = game.snapshot(); for (const id of path) getCell(b, id).piece.kind = 'red'; const next = new LevelSession(def, 0, b); return [next, next.submit(path)]; }
    const [first] = move(s), saved = first.snapshot(), restored = new LevelSession(def, 0, saved);
    const [second] = move(restored); assert.equal(getCell(second.snapshot(), 'r1c2').active, false);
    const [third, result] = move(second); assert.deepEqual(result.activated, ['r1c2']); assert.equal(third.snapshot().mechanic.elapsed, 3);
    assert.equal(validateSnapshot(third.snapshot(), def), true); assert.deepEqual(new LevelSession(def, 0, saved).snapshot(), saved);
});

test('a final move can open a tide gate and deliver a pearl before the loss check', () => {
    const def = ocean({ steps: 1, inactiveCells: ['r1c2'], objectives: [{ kind: 'red', count: 3 }] });
    def.mechanic.pearls[0].cell = 'r2c2'; def.mechanic.tides = [{ id: 'tide', turn: 1, cells: ['r1c2'] }];
    const s = red(def); s.submit(['r0c2', 'r0c1', 'r1c1']); assert.equal(s.snapshot().status, 'won'); assert.equal(validateSnapshot(s.snapshot(), def), true);
});

test('cargo snapshots reject duplicate, missing, forged and premature delivered pearls and impossible tide clocks', () => {
    const def = ocean(), b = red(def).snapshot();
    for (const mutate of [s => getCell(s, 'r0c1').cargo = 'pearl', s => delete getCell(s, 'r3c2').cargo,
        s => getCell(s, 'r3c2').cargo = 'unknown', s => s.mechanic.delivered.push('pearl'), s => s.mechanic.elapsed++]) {
        const changed = JSON.parse(JSON.stringify(b)); mutate(changed); assert.equal(validateSnapshot(changed, def), false);
    }
    const bad = ocean({ inactiveCells: ['r1c2'] }); assert.throws(() => new LevelSession(bad, 1), /downward route/);
});

test('shell layers stay on terrain, survive shuffle and remain an independent goal after pearl delivery', () => {
    const def = ocean({ objectives: [{ kind: 'red', count: 3 }], covers: [{ kind: 'shell', cell: 'r4c4', hp: 2 }], clearIce: true }), s = red(def);
    s.submit(['r0c2', 'r1c2', 'r2c2']); assert.deepEqual(s.snapshot().mechanic.delivered, ['pearl']); assert.equal(s.snapshot().status, 'ready');
    s.shuffle(); assert.equal(getCell(s.snapshot(), 'r4c4').cover.hp, 2);
    s.hammer('r4c4'); assert.equal(getCell(s.snapshot(), 'r4c4').cover.hp, 1); assert.equal(s.snapshot().iceObjective.remaining, 1);
    s.hammer('r4c4'); assert.equal(s.snapshot().status, 'won'); assert.equal(s.snapshot().iceObjective.remaining, 0);
    assert.equal(validateSnapshot(s.snapshot(), def), true);
});

test('developer samples keep the formal archive untouched, resume exactly and reject unknown entry names', () => {
    const { openOtherGardenPlaytest } = require('../../temp/gameplay-tests/gameplay/application/OtherGardenPlaytest.js');
    const { PLAYTEST_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
    const values = {}, storage = { getItem: k => values[k] || null, setItem: (k, v) => { values[k] = v; } };
    const formal = new LocalPlaySession(storage, LOCAL_CAMPAIGN); formal.start('fruit.intro.001'); const bytes = values[LOCAL_PLAY_SAVE_KEY];
    assert.equal(openOtherGardenPlaytest(storage, 'forest-choice'), true);
    const sample = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN); assert.equal(sample.snapshot().activeRun.board.mechanic.animals.length, 1);
    sample.submit(sample.hint()); const saved = storage.getItem(PLAYTEST_CAMPAIGN.saveKey);
    openOtherGardenPlaytest(storage, 'forest-choice'); assert.equal(storage.getItem(PLAYTEST_CAMPAIGN.saveKey), saved);
    openOtherGardenPlaytest(storage, 'ocean-shell'); assert.ok(new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).snapshot().activeRun.board.iceObjective);
    assert.equal(openOtherGardenPlaytest(storage, 'unknown'), false); assert.equal(values[LOCAL_PLAY_SAVE_KEY], bytes);
});

test('rescue and delivery victories save goals, stock and rewards atomically and pay only once', () => {
    for (const theme of ['pet', 'ocean']) {
        const source = sampleLevel(theme + '.intro.001'), def = theme === 'pet'
            ? forest({ objectives: [{ kind: 'red', count: 3 }], obstacles: [{ kind: 'fence', cell: 'r2c2', hp: 1 }] })
            : ocean({ objectives: [{ kind: 'red', count: 3 }] });
        const l = { ...source, id: def.id, board: def, prerequisiteLevelId: undefined }, storage = disk();
        let app = new LocalPlaySession(storage, [l]); app.start(l.id);
        const p = app.snapshot(); p.activeRun.board = red(def).snapshot(); storage.raw = JSON.stringify(p); app = new LocalPlaySession(storage, [l]);
        const before = app.snapshot(), path = theme === 'pet' ? beside : ['r0c2', 'r1c2', 'r2c2'];
        storage.fail = true; assert.throws(() => app.submit(path), /quota/); assert.deepEqual(app.snapshot(), before);
        storage.fail = false; app.submit(path); const after = app.snapshot(); assert.equal(after.activeRun.board.status, 'won');
        assert.ok(after.wallet.coins > before.wallet.coins); assert.deepEqual(new LocalPlaySession(storage, [l]).snapshot(), after);
        app.submit(path); assert.deepEqual(app.snapshot(), after);
    }
});

test('first gardens teach by their own main-route progress and freeze the chosen recipe before saving', () => {
    for (const theme of ['pet', 'ocean']) {
        const storage = disk(), source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true };
        const app = new LocalPlaySession(storage, source), id = theme + '.intro.001';
        assert.equal(app.previewLevel(id).board.mechanic.kind, theme === 'pet' ? 'forest-rescue' : 'ocean-delivery');
        assert.equal(storage.raw, null); app.start(id); const p = app.snapshot(); assert.equal(p.otherGardens.recipes[id].ordinal, 1);
        for (let n = 1; n <= 15; n++) p.levels[theme + '.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 2000, bestStars: 2 };
        storage.raw = JSON.stringify(p); const next = new LocalPlaySession(storage, source);
        assert.deepEqual(next.snapshot().activeRun, p.activeRun); assert.equal(next.level(id).board.mechanic.kind, p.activeRun.board.mechanic.kind);
        next.start(theme + '.intro.016'); assert.equal(next.snapshot().otherGardens.recipes[theme + '.intro.016'].ordinal, 16);
    }
});

test('new mechanism recipes across all tiers and late stages have playable stable openings and valid settlements', () => {
    for (const theme of ['pet', 'ocean']) for (const tier of ['intro', 'advanced', 'master']) for (let n = 1; n <= 35; n++) {
        const base = generateGardenLevel('chapter.' + theme + '.' + tier, n * 31);
        const l = (theme === 'pet' ? forestLevel : oceanLevel)(base, { version: 1, ordinal: n });
        const s = new LevelSession(l.board, l.seed); assert.equal(validateSnapshot(s.snapshot(), l.board), true, l.id + ':' + n);
        for (let move = 0; move < 4 && s.snapshot().status === 'ready'; move++) {
            assert.ok(s.hint()); s.submit(s.hint()); assert.equal(validateSnapshot(s.snapshot(), l.board), true, l.id + ':' + n);
        }
    }
});

test('both generations of pre-mechanic forest and ocean attempts restore exactly and retry into the new rules', () => {
    for (const theme of ['pet', 'ocean']) for (const make of [generateGardenLevel, generateLegacyGardenLevel]) {
        const old = make('chapter.' + theme + '.intro', 7), archive = new LocalPlaySession(disk(), [{ ...old, prerequisiteLevelId: undefined }]);
        archive.start(old.id); archive.submit(archive.hint()); const p = archive.snapshot(), storage = disk();
        p.levels[theme + '.intro.006'] = { clears: 1, bestScore: 2000, bestStars: 2 }; storage.raw = JSON.stringify(p);
        const upgraded = new LocalPlaySession(storage, { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true });
        assert.deepEqual(upgraded.snapshot().activeRun, archive.snapshot().activeRun);
        assert.deepEqual(upgraded.submit(upgraded.hint()), archive.submit(archive.hint()));
        upgraded.start(old.id); assert.equal(upgraded.snapshot().activeRun.board.rulesVersion, 'local-v7');
    }
});
