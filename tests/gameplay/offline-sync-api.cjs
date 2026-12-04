const assert = require('node:assert/strict');
const { DevelopmentAccount, BrowserTransport } = require('../../temp/gameplay-tests/gameplay/platform/gameapi/browser-preview.js');
const { AccountError } = require('../../temp/gameplay-tests/gameplay/platform/gameapi/types.js');
const { CloudPlayTransactions } = require('../../temp/gameplay-tests/gameplay/application/CloudPlayTransactions.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { quoteShopItem, purchaseShopItem } = require('../../temp/gameplay-tests/gameplay/application/ShopPurchase.js');
const { SHOP_OFFERS } = require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { planFruitConnection } = require('../../tools/lib/fruit-planning-player.cjs');
const api = process.env.LOCAL_API_URL;
const disk = () => { const values = new Map(); return { values, getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) }; };
async function device(storage = disk()) {
    const control = { offline: false, drop: false }, transport = new BrowserTransport();
    const account = await DevelopmentAccount.connect({ enabled: true, environment: 'development', baseUrl: api, gameCode: 'guolianmeng', identity: 'cloudtest' }, storage, {
        async request(method, url, data, token) {
            if (control.offline) throw new AccountError('network_unavailable');
            const result = await transport.request(method, url, data, token);
            if (control.drop && url.endsWith('/state/commands')) { control.drop = false; throw new AccountError('network_unavailable'); }
            return result;
        },
    });
    const scope = ['development', api, account.client.config.gameId].join(':');
    const cloud = new CloudPlayTransactions(null, storage, undefined, undefined, { scope, onQueued() {} });
    return { account, cloud, control, storage, scope };
}
const play = cloud => new LocalPlaySession(cloud.storage, LOCAL_CAMPAIGN);
async function win(app) {
    for (let i = 0; i < 100 && !app.settlement(); i++) {
        if (app.canFinishExploration()) await app.transact(() => app.finishExploration());
        else {
            const p = app.snapshot(), path = planFruitConnection(p.activeRun.board, app.level(p.activeRun.context.levelId).board)?.path || app.hint();
            assert.ok(path); await app.transact(() => app.submit(path));
        }
    }
    assert.equal(app.settlement()?.outcome, 'won');
}
(async () => {
    // This scenario spends two gloves offline and retries a third spend after losing a response.
    const initial = disk();
    const legacy = new LocalPlaySession(initial, LOCAL_CAMPAIGN).snapshot();
    legacy.inventory.hint = 3;
    initial.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(legacy));
    const a = await device(initial); a.control.offline = true; let appA = play(a.cloud);
    await appA.transact(() => appA.claimSignIn());
    await appA.transact(() => appA.start('fruit.intro.001')); await appA.transact(() => appA.useHint()); await win(appA);
    await appA.transact(() => appA.start('fruit.intro.002')); await appA.transact(() => appA.useHint());
    const offline = appA.snapshot(), board = JSON.stringify(offline.activeRun.board);
    assert.equal(offline.inventory.hint, 1); assert.ok(a.cloud.syncStatus().pending >= 6);
    a.control.offline = false; await a.account.signIn(); a.cloud.attachAccount(a.account.client); await a.cloud.connect();
    assert.equal(a.cloud.syncStatus().pending, 0); assert.equal(a.cloud.syncStatus().conflicts, 0);
    let remote = await a.account.client.request('GET', '/state');
    assert.equal(remote.profile.levels['fruit.intro.001'].clears, 1); assert.equal(remote.profile.inventory.hint, 1);
    assert.equal(remote.profile.wallet.coins, offline.wallet.coins); assert.equal(JSON.stringify(appA.snapshot().activeRun.board), board);
    assert.ok(offline.character.experience > 0);
    assert.deepEqual(remote.profile.character, offline.character);

    const beforeLost = remote.version;
    await appA.transact(() => appA.useHint()); a.control.drop = true; await assert.rejects(a.cloud.flush());
    const restarted = new CloudPlayTransactions(a.account.client, a.storage, undefined, undefined, { scope: a.scope, onQueued() {} });
    await restarted.connect(); appA = play(restarted);
    remote = await a.account.client.request('GET', '/state');
    assert.equal(remote.profile.inventory.hint, 0); assert.equal(remote.version, beforeLost + 1); assert.equal(restarted.syncStatus().pending, 0);
    const purchase = appA.snapshot();
    const quote = quoteShopItem(SHOP_OFFERS.find(offer => offer.id === 'hint.single'), 1, purchase.features.purchaseSequence);
    assert.ok(await purchaseShopItem(appA, quote));
    await restarted.flush(); assert.equal((await a.account.client.request('GET', '/state')).profile.inventory.hint, 1);

    const b = await device(); await b.account.signIn(); b.cloud.attachAccount(b.account.client); await b.cloud.connect(); const appB = play(b.cloud);
    await appA.transact(() => appA.start('fruit.intro.002')); await appA.transact(() => appA.useHint());
    await appB.transact(() => appB.start('fruit.intro.002')); await appB.transact(() => appB.useHint());
    assert.equal(appA.snapshot().activeRun.context.runId, appB.snapshot().activeRun.context.runId);
    assert.notEqual(appA.snapshot().activeRun.context.syncId, appB.snapshot().activeRun.context.syncId);
    await restarted.flush(); await b.cloud.flush();
    remote = await b.account.client.request('GET', '/state');
    assert.equal(remote.profile.inventory.hint, 0); assert.equal(b.cloud.syncStatus().pending, 0);
    assert.equal(b.cloud.syncStatus().conflicts, 1); assert.ok([...b.storage.values.keys()].some(key => key.includes(':rejected:')));
    assert.equal(appB.snapshot().activeRun, null, 'a genuinely rejected tool use must not keep an unpaid board projection');
    assert.equal(remote.profile.levels['fruit.intro.001'].clears, 1);

    const c = await device(); await c.account.signIn(); c.cloud.attachAccount(c.account.client); await c.cloud.connect();
    const restored = play(c.cloud).snapshot();
    assert.equal(restored.inventory.hint, 0); assert.equal(restored.wallet.coins, remote.profile.wallet.coins);
    assert.deepEqual(restored.character, offline.character);
    assert.equal(restored.levels['fruit.intro.001'].clears, 1); assert.equal(restored.activeRun, null);
    assert.ok(c.storage.getItem(LOCAL_PLAY_SAVE_KEY));
    console.log('真实 Go/SQLite 离线同步通过：登录前通关、完整队列补交、响应丢失恢复、跨设备同局号、资源不足冲突、清空本地后恢复。');
})().catch(error => { console.error(error); process.exitCode = 1; });
