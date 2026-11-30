const test = require('node:test');
const assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession');
const { LOCAL_CAMPAIGN, localLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog');
const { brookTileDirections, brookTreeInlets, brookWater, brookWaterRoutes, wateredTrees } = require('../../temp/gameplay-tests/gameplay/mechanics/fruit/BrookWater');
const { fruitRef } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels');

const first = 'fruit.advanced.001';
const fixture = { id: 'brook.test', rulesVersion: 'local-v7', freezeIce: true, rows: 4, cols: 5, steps: 10,
    kinds: ['red', 'pink', 'yellow'], inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [],
    mechanic: { kind: 'brook-irrigation', source: 'r1c0', trees: ['r1c4', 'r3c2'], rocks: ['r0c2'],
        channels: ['r1c1', 'r1c2', 'r1c3', 'r2c2'] } };

test('Brook water chooses its bend from the downstream tile or tree, including at a fork', () => {
    const source = 'r2c0', trees = ['r0c2', 'r3c3'];
    const routes = brookWaterRoutes(source, ['r2c3', 'r3c2', 'r1c2', 'r2c2', 'r2c1', 'r0c4']);
    const inlets = brookTreeInlets({ source, trees }, routes);
    assert.deepEqual(Array.from(inlets), [['r0c2', 'r1c2'], ['r3c3', 'r3c2']]);
    const directions = brookTileDirections(routes, inlets);
    assert.deepEqual(directions.get('r2c1'), { angle: 90, mirrorX: false, shape: 'straight' });
    assert.deepEqual(directions.get('r2c2'), { angle: 90, mirrorX: false, shape: 'cross' });
    assert.deepEqual(directions.get('r1c2'), { angle: 0, mirrorX: false, shape: 'straight' });
    assert.deepEqual(directions.get('r3c2'), { angle: 180, mirrorX: true, shape: 'curve' });
    const directionWithout = id => {
        const branch = new Map(routes);
        branch.delete(id);
        return brookTileDirections(branch, brookTreeInlets({ source, trees }, branch)).get('r2c2');
    };
    assert.deepEqual(directionWithout('r2c3'), { angle: 90, mirrorX: false, shape: 'tee' });
    assert.deepEqual(directionWithout('r3c2'), { angle: 90, mirrorX: true, shape: 'fork' });
    assert.equal(directions.has('r0c4'), false);
});

test('a disconnected clearing stays dry until an orthogonal connection waters both trees', () => {
    const game = new LevelSession(fixture, 34);
    const opening = game.snapshot();
    for (const id of ['r1c0', 'r1c4', 'r3c2', 'r0c2']) {
        const cell = opening.cells.find(c => c.id === id);
        assert.equal(cell.fixture, id);
        assert.equal(cell.piece, null);
        assert.equal(game.hammer(id).accepted, false);
    }
    for (const id of ['r1c3', 'r1c1', 'r2c2']) assert.equal(game.hammer(id).accepted, true);
    const dry = game.snapshot();
    assert.deepEqual(dry.mechanic.opened, ['r1c1', 'r1c3', 'r2c2']);
    assert.deepEqual([...brookWater(dry.mechanic.source, dry.mechanic.opened)], ['r1c0', 'r1c1']);
    assert.ok(validateSnapshot(dry, fixture));
    const restored = new LevelSession(fixture, 34, dry);
    const move = restored.hammer('r1c2');
    assert.deepEqual(move.mechanicProgress.map(progress => progress.id), fixture.mechanic.trees);
    const final = restored.snapshot();
    assert.equal(final.status, 'won');
    assert.ok(validateSnapshot(final, fixture));
    assert.ok(final.cells.find(c => c.id === 'r1c1').piece, 'opening a channel keeps its fruit terrain');
});

test('thawing ice or opening a crate only reveals the fruit, and state rejects false openings', () => {
    const level = { ...fixture, covers: [{ cell: 'r1c1', hp: 2 }], obstacles: [{ cell: 'r1c3', hp: 1 }] };
    const game = new LevelSession(level, 34);
    const damaged = game.hammer('r1c1');
    assert.deepEqual(damaged.cleared, []);
    const corrupt = game.snapshot(); corrupt.mechanic.opened = ['r1c1'];
    assert.equal(validateSnapshot(corrupt, level), false);
    assert.equal(game.hammer('r1c1').accepted, true);
    assert.equal(game.hammer('r1c3').accepted, true);
    assert.deepEqual(game.snapshot().mechanic.opened, []);
    assert.equal(game.hammer('r1c1').accepted, true);
    assert.equal(game.hammer('r1c3').accepted, true);
    assert.deepEqual(game.snapshot().mechanic.opened, ['r1c1', 'r1c3']);
    assert.equal(game.snapshot().crateObjective, undefined);
    assert.equal(game.snapshot().iceObjective, undefined);
    assert.throws(() => new LevelSession({ ...fixture, mechanic: { ...fixture.mechanic, channels: ['r1c1', 'r2c2'] } }, 34), /every tree/);
});

test('the published Brook openings replay to completion within their fixed move budgets', () => {
    const seeds = new Set();
    const shapes = new Set();
    for (const stage of [...Array.from({ length: 180 }, (_, i) => i + 1), 1000001]) {
        const id = `fruit.advanced.${String(stage).padStart(3, '0')}`;
        const level = localLevel(id);
        assert.deepEqual(localLevel(id), level);
        shapes.add(level.board.inactiveCells.join(','));
        const game = new LevelSession(level.board, level.seed);
        if (seeds.has(level.seed)) continue;
        seeds.add(level.seed);
        let board = game.snapshot();
        while (board.status === 'ready') {
            const hint = game.hint();
            assert.ok(hint && game.submit(hint).accepted, id);
            board = game.snapshot();
            assert.ok(validateSnapshot(board, level.board), id);
        }
        assert.equal(board.status, 'won', id);
        assert.equal(wateredTrees(board.mechanic, brookWater(board.mechanic.source, board.mechanic.opened)).length, board.mechanic.trees.length);
    }
    assert.ok(seeds.size >= 28);
    assert.ok(shapes.size >= 6);
});

test('a new Brook attempt restores and retries its exact opening while archived orchard recipes still work', () => {
    const archive = new Map();
    const storage = { getItem: key => archive.get(key) ?? null, setItem: (key, value) => archive.set(key, value) };
    const source = { ...LOCAL_CAMPAIGN, migrateProfile: undefined, stamina: false, gardenAccess: () => true };
    let app = new LocalPlaySession(storage, source);
    app.start(first);
    const opening = app.snapshot().activeRun.board;
    assert.equal(opening.mechanic.kind, 'brook-irrigation');
    assert.equal(app.snapshot().fruitCampaign?.recipes[first], undefined);
    assert.equal(app.submit(['r3c2', 'r3c3', 'r3c4']).accepted, true);
    const progress = app.snapshot().activeRun.board;
    app = new LocalPlaySession(storage, source);
    assert.deepEqual(app.snapshot().activeRun.board, progress);
    app.start(first);
    assert.deepEqual(app.snapshot().activeRun.board, opening);

    const oldProfile = app.snapshot();
    oldProfile.activeRun = null;
    delete oldProfile.initialBoard;
    for (let stage = 1; stage <= 8; stage++) oldProfile.levels[`fruit.intro.00${stage}`] = { clears: 1, bestScore: 2000, bestStars: 2 };
    oldProfile.fruitCampaign = { version: 1, learned: 0, recipes: {} };
    const ref = fruitRef(generateGardenLevel('chapter.fruit.advanced', 1), oldProfile);
    assert.equal(ref.lesson, 'crate');
    oldProfile.fruitCampaign.recipes[first] = ref;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(oldProfile));
    app = new LocalPlaySession(storage, source);
    app.start(first);
    const old = app.snapshot().activeRun.board;
    assert.ok(old.crateObjective);
    assert.equal(old.mechanic, undefined);
    assert.deepEqual(new LocalPlaySession(storage, source).snapshot().activeRun.board, old);
});

test('archived irrigation settles without creating a new route-material allowance and clears its opening cache', () => {
    const archive = new Map();
    const storage = { getItem: key => archive.get(key) ?? null, setItem: (key, value) => archive.set(key, value) };
    const source = { ...LOCAL_CAMPAIGN, migrateProfile: undefined, stamina: false, gardenAccess: () => true };
    const profile = new LocalPlaySession(storage, source).snapshot();
    for (let stage = 1; stage <= 25; stage++) {
        profile.levels[`fruit.intro.${String(stage).padStart(3, '0')}`] = { clears: 1, bestScore: 2000, bestStars: 2 };
    }
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    const app = new LocalPlaySession(storage, source);
    app.start(first);
    assert.equal(app.submit(['r3c2', 'r3c3', 'r3c4']).accepted, true);
    while (app.snapshot().activeRun.board.status === 'ready') assert.equal(app.submit(app.hint()).accepted, true);
    assert.equal(app.settlement().outcome, 'won');
    assert.equal(app.settlement().growthReward, undefined);
    assert.equal(app.snapshot().initialBoard, undefined);
    assert.deepEqual(new LocalPlaySession(storage, source).settlement(), app.settlement());
});
