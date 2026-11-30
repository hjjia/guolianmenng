#!/usr/bin/env node
/** Identical layouts, board seeds and legal goal-aware actions isolate garden pressure. These are not human win rates. */
const fs = require('node:fs'), assert = require('node:assert/strict');
const { CURRENT_FRUIT_RECIPE, formalFruitRecipe } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { FRUIT_FAMILIES, FRUIT_PRESSURE } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { localLevel } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { areAdjacent } = require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { growthConnection } = require('../tests/gameplay/helpers/fruit-growth-autoplay.cjs');
const cases = [], tiers = ['intro', 'advanced', 'master'], difficulties = ['rest', 'normal', 'hard', 'trial'];
for (const family of FRUIT_FAMILIES) for (const difficulty of difficulties) {
    const gardens = [];
    for (const tier of tiers) {
        let wins = 0, steps = 0, targets = 0, spare = 0;
        for (let n = 1; n <= 36; n++) {
            const base = { ...localLevel(`fruit.${tier}.${200 + n}`), seed: 123456 };
            const level = formalFruitRecipe(base, { version: CURRENT_FRUIT_RECIPE, ordinal: 200 + n, learned: 127,
                plan: { family, difficulty, shape: (n - 1) % 18, pressure: FRUIT_PRESSURE[difficulty] } });
            steps += level.board.steps; targets += level.board.objectives.reduce((s, g) => s + g.count, 0);
            const game = new LevelSession(level.board, (123456 ^ Math.imul(n, 0x9E3779B1)) >>> 0);
            while (game.snapshot().status === 'ready') {
                const board = game.snapshot(); game.submit(growthConnection(board, areAdjacent) || game.hint());
                assert.ok(validateSnapshot(game.snapshot(), level.board));
            }
            const board = game.snapshot(); if (board.status === 'won') { wins++; spare += board.steps; }
        }
        gardens.push({ tier, wins, runs: 36, averageSteps: +(steps / 36).toFixed(2),
            averageTargets: +(targets / 36).toFixed(2), averageSpareMoves: wins ? +(spare / wins).toFixed(2) : 0 });
    }
    cases.push({ family, difficulty, gardens });
}
const summary = difficulties.map(difficulty => {
    const group = cases.filter(c => c.difficulty === difficulty);
    const gardens = tiers.map((tier, i) => ({ tier, wins: group.reduce((s, c) => s + c.gardens[i].wins, 0), runs: group.length * 36 }));
    assert.ok(gardens[0].wins > gardens[1].wins && gardens[1].wins > gardens[2].wins, `${difficulty}: garden gradient reversed`);
    assert.ok(gardens[2].wins > 0, `${difficulty}: master garden must remain completable`);
    console.log(JSON.stringify({ difficulty, gardens })); return { difficulty, gardens };
});
const directory = 'temp/gameplay-checks/fruit-gardens'; fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(directory + '/balance.json', JSON.stringify({ version: CURRENT_FRUIT_RECIPE,
    strategy: 'paired legal goal-aware, no boosters', humanRates: false, cases, summary }, null, 2) + '\n');
console.log('Three-garden gradient passed 3,888 paired legal runs across all 18 layouts.');
