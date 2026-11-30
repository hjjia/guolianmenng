const test = require('node:test'), assert = require('node:assert/strict');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { SHOP_OFFERS, FEATURE_ECONOMY_VERSION, SPIN_PRIZES, SPIN_POOL_VERSION } = require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const { LOCAL_LEVELS } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
function saved(result) {
    const data = new Map(), disk = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const app = new LocalPlaySession(disk, LOCAL_LEVELS), profile = app.snapshot();
    profile.wallet.coins = 12345; profile.inventory = { hint: 7, hammer: 8, shuffle: 9 };
    profile.features.spin.sequence = 3; profile.features.spin.result = result;
    profile.features.signIn.claimed = 5; profile.features.gifts = ['welcome', 'stars.12'];
    disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    return { disk, profile, raw: disk.getItem(LOCAL_PLAY_SAVE_KEY) };
}
test('legacy spin receipts at every sector preserve historical rewards, assets and eligibility', () => {
    const rewards = [{ coins: 30 }, { coins: 60 }, { coins: 100 }, { coins: 200 }, { shuffle: 1 }, { hammer: 1 }, { shuffle: 2 }, { hammer: 2 }];
    for (const [index, reward] of rewards.entries()) for (const explicit of [false, true]) {
        const { disk, profile, raw } = saved({ sequence: 3, index, day: '2026-11-15', reward, ...(explicit ? { poolVersion: 1 } : {}) });
        const loaded = new LocalPlaySession(disk, LOCAL_LEVELS);
        assert.deepEqual(loaded.snapshot(), profile); assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
        assert.equal(loaded.featureStatus().spin.result.reward.coins, reward.coins);
    }
});
test('versioned spin receipts reject unknown pools and mismatched payouts without replacing bytes', () => {
    for (const result of [
        { poolVersion: 999, reward: { coins: 20 } }, { poolVersion: SPIN_POOL_VERSION, reward: { coins: 30 } },
        { reward: { coins: 20 } },
    ]) {
        const { disk, raw } = saved({ sequence: 3, index: 0, day: '2026-11-15', ...result });
        assert.throws(() => new LocalPlaySession(disk, LOCAL_LEVELS)); assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    }
});
test('new pool receipts reload and stale purchase quotes cannot spend currency or advance sequence', () => {
    assert.equal(SPIN_PRIZES.reduce((total, prize) => total + prize.weight, 0), 10000);
    const { disk } = saved({ sequence: 3, index: 0, day: '2026-11-15', poolVersion: SPIN_POOL_VERSION, reward: { coins: 20 } });
    const app = new LocalPlaySession(disk, LOCAL_LEVELS), before = app.snapshot(), raw = disk.getItem(LOCAL_PLAY_SAVE_KEY);
    const offer = SHOP_OFFERS.find(offer => offer.id === 'hammer.single'), sequence = before.features.purchaseSequence;
    for (const quote of [{ version: 1, coins: offer.coins }, { version: FEATURE_ECONOMY_VERSION, coins: offer.coins - 1 }]) {
        assert.equal(app.purchaseOffer(offer.id, sequence, quote), false);
        assert.deepEqual(app.snapshot(), before); assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    }
    assert(app.purchaseOffer(offer.id, sequence, { version: FEATURE_ECONOMY_VERSION, coins: offer.coins }));
    assert.equal(app.snapshot().wallet.coins, before.wallet.coins - offer.coins);
    assert.equal(app.snapshot().inventory.hammer, before.inventory.hammer + 1);
    assert(!app.purchaseOffer(offer.id, sequence, { version: FEATURE_ECONOMY_VERSION, coins: offer.coins }));
});
