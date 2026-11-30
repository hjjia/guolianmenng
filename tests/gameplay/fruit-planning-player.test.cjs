const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { formalFruitRecipe } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { localLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { FRUIT_PRESSURE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { planFruitConnection } = require('../../tools/lib/fruit-planning-player.cjs');

test('sampled planning uses visible state, preserves the real archive and ignores the actual refill random state', () => {
    const level = formalFruitRecipe(localLevel('fruit.advanced.200'), { version: 9, ordinal: 200, learned: 127,
        plan: { family: 'crate-bridge', difficulty: 'normal', shape: 5, pressure: FRUIT_PRESSURE.normal } });
    const game = new LevelSession(level.board, 23), before = game.snapshot();
    const options = { candidates: 5, samples: 2, branches: 2, depth: 3 };
    const first = planFruitConnection(before, level.board, options);
    const changed = { ...before, randomState: (before.randomState + 1234567) >>> 0 };
    assert.deepEqual(planFruitConnection(changed, level.board, options), first);
    assert.deepEqual(game.snapshot(), before); assert.ok(first.simulations > first.candidates);
    assert.ok(game.submit(first.path).accepted);
});

test('sampled planning chooses an immediate guaranteed completion and executes the real rules', () => {
    const definition = { id: 'planning-win', rulesVersion: 'local-v7', rows: 3, cols: 3, steps: 2,
        kinds: ['red', 'pink'], inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 3 }] };
    const board = new LevelSession(definition, 1).snapshot();
    for (const cell of board.cells) cell.piece.kind = cell.row === 0 ? 'red' : 'pink';
    const planned = planFruitConnection(board, definition, { candidates: 6, samples: 2, branches: 2 });
    const game = new LevelSession(definition, 0, board); assert.ok(game.submit(planned.path).accepted);
    assert.equal(game.snapshot().status, 'won');
});
