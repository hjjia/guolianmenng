const test = require('node:test'), assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { CURRENT_FRUIT_RECIPE, FRUIT_LESSONS, formalFruitRecipe } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { FRUIT_FAMILIES, FRUIT_PRESSURE, fruitLessonFamily, planFruitStage } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { classicFruitLevel, LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { selectFruitVariety, initialFruitVariety } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitVariety.js');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const tiers = ['intro', 'advanced', 'master'];
function paired(ref) {
    return tiers.map(tier => formalFruitRecipe({ ...classicFruitLevel(`fruit.${tier}.200`), seed: 123456 }, ref));
}
function reference(family, difficulty = 'normal', shape = 0, extra = {}) {
    return { version: 8, ordinal: 200, learned: 127,
        plan: { family, difficulty, shape, pressure: FRUIT_PRESSURE[difficulty] }, ...extra };
}

test('published V8 boards retain their three-garden target and move policy', () => {
    for (const family of FRUIT_FAMILIES) for (const difficulty of ['rest', 'normal', 'hard', 'trial']) for (let shape = 0; shape < 18; shape++) {
        const levels = paired(reference(family, difficulty, shape)), boards = levels.map(l => l.board);
        for (let tier = 0; tier < 3; tier++) {
            const b = boards[tier];
            assert.ok(validateSnapshot(new LevelSession(b, 654321).snapshot(), b));
            assert.deepEqual(b.kinds, boards[0].kinds);
            assert.deepEqual(b.inactiveCells, boards[0].inactiveCells);
            assert.deepEqual(b.mechanic, boards[0].mechanic);
            assert.equal(b.targetAssist, .25);
            if (!tier) continue;
            assert.ok(b.objectives.every((g, i) => g.count > boards[tier - 1].objectives[i].count), `${family}/${difficulty}/${shape}`);
            assert.ok(b.steps <= boards[tier - 1].steps, `${family}/${difficulty}/${shape}: more moves in a harder garden`);
        }
    }
});

test('published V8 teaching, practice and discoveries retain their original introductory budget', () => {
    const focus = FRUIT_LESSONS.filter(item=>item.id!=='irrigation').flatMap(({ id }) => [
        reference(fruitLessonFamily(id), 'teaching', 7, { lesson: id }),
        reference(fruitLessonFamily(id), 'normal', 7, { practice: id }),
    ]);
    focus.push(reference('crate-plant', 'normal', 7, { variety: selectFruitVariety(undefined, 200, { familiar: true, plant: true }) }));
    for (const ref of focus) {
        const boards = paired(ref).map(l => l.board);
        for (const board of boards.slice(1)) {
            assert.equal(board.steps, boards[0].steps);
            assert.deepEqual(board.objectives, boards[0].objectives);
            assert.deepEqual(board.kinds, boards[0].kinds);
        }
    }
});

test('garden combination bias keeps learned mechanics in rotation and never introduces a new rule ahead of its lesson', () => {
    const combinations = [];
    for (let tier = 0; tier < 3; tier++) {
        let recent = [], combined = 0;
        for (let ordinal = 171; ordinal <= 570; ordinal++) {
            const ref = { version: CURRENT_FRUIT_RECIPE, ordinal, learned: 127 };
            const plan = planFruitStage(ref, ordinal + 20261113, recent, tier);
            combined += Number(plan.family.includes('-'));
            assert.ok(!recent.some(p => p.shape === plan.shape));
            if (recent.length && ['hard', 'trial'].includes(recent.at(-1).difficulty)) assert.equal(plan.difficulty, 'rest');
            recent = [...recent, { ...plan, ordinal }].slice(-8);
            if (recent.length === 8) for (const mechanic of ['crate', 'bridge', 'plant', 'ice'])
                assert.ok(recent.some(p => p.family.includes(mechanic)), `${tier}/${ordinal}/${mechanic}`);
        }
        combinations.push(combined);
        for (const learned of [0, 1, 3, 7]) for (let ordinal = 9; ordinal <= 100; ordinal++) {
            const p = planFruitStage({ version: CURRENT_FRUIT_RECIPE, ordinal, learned }, ordinal, [], tier);
            assert.ok(!p.family.includes('ice'));
            if (!learned) assert.equal(p.family, 'collect');
            if (learned === 1) assert.ok(['collect', 'crate'].includes(p.family));
        }
    }
    assert.ok(combinations[0] < combinations[1] && combinations[1] < combinations[2], combinations.join('/'));
});

test('published v6 and v7 boards remain identical, including advanced and master garden budgets', () => {
    const outputs = [];
    for (const version of [6, 7]) for (const tier of tiers) for (const family of FRUIT_FAMILIES)
        for (const difficulty of ['rest', 'normal', 'hard', 'trial']) for (const shape of [0, 7, 17])
            outputs.push(formalFruitRecipe(classicFruitLevel(`fruit.${tier}.200`), reference(family, difficulty, shape, { version })));
    assert.equal(createHash('sha256').update(JSON.stringify(outputs)).digest('hex'), '9c31957eb86efdeb0f71fb27b0389192c6328713ce045d03799577ed01a37255');
});

test('an unfinished v7 intro run resumes exactly; a deliberate new attempt uses the graded garden recipe', () => {
    const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
    const id = 'fruit.intro.001', legacy = { ...LOCAL_CAMPAIGN, prepare(p, l) {
        p.fruitCampaign = { version: 1, learned: 127, recipes: { [l.id]: reference('collect', 'normal', 7,
            { version: 7, variety: { state: initialFruitVariety() } }) } };
    } };
    const old = new LocalPlaySession(storage, legacy), p = old.snapshot(); p.character.experience = 100000;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); old.start(id); old.submit(old.hint().slice(0, 3));
    const saved = old.snapshot(), bytes = storage.getItem(LOCAL_PLAY_SAVE_KEY), app = new LocalPlaySession(storage, LOCAL_CAMPAIGN);
    assert.deepEqual(app.snapshot(), saved); assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), bytes);
    assert.equal(app.level(id).fruit.recipe.version, 7); app.start(id);
    assert.equal(app.level(id).fruit.recipe.version, CURRENT_FRUIT_RECIPE);
});
