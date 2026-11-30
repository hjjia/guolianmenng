const test = require('node:test'), assert = require('node:assert/strict'), { createHash } = require('node:crypto');
const { classicFruitLevel, LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { formalFruitRecipe, validFruitCampaign, CURRENT_FRUIT_RECIPE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { FRUIT_FAMILIES, FRUIT_FAMILIES_V10, FRUIT_PRESSURE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { planFruitStageV10 } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlannerV10.js');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { fruitConnection } = require('../../tools/lib/fruit-autoplay-v9.cjs');
const base = (tier, stage) => classicFruitLevel(`fruit.${tier}.${String(stage).padStart(3, '0')}`);
const reference = (family, difficulty, shape = 0, extra = {}) => ({ version: 10, ordinal: 200, learned: 127,
    plan: { family, difficulty, shape, pressure: FRUIT_PRESSURE[difficulty] }, ...extra });

test('opening protection keeps stages four through eight at five colors with a bounded twelve-move budget', () => {
    for (let ordinal = 4; ordinal <= 8; ordinal++) {
        const level = formalFruitRecipe(base('intro', ordinal), reference('collect', 'normal', 0, { ordinal, learned: 0 }));
        assert.equal(level.board.kinds.length, 5);
        assert.equal(level.board.steps, 12);
        assert.ok(level.board.objectives.every(goal => goal.count === 14));
    }
});

test('fifteen V10 families produce valid bounded boards over all shapes, gardens and distant stage numbers', () => {
    for (const tier of ['intro', 'advanced', 'master']) for (const family of FRUIT_FAMILIES_V10)
        for (const difficulty of ['rest', 'normal', 'hard', 'trial']) for (let shape = 0; shape < 18; shape++)
            for (const stage of [61, 91, 151, 1000001]) {
                const level = formalFruitRecipe(base(tier, stage), reference(family, difficulty, shape));
                const game = new LevelSession(level.board, shape + 1), board = game.snapshot();
                assert.ok(validateSnapshot(board, level.board), `${tier}/${family}/${difficulty}/${shape}/${stage}`);
                assert.ok(level.board.steps >= 8 && level.board.steps <= 26);
                assert.ok(level.board.kinds.length >= 6 && level.board.kinds.length <= 7);
                assert.ok(level.board.objectives.every(goal => goal.count <= 30));
                const goals = board.objectives.length + Number(!!board.crateObjective) + Number(!!board.iceObjective) + Number(!!board.mechanic);
                assert.ok(goals <= 3);
                if (family.split('-').length === 3) assert.deepEqual(board.objectives, []);
                assert.ok(game.submit(fruitConnection(board) || game.hint()).accepted);
                assert.ok(validateSnapshot(game.snapshot(), level.board));
            }
});

test('V10 planning gates triple combinations by lessons, garden progression and recovery rhythm', () => {
    for (let tier = 0; tier < 3; tier++) {
        let recent = [], triples = 0;
        for (let ordinal = 171; ordinal <= 570; ordinal++) {
            const plan = planFruitStageV10({ version: 10, ordinal, learned: 127 }, ordinal + 123456, recent, tier, ordinal);
            assert.ok(!recent.some(item => item.shape === plan.shape));
            if (plan.family.split('-').length === 3) { triples++; assert.notEqual(plan.difficulty, 'rest'); }
            if (recent.at(-1)?.difficulty === 'trial') assert.equal(plan.difficulty, 'rest');
            if (['hard', 'trial'].includes(recent.at(-1)?.difficulty)) assert.ok(!['hard', 'trial'].includes(plan.difficulty));
            recent = [...recent, { ...plan, ordinal }].slice(-8);
        }
        assert.ok(triples > 10, 'Mature garden should actually use triple combinations');
        for (const learned of [0, 1, 3, 7, 15, 31]) for (let ordinal = 9; ordinal < 160; ordinal++) {
            const plan = planFruitStageV10({ version: 10, ordinal, learned }, ordinal, [], tier, 200);
            assert.ok(!plan.family.includes('ice'));
            if (learned === 0) assert.equal(plan.family, 'collect');
            if (ordinal < 46) assert.ok(plan.family.split('-').length < 3);
        }
    }
});

test('V10 pressure keeps bounded budgets, lower refill assistance and nondecreasing feeding requirements', () => {
    for (const tier of ['intro', 'advanced', 'master']) for (const family of FRUIT_FAMILIES_V10) {
        const boards = ['rest', 'normal', 'hard', 'trial'].map(difficulty => formalFruitRecipe(base(tier, 200), reference(family, difficulty, 5)).board);
        for (let index = 1; index < boards.length; index++) {
            assert.ok(boards[index].steps >= 8 && boards[index].steps <= 26);
            assert.ok(boards[index].targetAssist <= boards[index - 1].targetAssist);
            if (boards[index].mechanic) assert.ok(boards[index].mechanic.plants[0].required >= boards[index - 1].mechanic.plants[0].required);
        }
    }
});

test('the new infinite cycle changes terrain without continually increasing the budget, targets or color count', () => {
    const layouts = new Set();
    for (let stage = 61; stage <= 1141; stage += 30) {
        const level = formalFruitRecipe(base('master', stage), reference('crate-bridge-plant', 'normal', 5));
        layouts.add(JSON.stringify(level.board.inactiveCells));
        assert.equal(level.board.steps, formalFruitRecipe(base('master', stage + 1080), reference('crate-bridge-plant', 'normal', 5)).board.steps);
    }
    assert.ok(layouts.size >= 12);
    const invalid = { version: 1, learned: 127, recipes: { 'fruit.master.200': reference('crate-bridge-plant', 'normal') } };
    assert.equal(validFruitCampaign(invalid), false);
    const { initialFruitVariety } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitVariety.js');
    invalid.recipes['fruit.master.200'].variety = { state: initialFruitVariety() };
    assert.equal(validFruitCampaign(invalid), true);
    invalid.recipes['fruit.master.200'].version = 9; assert.equal(validFruitCampaign(invalid), false);
});

for (const previewVersion of [9, 10]) test(`an unpublished V${previewVersion} preview restarts on merged rules, preserves earned assets and rolls back failed saves`, () => {
    let fail = false;
    const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { if (fail) throw Error('quota'); values.set(key, value); } };
    const id = 'fruit.intro.200', ref = { ...reference('crate-bridge', 'normal', 5), calibration: 1 };
    const { initialFruitVariety } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitVariety.js');
    ref.variety = { state: initialFruitVariety() };
    const source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true, prepare(profile, level) {
        profile.fruitCampaign ||= { version: 1, learned: 127, recipes: {} }; profile.fruitCampaign.recipes[level.id] = ref;
    } };
    const previous = new LocalPlaySession(storage, source), draft = previous.snapshot();
    for (let ordinal = 1; ordinal <= 198; ordinal++) draft.levels['fruit.intro.' + String(ordinal).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 2 };
    draft.levels['fruit.intro.199'] = { clears: 1, bestScore: 3000, bestStars: 2 };
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(draft)); previous.start(id); previous.submit(previous.hint());
    const saved = previous.snapshot();
    saved.fruitCampaign.recipes[id].version = previewVersion; delete saved.fruitCampaign.recipes[id].calibration;
    saved.wallet.coins = 1234; saved.inventory = { hint: 7, hammer: 8, shuffle: 9 };
    saved.activeRun.board.steps += 2;
    const bytes = JSON.stringify(saved); storage.setItem(LOCAL_PLAY_SAVE_KEY, bytes);
    const corrupt = { ...saved, wallet: { coins: -1 } };
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(corrupt));
    assert.throws(() => new LocalPlaySession(storage, source), /档案无效/);
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), JSON.stringify(corrupt));
    storage.setItem(LOCAL_PLAY_SAVE_KEY, bytes);
    const current = new LocalPlaySession(storage, { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true });
    assert.equal(current.level(id).fruit.recipe.version, 10);
    assert.equal(current.snapshot().activeRun, null);
    assert.deepEqual(current.snapshot().inventory, saved.inventory);
    assert.deepEqual(current.snapshot().wallet, saved.wallet);
    assert.deepEqual(current.snapshot().levels, saved.levels);
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), bytes);
    fail = true; assert.throws(() => current.start(id), /quota/); fail = false;
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), bytes);
    assert.deepEqual(current.snapshot().inventory, saved.inventory);
    current.start(id); assert.equal(current.level(id).fruit.recipe.version, CURRENT_FRUIT_RECIPE);
    assert.deepEqual(current.snapshot().inventory, saved.inventory);
});

test('earlier V8 garden layouts, budgets and refill policies remain unchanged', () => {
    const outputs = [];
    for (const tier of ['intro', 'advanced', 'master']) for (const family of FRUIT_FAMILIES)
        for (const difficulty of ['rest', 'normal', 'hard', 'trial']) for (let shape = 0; shape < 18; shape++)
            outputs.push(formalFruitRecipe(base(tier, 200), reference(family, difficulty, shape, { version: 8 })));
    assert.equal(createHash('sha256').update(JSON.stringify(outputs)).digest('hex'), 'c877bb5c800e85d999766a8d84fd59540255c23ea92fe9d8ac60b6fb7fc1c203');
});
