const test = require('node:test'), assert = require('node:assert/strict');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, PLAYTEST_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { openOrchardPlaytest } = require('../../temp/gameplay-tests/gameplay/application/OrchardPlaytest.js');
const { openOtherGardenPlaytest } = require('../../temp/gameplay-tests/gameplay/application/OtherGardenPlaytest.js');

function disk() {
    const data = new Map();
    return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('an existing forest or ocean playtest archive can enter seven-fruit play without resetting assets or the formal archive', () => {
    for (const garden of ['forest', 'ocean']) {
        const storage = disk(), formal = new LocalPlaySession(storage, LOCAL_CAMPAIGN);
        formal.start('fruit.intro.001'); const production = storage.getItem(LOCAL_PLAY_SAVE_KEY);
        openOtherGardenPlaytest(storage, garden);
        const previous = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).snapshot();
        assert.equal(previous.fruitCampaign, undefined);
        previous.wallet.coins = 137; previous.inventory = { hint: 1, hammer: 2, shuffle: 3 };
        storage.setItem(PLAYTEST_CAMPAIGN.saveKey, JSON.stringify(previous));
        openOrchardPlaytest(storage, 'seven');
        const app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN), current = app.snapshot();
        assert.equal(current.activeRun.board.kinds.length, 7);
        assert.deepEqual(current.wallet, previous.wallet); assert.deepEqual(current.inventory, previous.inventory);
        assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), production);
        app.submit(app.hint()); const saved = storage.getItem(PLAYTEST_CAMPAIGN.saveKey);
        openOrchardPlaytest(storage, 'seven'); assert.equal(storage.getItem(PLAYTEST_CAMPAIGN.saveKey), saved);
    }
});

test('all orchard entries initialize their own missing campaign and challenge fields in a shared playtest archive', () => {
    for (const name of ['normal', 'hard', 'trial', 'variety', 'seven', 'harvest', 'daily', 'plant', 'dual', 'ice']) {
        const storage = disk(); openOtherGardenPlaytest(storage, 'forest');
        openOrchardPlaytest(storage, name);
        const app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN), profile = app.snapshot();
        assert.equal(profile.activeRun.board.status, 'ready', name);
        assert.equal(profile.activeRun.context.themeId, 'fruit', name);
        assert.equal(profile.fruitCampaign.learned, 127, name);
        if (name === 'harvest' || name === 'daily') assert.equal(profile.activeRun.context.side.mode, name);
    }
});

test('returning to orchard playtest preserves existing recipes, rewards, materials and cleared level records', () => {
    const storage = disk(); openOrchardPlaytest(storage, 'normal');
    const previous = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).snapshot();
    previous.levels['fruit.intro.042'] = { clears: 5, bestScore: 9000, bestStars: 3 };
    previous.materials = { fruitDew: 17, forestEmblem: 9 };
    previous.orchardRewards.journalPages = 2; previous.orchardRewards.purchaseSequence = 7;
    storage.setItem(PLAYTEST_CAMPAIGN.saveKey, JSON.stringify(previous));
    openOtherGardenPlaytest(storage, 'forest'); openOrchardPlaytest(storage, 'seven');
    const current = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).snapshot();
    assert.deepEqual(current.levels['fruit.intro.042'], previous.levels['fruit.intro.042']);
    assert.deepEqual(current.fruitCampaign.recipes['fruit.intro.171'], previous.fruitCampaign.recipes['fruit.intro.171']);
    assert.deepEqual(current.materials, previous.materials);
    const { mainDew: previousDew, ...previousRewards } = previous.orchardRewards;
    const { mainDew: currentDew, ...currentRewards } = current.orchardRewards;
    assert.deepEqual(currentRewards, previousRewards);
    for (const [levelId, reward] of Object.entries(previousDew)) assert.deepEqual(currentDew[levelId], reward);
});

test('triple previews retain three mechanics across reload and cannot be mistaken for the seven-kind preview', () => {
    const storage = disk();
    for (const name of ['triple', 'triple-ice', 'triple-growth', 'triple-bridge-growth']) {
        openOrchardPlaytest(storage, name);
        const app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN), board = app.snapshot().activeRun.board;
        assert.equal(board.objectives.length, 2);
        assert.equal(board.crateObjective, undefined); assert.equal(board.iceObjective, undefined);
        assert.equal(Number(board.cells.some(c=>c.obstacle)) + Number(board.cells.some(c=>c.cover)) + Number(!!board.mechanic) + Number(!!board.bridgeRequired), 3);
        app.submit(app.hint()); const bytes = storage.getItem(PLAYTEST_CAMPAIGN.saveKey);
        openOrchardPlaytest(storage, name); assert.equal(storage.getItem(PLAYTEST_CAMPAIGN.saveKey), bytes);
        openOrchardPlaytest(storage, 'seven');
        assert.equal(new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).snapshot().activeRun.board.kinds.length, 7);
    }
});
