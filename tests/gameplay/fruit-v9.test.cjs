const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { getCell } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { formalFruitRecipe, CURRENT_FRUIT_RECIPE, prepareFruitRecipe, completeFruitLesson, validFruitCampaign } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { fruitRhythmV9, planFruitStageV9 } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlannerV9.js');
const { FRUIT_PRESSURE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { localLevel, LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { selectFruitVariety } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitVariety.js');
const { themeForPalette } = require('../../temp/gameplay-tests/themes/ThemeCatalog.js');
const { fruitConnection } = require('../../tools/lib/fruit-autoplay-v9.cjs');

function reference(extra = {}) {
    return { version: 10, ...(extra.version < 10 ? {} : { calibration: 1 }), ordinal: 200, learned: 127,
        variety: selectFruitVariety(undefined, 200, { familiar: true, plant: false }),
        plan: { family: 'collect', difficulty: 'normal', shape: 0, pressure: FRUIT_PRESSURE.normal }, ...extra };
}
function disk() {
    const data = new Map();
    return { fail: false, getItem: key => data.get(key) ?? null, setItem(key, value) { if (this.fail) throw Error('quota'); data.set(key, value); } };
}

test('constrained ten-stage rhythms retain their quotas without consecutive high pressure or extra relief', () => {
    for (let block = 0; block < 100; block++) {
        const rhythm = fruitRhythmV9(block), counts = {};
        for (const difficulty of rhythm) counts[difficulty] = (counts[difficulty] || 0) + 1;
        assert.deepEqual(counts, { normal: 5, rest: 2, hard: 2, trial: 1 });
        for (let index = 1; index < rhythm.length; index++) {
            assert.ok(!(['hard', 'trial'].includes(rhythm[index - 1]) && ['hard', 'trial'].includes(rhythm[index])));
            if (rhythm[index - 1] === 'trial') assert.equal(rhythm[index], 'rest');
            assert.ok(!(rhythm[index - 1] === 'rest' && rhythm[index] === 'rest'));
        }
        assert.deepEqual(fruitRhythmV9(block), rhythm);
    }
});

test('seven orchard categories have distinct unlocked artwork and match independently on restored boards', () => {
    const level = formalFruitRecipe(localLevel('fruit.advanced.200'), reference());
    assert.equal(level.board.kinds.length, 7);
    const theme = themeForPalette('fruit', level.piecePalette);
    assert.equal(new Set(Object.values(theme.appearances).map(item => item.path)).size, 7);
    for (const item of Object.values(theme.appearances)) for (const suffix of ['', '_selected'])
        assert.ok(['.png', '.webp'].some(extension => fs.existsSync('assets/bundles/theme-fruit/' + item.path + suffix + extension)));
    assert.throws(() => themeForPalette('fruit', { ...level.piecePalette, blue: level.piecePalette.red }));
    assert.throws(() => themeForPalette('pet', level.piecePalette));
    const game = new LevelSession(level.board, 23), board = game.snapshot(), path = ['r1c1', 'r1c2', 'r1c3'];
    for (const id of path) getCell(board, id).piece.kind = 'blue';
    const selected = new LevelSession(level.board, 0, board), restored = new LevelSession(level.board, 0, board);
    assert.deepEqual(selected.submit(path), restored.submit(path));
    assert.ok(validateSnapshot(selected.snapshot(), level.board));
    getCell(board, path[1]).piece.kind = 'red';
    assert.equal(new LevelSession(level.board, 0, board).submit(path).accepted, false);
});

test('seven kinds wait for a known seventh species and do not starve plant or relief courses', () => {
    const ref = reference();
    for (const tier of ['intro', 'advanced', 'master']) {
        const base = localLevel(`fruit.${tier}.200`);
        for (const difficulty of ['rest', 'normal', 'hard', 'trial']) {
            const current = { ...ref, plan: { ...ref.plan, difficulty, pressure: FRUIT_PRESSURE[difficulty] } };
            const level = formalFruitRecipe(base, current);
            assert.equal(level.board.kinds.length, difficulty === 'rest' || tier === 'intro' && difficulty === 'normal' ? 6 : 7);
            const plant = formalFruitRecipe(base, { ...current, plan: { ...current.plan, family: 'plant' } });
            assert.equal(plant.board.kinds.length, 6); assert.equal(plant.board.mechanic.feeding, 'per-move');
        }
        const young = formalFruitRecipe(base, { ...ref, ordinal: 14, variety: selectFruitVariety(undefined, 14, { familiar: true, plant: false }) });
        assert.equal(young.board.kinds.length, 6);
    }
});

test('feeding caps all actual clear and effect hits per plant and excludes hammers without changing legacy plants', () => {
    const definition = { id: 'fruit-feeding', rulesVersion: 'local-v4', rows: 5, cols: 5, steps: 8, kinds: ['red', 'pink'],
        inactiveCells: ['r4c4'], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 999 }],
        mechanic: { kind: 'fruit-growth', feeding: 'per-move', plants: [{ id: 'plant', cell: 'r2c2', nutrient: 'red', required: 3, opens: ['r4c4'] }] } };
    const board = new LevelSession(definition, 1).snapshot();
    for (const cell of board.cells) if (cell.piece) cell.piece.kind = 'red';
    getCell(board, 'r1c2').piece.effect = 'cross';
    const game = new LevelSession(definition, 0, board), result = game.submit(['r1c1', 'r1c2', 'r1c3']);
    assert.ok(result.triggered.length); assert.equal(game.snapshot().mechanic.plants[0].progress, 1);
    game.hammer('r2c1'); assert.equal(game.snapshot().mechanic.plants[0].progress, 1);
    assert.equal(validateSnapshot({ ...game.snapshot(), mechanic: { ...game.snapshot().mechanic, feeding: undefined } }, definition), false);
    const legacy = JSON.parse(JSON.stringify(definition)); delete legacy.mechanic.feeding;
    const old = JSON.parse(JSON.stringify(board)); delete old.mechanic.feeding;
    const original = new LevelSession(legacy, 0, old); original.submit(['r1c1', 'r1c2', 'r1c3']);
    assert.equal(original.snapshot().mechanic.plants[0].progress, 2);
    const dual = JSON.parse(JSON.stringify(definition)); dual.inactiveCells.push('r4c3');
    dual.mechanic.plants.push({ id: 'other', cell: 'r2c3', nutrient: 'red', required: 3, opens: ['r4c3'] });
    const both = new LevelSession(dual, 1).snapshot();
    for (const cell of both.cells) if (cell.piece) cell.piece.kind = 'red';
    const paired = new LevelSession(dual, 0, both); paired.submit(['r1c1', 'r1c2', 'r1c3']);
    assert.deepEqual(paired.snapshot().mechanic.plants.map(plant => plant.progress), [1, 1]);
});

