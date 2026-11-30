#!/usr/bin/env node
/** Paired layouts/seeds and real campaign progression; simulated rates are not human win rates. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { CURRENT_FRUIT_RECIPE, formalFruitRecipe } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { FRUIT_FAMILIES, FRUIT_PRESSURE, planFruitStage } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { localLevel, LOCAL_CAMPAIGN } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { areAdjacent } = require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { growthConnection } = require('../tests/gameplay/helpers/fruit-growth-autoplay.cjs');
const cases = [];
for (const family of FRUIT_FAMILIES) {
    const familyCases = [];
    for (const difficulty of ['rest', 'normal', 'hard', 'trial']) {
        let wins = 0, spare = 0, steps = 0;
        for (let n = 1; n <= 36; n++) {
            const level = formalFruitRecipe(localLevel('fruit.intro.' + String(200 + n).padStart(3, '0')),
                { version: CURRENT_FRUIT_RECIPE, ordinal: 200 + n, learned: 127,
                    plan: { family, difficulty, shape: (n - 1) % 18, pressure: FRUIT_PRESSURE[difficulty] } });
            const game = new LevelSession(level.board, (level.seed ^ Math.imul(n, 0x9E3779B1)) >>> 0);
            steps += level.board.steps;
            while (game.snapshot().status === 'ready') {
                const b = game.snapshot(); game.submit(growthConnection(b, areAdjacent) || game.hint());
                assert.ok(validateSnapshot(game.snapshot(), level.board));
            }
            const b = game.snapshot(); if (b.status === 'won') { wins++; spare += b.steps; }
        }
        const result = { family, difficulty, wins, runs: 36, averageSteps: +(steps / 36).toFixed(1), averageSpareMoves: wins ? +(spare / wins).toFixed(1) : 0 };
        cases.push(result); familyCases.push(result); console.log(JSON.stringify(result));
    }
    const [rest, normal, hard, trial] = familyCases;
    assert.ok(rest.wins >= normal.wins, family + ': relaxed should be at least as accessible as normal');
    assert.ok(normal.wins >= hard.wins, family + ': normal should be at least as accessible as hard');
    assert.ok(hard.wins >= trial.wins, family + ': hard should be at least as accessible as trial');
    assert.ok(trial.wins > 0 && normal.wins < 36, family + ': include actual wins and normal failures');
}
const opening = [];
for (let ordinal = 1; ordinal <= 8; ordinal++) {
    const base = localLevel('fruit.intro.' + String(ordinal).padStart(3, '0'));
    const plan = planFruitStage({ version: CURRENT_FRUIT_RECIPE, ordinal, learned: 0 }, base.seed);
    const comparison = { ordinal };
    for (const version of [5, CURRENT_FRUIT_RECIPE]) {
        const level = formalFruitRecipe(base, { version, ordinal, learned: 0, plan });
        let wins = 0, spare = 0;
        for (let n = 1; n <= 36; n++) {
            const game = new LevelSession(level.board, (base.seed ^ Math.imul(n, 0x9E3779B1)) >>> 0);
            while (game.snapshot().status === 'ready') {
                const b = game.snapshot(); game.submit(growthConnection(b, areAdjacent) || game.hint());
                assert.ok(validateSnapshot(game.snapshot(), level.board));
            }
            const b = game.snapshot(); if (b.status === 'won') { wins++; spare += b.steps; }
        }
        comparison['v' + version] = { kinds: level.board.kinds.length, steps: level.board.steps, wins, runs: 36,
            averageSpareMoves: wins ? +(spare / wins).toFixed(1) : 0 };
    }
    opening.push(comparison); console.log(JSON.stringify(comparison));
}
assert.ok(opening.every(row => row['v' + CURRENT_FRUIT_RECIPE].wins > 0), 'Opening lessons must remain completable');
let campaignNow = Date.parse('2026-11-13T04:00:00Z'), naturalRecoveryWaits = 0;
const data = new Map(), app = new LocalPlaySession({ getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }, LOCAL_CAMPAIGN, () => campaignNow);
const walkthrough = [];
for (let n = 1; n <= 60; n++) {
    const id = 'fruit.intro.' + String(n).padStart(3, '0'); let attempts = 0;
    while (!app.snapshot().levels[id]?.clears && attempts < 12) {
        app.finalizeLoss();
        if (!app.staminaStatus().lives) { campaignNow += 30 * 60 * 1000; naturalRecoveryWaits++; }
        app.start(id); attempts++;
        while (app.snapshot().activeRun.board.status === 'ready') {
            const b = app.snapshot().activeRun.board; app.submit(growthConnection(b, areAdjacent) || app.hint());
        }
    }
    assert.ok(app.snapshot().levels[id]?.clears, 'No win within bounded legal attempts: ' + id);
    const l = app.level(id);
    walkthrough.push({ id, attempts, difficulty: l.fruit.difficulty, family: l.fruit.family,
        lesson: l.fruit.recipe.lesson, steps: l.board.steps, score: app.settlement().score, fruitDew: app.settlement().fruitDew || 0 });
}
assert.equal(app.snapshot().fruitCampaign.learned, 7);
assert.ok(app.snapshot().materials.fruitDew >= 12);
assert.ok(Object.values(app.snapshot().inventory).every(n => n === 3));
assert.ok(data.get(LOCAL_PLAY_SAVE_KEY));
const result = { version: CURRENT_FRUIT_RECIPE, strategy: 'bounded legal goal-aware, no boosters', humanRates: false, cases, opening, walkthrough,
    naturalRecoveryWaits, totalAttempts: walkthrough.reduce((n, l) => n + l.attempts, 0), fruitDew: app.snapshot().materials.fruitDew };
fs.mkdirSync('temp/gameplay-checks/fruit-planner', { recursive: true });
fs.writeFileSync('temp/gameplay-checks/fruit-planner/balance.json', JSON.stringify(result, null, 2) + '\n');
console.log(`Paired 1296 pressure simulations and 576 opening comparisons passed; first 60 stages cleared in ${result.totalAttempts} attempts, ${result.fruitDew} fruit dew, no boosters`);
