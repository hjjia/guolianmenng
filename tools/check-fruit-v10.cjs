const fs = require('node:fs');
const { LevelSession } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { localLevel } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { formalFruitRecipe } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { FRUIT_FAMILIES_V10, FRUIT_PRESSURE } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { FRUIT_V10_NORMAL_MOVES, FRUIT_V10_ASSIST } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaignV10.js');
const { fruitConnection } = require('./lib/fruit-autoplay-v9.cjs');
const { planFruitConnection } = require('./lib/fruit-planning-player.cjs');
const { evaluationIdentity, wilson } = require('./lib/fruit-evaluation-report.cjs');
const identity = evaluationIdentity();
const argument = (name, fallback) => process.argv.find(value => value.startsWith('--' + name + '='))?.split('=')[1] || fallback;
const seedCount = Number(argument('seeds', '32')), offset = Number(argument('offset', '0'));
const tierOption = argument('tier', 'all'), strategy = argument('strategy', 'goals'), calibrate = process.argv.includes('--calibrate');
const difficultyOption = argument('difficulty', 'all');
const familyOption = argument('families', 'all');
const families = familyOption === 'all' ? FRUIT_FAMILIES_V10 : familyOption.split(',');
if (families.some(family => !FRUIT_FAMILIES_V10.includes(family))) throw Error('Invalid family');
if (!Number.isInteger(seedCount) || seedCount < 1 || seedCount > 512 || !Number.isSafeInteger(offset) || offset < 0) throw Error('Invalid seed options');
if (!['goals', 'long', 'planning'].includes(strategy)) throw Error('Invalid strategy');
const tiers = tierOption === 'all' ? ['intro', 'advanced', 'master'] : [tierOption];
if (tiers.some(tier => !['intro', 'advanced', 'master'].includes(tier))) throw Error('Invalid tier');
const difficulties = ['rest', 'normal', 'hard', 'trial'], cases = [], started = Date.now();
if (difficultyOption !== 'all' && !difficulties.includes(difficultyOption)) throw Error('Invalid difficulty');
for (const tier of tiers) for (const difficulty of difficulties.filter(item => difficultyOption === 'all' || item === difficultyOption)) {
    for (const family of families) {
        if (difficulty === 'rest' && family.split('-').length === 3) continue;
        const moves = [], failures = [], budgets = [], remaining = [], candidates = [];
        for (let index = 0; index < seedCount; index++) {
            const sequence = index + offset, stage = 61 + sequence % 6 * 30 + sequence % 7;
            const seed = (123456 ^ Math.imul(sequence + 1, 0x9E3779B1)) >>> 0;
            const base = { ...localLevel(`fruit.${tier}.${String(stage).padStart(3, '0')}`), seed: (seed ^ 0x5A5A5A5A) >>> 0 };
            const level = formalFruitRecipe(base, { version: 10, ordinal: 200 + sequence, learned: 127,
                plan: { family, difficulty, shape: sequence % 18, pressure: FRUIT_PRESSURE[difficulty] } });
            const budget = level.board.steps; budgets.push(budget);
            if (calibrate) level.board.steps = 36;
            const game = new LevelSession(level.board, seed);
            let used = 0;
            while (game.snapshot().status === 'ready') {
                const board = game.snapshot();
                const planned = strategy === 'planning' ? planFruitConnection(board, level.board) : null;
                if (planned) candidates.push(planned.simulations);
                const connection = planned?.path || fruitConnection(board, strategy === 'long' ? 'long' : 'goals') || game.hint();
                if (!connection || !game.submit(connection).accepted) throw Error('Invalid evaluation move');
                used++;
            }
            const final = game.snapshot(); moves.push(final.status === 'won' ? used : null);
            if (final.status === 'won') remaining.push(final.steps);
            else failures.push({ sequence, goals: final.objectives.reduce((sum, goal) => sum + goal.remaining, 0),
                crates: final.crateObjective?.remaining || 0, ice: final.iceObjective?.remaining || 0,
                plants: final.mechanic?.plants?.filter(plant => !plant.mature).length || 0,
                bridge: !!final.bridgeRequired && !final.bridge.activated });
        }
        cases.push({ tier, difficulty, family, strategy, runs: seedCount, wins: moves.filter(value => value !== null).length,
            winInterval95: wilson(moves.filter(value => value !== null).length, seedCount),
            averageBudget: budgets.reduce((sum, value) => sum + value, 0) / seedCount,
            averageSpare: remaining.length ? remaining.reduce((sum, value) => sum + value, 0) / remaining.length : null,
            moves, failures, simulations: candidates.reduce((sum, count) => sum + count, 0) });
    }
    const rows = cases.filter(row => row.tier === tier && row.difficulty === difficulty);
    console.log(JSON.stringify({ tier, difficulty, wins: rows.reduce((sum, row) => sum + row.wins, 0),
        runs: rows.reduce((sum, row) => sum + row.runs, 0), seconds: +((Date.now() - started) / 1000).toFixed(1) }));
}
const recommendations = [];
if (calibrate) {
    const targets = { intro: [.8, .6, .4, .25], advanced: [.75, .5, .3, .18], master: [.7, .45, .25, .15] };
    const adjustments = { rest: 2, normal: 0, hard: 0, trial: 0 };
    for (const tier of tiers) for (const family of FRUIT_FAMILIES_V10) {
        const rows = cases.filter(row => row.tier === tier && row.family === family);
        let chosen = null;
        for (let base = 9; base <= 24; base++) {
            const rates = rows.map(row => row.moves.filter(moves => moves !== null && moves <= base + adjustments[row.difficulty]).length / row.runs);
            const error = rows.reduce((sum, row, index) => sum + (rates[index] - targets[tier][difficulties.indexOf(row.difficulty)]) ** 2, 0);
            if (!chosen || error < chosen.error) chosen = { base, error, rates };
        }
        recommendations.push({ tier, family, ...chosen });
    }
}
const directory = 'temp/gameplay-checks/fruit-v10'; fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(`${directory}/${calibrate ? 'calibration' : 'balance'}-${tierOption}-${strategy}-${offset}${difficultyOption === 'all' ? '' : '-' + difficultyOption}${familyOption === 'all' ? '' : '-selected'}.json`, JSON.stringify({
    version: 10, humanRates: false, identity, seedCount, offset, strategy, cases, recommendations,
    parameters: { normalMoves: FRUIT_V10_NORMAL_MOVES, assist: FRUIT_V10_ASSIST },
    seconds: +((Date.now() - started) / 1000).toFixed(1) }, null, 2) + '\n');
