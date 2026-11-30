const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto');
const root = '../../temp/gameplay-tests/';
const { LevelSession, validateSnapshot } = require(root + 'gameplay/LevelSession.js');
const { areAdjacent, gravitySegments } = require(root + 'gameplay/systems/BoardTopology.js');
const { challengeRhythm } = require(root + 'gameplay/levels/CampaignRhythm.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require(root + 'gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require(root + 'gameplay/levels/LocalLevelCatalog.js');
const { generateGardenLevel } = require(root + 'gameplay/levels/InfiniteGardenLevels.js');
const { CHALLENGE_CANDIDATES } = require(root + 'gameplay/levels/ChallengeCandidateData.js');
const { expandChallengeCandidate, chooseChallengeCandidate, varyChallengeColors } = require(root + 'gameplay/levels/ChallengeCandidates.js');
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const disk = () => { const values = new Map(); return { fail: false, getItem: k => values.get(k) ?? null,
    setItem(k, v) { if (this.fail) throw Error('quota'); values.set(k, v); } }; };
const iceDefinition = (freeze = true) => ({ id: 'ice', rulesVersion: 'local-v7', rows: 3, cols: 5, steps: 20,
    kinds: ['red'], inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, targetAssist: 0,
    objectives: [{ kind: 'red', count: 1000 }], covers: [{ cell: 'r1c2', hp: 2 }], ...(freeze ? { freezeIce: true } : {}) });

test('new mature rhythm has 6 normal, 3 hard and 1 trial with safe block transitions; no rest slots', () => {
    let previous = 'normal';
    for (let block = 0; block < 200; block++) {
        const rhythm = challengeRhythm(block);
        for (const [d, count] of Object.entries({ normal: 6, hard: 3, trial: 1 })) assert.equal(rhythm.filter(x => x === d).length, count);
        for (const d of rhythm) { assert.ok(d === 'normal' || previous === 'normal'); previous = d; }
    }
});
test('frozen occupants block input, gravity, shuffle and hints; thawing never harvests the fruit', () => {
    const def = iceDefinition(), game = new LevelSession(def, 31), before = game.snapshot();
    const frozen = before.cells.find(c => c.id === 'r1c2').piece.id;
    assert.equal(areAdjacent(before, 'r1c1', 'r1c2'), false);
    assert.ok(gravitySegments(before).every(s => !s.some(c => c.id === 'r1c2')));
    assert.equal(game.submit(['r1c1', 'r1c2', 'r1c3']).accepted, false);
    const hit = game.submit(['r0c1', 'r0c2', 'r0c3']); assert.equal(hit.accepted, true);
    assert.deepEqual(hit.damagedCovers, [{ cell: 'r1c2', before: 2, remaining: 1 }]);
    assert.equal(game.snapshot().cells.find(c => c.id === 'r1c2').piece.id, frozen);
    game.shuffle(); assert.equal(game.snapshot().cells.find(c => c.id === 'r1c2').piece.id, frozen);
    assert.ok(!game.hint().includes('r1c2'));
    const goal = game.snapshot().objectives[0].remaining, steps = game.snapshot().steps;
    const thaw = game.hammer('r1c2'); assert.equal(thaw.accepted, true); assert.deepEqual(thaw.cleared, []);
    assert.equal(game.snapshot().objectives[0].remaining, goal); assert.equal(game.snapshot().steps, steps);
    assert.equal(game.snapshot().cells.find(c => c.id === 'r1c2').cover, undefined);
    assert.ok(validateSnapshot(game.snapshot(), def));
});
test('effects and adjacent clears hit frozen ice at most once and never trigger the enclosed special', () => {
    const def = iceDefinition(), saved = new LevelSession(def, 19).snapshot();
    saved.cells.find(c => c.id === 'r1c0').piece.effect = 'horizontal';
    saved.cells.find(c => c.id === 'r1c2').piece.effect = 'burst';
    const game = new LevelSession(def, 0, saved), hit = game.submit(['r1c0', 'r0c0', 'r0c1']);
    assert.deepEqual(hit.damagedCovers, [{ cell: 'r1c2', before: 2, remaining: 1 }]);
    assert.ok(!hit.cleared.includes('r1c2')); assert.ok(!hit.triggered.some(t => t.cell === 'r1c2'));
    assert.ok(validateSnapshot(game.snapshot(), def));
});
test('historical ice, forest brambles and ocean shells retain their original semantics', () => {
    for (const cover of ['ice', 'bramble', 'shell']) {
        const def = iceDefinition(false); def.covers[0].kind = cover;
        const game = new LevelSession(def, 31); assert.equal(areAdjacent(game.snapshot(), 'r1c1', 'r1c2'), true);
        assert.ok(game.submit(['r1c1', 'r1c2', 'r1c3']).cleared.includes('r1c2'));
    }
});
test('victory conversion leaves frozen occupants stationary and reserves bonuses for playable pieces', () => {
    const def = iceDefinition(); def.objectives[0].count = 3;
    const game = new LevelSession(def, 31); game.submit(['r0c1', 'r0c2', 'r0c3']);
    const before = game.snapshot(), frozen = before.cells.find(c => c.id === 'r1c2');
    assert.equal(before.status, 'won'); const bonus = game.finishVictory();
    assert.ok(bonus.conversions.every(c => c.target !== frozen.id));
    assert.deepEqual(game.snapshot().cells.find(c => c.id === frozen.id), frozen);
    assert.ok(validateSnapshot(game.snapshot(), def));
});
test('failure retries restore one full opening and RNG, reload restores progress, settlement releases the opening', () => {
    const store = disk(), id = 'fruit.intro.001';
    const level = { id, worldId: 'world.fruit', chapterId: 'chapter.fruit.intro', defaultThemeId: 'fruit', seed: 24,
        board: { id, rows: 2, cols: 3, steps: 2, kinds: ['red'], inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 9 }] },
        rewards: { firstClearCoins: 100, replayCoins: 20, firstClearExperience: 30 }, starScores: [150, 300] };
    let app = new LocalPlaySession(store, [level]); app.start(id); const first = app.snapshot(), path = ['r0c0', 'r0c1', 'r0c2'];
    app.submit(path); const progress = app.snapshot(); app = new LocalPlaySession(store, [level]); assert.deepEqual(app.snapshot(), progress);
    app.submit(path); assert.equal(app.snapshot().activeRun.board.status, 'lost'); app.start(id);
    assert.deepEqual(app.snapshot().activeRun.board, first.activeRun.board);
    assert.notEqual(app.snapshot().activeRun.context.runId, first.activeRun.context.runId);
    assert.equal(app.snapshot().activeRun.context.seed, first.activeRun.context.seed);
    assert.deepEqual(app.snapshot().initialBoard, first.initialBoard);
    app.submit(['r0c0', 'r0c1', 'r0c2', 'r1c2', 'r1c1', 'r1c0']); app.submit(path);
    assert.equal(app.snapshot().activeRun.board.status, 'won'); assert.equal(app.snapshot().initialBoard, undefined);
});
test('qualified candidates respect learned mechanics and avoid recent candidates when alternatives exist', () => {
    for (const difficulty of ['normal', 'hard', 'trial']) {
        const c = chooseChallengeCandidate('fruit', difficulty, 'collect', 0, 100, []);
        assert.ok(c); assert.equal(c.learned, 0); assert.equal(c.family, 'collect');
        const other = chooseChallengeCandidate('fruit', difficulty, 'collect', 0, 100, [c.id]);
        assert.ok(other && other.id !== c.id);
    }
});
test('every shipped candidate reconstructs the qualified board independently of real garden and million-level IDs', () => {
    const report = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json'));
    assert.equal(report.candidates.length, CHALLENGE_CANDIDATES.length);
    const ids = new Set();
    for (const row of report.candidates) {
        const c = CHALLENGE_CANDIDATES.find(c => c.id === row.candidate.id); assert.ok(c); assert.ok(!ids.has(c.id)); ids.add(c.id);
        for (const tier of ['intro', 'advanced', 'master']) {
            const level = expandChallengeCandidate(generateGardenLevel(`chapter.${c.world}.${tier}`, 1000001), c);
            assert.equal(hash({ ...level.board, id: 'canonical' }), row.definitionSha256);
            const game = new LevelSession(level.board, c.seed);
            for (const action of row.reference.actions) {
                const result = action ? game.submit(action) : game.finishExploration(); assert.equal(result.accepted, true, c.id);
                assert.ok(validateSnapshot(game.snapshot(), level.board), c.id);
            }
            assert.equal(game.snapshot().status, 'won', c.id);
            assert.ok(game.snapshot().steps <= ({ normal: 3, hard: 2, trial: 1 })[c.difficulty]);
        }
        const canonical = expandChallengeCandidate(generateGardenLevel(`chapter.${c.world}.intro`, 200), c);
        let randomState;
        for (const colorSeed of [0, 271828]) {
            const board = varyChallengeColors(canonical.board, colorSeed, canonical.board.objectives.slice(0, 1).map(o => o.kind));
            const game = new LevelSession(board, c.seed);
            for (const action of row.reference.actions) assert.equal((action ? game.submit(action) : game.finishExploration()).accepted, true, c.id);
            assert.equal(game.snapshot().status, 'won', c.id); assert.ok(validateSnapshot(game.snapshot(), board));
            if (randomState !== undefined) assert.equal(game.snapshot().randomState, randomState, 'Color renaming must preserve RNG consumption');
            randomState = game.snapshot().randomState;
        }
    }
});
test('real campaign pins all three world recipes, palettes and boards through retries, garden switching and failed saves', () => {
    const store = disk(); let app = new LocalPlaySession(store, { ...LOCAL_CAMPAIGN, playtest: true });
    const p = app.snapshot();
    for (const world of ['fruit', 'pet', 'ocean']) for (let n = 1; n <= 200; n++) p.levels[`${world}.intro.${String(n).padStart(3, '0')}`] = { clears: 1, bestStars: 2, bestScore: 3000 };
    p.fruitCampaign = { version: 1, learned: 255, recipes: {} };
    p.otherGardens = { version: 1, recipes: {}, forestBridgeLearned: true, forestBridgePracticed: true, forestDevicesLearned: 15 };
    store.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); app = new LocalPlaySession(store, { ...LOCAL_CAMPAIGN, playtest: true });
    for (const world of ['fruit', 'pet', 'ocean']) {
        const id = `${world}.intro.201`; app.start(id); const first = app.snapshot().activeRun;
        const recipe=(world === 'fruit' ? app.snapshot().fruitCampaign : app.snapshot().otherGardens).recipes[id];
        assert.ok(recipe.candidate || recipe.irrigation || recipe.companion);
        app.submit(app.hint()); const progress = app.snapshot();
        assert.deepEqual(new LocalPlaySession(store, { ...LOCAL_CAMPAIGN, playtest: true }).snapshot(), progress);
        store.fail = true; assert.throws(() => app.start(id), /quota/); assert.deepEqual(app.snapshot(), progress); store.fail = false;
        app.start(id); assert.deepEqual(app.snapshot().activeRun.board, first.board);
        app.start(`${world}.intro.200`); app.start(id); assert.deepEqual(app.snapshot().activeRun.board, first.board);
        assert.equal(app.snapshot().initialBoard.levelId, id);
    }
});
test('challenge preview entries expose all three difficulties without modifying the production archive', () => {
    const { PLAYTEST_CAMPAIGN } = require(root + 'gameplay/levels/LocalLevelCatalog.js');
    const { openOrchardPlaytest } = require(root + 'gameplay/application/OrchardPlaytest.js');
    const { openOtherGardenPlaytest } = require(root + 'gameplay/application/OtherGardenPlaytest.js');
    const store = disk(), production = new LocalPlaySession(store, LOCAL_CAMPAIGN); production.start('fruit.intro.001');
    const raw = store.getItem(LOCAL_PLAY_SAVE_KEY);
    for (const name of ['frozen', 'triple-hard', 'triple-trial', 'forest-normal', 'forest-hard', 'forest-trial', 'ocean-normal', 'ocean-hard', 'ocean-trial']) {
        if (name.startsWith('forest-') || name.startsWith('ocean-')) openOtherGardenPlaytest(store, name); else openOrchardPlaytest(store, name);
        const app = new LocalPlaySession(store, PLAYTEST_CAMPAIGN), first = app.snapshot().activeRun;
        assert.equal(first.board.status, 'ready'); assert.equal(store.getItem(LOCAL_PLAY_SAVE_KEY), raw);
        app.submit(app.hint()); const progress = app.snapshot();
        if (name.startsWith('forest-') || name.startsWith('ocean-')) openOtherGardenPlaytest(store, name); else openOrchardPlaytest(store, name);
        assert.deepEqual(new LocalPlaySession(store, PLAYTEST_CAMPAIGN).snapshot(), progress, name);
    }
});
test('a full frozen campaign win atomically releases its opening, survives reload and pays a fixed replay once', () => {
    const { initialFruitVariety } = require(root + 'gameplay/levels/fruit/FruitVariety.js');
    const { FRUIT_PRESSURE } = require(root + 'gameplay/levels/fruit/FruitStagePlanner.js');
    const store = disk(), source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true };
    let app = new LocalPlaySession(store, source); const p = app.snapshot(), id = 'fruit.intro.201';
    for (let n = 1; n <= 200; n++) p.levels['fruit.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestStars: 2, bestScore: 3000 };
    const archive = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json'));
    const row = archive.candidates.find(r => r.candidate.world === 'fruit' && r.candidate.family === 'ice-crate' && r.candidate.difficulty === 'hard' && !r.candidate.colors);
    const c = row.candidate;
    p.fruitCampaign = { version: 1, learned: 127, recipes: { [id]: { version: 11, calibration: 1, ordinal: 201, learned: 127, candidate: c.id,
        variety: { state: initialFruitVariety() }, plan: { family: c.family, difficulty: c.difficulty, shape: c.shape, pressure: FRUIT_PRESSURE[c.difficulty] } } } };
    store.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p)); app = new LocalPlaySession(store, source); app.start(id);
    const opening = app.snapshot().activeRun.board, actions = row.reference.actions;
    for (const action of actions.slice(0, -1)) assert.equal(app.submit(action).accepted, true);
    const before = app.snapshot(); store.fail = true; assert.throws(() => app.submit(actions.at(-1)), /quota/); store.fail = false;
    assert.deepEqual(app.snapshot(), before); assert.ok(app.snapshot().initialBoard);
    assert.equal(app.submit(actions.at(-1)).accepted, true);
    const won = app.snapshot(); assert.equal(won.activeRun.board.status, 'won'); assert.equal(won.initialBoard, undefined);
    assert.ok(won.wallet.coins > before.wallet.coins); assert.deepEqual(new LocalPlaySession(store, source).snapshot(), won);
    app.start(id); assert.deepEqual(app.snapshot().activeRun.board, opening); assert.equal(app.snapshot().initialBoard, undefined);
    for (const action of actions) assert.equal(app.submit(action).accepted, true);
    const replay = app.snapshot(), { DAILY_QUESTS } = require(root + 'gameplay/application/FeatureEconomy.js');
    const questCoins = DAILY_QUESTS.filter(q => replay.features.daily.rewarded.includes(q.id) && !won.features.daily.rewarded.includes(q.id)).reduce((sum, q) => sum + q.coins, 0);
    assert.equal(app.settlement().coins, 0); assert.equal(replay.wallet.coins, won.wallet.coins + questCoins);
    assert.equal(replay.character.experience, won.character.experience);
});
test('isolated challenge previews advance into qualified next levels in every world', () => {
    const { CHALLENGE_PREVIEW_CAMPAIGN } = require(root + 'gameplay/levels/LocalLevelCatalog.js');
    const { openOrchardPlaytest } = require(root + 'gameplay/application/OrchardPlaytest.js');
    const { openOtherGardenPlaytest } = require(root + 'gameplay/application/OtherGardenPlaytest.js');
    const archive = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json'));
    for (const world of ['fruit', 'pet', 'ocean']) {
        const store = disk();
        if (world === 'fruit') openOrchardPlaytest(store, 'normal'); else openOtherGardenPlaytest(store, world === 'pet' ? 'forest-normal' : 'ocean-normal');
        const app = new LocalPlaySession(store, CHALLENGE_PREVIEW_CAMPAIGN), id = app.snapshot().activeRun.context.levelId;
        const ref = world === 'fruit' ? app.snapshot().fruitCampaign.recipes[id] : app.snapshot().otherGardens.recipes[id];
        const row = archive.candidates.find(r => r.candidate.id === ref.candidate);
        for (const action of row.reference.actions) assert.equal((action ? app.submit(action) : app.finishExploration()).accepted, true);
        assert.equal(app.snapshot().activeRun.board.status, 'won');
        const next = world + '.intro.' + (Number(id.split('.').pop()) + 1); app.start(next);
        const p = app.snapshot(), selected = world === 'fruit' ? p.fruitCampaign.recipes[next] : p.otherGardens.recipes[next];
        assert.ok(selected.candidate || selected.irrigation || selected.companion, world); assert.equal(p.activeRun.board.status, 'ready');
        assert.deepEqual(new LocalPlaySession(store, CHALLENGE_PREVIEW_CAMPAIGN).snapshot(), p);
    }
});
