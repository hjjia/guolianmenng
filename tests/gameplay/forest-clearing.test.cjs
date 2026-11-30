const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, PLAYTEST_CAMPAIGN, sampleLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { newOtherGardenRef, prepareOtherGarden } = require('../../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const { getCell } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { rescuePath } = require('../../temp/gameplay-tests/gameplay/mechanics/forest/ForestRescueRules.js');
const disk = () => ({ raw: null, fail: false, getItem() { return this.raw; }, setItem(k, v) { if (this.fail) throw Error('quota'); this.raw = v; } });
function def() { return { id: 'forest-clearing', rulesVersion: 'local-v7', rows: 5, cols: 5, steps: 8, kinds: ['red', 'pink', 'yellow', 'green', 'purple'],
    inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [], targetAssist: 0,
    obstacles: [{ kind: 'fence', cell: 'r2c2', hp: 1 }], covers: [{ kind: 'bramble', cell: 'r1c2', hp: 1 }, { kind: 'bramble', cell: 'r3c2', hp: 2 }],
    mechanic: { kind: 'forest-rescue', clearTrails: true, camp: 'r0c2', trails: ['r0c2', 'r1c2', 'r2c2', 'r3c2', 'r4c2'],
        animals: [{ id: 'fox', cell: 'r4c2', appearance: 'red' }] } }; }
function red(d) { const b = new LevelSession(d, 1).snapshot(); for (const c of b.cells) if (c.piece) c.piece.kind = 'red'; return new LevelSession(d, 0, b); }

test('clearing grass is a position goal: a broken fence alone cannot rescue a companion', () => {
    const d = def(), s = red(d); s.submit(['r1c1', 'r1c2', 'r1c3']);
    assert.equal(getCell(s.snapshot(), 'r1c2').cover, undefined); assert.equal(getCell(s.snapshot(), 'r2c2').obstacle, undefined);
    assert.equal(getCell(s.snapshot(), 'r3c2').cover.hp, 2); assert.deepEqual(s.snapshot().mechanic.rescued, []);
    const b = s.snapshot(); s.shuffle(); assert.deepEqual(s.snapshot().cells.filter(c => c.cover).map(c => [c.id, c.cover]), b.cells.filter(c => c.cover).map(c => [c.id, c.cover]));
    s.hammer('r3c2'); assert.equal(getCell(s.snapshot(), 'r3c2').cover.hp, 1); assert.equal(s.snapshot().status, 'ready');
    s.hammer('r3c2'); assert.equal(s.snapshot().status, 'won'); assert.equal(validateSnapshot(s.snapshot(), d), true);
    assert.deepEqual(rescuePath(s.snapshot(), 'fox'), ['r4c2', 'r3c2', 'r2c2', 'r1c2', 'r0c2']);
});

test('adjacent clearing does not cut grass; actual on-cell and chained special clears hit each layer once', () => {
    const d = def(), s = red(d); s.submit(['r0c0', 'r1c0', 'r2c0']); assert.equal(getCell(s.snapshot(), 'r1c2').cover.hp, 1);
    const b = s.snapshot(); for (const c of b.cells) if (c.piece) c.piece.kind = 'red'; getCell(b, 'r3c1').piece.effect = 'horizontal';
    const special = new LevelSession(d, 0, b); special.submit(['r3c0', 'r3c1', 'r4c1']);
    assert.equal(getCell(special.snapshot(), 'r3c2').cover.hp, 1); assert.equal(validateSnapshot(special.snapshot(), d), true);
});

test('an alternate route can rescue without clearing the unused grass and reinforced fence', () => {
    const l = forestLevel(generateGardenLevel('chapter.pet.intro', 2), { version: 2, ordinal: 2, layout: 4 }), s = new LevelSession(l.board, 4);
    for (const id of ['r1c3', 'r2c5', 'r4c5', 'r5c4']) assert.equal(s.hammer(id).accepted, true);
    assert.equal(s.snapshot().status, 'ready'); s.hammer('r5c3'); assert.equal(s.snapshot().status, 'won');
    assert.equal(getCell(s.snapshot(), 'r3c2').obstacle.hp, 2); assert.ok(getCell(s.snapshot(), 'r2c2').cover);
    const path = rescuePath(s.snapshot(), 'fox'); assert.ok(path.includes('r3c5')); assert.ok(!path.includes('r3c2'));
});

test('the first hands-on lesson clears real grass and a fence, leaving more route decisions afterward', () => {
    const l = sampleLevel('pet.intro.001'), s = new LevelSession(l.board, l.seed), before = s.snapshot();
    assert.equal(l.board.objectives.length, 0); assert.equal(l.board.kinds.length, 5); assert.equal(l.board.targetAssist, 0);
    assert.deepEqual(s.hint(), before.mechanic.guide); const move = s.submit(s.hint());
    assert.ok(move.damagedCovers.some(c => c.remaining === 0)); assert.ok(move.damagedObstacles.some(c => c.remaining === 0));
    assert.equal(s.snapshot().status, 'ready'); assert.ok(s.snapshot().cells.filter(c => c.cover?.kind === 'bramble').length >= 3);
    assert.deepEqual(new LevelSession(l.board, 0, s.snapshot()).snapshot(), s.snapshot());
});

test('five unbiased colors replace the former majority target color without changing old recipes', () => {
    const base = generateGardenLevel('chapter.pet.intro', 1), current = sampleLevel(base.id);
    const old = forestLevel(base, { version: 1, ordinal: 1 }); let oldTarget = 0, newLargest = 0;
    for (let seed = 1; seed <= 160; seed++) {
        const a = new LevelSession(old.board, seed).snapshot().cells.filter(c => c.piece), b = new LevelSession(current.board, seed).snapshot().cells.filter(c => c.piece);
        oldTarget += a.filter(c => c.piece.kind === old.board.objectives[0].kind).length / a.length;
        newLargest += Math.max(...current.board.kinds.map(k => b.filter(c => c.piece.kind === k).length)) / b.length;
    }
    assert.ok(oldTarget / 160 > .54); assert.ok(newLargest / 160 < .37);
    const ocean = sampleLevel('ocean.intro.001'); assert.equal(ocean.board.objectives.length, 0); assert.equal(ocean.board.kinds.length, 5); assert.equal(ocean.board.targetAssist, 0);
});

test('new route recipes vary basic candidates while freezing started attempts', () => {
    const p = new LocalPlaySession(disk(), LOCAL_CAMPAIGN).snapshot();
    for (let n = 1; n <= 30; n++) {
        const l = generateGardenLevel('chapter.pet.intro', n), previous = Object.values(p.otherGardens?.recipes || {}).slice(-3);
        const ref = newOtherGardenRef(l, p);
        if (n > 1 && n<=8) assert.notEqual(ref.companion.candidate, previous.at(-1).companion.candidate);
        prepareOtherGarden(p, l); assert.deepEqual(p.otherGardens.recipes[l.id], ref);
        p.levels[l.id] = { clears: 1, bestScore: 1000, bestStars: 1 }; prepareOtherGarden(p, l); assert.deepEqual(p.otherGardens.recipes[l.id], ref);
    }
});

test('all twelve route layouts and tiers produce valid terrain, hints and stable grass progress', () => {
    for (const tier of ['intro', 'advanced', 'master']) for (let layout = 0; layout < 12; layout++) {
        const l = forestLevel(generateGardenLevel('chapter.pet.' + tier, 40 + layout), { version: 2, ordinal: 30, layout }), s = new LevelSession(l.board, l.seed);
        for (let turn = 0; turn < 5 && s.snapshot().status === 'ready'; turn++) {
            assert.equal(validateSnapshot(s.snapshot(), l.board), true); s.submit(s.hint());
        }
        assert.equal(validateSnapshot(s.snapshot(), l.board), true);
    }
});

test('saving a clearing operation rolls back grass, fences, route state, stock and rewards together', () => {
    const storage = disk(), source = { ...LOCAL_CAMPAIGN, gardenAccess: () => true, stamina: false }, app = new LocalPlaySession(storage, source);
    app.start('pet.intro.001'); const before = app.snapshot(), raw = storage.raw, path = app.hint();
    storage.fail = true; assert.throws(() => app.submit(path), /quota/); assert.equal(storage.raw, raw); assert.deepEqual(app.snapshot(), before);
    storage.fail = false; app.submit(path); assert.deepEqual(new LocalPlaySession(storage, source).snapshot(), app.snapshot());
});

test('existing V1 attempts resume exactly; an explicit new attempt upgrades into the clearing recipe', () => {
    for (const world of ['pet', 'ocean']) {
        const base = generateGardenLevel('chapter.' + world + '.intro', 1), ref = { version: 1, ordinal: 1 };
        const old = world === 'pet' ? forestLevel(base, ref) : require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js').oceanLevel(base, ref);
        const storage = disk(), archive = new LocalPlaySession(storage, [{ ...old, prerequisiteLevelId: undefined }]); archive.start(old.id); archive.submit(archive.hint());
        const p = archive.snapshot(); p.otherGardens = { version: 1, recipes: { [old.id]: ref } }; storage.raw = JSON.stringify(p);
        const app = new LocalPlaySession(storage, { ...LOCAL_CAMPAIGN, gardenAccess: () => true, stamina: false }); assert.deepEqual(app.snapshot().activeRun, p.activeRun);
        app.start(old.id); assert.equal(app.snapshot().activeRun.board.rulesVersion, 'local-v7'); assert.equal(app.snapshot().otherGardens.recipes[old.id].version, old.worldId === 'world.ocean' ? 10 : 14);
    }
});

test('an old developer sample switches once to the new clearing gameplay without resetting the formal archive', () => {
    const { openOtherGardenPlaytest } = require('../../temp/gameplay-tests/gameplay/application/OtherGardenPlaytest.js');
    const values = {}, storage = { getItem: k => values[k] || null, setItem: (k, v) => { values[k] = v; } };
    new LocalPlaySession(storage, LOCAL_CAMPAIGN).start('fruit.intro.001'); const formal = values[LOCAL_PLAY_SAVE_KEY];
    const base = generateGardenLevel('chapter.pet.intro', 1), old = forestLevel(base, { version: 1, ordinal: 1 });
    new LocalPlaySession(storage, { ...PLAYTEST_CAMPAIGN, opening: [old], resolve: () => old }).start(old.id);
    openOtherGardenPlaytest(storage, 'forest'); const saved = values[PLAYTEST_CAMPAIGN.saveKey];
    assert.equal(new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).snapshot().activeRun.board.rulesVersion, 'local-v7');
    openOtherGardenPlaytest(storage, 'forest'); assert.equal(values[PLAYTEST_CAMPAIGN.saveKey], saved); assert.equal(values[LOCAL_PLAY_SAVE_KEY], formal);
});
