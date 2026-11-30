const fs = require('node:fs');
const { CURRENT_FRUIT_RECIPE, formalFruitRecipe } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { FRUIT_FAMILIES, FRUIT_PRESSURE } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { localLevel } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { fruitConnection } = require('./lib/fruit-autoplay-v9.cjs');

const seedCount = Number(process.argv.find(argument => argument.startsWith('--seeds='))?.split('=')[1] || 8);
const calibrate = process.argv.includes('--calibrate');
const seedOffset = Number(process.argv.find(argument => argument.startsWith('--offset='))?.split('=')[1] || 0);
if (!Number.isInteger(seedCount) || seedCount < 1 || seedCount > 512) throw new Error('Invalid seed count.');
if (!Number.isSafeInteger(seedOffset) || seedOffset < 0) throw new Error('Invalid seed offset.');
const tiers = ['intro', 'advanced', 'master'], difficulties = ['rest', 'normal', 'hard', 'trial'];
const cases = [], comparisons = [];

function simulate(level, seed, strategy) {
    const game = new LevelSession(level.board, seed);
    let longest = 0, reshuffles = 0;
    const startingSteps = level.board.steps;
    while (game.snapshot().status === 'ready') {
        const board = game.snapshot(), path = fruitConnection(board, strategy) || game.hint();
        if (!path) throw new Error('No legal move: ' + level.id);
        longest = Math.max(longest, path.length);
        const result = game.submit(path);
        if (!result.accepted) throw new Error(result.reason);
        reshuffles += Number(result.reshuffled);
    }
    const board = game.snapshot();
    if (!validateSnapshot(board, level.board)) throw new Error('Invalid snapshot: ' + level.id);
    return { won: board.status === 'won', spare: board.steps, longest, reshuffles, moves: startingSteps - board.steps };
}

for (const tier of tiers) for (const difficulty of difficulties) {
    const group = [];
    for (const family of FRUIT_FAMILIES) for (const strategy of ['goals', 'long']) {
        let wins = 0, spare = 0, steps = 0, longest = 0, reshuffles = 0;
        const moves = [];
        for (let index = 0; index < seedCount; index++) {
            const base = { ...localLevel(`fruit.${tier}.200`), seed: 123456 };
            const level = formalFruitRecipe(base, { version: CURRENT_FRUIT_RECIPE, ordinal: 200, learned: 127,
                plan: { family, difficulty, shape: (index + seedOffset) % 18, pressure: FRUIT_PRESSURE[difficulty] } });
            if (calibrate) level.board.steps = 32;
            const result = simulate(level, (123456 ^ Math.imul(index + seedOffset + 1, 0x9E3779B1)) >>> 0, strategy);
            wins += Number(result.won); spare += result.won ? result.spare : 0; steps += level.board.steps;
            longest = Math.max(longest, result.longest); reshuffles += result.reshuffles;
            moves.push(result.won ? result.moves : null);
        }
        const row = { tier, difficulty, family, strategy, wins, runs: seedCount,
            averageSteps: +(steps / seedCount).toFixed(2), averageSpare: wins ? +(spare / wins).toFixed(2) : 0,
            longest, reshuffles, ...(calibrate ? { moves } : {}) };
        cases.push(row); group.push(row);
    }
    console.log(JSON.stringify({ tier, difficulty, strategies: ['goals', 'long'].map(strategy => ({ strategy,
        wins: group.filter(row => row.strategy === strategy).reduce((sum, row) => sum + row.wins, 0), runs: seedCount * FRUIT_FAMILIES.length })) }));
}

if (!calibrate) for (const count of [5, 6, 7]) for (const family of ['collect', 'crate-bridge', 'plant']) {
    for (const strategy of ['goals', 'long']) {
        let wins = 0;
        for (let index = 0; index < seedCount; index++) {
            const level = formalFruitRecipe({ ...localLevel('fruit.advanced.200'), seed: 123456 }, {
                version: CURRENT_FRUIT_RECIPE, ordinal: 200, learned: 127,
                plan: { family, difficulty: 'normal', shape: (index + seedOffset) % 18, pressure: FRUIT_PRESSURE.normal } });
            level.board.kinds = ['red', 'pink', 'yellow', 'green', 'purple', 'orange', 'blue'].slice(0, count);
            const used = new Set(level.board.objectives.filter(goal => level.board.kinds.includes(goal.kind)).map(goal => goal.kind));
            for (const goal of level.board.objectives) if (!level.board.kinds.includes(goal.kind)) {
                goal.kind = level.board.kinds.find(kind => !used.has(kind) && kind !== 'red' && kind !== 'pink'); used.add(goal.kind);
            }
            wins += Number(simulate(level, (123456 ^ Math.imul(index + seedOffset + 1, 0x9E3779B1)) >>> 0, strategy).won);
        }
        comparisons.push({ count, family, strategy, wins, runs: seedCount });
    }
}
const directory = 'temp/gameplay-checks/fruit-v9'; fs.mkdirSync(directory, { recursive: true });
const recommendedBudgets = calibrate ? tiers.map(tier => {
    const targets = { intro: [.8, .6, .35, .25], advanced: [.75, .5, .3, .2], master: [.7, .45, .25, .15] }[tier];
    return { tier, families: FRUIT_FAMILIES.map(family => ({ family, budgets: difficulties.map((difficulty, difficultyIndex) => {
        const rows = cases.filter(row => row.tier === tier && row.family === family && row.difficulty === difficulty);
        const rate = steps => Math.max(...rows.map(row => row.moves.filter(moves => moves !== null && moves <= steps).length / row.runs));
        let steps = 8;
        while (steps < 26 && rate(steps) < targets[difficultyIndex]) steps++;
        return { difficulty, steps, target: targets[difficultyIndex], rate: rate(steps), reached: rate(steps) >= targets[difficultyIndex] };
    }) })) };
}) : undefined;
fs.writeFileSync(directory + (calibrate ? '/calibration.json' : '/balance.json'), JSON.stringify({ version: CURRENT_FRUIT_RECIPE, humanRates: false,
    strategies: ['goals', 'long'], seedCount, seedOffset, cases, comparisons, recommendedBudgets }, null, 2) + '\n');
console.log(JSON.stringify({ comparisons }));
