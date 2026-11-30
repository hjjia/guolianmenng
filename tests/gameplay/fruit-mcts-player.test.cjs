const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { formalFruitRecipe } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { localLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { mctsFruitConnection } = require('../../tools/lib/fruit-mcts-player.cjs');

test('UCT samples independent hidden futures, preserves the real board, and respects a fixed search budget', () => {
    const level = formalFruitRecipe(localLevel('fruit.advanced.200'), { version: 10, ordinal: 200, learned: 127,
        plan: { family: 'crate-bridge-plant', difficulty: 'normal', shape: 5, pressure: 1 } });
    const game = new LevelSession(level.board, 23), before = game.snapshot();
    const options = { candidates: 6, branches: 2, depth: 5, iterations: 24 };
    const first = mctsFruitConnection(before, level.board, options);
    assert.deepEqual(mctsFruitConnection({ ...before, randomState: 987654321 }, level.board, options), first);
    assert.deepEqual(game.snapshot(), before);
    assert.ok(first.simulations <= first.candidates + options.iterations * options.depth);
    assert.equal(first.rootVisits.reduce((sum, action) => sum + action.visits, 0), options.iterations);
    assert.ok(first.rootVisits.every(action => action.visits));
    assert.equal(game.submit(first.path).accepted, true);
});
test('UCT selects an observable immediate win before spending rollout budget', () => {
    const definition = { id: 'mcts-win', rulesVersion: 'local-v7', rows: 3, cols: 3, steps: 1, kinds: ['red', 'pink'],
        inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 3 }] };
    const board = new LevelSession(definition, 1).snapshot();
    board.cells.forEach(cell => cell.piece.kind = cell.row === 0 ? 'red' : 'pink');
    const choice = mctsFruitConnection(board, definition, { candidates: 6, iterations: 24 });
    const game = new LevelSession(definition, 0, board); game.submit(choice.path);
    assert.equal(game.snapshot().status, 'won'); assert.equal(choice.iterations, 0);
});
