const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { planForestConnection } = require('../../tools/lib/forest-planning-player.cjs');

test('independent forest planning uses legal moves, leaves inputs intact and cannot see the real refill seed', () => {
    for (const symmetry of [0, 1, 2, 3]) {
        const level = forestLevel(generateGardenLevel('chapter.pet.master', 101), { version: 9, ordinal: 101, layout: 0, bridgeReady: true, featureReady: 15,
            forestPlan: { difficulty: 'trial', route: 'long', symmetry, pressure: 5, mechanics: ['bridge', 'mushroom', 'gates', 'log'] } });
        const game = new LevelSession(level.board, 2357), before = game.snapshot(), bytes = JSON.stringify(before);
        const first = planForestConnection(before, level.board), second = planForestConnection({ ...before, randomState: 999999 }, level.board);
        assert.deepEqual(first, second); assert.equal(JSON.stringify(before), bytes);
        assert.ok(first.simulations > 0 && first.simulations <= 10); assert.equal(game.submit(first.path).accepted, true);
    }
});
