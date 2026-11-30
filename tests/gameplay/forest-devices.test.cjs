const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { sampleLevel, LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { rescuePath } = require('../../temp/gameplay-tests/gameplay/mechanics/forest/ForestRescueRules.js');
const { newOtherGardenRef, completeOtherGardenLesson } = require('../../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const { backpackItems } = require('../../temp/gameplay-tests/gameplay/application/BackpackCatalog.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
// Historical V4 routes and device semantics remain frozen. V5 changes have dedicated tests.
const level = n => forestLevel(sampleLevel('pet.intro.' + String(n).padStart(3, '0')), {version:4,ordinal:n,layout:n-1,lesson:['mushroom','gates','log','treasure'][n-6]});
const red = (l, b) => { b ||= new LevelSession(l.board, l.seed).snapshot(); for (const c of b.cells) if (c.piece) { c.piece.kind = 'red'; delete c.piece.effect; } return new LevelSession(l.board, 0, b); };

test('each new forest lesson starts with a valid, unfinished rescue goal and no color collection', () => {
    for (const n of [6, 7, 8, 9]) { const l = level(n), b = new LevelSession(l.board, l.seed).snapshot();
        assert.equal(validateSnapshot(b, l.board), true); assert.equal(b.status, 'ready'); assert.deepEqual(b.objectives, []); assert.equal(b.kinds.length, 5); }
});
test('leaf switches never carry bramble, ice or shell covers in any supported feature recipe', () => {
    for (const version of [4,5,6,7]) {
        const l=forestLevel(sampleLevel('pet.intro.007'),{version,ordinal:7,layout:6,lesson:'gates',featureReady:15});
        assert.doesNotThrow(()=>new LevelSession(l.board,l.seed));
        for (const kind of ['bramble','ice','shell']) {
            const board={...l.board,covers:[...l.board.covers,{cell:l.board.mechanic.devices.gates.button,kind,hp:1}]};
            assert.throws(()=>new LevelSession(board,l.seed),/Invalid forest gates/);
        }
    }
});
test('mushrooms charge once per adjacent connection and create a real jump route', () => {
    const l = level(6); let s = red(l); s.submit(['r5c2', 'r5c3', 'r4c2', 'r3c2']);
    assert.equal(s.snapshot().mechanic.deviceProgress.charge, 1);
    s = red(l, s.snapshot()); s.submit(['r4c1', 'r4c2', 'r3c2']);
    assert.equal(s.snapshot().mechanic.deviceProgress.charge, 2); assert.equal(s.snapshot().status, 'ready');
    s.hammer('r1c3'); assert.equal(s.snapshot().status, 'won');
    const path = rescuePath(s.snapshot(), 'fox'); assert.ok(path.some((id, i) => id === 'r4c3' && path[i + 1] === 'r2c3'));
    assert.equal(validateSnapshot(s.snapshot(), l.board), true);
});
test('distant clearing, hammering beside a mushroom and shuffle do not synthesize or charge it', () => {
    const l = level(6), s = red(l); s.submit(['r1c0', 'r1c1', 'r1c2']); s.hammer('r4c2'); s.shuffle();
    assert.equal(s.snapshot().mechanic.deviceProgress.charge, 0); assert.equal(s.snapshot().cells.find(c => c.id === 'r3c3').active, false);
});
test('switching twin gates preserves rescued friends and still requires the second route', () => {
    const l = level(7), s = red(l); s.hammer('r4c1'); assert.deepEqual(s.snapshot().mechanic.rescued, ['fox']);
    s.hammer('r1c3'); assert.equal(s.snapshot().mechanic.deviceProgress.gate, 1); assert.deepEqual(s.snapshot().mechanic.rescued, ['fox']);
    assert.equal(validateSnapshot(s.snapshot(), l.board), true);
    s.hammer('r1c3'); s.hammer('r1c3'); assert.deepEqual(s.snapshot().mechanic.rescued, ['fox']);
    assert.equal(validateSnapshot(s.snapshot(), l.board), true); s.hammer('r4c5');
    assert.equal(s.snapshot().status, 'won'); assert.deepEqual(s.snapshot().mechanic.rescued, ['fox', 'rabbit']);
    assert.equal(validateSnapshot(s.snapshot(), l.board), true);
});
test('a log rolls only after all three actual supports clear and its bridge stays open on reload', () => {
    const l = level(8), s = red(l); s.hammer('r3c2'); s.shuffle();
    assert.equal(s.snapshot().mechanic.deviceProgress.logFallen, false); assert.equal(s.snapshot().cells.find(c => c.id === 'r2c3').active, false);
    s.hammer('r3c3'); const move = s.hammer('r3c4'); assert.ok(move.activated.includes('r2c3'));
    assert.equal(s.snapshot().mechanic.deviceProgress.logFallen, true); assert.equal(s.snapshot().status, 'ready');
    assert.deepEqual(new LevelSession(l.board, 0, s.snapshot()).snapshot(), s.snapshot());
    s.hammer('r1c3'); s.hammer('r5c3'); assert.equal(s.snapshot().status, 'won');
});
test('treasure is an optional route choice, independent of rescuing the companion', () => {
    const l = level(9), direct = red(l); for (const id of ['r1c3', 'r3c3', 'r5c3']) direct.hammer(id);
    assert.equal(direct.snapshot().status, 'won'); assert.equal(direct.snapshot().mechanic.deviceProgress.treasureFound, false);
    const detour = red(l); for (const id of ['r1c3', 'r1c4', 'r3c5']) detour.hammer(id);
    assert.equal(detour.snapshot().mechanic.deviceProgress.treasureFound, true); assert.equal(detour.snapshot().status, 'ready');
    for (const id of ['r3c3', 'r5c3']) detour.hammer(id); assert.equal(detour.snapshot().status, 'won');
});
test('forged device progress and a prematurely opened log bridge are rejected', () => {
    for (const n of [6, 7, 8, 9]) { const l = level(n), b = new LevelSession(l.board, l.seed).snapshot();
        if (n === 6) b.mechanic.deviceProgress.charge = 3;
        if (n === 7) b.mechanic.deviceProgress.gate = 1;
        if (n === 8) b.cells.find(c => c.id === 'r2c3').active = true;
        if (n === 9) b.mechanic.deviceProgress.treasureFound = true;
        assert.equal(validateSnapshot(b, l.board), false); }
});
test('all normal feature combinations and tiers have valid routes, legal hints and restorable progress', () => {
    for (const version of [4,5,6,7]) for (const tier of ['intro', 'advanced', 'master']) for (let layout = 0; layout < 12; layout++) {
        const l = forestLevel(generateGardenLevel('chapter.pet.' + tier, 40 + layout), { version, ordinal: 40, layout, featureReady: 15, bridgeReady: true });
        const s = new LevelSession(l.board, l.seed);
        for (let n = 0; n < 4 && s.snapshot().status === 'ready'; n++) { assert.equal(validateSnapshot(s.snapshot(), l.board), true); assert.equal(s.submit(s.hint()).accepted, true); }
        assert.deepEqual(new LevelSession(l.board, 0, s.snapshot()).snapshot(), s.snapshot());
    }
});
test('reinforced grass under a log must lose both layers before that support is removed', () => {
    const l = forestLevel(generateGardenLevel('chapter.pet.advanced', 40), { version: 5, ordinal: 40, layout: 2, featureReady: 15, bridgeReady: true });
    const supports = l.board.mechanic.devices.log.supports; l.board.covers.forEach(c => { if (supports.includes(c.cell)) c.hp = 2; });
    let s = red(l); s.submit(supports); assert.equal(s.snapshot().mechanic.deviceProgress.supports.length, 0);
    s = red(l, s.snapshot()); s.submit(supports); assert.equal(s.snapshot().mechanic.deviceProgress.logFallen, true);
    assert.equal(validateSnapshot(s.snapshot(), l.board), true);
});
test('new mechanics are taught one at a time and lesson progress freezes across replays', () => {
    const p = new LocalPlaySession({ getItem: () => null, setItem() {} }, LOCAL_CAMPAIGN).snapshot();
    p.otherGardens = { version: 1, recipes: {}, forestBridgeLearned: true, forestBridgePracticed: true };
    for (let n = 1; n <= 5; n++) p.levels['pet.intro.00' + n] = { clears: 1, bestScore: 1000, bestStars: 1 };
    for (const [i, feature] of ['mushroom', 'gates', 'log', 'treasure'].entries()) {
        const n=[21,41,71,111][i];for(let k=1;k<n;k++)p.levels['pet.intro.'+String(k).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
        const base=generateGardenLevel('chapter.pet.intro',n),ref=newOtherGardenRef(base,p),l=forestLevel(base,ref); assert.equal(ref.companion.lesson, feature);
        p.otherGardens.recipes[l.id] = ref; completeOtherGardenLesson(p, l); p.levels[l.id] = { clears: 1, bestScore: 1000, bestStars: 1 };
        assert.equal(newOtherGardenRef(l, p).lesson, undefined);
    }
    assert.equal(p.otherGardens.forestDevicesLearned, 15);
});

function rewardFixture(steps = 16) {
    const l = { ...level(9), starScores: [100000000, 200000000], board: { ...level(9).board, steps } };
    const source = { ...LOCAL_CAMPAIGN, opening: [l], stamina: false, gardenAccess: () => true, prepare: undefined,
        resolve: (id, p) => id === l.id ? l : LOCAL_CAMPAIGN.resolve(id, p) };
    const storage = { raw: null, fail: false, getItem() { return this.raw; }, setItem(k, v) { if (this.fail) throw Error('quota'); this.raw = v; } };
    const p = new LocalPlaySession(storage, source).snapshot(); p.character.experience = 200000; p.inventory.hammer = 30;
    for (let n = 1; n <= 8; n++) p.levels['pet.intro.00' + n] = { clears: 1, bestScore: 1000, bestStars: 1 };
    for(let n=10;n<=21;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
    storage.raw = JSON.stringify(p); const app = new LocalPlaySession(storage, source); app.start(l.id); return { app, storage, source, l };
}
test('forest material, optional treasure and victory settle atomically and never pay the same replay twice', () => {
    const { app, storage, source, l } = rewardFixture();
    for (const id of ['r1c3', 'r1c4', 'r3c5', 'r3c3']) app.useBooster('hammer', id);
    assert.equal(app.snapshot().materials?.forestEmblem || 0, 0); const before = app.snapshot(), raw = storage.raw;
    storage.fail = true; assert.throws(() => app.useBooster('hammer', 'r5c3'), /quota/); assert.deepEqual(app.snapshot(), before); assert.equal(storage.raw, raw);
    storage.fail = false; app.useBooster('hammer', 'r5c3'); assert.equal(app.settlement().forestEmblem, 2); assert.equal(app.settlement().forestTreasure, 1);
    assert.equal(app.snapshot().materials.pinecone, 2); assert.deepEqual(new LocalPlaySession(storage, source).snapshot(), app.snapshot());
    app.start(l.id); for (const id of ['r1c3', 'r1c4', 'r3c5', 'r3c3', 'r5c3']) app.useBooster('hammer', id);
    assert.equal(app.settlement().forestEmblem || 0, 0); assert.equal(app.snapshot().materials.pinecone, 2);
});
test('finding a treasure before losing does not credit material', () => {
    const { app, storage, source, l } = rewardFixture(1); for (const id of ['r1c3', 'r1c4', 'r3c5']) app.useBooster('hammer', id);
    const p = app.snapshot(); p.activeRun.board = red(l, p.activeRun.board).snapshot(); storage.raw = JSON.stringify(p);
    const restored = new LocalPlaySession(storage, source); restored.submit(['r5c0', 'r5c1', 'r5c2']);
    assert.equal(restored.settlement().outcome, 'lost'); assert.equal(restored.snapshot().materials?.forestEmblem || 0, 0);
});
test('historically redeemed forest portraits survive alongside retired material balances', () => {
    const { app, storage, source } = rewardFixture(), p = app.snapshot(); p.materials = { fruitDew: 7, forestEmblem: 240, forestSeal: 2 };
    p.workshop={version:1,sequence:9,ownedAvatars:['forest-ranger-boy','forest-ranger-girl']};storage.raw=JSON.stringify(p);
    const a=new LocalPlaySession(storage,source);assert.deepEqual(a.snapshot(),p);assert.equal(a.exchangeMaterial,undefined);
    assert.ok(backpackItems(a.snapshot(),'forest-ranger-boy').find(i=>i.avatar==='forest-ranger-boy'&&i.equipped&&i.source==='forest'));
    assert.deepEqual(new LocalPlaySession(storage,source).snapshot(),p);
});
