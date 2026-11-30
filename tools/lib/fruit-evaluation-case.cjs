const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { localLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { formalFruitRecipe } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { FRUIT_PRESSURE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { fruitConnection } = require('./fruit-autoplay-v9.cjs');
const { planFruitConnection } = require('./fruit-planning-player.cjs');
const { wilson } = require('./fruit-evaluation-report.cjs');

function evaluateCase({ tier, difficulty, family, strategy, seeds, offset, calibrate = false, search }) {
    const samples = [], failed = { collect: 0, crates: 0, ice: 0, plants: 0, bridge: 0 };
    let simulations = 0;
    for (let index = 0; index < seeds; index++) {
        const sequence = offset + index, stage = 61 + sequence % 6 * 30 + sequence % 7;
        const seed = (123456 ^ Math.imul(sequence + 1, 0x9E3779B1)) >>> 0;
        const base = { ...localLevel(`fruit.${tier}.${String(stage).padStart(3, '0')}`), seed: (seed ^ 0x5A5A5A5A) >>> 0 };
        const level = formalFruitRecipe(base, { version: 10, ordinal: 200 + sequence, learned: 127,
            plan: { family, difficulty, shape: sequence % 18, pressure: FRUIT_PRESSURE[difficulty] } });
        const budget = level.board.steps;
        if (calibrate) level.board.steps = 36;
        const game = new LevelSession(level.board, seed); let used = 0, firstPath = null;
        while (game.snapshot().status === 'ready') {
            const board = game.snapshot();
            const planned = strategy === 'planning' ? planFruitConnection(board, level.board, search)
                : strategy === 'mcts' ? require('./fruit-mcts-player.cjs').mctsFruitConnection(board, level.board, search) : null;
            simulations += planned?.simulations || 0;
            const connection = planned?.path || fruitConnection(board, strategy === 'long' ? 'long' : 'goals') || game.hint();
            if (!used) firstPath = connection;
            if (!connection || !game.submit(connection).accepted) throw Error(`Invalid evaluation move: ${tier}/${family}/${sequence}`);
            used++;
        }
        const end = game.snapshot(), won = end.status === 'won';
        if (!won) {
            failed.collect += Number(end.objectives.some(goal => goal.remaining));
            failed.crates += Number(!!end.crateObjective?.remaining); failed.ice += Number(!!end.iceObjective?.remaining);
            failed.plants += Number(end.mechanic?.plants?.some(plant => !plant.mature));
            failed.bridge += Number(!!end.bridgeRequired && !end.bridge.activated);
        }
        if (won) game.finishVictory();
        const score = game.snapshot().score;
        samples.push({ sequence, seed, stage, won, moves: won ? used : null, turns: used, firstPath, budget,
            spare: won ? level.board.steps - used : null, finalScore: score });
    }
    const wins = samples.filter(sample => sample.won).length, spare = samples.filter(sample => sample.won).map(sample => sample.spare);
    return { tier, difficulty, family, strategy, runs: seeds, wins, winInterval95: wilson(wins, seeds), simulations,
        averageBudget: samples.reduce((sum, sample) => sum + sample.budget, 0) / seeds,
        averageSpare: spare.length ? spare.reduce((sum, amount) => sum + amount, 0) / spare.length : null,
        moves: samples.map(sample => sample.moves), failed, samples };
}
module.exports = { evaluateCase };