test('the continuous first-garden curriculum keeps lessons, unique species and valid snapshots through 200 new clears', () => {
    const profile = { levels: {}, fruitCampaign: { version: 1, learned: 0, recipes: {} } };
    let recent = [];
    for (let ordinal = 1; ordinal <= 200; ordinal++) {
        const tier = 'intro', stage = ordinal;
        const base = localLevel(`fruit.${tier}.${String(stage).padStart(3, '0')}`);
        prepareFruitRecipe(profile, base);
        const ref = profile.fruitCampaign.recipes[base.id], level = formalFruitRecipe(base, ref);
        assert.ok(validFruitCampaign(profile.fruitCampaign));
        assert.ok(validateSnapshot(new LevelSession(level.board, ordinal).snapshot(), level.board));
        if (ordinal <= 8) assert.ok(!['hard', 'trial'].includes(ref.plan.difficulty));
        if (!ref.lesson && !ref.practice && !ref.variety.discovery && ['hard', 'trial'].includes(recent.at(-1)))
            assert.ok(!['hard', 'trial'].includes(ref.plan.difficulty));
        recent.push(ref.plan.difficulty);
        completeFruitLesson(profile, level); profile.levels[base.id] = { clears: 1, bestScore: 3000, bestStars: 2 };
    }
    assert.equal(profile.fruitCampaign.learned, 255);
    const resumed = planFruitStageV9(reference(), 12345, [], 2);
    assert.deepEqual(planFruitStageV9(reference(), 12345, [], 2), resumed);
});

test('new seven-kind attempts and failures restore atomically while a V8 attempt only upgrades on explicit restart', () => {
    const storage = disk(), id = 'fruit.intro.200', ref = reference({ version: 8 });
    const source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true,
        prepare(profile, level) { profile.fruitCampaign.recipes[level.id] = { ...ref, version: profile.fruitCampaign.recipes[level.id]?.version || 8 }; } };
    const draft = new LocalPlaySession(storage, source).snapshot();
    draft.fruitCampaign = { version: 1, learned: 255, recipes: { [id]: ref } };
    for (let stage = 1; stage <= 198; stage++) draft.levels['fruit.intro.' + String(stage).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
    draft.levels['fruit.intro.199'] = { clears: 1, bestScore: 3000, bestStars: 2 };
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(draft));
    const old = new LocalPlaySession(storage, source); old.start(id); old.submit(old.hint());
    const currentSource = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true, prepare(profile, level) {
        prepareFruitRecipe(profile, level);
    } };
    const before = old.snapshot(), app = new LocalPlaySession(storage, currentSource);
    assert.deepEqual(app.snapshot(), before); assert.equal(app.level(id).fruit.recipe.version, 8);
    app.start(id); assert.equal(app.level(id).fruit.recipe.version, CURRENT_FRUIT_RECIPE);
    assert.equal(app.snapshot().activeRun.board.kinds.length, 6);
    const saved = app.snapshot(), bytes = storage.getItem(LOCAL_PLAY_SAVE_KEY), path = fruitConnection(saved.activeRun.board) || app.hint();
    storage.fail = true; assert.throws(() => app.submit(path), /quota/); storage.fail = false;
    assert.deepEqual(app.snapshot(), saved); assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), bytes);
    const isolated = disk(); isolated.setItem(LOCAL_PLAY_SAVE_KEY, bytes);
    const restored = new LocalPlaySession(isolated, currentSource);
    assert.deepEqual(app.submit(path), restored.submit(path));
});

test('the evaluation player can use eighteen-piece and longer real paths', () => {
    const definition = { id: 'long-paths', rulesVersion: 'local-v7', rows: 7, cols: 7, steps: 8, kinds: ['red', 'pink'],
        inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 999 }], targetAssist: 1 };
    const game = new LevelSession(definition, 1), path = fruitConnection(game.snapshot(), 'long');
    assert.ok(path.length >= 18); assert.equal(game.submit(path).accepted, true);
    assert.ok(validateSnapshot(game.snapshot(), definition));
});
