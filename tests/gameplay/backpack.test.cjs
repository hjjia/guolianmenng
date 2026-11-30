const test = require('node:test'), assert = require('node:assert/strict');
const { backpackItems } = require('../../temp/gameplay-tests/gameplay/application/BackpackCatalog.js');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');

test('the backpack reads owned stock and starter avatars without changing an active run or writing storage', () => {
    const data = new Map(); let writes = 0;
    const storage = { getItem: k => data.get(k) ?? null, setItem(k, v) { writes++; data.set(k, v); } };
    const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN); app.start('fruit.intro.001');
    const profile = app.snapshot(), before = structuredClone(profile), saved = new Map(data), oldWrites = writes;
    const items = backpackItems(profile, 'girl');
    assert.deepEqual(items.filter(i => i.category === 'avatars').map(i => [i.avatar, i.equipped, i.quantity]), [['boy', false, 1], ['girl', true, 1]]);
    assert.deepEqual(Object.fromEntries(items.filter(i => i.category === 'tools').map(i => [i.tool, i.quantity])), profile.inventory);
    assert.deepEqual(profile, before); assert.deepEqual(data, saved); assert.equal(writes, oldWrites);
});

test('depleted stock leaves the owned collection and new purchases appear on the next read', () => {
    const data = new Map(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
    const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN), p = app.snapshot();
    p.inventory = { hint: 0, hammer: 0, shuffle: 0 }; p.wallet.coins = require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js').SHOP_OFFERS.find(o => o.id === 'hammer.single').coins;
    storage.setItem('guolianmeng.local.play.v1', JSON.stringify(p));
    assert.equal(backpackItems(app.snapshot(), 'boy').filter(i => i.category === 'tools').length, 0);
    assert(app.purchaseOffer('hammer.single'));
    const items = backpackItems(app.snapshot(), 'boy').filter(i => i.category === 'tools');
    assert.deepEqual(items.map(i => [i.tool, i.quantity]), [['hammer', 1]]);
    assert.equal(backpackItems(app.snapshot(), 'boy').filter(i => i.category === 'materials').length, 0);
});
