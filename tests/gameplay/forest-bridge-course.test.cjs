const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, sampleLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { newOtherGardenRef, validOtherGardens } = require('../../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const { mechanicConnection } = require('./helpers/garden-mechanics-autoplay.cjs');
const { areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const source = { ...LOCAL_CAMPAIGN, gardenAccess: () => true, stamina: false };
function setup() {
    const storage = { raw: null, fail: false, getItem() { return this.raw; }, setItem(k, v) { if (this.fail) throw Error('quota'); this.raw = v; } };
    const p = new LocalPlaySession(storage, source).snapshot();
    for (let n = 1; n <= 3; n++) p.levels['pet.intro.00' + n] = { clears: 1, bestScore: 2000, bestStars: 2 };
    p.otherGardens={version:1,recipes:{'pet.intro.004':{version:8,ordinal:4,layout:0,lesson:'bridge'},'pet.intro.005':{version:8,ordinal:5,layout:0,lesson:'bridge-rescue'}}};
    storage.raw = JSON.stringify(p); return { storage, app: new LocalPlaySession(storage, source) };
}
test('a bridge-only lesson uses the original connection bands without a forced animal target', () => {
    const l = sampleLevel('pet.intro.004'), s = new LevelSession(l.board, l.seed);
    assert.equal(l.forestLesson, 'bridge'); assert.equal(l.board.mechanic, undefined); assert.deepEqual(l.board.objectives, []);
    assert.equal(l.board.energyMode, 'connection-bands'); assert.equal(l.board.bridgeTarget, undefined);
    assert.equal(s.snapshot().bridge.energy, 0); assert.equal(s.snapshot().status, 'ready');
    s.submit(['r1c1', 'r1c2', 'r1c3', 'r2c3', 'r2c4', 'r2c5']);
    assert.equal(s.snapshot().bridge.energy, 2); assert.equal(s.snapshot().status, 'ready');
    assert.equal(validateSnapshot(s.snapshot(), l.board), true);
    while (s.snapshot().status === 'ready') s.submit(s.hint());
    assert.equal(s.snapshot().status, 'won'); assert.equal(s.snapshot().bridge.activated, true);
    assert.ok(s.snapshot().bridge.cells.every(id => s.snapshot().cells.find(c => c.id === id).active));
});
test('teaching completion and rewards commit together; a failed save cannot unlock bridge combinations', () => {
    const { storage, app } = setup(); app.start('pet.intro.004');
    while (true) {
        const path=app.hint(), bridge=app.snapshot().activeRun.board.bridge;
        if(bridge.energy+(path.length>=10?3:path.length>=6?2:1)>=bridge.threshold)break;
        app.submit(path);
    }
    const before = app.snapshot(), bytes = storage.raw; storage.fail = true;
    assert.throws(() => app.submit(app.hint()), /quota/); assert.deepEqual(app.snapshot(), before); assert.equal(storage.raw, bytes);
    storage.fail = false; app.submit(app.hint());
    assert.equal(app.snapshot().activeRun.board.status, 'won'); assert.equal(app.snapshot().otherGardens.forestBridgeLearned, true);
    assert.equal(app.snapshot().otherGardens.forestBridgePracticed, undefined);
    const restored = new LocalPlaySession(storage, source); assert.deepEqual(restored.snapshot(), app.snapshot());
    restored.start('pet.intro.005'); assert.equal(restored.level('pet.intro.005').forestLesson, 'bridge-rescue');
    for (let n = 0; restored.snapshot().activeRun.board.status === 'ready' && n < 18; n++) {
        const b = restored.snapshot().activeRun.board; restored.submit(mechanicConnection(b, areAdjacent));
    }
    assert.equal(restored.snapshot().activeRun.board.status, 'won'); assert.equal(restored.snapshot().otherGardens.forestBridgePracticed, true);
    assert.equal(new LocalPlaySession(storage, source).snapshot().otherGardens.forestBridgePracticed, true);
    assert.equal(newOtherGardenRef(restored.level('pet.intro.006'), restored.snapshot()).companion.known&1, 1);
});
test('bridge practice still requires every friend to reach camp after the bridge opens', () => {
    const l = sampleLevel('pet.intro.005'); let s = new LevelSession(l.board, l.seed);
    while (!s.snapshot().bridge.activated) {
        const b = s.snapshot(), path = ['r0c2', 'r1c2', 'r2c2'];
        for (const id of path) b.cells.find(c => c.id === id).piece.kind = 'red';
        s = new LevelSession(l.board, 0, b); s.submit(path);
    }
    assert.equal(s.snapshot().mechanic.rescued.length, 0); assert.equal(s.snapshot().status, 'ready');
    for (const c of s.snapshot().cells.filter(c => c.cover)) if (s.snapshot().status === 'ready') s.hammer(c.id);
    assert.equal(s.snapshot().status, 'won'); assert.equal(s.snapshot().mechanic.rescued.length, 1);
});
test('an older player receives the missing lesson on the next new course while cleared replays stay rescue courses', () => {
    const { app } = setup(), p = app.snapshot();
    for (let n = 4; n <= 17; n++) p.levels['pet.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 2000, bestStars: 2 };
    assert.equal(newOtherGardenRef(sampleLevel('pet.intro.018'), p).companion.lesson, 'bridge');
    assert.equal(newOtherGardenRef(sampleLevel('pet.intro.009'), p).lesson, undefined);
});
test('a saved V2 clearing attempt resumes byte-for-byte and upgrades only on a new attempt', () => {
    const base = sampleLevel('pet.intro.009'), old = forestLevel(base, { version: 2, ordinal: 9, layout: 8 });
    const { storage } = setup(), existing = JSON.parse(storage.raw);
    for (let n = 4; n <= 8; n++) existing.levels['pet.intro.00' + n] = { clears: 1, bestScore: 2000, bestStars: 2 };
    storage.raw = JSON.stringify(existing);
    const archive = new LocalPlaySession(storage, { ...source, resolve: id => id === old.id ? old : source.resolve(id), prepare: undefined });
    archive.start(old.id); archive.submit(archive.hint());
    const p = archive.snapshot(); p.otherGardens = { version: 1, recipes: { [old.id]: { version: 2, ordinal: 9, layout: 8 } } }; storage.raw = JSON.stringify(p);
    const current = new LocalPlaySession(storage, source); assert.deepEqual(current.snapshot().activeRun, p.activeRun);
    current.start(old.id); assert.equal(current.snapshot().otherGardens.recipes[old.id].version, 14);
    assert.equal(current.level(old.id).companion.recipe.lesson, 'bridge');
});
test('lesson flags reject impossible progression and ocean references cannot become forest courses', () => {
    assert.equal(validOtherGardens({ version: 1, recipes: {}, forestBridgePracticed: true }), false);
    assert.equal(validOtherGardens({ version: 1, recipes: { 'ocean.intro.001': { version: 4, ordinal: 1, layout: 0 } } }), true);
    assert.equal(validOtherGardens({ version: 1, recipes: { 'ocean.intro.001': { version: 4, ordinal: 1, layout: 0, lesson: 'bridge' } } }), false);
    assert.equal(validOtherGardens({ version: 1, recipes: {}, forestBridgeLearned: true, forestBridgePracticed: true }), true);
});

test('the bridge developer entry replaces an old V2 sample once and then resumes without touching the formal archive', () => {
    const { PLAYTEST_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
    const { openOtherGardenPlaytest } = require('../../temp/gameplay-tests/gameplay/application/OtherGardenPlaytest.js');
    const values = {}, storage = { getItem: k => values[k] || null, setItem: (k, v) => { values[k] = v; } };
    new LocalPlaySession(storage, LOCAL_CAMPAIGN).start('fruit.intro.001');
    const formal = values['guolianmeng.local.play.v1'];
    const old = { ...forestLevel(sampleLevel('pet.intro.004'), { version: 2, ordinal: 4, layout: 0 }), prerequisiteLevelId: undefined };
    new LocalPlaySession(storage, { ...PLAYTEST_CAMPAIGN, opening: [old], resolve: () => old }).start(old.id);
    openOtherGardenPlaytest(storage, 'forest-bridge-lesson');
    assert.equal(new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).snapshot().activeRun.board.mechanic, undefined);
    const saved = values[PLAYTEST_CAMPAIGN.saveKey]; openOtherGardenPlaytest(storage, 'forest-bridge-lesson');
    assert.equal(values[PLAYTEST_CAMPAIGN.saveKey], saved); assert.equal(values['guolianmeng.local.play.v1'], formal);
});
