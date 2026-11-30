const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { forestRouteMetrics, forestMoveBudget } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaignV9.js');
const { planForestStage, FOREST_MECHANICS } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestStagePlanner.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { campaignRhythm } = require('../../temp/gameplay-tests/gameplay/levels/CampaignRhythm.js');
const { reachableAnimals } = require('../../temp/gameplay-tests/gameplay/mechanics/forest/ForestTrailGraph.js');
const { newOtherGardenRef, validOtherGardens } = require('../../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const base = (n = 80, tier = 'intro') => generateGardenLevel('chapter.pet.' + tier, n);
const recipe = (plan, n = 80) => ({ version: 9, ordinal: n, layout: 0, bridgeReady: true, featureReady: 15, forestPlan: plan });
const plan = (mechanics, route = 'bend', symmetry = 0) => ({ difficulty: 'normal', route, symmetry, mechanics, pressure: 3 });

test('shared pacing preserves 200 historical fruit blocks and every V8 forest fixture byte for byte', () => {
    assert.equal(hash(Array.from({ length: 200 }, (_, i) => campaignRhythm(i))), '8c1c150042d27f06a119954c2e5f91b4f6b86d5f2581944e486b702067f4e79a');
    const fixtures = [];
    for (const tier of ['intro', 'advanced', 'master']) for (const n of [10, 20, 31, 60, 161, 1000001]) for (const layout of [0, 4, 9])
        fixtures.push(forestLevel(base(n, tier), { version: 8, ordinal: n, layout, featureReady: 15, bridgeReady: true }));
    assert.equal(hash(fixtures), '159b0c92f33552caeed26730d7c1dcd899ca27090ffd6f3bda04cec0d6d5694d');
});

test('forest pacing protects practice, separates hard stages, rests after trials and delays combinations', () => {
    const recent = [];
    for (let n = 10; n <= 400; n++) {
        const current = planForestStage(n, 2357, FOREST_MECHANICS, recent.slice(-12)), last = recent[recent.length - 1];
        if (n <= 13) { assert.equal(current.practice, true); assert.equal(current.mechanics.length, 1); assert.equal(current.route, 'short'); }
        if (n < 21) assert.ok(!['hard', 'trial'].includes(current.difficulty));
        if (last?.difficulty === 'trial') assert.equal(current.difficulty, 'rest');
        if (['hard', 'trial'].includes(last?.difficulty)) assert.ok(!['hard', 'trial'].includes(current.difficulty));
        if (current.difficulty === 'rest') { assert.equal(current.mechanics.length, 1); assert.equal(current.route, 'short'); }
        if (current.mechanics.length === 4) assert.ok(n >= 81 && current.difficulty === 'trial');
        if (recent.slice(-2).length === 2 && recent.slice(-2).every(p => p.mechanics.length >= 3)) assert.ok(current.mechanics.length < 3);
        recent.push(current);
    }
    for (let block = 0; block < 100; block++) {
        const rhythm = campaignRhythm(block);
        for (const [difficulty, count] of Object.entries({ rest: 2, normal: 5, hard: 2, trial: 1 })) assert.equal(rhythm.filter(d => d === difficulty).length, count);
    }
});

function opened(level) {
    const board = new LevelSession(level.board, level.seed).snapshot();
    for (const cell of board.cells) { cell.active = true; delete cell.obstacle; delete cell.cover; }
    const s = board.mechanic;
    if (s.deviceProgress) { s.deviceProgress.charge = s.devices.mushroom?.required || 0; s.deviceProgress.logFallen = true; }
    return board;
}
test('every mechanic subset and reflected route is connected and mandatory devices cannot be bypassed', () => {
    let count = 0;
    for (let mask = 0; mask < 31; mask++) {
        const mechanics = FOREST_MECHANICS.filter((_, i) => mask & (1 << i));
        for (const route of ['short', 'bend', 'long']) for (let symmetry = 0; symmetry < 4; symmetry++) {
            const ref = recipe(plan(mechanics, route, symmetry)), level = forestLevel(base(), ref);
            const session = new LevelSession(level.board, level.seed), initial = session.snapshot();
            assert.equal(initial.status, 'ready'); assert.equal(validateSnapshot(initial, level.board), true);
            const board = opened(level), s = board.mechanic;
            const rescueAll = () => {
                if (!s.devices?.gates) return reachableAnimals(board, s);
                s.deviceProgress.gate = 0; const left = reachableAnimals(board, s);
                s.deviceProgress.gate = 1; return [...new Set([...left, ...reachableAnimals(board, s)])];
            };
            assert.equal(rescueAll().length, s.animals.length);
            if (s.devices?.mushroom) { s.deviceProgress.charge = 0; assert.equal(rescueAll().length, 0); s.deviceProgress.charge = s.devices.mushroom.required; }
            if (s.devices?.log) { for (const id of s.devices.log.bridge) board.cells.find(c => c.id === id).active = false;
                assert.equal(rescueAll().length, 0); for (const id of s.devices.log.bridge) board.cells.find(c => c.id === id).active = true; }
            if (level.board.bridgeCells.length) { for (const id of level.board.bridgeCells) board.cells.find(c => c.id === id).active = false;
                assert.ok(rescueAll().length < s.animals.length); }
            count++;
        }
    }
    assert.equal(count, 372);
});

test('route length actually changes, symmetry moves camp, and an unchanged plan reproduces terrain exactly', () => {
    for (const mechanics of [['mushroom'], ['bridge', 'log'], ['mushroom', 'gates', 'log']]) {
        const lengths = ['short', 'bend', 'long'].map(route => forestRouteMetrics(forestLevel(base(), recipe(plan(mechanics, route))).board.mechanic).longest);
        assert.ok(lengths[0] < lengths[1] && lengths[1] < lengths[2], JSON.stringify({ mechanics, lengths }));
    }
    const camps = [0, 1, 2, 3].map(symmetry => forestLevel(base(), recipe(plan(['gates'], 'long', symmetry))).board.mechanic.camp);
    assert.equal(new Set(camps).size, 2);
    const ref = recipe(plan(['bridge', 'log', 'gates'], 'long', 3)), a = forestLevel(base(), ref), b = forestLevel(base(), ref);
    assert.deepEqual(a, b);
    assert.notDeepEqual(new LevelSession(a.board, 10).snapshot().cells, new LevelSession(b.board, 20).snapshot().cells);
});

test('long mandatory routes retain a move floor and fitted family compensation survives negative offsets', () => {
    const route = { ...plan(['mushroom', 'gates'], 'long'), difficulty: 'trial' };
    assert.ok(forestMoveBudget(18, route, 2, -8, 0) >= 18);
    const short = { ...plan(['mushroom', 'log'], 'bend'), difficulty: 'hard' };
    assert.equal(forestMoveBudget(14, short, 2, -6, 5), 17);
});

test('unlearned devices and invalid plans cannot enter saved recipes; million-stage parameters stay bounded', () => {
    for (const n of [14, 21, 81, 161, 1000001]) for (const tier of ['intro', 'advanced', 'master']) {
        const p = planForestStage(n, 123, ['mushroom']), ref = { ...recipe(p, n), bridgeReady: false, featureReady: 1 };
        assert.equal(validOtherGardens({ version: 1, recipes: { [base(n, tier).id]: ref } }), true);
        const level = forestLevel(base(n, tier), ref); assert.ok(level.board.steps >= 12 && level.board.steps <= 28);
        assert.ok(level.board.covers.length + level.board.obstacles.length <= 49); new LevelSession(level.board, level.seed);
    }
    const ref = recipe(plan(['bridge', 'log']));
    for (const invalid of [{ ...ref, bridgeReady: false }, { ...ref, featureReady: 0 }, { ...ref, forestPlan: undefined },
        { ...ref, version: 8 }, { ...ref, forestPlan: { ...ref.forestPlan, symmetry: 4 } },
        { ...ref, forestPlan: { ...ref.forestPlan, mechanics: ['log', 'log'] } }])
        assert.equal(validOtherGardens({ version: 1, recipes: { [base().id]: invalid } }), false);
});

test('a returning player gets two protected practice courses after a late catch-up lesson', () => {
    const p = { levels: { 'pet.intro.050': { clears: 1 } }, otherGardens: { version: 1, recipes: {
        'pet.intro.050': { version: 8, ordinal: 50, layout: 0, lesson: 'log' } },
        forestBridgeLearned: true, forestBridgePracticed: true, forestDevicesLearned: 15,
        companionCourses:{pet:{version:1,known:31,lastLesson:'log',lessonAt:50}} } };
    const first = newOtherGardenRef(base(51), p, 51);
    assert.equal(first.companion.practice, 'log'); assert.equal(forestLevel(base(51),first).companion.difficulty, 'normal');
    p.otherGardens.recipes['pet.intro.051'] = first; p.levels['pet.intro.051'] = { clears: 1 };
    const second = newOtherGardenRef(base(52), p, 52);
    assert.equal(second.companion.practice, 'log'); assert.equal(forestLevel(base(52),second).board.kinds.length, 5);
});

test('V8 active attempts restore exactly and adopt the new course only after a successful restart', () => {
    const oldRef = { version: 8, ordinal: 80, layout: 9, bridgeReady: true, featureReady: 15 }, old = forestLevel(base(), oldRef);
    const storage = { raw: null, fail: false, getItem() { return this.raw; }, setItem(k, value) { if (this.fail) throw Error('quota'); this.raw = value; } };
    const source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true };
    const archive = new LocalPlaySession(storage, { ...source, opening: [old], prepare: undefined, resolve: id => id === old.id ? old : source.resolve(id) });
    const p = archive.snapshot(); p.character.experience = 20000000;
    p.otherGardens = { version: 1, recipes: { [old.id]: oldRef }, forestBridgeLearned: true, forestBridgePracticed: true, forestDevicesLearned: 15 };
    p.levels['pet.intro.079'] = { clears: 1, bestScore: 2000, bestStars: 2 }; storage.raw = JSON.stringify(p);
    const saved = new LocalPlaySession(storage, { ...source, prepare: undefined }); saved.start(old.id); saved.submit(saved.hint());
    const before = saved.snapshot(), bytes = storage.raw, current = new LocalPlaySession(storage, source);
    assert.deepEqual(current.snapshot(), before);
    storage.fail = true; assert.throws(() => current.start(old.id), /quota/); assert.deepEqual(current.snapshot(), before); assert.equal(storage.raw, bytes);
    storage.fail = false; current.start(old.id); const next = current.snapshot();
    assert.equal(next.otherGardens.recipes[old.id].version, 14); assert.ok(next.otherGardens.recipes[old.id].companion);
    assert.deepEqual(new LocalPlaySession(storage, source).snapshot(), next);
    assert.deepEqual(current.level(old.id).board, JSON.parse(JSON.stringify(forestLevel(base(), next.otherGardens.recipes[old.id]).board)));
});
