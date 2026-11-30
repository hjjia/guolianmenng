const { SHOP_OFFERS } = require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const shopPrice = id => SHOP_OFFERS.find(o => o.id === id).coins;
const test = require('node:test');
const assert = require('node:assert/strict');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, LOCAL_LEVELS } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { PROTOTYPE_LEVEL } = require('../../temp/gameplay-tests/gameplay/levels/PrototypeLevel.js');

function memory() {
    const values = new Map();
    return { fail: false, writes: 0, getItem: key => values.get(key) ?? null,
        setItem(key, value) { if (this.fail) throw new Error('quota'); this.writes++; values.set(key, value); } };
}
function fixture(target = 99) {
    return { id: 'fruit.test.001', worldId: 'world.fruit', chapterId: 'chapter.intro', defaultThemeId: 'fruit', seed: 3,
        board: { ...PROTOTYPE_LEVEL, id: 'fruit.test.001', kinds: ['red'], objectives: [{ kind: 'red', count: target }] },
        starScores: [150, 300], rewards: { firstClearCoins: 600, replayCoins: 20, firstClearExperience: 30 } };
}

test('hammer accepts the first cell, advances its target and score, and does not spend moves or connection energy', () => {
    const definition = fixture().board;
    const session = new LevelSession(definition, 3), before = session.snapshot();
    const result = session.hammer('r0c0'), after = session.snapshot();
    assert.equal(result.accepted, true); assert.equal(result.score, 50); assert.deepEqual(result.cleared, ['r0c0']);
    assert.equal(after.steps, before.steps); assert.equal(after.turn, before.turn);
    assert.equal(after.bridge.energy, before.bridge.energy);
    assert.equal(after.objectives[0].remaining, before.objectives[0].remaining - 1);
    assert.equal(new LevelSession(definition, 99, after).snapshot().score, 50);
});

test('hammer on a hole or invalid ID leaves board, random state and inventory unchanged', () => {
    const disk = memory(), app = new LocalPlaySession(disk, [fixture()]); app.start('fruit.test.001');
    const before = app.snapshot(), writes = disk.writes;
    for (const id of ['r0c3', 'r99c99', undefined]) assert.equal(app.useBooster('hammer', id).accepted, false);
    assert.deepEqual(app.snapshot(), before); assert.equal(disk.writes, writes);
});

test('booster usage, inventory and board commit together and stop at zero stock', () => {
    const disk = memory(), definition = fixture(), app = new LocalPlaySession(disk, [definition]); app.start(definition.id);
    for (let index = 0; index < 3; index++) assert.equal(app.useBooster('hammer', 'r0c0').accepted, true);
    const after = app.snapshot(); assert.equal(after.inventory.hammer, 0); assert.equal(after.activeRun.boostersUsed.hammer, 3);
    assert.equal(app.useBooster('hammer', 'r0c0').accepted, false);
    assert.deepEqual(new LocalPlaySession(disk, [definition]).snapshot(), after);
    app.start(definition.id); assert.equal(app.snapshot().inventory.hammer, 0); assert.equal(app.snapshot().activeRun.boostersUsed.hammer, 0);
});

test('shuffle changes no goals, score, moves or device charge and records one actual inventory use', () => {
    const app = new LocalPlaySession(memory(), [LOCAL_LEVELS[0]]); app.start(LOCAL_LEVELS[0].id);
    const before = app.snapshot(); const result = app.useBooster('shuffle'), after = app.snapshot();
    assert.equal(result.accepted, true); assert.equal(result.reshuffled, true);
    for (const key of ['objectives', 'steps', 'score', 'turn', 'bridge']) assert.deepEqual(after.activeRun.board[key], before.activeRun.board[key]);
    assert.equal(after.inventory.shuffle, before.inventory.shuffle - 1);
    assert.equal(after.activeRun.boostersUsed.shuffle, 1);
});

test('a hammer can finish a level once, with inventory and victory reward in the same archive write', () => {
    const disk = memory(), app = new LocalPlaySession(disk, [fixture(1)]); app.start('fruit.test.001');
    const before = disk.writes;
    app.useBooster('hammer', 'r0c0');
    assert.equal(disk.writes, before + 1); assert.equal(app.settlement().outcome, 'won');
    assert.equal(app.snapshot().inventory.hammer, 2); assert.equal(app.snapshot().wallet.coins, 600);
    assert.equal(app.useBooster('hammer', 'r0c0').accepted, false);
    assert.equal(app.snapshot().wallet.coins, 600);
});

test('coin exchange is atomic and reloading allows balances lower than an earlier reward', () => {
    const disk = memory(), definition = fixture(1); definition.rewards.firstClearCoins = shopPrice('hammer.pack') + 100;
    const app = new LocalPlaySession(disk, [definition]); app.start(definition.id);
    app.useBooster('hammer', 'r0c0');
    assert.equal(app.purchaseBooster('hammer'), true); assert.equal(app.snapshot().wallet.coins, 100);
    assert.equal(app.snapshot().inventory.hammer, 5);
    assert.equal(app.purchaseBooster('hammer'), false);
    assert.deepEqual(new LocalPlaySession(disk, [definition]).snapshot(), app.snapshot());
});

test('write failures roll back booster use and coin exchange before the UI can animate a spend', () => {
    const definition = fixture(1); definition.rewards.firstClearCoins = shopPrice('shuffle.pack') + 100;
    const disk = memory(), app = new LocalPlaySession(disk, [definition]); app.start('fruit.test.001');
    let before = app.snapshot(); disk.fail = true;
    assert.throws(() => app.useBooster('hammer', 'r0c0'));
    assert.deepEqual(app.snapshot(), before);
    disk.fail = false; app.useBooster('hammer', 'r0c0'); before = app.snapshot(); disk.fail = true;
    assert.throws(() => app.purchaseBooster('shuffle'));
    assert.deepEqual(app.snapshot(), before);
});

test('early v1 archives receive starter inventory once and explicit corrupt inventory never resets', () => {
    const definition = fixture(), seedDisk = memory(), app = new LocalPlaySession(seedDisk, [definition]); app.start(definition.id);
    const old = app.snapshot(); delete old.inventory; delete old.features; delete old.activeRun.boostersUsed;
    const disk = memory(); disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(old));
    const migrated = new LocalPlaySession(disk, [definition]); migrated.useBooster('hammer', 'r0c0');
    assert.equal(new LocalPlaySession(disk, [definition]).snapshot().inventory.hammer, 2);
    const broken = migrated.snapshot(); broken.inventory.hammer = -1; disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(broken));
    assert.throws(() => new LocalPlaySession(disk, [definition]));
});

test('the 54 real stages cover three gardens and tiers with valid saved geometry', () => {
    assert.equal(LOCAL_LEVELS.length,54);assert.equal(new Set(LOCAL_LEVELS.map(level=>level.id)).size,54);
    const app=new LocalPlaySession(memory(), LOCAL_CAMPAIGN);assert.equal(app.canEnter(LOCAL_LEVELS[0].id),true);
    for(const level of LOCAL_LEVELS){
        const chapter=LOCAL_LEVELS.filter(item=>item.chapterId===level.chapterId);
        assert.equal(chapter.length,6);assert.equal(level.prerequisiteLevelId,chapter[level.stage-2]?.id);
        const board=new LevelSession(level.board,level.seed).snapshot();assert.ok(new LevelSession(level.board,999,board).hint());
        assert.equal(board.bridgeRequired,true);assert.ok(level.board.bridgeCells.every(id=>level.board.inactiveCells.includes(id)));
    }
});
