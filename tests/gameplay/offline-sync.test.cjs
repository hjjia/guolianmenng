const { test } = require('node:test'), assert = require('node:assert/strict');
const { AccountClient } = require('../../temp/gameplay-tests/gameplay/platform/gameapi/client.js');
const { AccountError } = require('../../temp/gameplay-tests/gameplay/platform/gameapi/types.js');
const { CloudPlayTransactions } = require('../../temp/gameplay-tests/gameplay/application/CloudPlayTransactions.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { evaluate } = require('../../temp/gameplay-tests/gameplay/application/CloudEconomyRules.js');
const { SHOP_OFFERS } = require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const { quoteShopItem, purchaseShopItem } = require('../../temp/gameplay-tests/gameplay/application/ShopPurchase.js');
const { CLOUD_RULES_VERSION } = require('../../temp/gameplay-tests/gameplay/application/CloudRulesVersion.js');
const { planFruitConnection } = require('../../tools/lib/fruit-planning-player.cjs');
const copy = value => JSON.parse(JSON.stringify(value));
const config = { enabled: true, baseUrl: 'https://sync.test', environment: 'test', gameId: 'game_offline', applicationId: 'app_offline' };
function disk() { const values = new Map(); return { values, getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) }; }
function noBoards(value) {
    if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) {
        assert.ok(!['board', 'cells', 'activeRun', 'initialBoard', 'suspendedRuns'].includes(key), 'board uploaded: ' + key); noBoards(child);
    }
}
function server() {
    const f = { offline: false, drop: false, now: Date.UTC(2026, 10, 30, 8), calls: [], receipts: new Map(), executions: [], writer: '',
        state: { exists: false, game_id: config.gameId, player_id: 'player_offline', profile: null, runs: {}, current_run: '', version: 0, rules_version: CLOUD_RULES_VERSION, write_generation: 0, device_id: '', updated_at: null } };
    f.transport = session => ({ async request(method, url, input) {
        f.calls.push({ method, url, input: copy(input ?? null) });
        if (f.offline) throw new AccountError('network_unavailable');
        if (url.endsWith('/auth/login') || url.endsWith('/auth/refresh')) return { access_token: 'a'.repeat(43), refresh_token: 'r'.repeat(43), expires_in: 900, player: { id: 'player_offline', game_id: config.gameId, status: 'active' } };
        if (url.endsWith('/display-profile')) return { player_id: 'player_offline', game_id: config.gameId, display_name: '旅人', avatar_url: '', source: 'default', version: 0, updated_at: null };
        if (url.endsWith('/state')) return copy(f.state);
        if (url.endsWith('/state/open')) {
            noBoards(input);
            if (!f.state.exists) {
                const initial = evaluate({ mode: 'initialize', profile: input.migration.profile, legacyRuns: input.migration.runs, legacyCurrent: input.migration.current_run, now: f.now, random: .4 });
                f.state = { ...f.state, exists: true, profile: initial.profile, runs: initial.runs, current_run: initial.currentRun, version: 1 };
            }
            if (f.writer && f.writer !== session && input.expected_generation !== f.state.write_generation) throw new AccountError('write_session_changed', 409);
            f.writer = session; f.state.write_generation++; f.state.device_id = input.device_id; return copy(f.state);
        }
        const receipt = /\/state\/operations\/([^/]+)$/.exec(url);
        if (receipt) {
            if (!f.receipts.has(receipt[1])) throw new AccountError('operation_not_found', 404);
            return { ...copy(f.state), result: copy(f.receipts.get(receipt[1]).result) };
        }
        if (url.endsWith('/state/commands')) {
            noBoards(input);
            if (f.receipts.has(input.operation_id)) {
                assert.deepEqual(input, f.receipts.get(input.operation_id).input); return { ...copy(f.state), result: copy(f.receipts.get(input.operation_id).result) };
            }
            if (f.writer !== session || input.write_generation !== f.state.write_generation) throw new AccountError('write_session_changed', 409);
            if (input.expected_version !== f.state.version) throw new AccountError('state_version_conflict', 409);
            if (input.rules_version !== f.state.rules_version) throw new AccountError('rules_version_conflict', 409);
            let result;
            try { result = evaluate({ mode: 'command', profile: f.state.profile, runs: f.state.runs, currentRun: f.state.current_run, command: input.command, now: f.now, random: .4 }); }
            catch (error) { throw new AccountError('game_rule_rejected', 422); }
            f.state = { ...f.state, profile: result.profile, runs: result.runs, current_run: result.currentRun, version: f.state.version + 1, result: result.result };
            f.receipts.set(input.operation_id, { input: copy(input), result: copy(result.result) }); f.executions.push(input.command.name);
            if (f.drop) { f.drop = false; throw new AccountError('network_unavailable'); }
            return copy(f.state);
        }
        throw Error('unexpected endpoint: ' + url);
    } });
    return f;
}
function returningToolStock() {
    const storage = disk(), profile = new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot();
    profile.inventory.hint = 3;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    return storage;
}
async function device(f, name = 'one', storage = disk(), safe = () => true) {
    const account = new AccountClient(config, storage, f.transport(name), () => f.now); await account.login('code');
    const cloud = new CloudPlayTransactions(account, storage, undefined, undefined, { clock: () => f.now, random: () => .4, onQueued() {}, canReconcile: safe });
    return { account, cloud, storage, app: () => new LocalPlaySession(cloud.storage, LOCAL_CAMPAIGN, () => f.now, () => .4) };
}
async function win(app) {
    for (let index = 0; index < 100 && !app.settlement(); index++) {
        if (app.canFinishExploration()) await app.transact(() => app.finishExploration());
        else {
            const p = app.snapshot(), path = planFruitConnection(p.activeRun.board, app.level(p.activeRun.context.levelId).board)?.path || app.hint();
            assert.ok(path); await app.transact(() => app.submit(path));
        }
    }
    assert.equal(app.settlement()?.outcome, 'won');
}
test('progress queued under mismatched server rules uploads after the update and restores on a clean device', async () => {
    const f = server(), original = await device(f);
    f.state.rules_version = '0'.repeat(64);
    await assert.rejects(original.cloud.connect(), { code: 'rules_version_conflict' });
    const app = original.app();
    await app.transact(() => app.start('fruit.intro.001'));
    await win(app);
    const earned = app.snapshot();
    assert.ok(earned.wallet.coins > 0 && earned.character.experience > 0);
    await assert.rejects(original.cloud.flush(), { code: 'rules_version_conflict' });
    assert.equal(f.state.exists, false);
    assert.deepEqual(f.executions, []);
    f.state.rules_version = CLOUD_RULES_VERSION;
    const restarted = await device(f, 'one', original.storage);
    await restarted.cloud.connect();
    assert.equal(restarted.cloud.syncStatus().pending, 0);
    const clean = await device(f, 'reinstalled');
    await clean.cloud.connect();
    const recovered = clean.app().snapshot();
    assert.deepEqual(recovered.wallet, earned.wallet);
    assert.deepEqual(recovered.character, earned.character);
    assert.deepEqual(recovered.levels, earned.levels);
});
for (const legacyVersion of [
    'd066fac898ef8d549309a78e79eae51deffe475a6cf0a65035250af7caa1da25',
    '129122c93fa81dac045116aaaa1a395468462aadb9dfbb9d6bbaf9b37866bca5',
]) test('older order-based server confirms clears before an early flower purchase: ' + legacyVersion.slice(0, 7), async () => {
    const f = server(), a = await device(f);
    f.state.rules_version = legacyVersion;
    await a.cloud.connect();
    const app = a.app();
    const act = command => app.transact(() => app.campGardenCommand({ revision: app.campGardenStatus().revision, ...command }));
    await app.transact(() => app.start('fruit.intro.001')); await win(app); await a.cloud.flush();
    await app.transact(() => app.inviteCampFox(app.campHomeStatus().revision));
    assert.equal(await act({ type: 'claimSeeds' }), true);
    await app.transact(() => app.start('fruit.intro.002')); await win(app);
    await a.cloud.flush();
    const before = app.snapshot();
    assert.deepEqual(f.state.profile.character, before.character);
    assert.ok(before.character.experience > 0);
    assert.equal(await act({ type: 'buy', productId: 'garden.seed.daisy', catalogVersion: 2, coins: 60 }), true);
    await assert.rejects(a.cloud.flush(), { code: 'rules_version_conflict' });
    assert.equal(a.cloud.syncStatus().pending, 1);
    assert.equal(f.state.profile.wallet.coins, before.wallet.coins);
    f.state.command_contract = 'guolianmeng.commands.v1'; f.state.rules_version = 'b'.repeat(64);
    const restarted = await device(f, 'one', a.storage); await restarted.cloud.connect();
    assert.equal(restarted.cloud.syncStatus().pending, 0);
    assert.equal(f.state.profile.wallet.coins, before.wallet.coins - 60);
    assert.equal(f.state.profile.campGarden.stocks.daisy.seeds, 3);
});
test('a queued bulk order stays whole on a single-purchase server and is charged once after upgrade', async () => {
    const f = server(), storage = disk();
    const baseline = new LocalPlaySession(storage, LOCAL_CAMPAIGN, () => f.now).snapshot();
    baseline.wallet.coins = 1000;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(baseline));
    f.state.rules_version = 'd066fac898ef8d549309a78e79eae51deffe475a6cf0a65035250af7caa1da25';
    const a = await device(f, 'one', storage);
    await a.cloud.connect();
    const app = a.app(), quote = { version: 2, coins: 90 };
    assert.equal(await app.transact(() => app.purchaseOffer('hint.single', app.snapshot().features.purchaseSequence, quote, 3)), true);
    await assert.rejects(a.cloud.flush(), { code: 'rules_version_conflict' });
    assert.equal(a.cloud.syncStatus().pending, 1);
    assert.equal(f.state.profile.wallet.coins, 1000);
    f.state.rules_version = '129122c93fa81dac045116aaaa1a395468462aadb9dfbb9d6bbaf9b37866bca5';
    await a.cloud.connect(); await a.cloud.flush();
    assert.equal(f.state.profile.wallet.coins, 730);
    assert.equal(f.state.profile.inventory.hint, baseline.inventory.hint + 3);
    assert.deepEqual(f.executions, ['purchaseOffer']);
});
test('compatible hot updates re-read the server fingerprint and resolve lost responses without double spending', async () => {
    const f = server(), a = await device(f); await a.cloud.connect();
    const app = a.app();
    await app.transact(() => app.claimSignIn());
    f.state.command_contract = 'guolianmeng.commands.v1'; f.state.rules_version = 'a'.repeat(64);
    f.drop = true;
    await assert.rejects(a.cloud.flush(), { code: 'network_unavailable' });
    f.state.rules_version = 'b'.repeat(64);
    await a.cloud.connect();
    assert.deepEqual(f.executions, ['claimSignIn']);
    assert.equal(app.snapshot().wallet.coins, 40);
    assert.equal(a.cloud.syncStatus().pending, 0);
    const requests = f.calls.filter(c => c.url.endsWith('/state/commands'));
    assert.equal(requests.length, 2);
    assert.equal(requests[0].input.operation_id, requests[1].input.operation_id);
    assert.equal(requests[1].input.rules_version, 'a'.repeat(64));
});
test('an expired offline discount is never charged at the regular price on reconnect', async t => {
    const f = server(), storage = disk();
    const baseline = new LocalPlaySession(storage, LOCAL_CAMPAIGN, () => f.now).snapshot();
    baseline.wallet.coins = 1000;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(baseline));
    const offer = SHOP_OFFERS.find(row => row.id === 'hint.single');
    offer.discount = { minQuantity: 3, unitCoins: 60, endsAt: f.now + 500 };
    t.after(() => { delete offer.discount; });
    const deviceA = await device(f, 'one', storage);
    await deviceA.cloud.connect();
    const app = deviceA.app();
    f.offline = true;
    const order = quoteShopItem(offer, 3, app.snapshot().features.purchaseSequence, f.now);
    assert.equal(await purchaseShopItem(app, order), true);
    assert.equal(app.snapshot().wallet.coins, 820);
    f.now += 500;
    f.offline = false;
    await deviceA.cloud.connect();
    assert.equal(deviceA.cloud.syncStatus().conflicts, 1);
    assert.equal(deviceA.cloud.syncStatus().pending, 0);
    assert.equal(f.state.profile.wallet.coins, 1000);
    assert.deepEqual(f.state.profile.inventory, baseline.inventory);
    assert.equal(app.snapshot().wallet.coins, 1000);
    assert.deepEqual(app.snapshot().inventory, baseline.inventory);
});
test('a readable save under an unknown command contract restores without opening a writer; offline work stays queued', async () => {
    const f = server(), a = await device(f); await a.cloud.connect();
    const app = a.app(); await app.transact(() => app.claimSignIn()); await a.cloud.flush();
    f.state.command_contract = 'future.commands.v2';
    const fresh = await device(f, 'fresh'), before = f.calls.length;
    await assert.rejects(fresh.cloud.connect(), { code: 'rules_version_conflict' });
    const local = fresh.app();
    assert.equal(local.snapshot().wallet.coins, 40);
    await local.transact(() => local.start('fruit.intro.001'));
    await assert.rejects(fresh.cloud.flush(), { code: 'rules_version_conflict' });
    assert.equal(fresh.cloud.syncStatus().pending, 1);
    assert.ok(local.snapshot().activeRun);
    assert.equal(f.calls.slice(before).some(c => c.method !== 'GET'), false);
});
test('playing on an empty offline device merges new commands onto the existing wallet and experience', async () => {
    const f = server(), first = await device(f);
    await first.cloud.connect();
    const original = first.app();
    await original.transact(() => original.start('fruit.intro.001')); await win(original); await first.cloud.flush();
    const earned = copy(f.state.profile);

    const storage = disk(), offline = new CloudPlayTransactions(null, storage, undefined, undefined, { onQueued() {} });
    const local = new LocalPlaySession(offline.storage, LOCAL_CAMPAIGN, () => f.now);
    assert.equal(local.snapshot().wallet.coins, 0);
    await local.transact(() => local.claimSignIn());
    const reward = local.snapshot().wallet.coins;
    assert.ok(reward > 0);
    const account = new AccountClient(config, storage, f.transport('returning'), () => f.now);
    await account.login('code'); offline.attachAccount(account); await offline.connect(); await offline.flush();
    assert.equal(local.snapshot().wallet.coins, earned.wallet.coins + reward);
    assert.deepEqual(local.snapshot().character, earned.character);
    assert.deepEqual(local.snapshot().levels, earned.levels);
    assert.equal(f.executions.filter(name => name === 'claimSignIn').length, 1);
});
test('long outboxes upload in bounded rounds and resume by receipt across restarts', async () => {
    const f=server(), storage=disk(), initial=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>f.now,()=>.4).snapshot();
    initial.wallet.coins=100000;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(initial));
    const a=await device(f,'long-queue',storage);await a.cloud.connect();const app=a.app();
    f.offline=true;
    for(let i=0;i<45;i++)assert.equal(await app.transact(()=>app.purchaseOffer('hint.single')),true);
    const projected=app.snapshot();assert.equal(a.cloud.syncStatus().pending,45);
    f.offline=false;await a.cloud.connect();
    assert.equal(f.executions.length,20);assert.equal(a.cloud.syncStatus().pending,25);assert.equal(a.cloud.syncStatus().state,'syncing');
    const resumed=new CloudPlayTransactions(a.account,storage,undefined,undefined,{clock:()=>f.now,onQueued(){}});
    await resumed.connect();assert.equal(f.executions.length,40);assert.equal(resumed.syncStatus().pending,5);
    f.drop=true;await assert.rejects(resumed.flush(),error=>error.code==='network_unavailable');
    assert.equal(f.executions.length,41);assert.equal(resumed.syncStatus().pending,5);
    const restarted=new CloudPlayTransactions(a.account,storage,undefined,undefined,{clock:()=>f.now,onQueued(){}});
    await restarted.connect();assert.equal(restarted.syncStatus().pending,0);assert.equal(f.executions.length,45);assert.equal(f.receipts.size,45);
    assert.deepEqual(f.state.profile.wallet,projected.wallet);assert.equal(f.state.profile.inventory.hint,projected.inventory.hint);
});
test('a paused uploader keeps queued operations and continues after foreground resume', async () => {
    const f=server(),a=await device(f);await a.cloud.connect();let visible=false,pauseAfterFirst=true;
    const cloud=new CloudPlayTransactions(a.account,a.storage,undefined,undefined,{clock:()=>f.now,onQueued(){},canUpload:()=>visible&&(!pauseAfterFirst||f.executions.length===0)});
    const app=new LocalPlaySession(cloud.storage,LOCAL_CAMPAIGN,()=>f.now,()=>.4);
    await app.transact(()=>app.start('fruit.intro.001'));await app.transact(()=>app.useHint());const before=f.calls.length;
    await cloud.flush();assert.equal(f.calls.length,before);assert.equal(cloud.syncStatus().pending,2);
    visible=true;await cloud.flush();assert.equal(cloud.syncStatus().pending,1);assert.equal(f.executions.length,1);
    pauseAfterFirst=false;await cloud.flush();assert.equal(cloud.syncStatus().pending,0);assert.equal(f.executions.length,2);
});
test('standalone callers drain a long queue while yielding between upload rounds',async()=>{
    const f=server(),storage=disk(),initial=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>f.now).snapshot();
    initial.wallet.coins=100000;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(initial));
    const a=await device(f,'standalone',storage);await a.cloud.connect();const app=a.app();
    for(let i=0;i<25;i++)await app.transact(()=>app.purchaseOffer('hint.single'));
    let yielded=false;setTimeout(()=>{yielded=true;},0);
    const cloud=new CloudPlayTransactions(a.account,storage,undefined,undefined,{clock:()=>f.now});
    await cloud.connect();assert.equal(cloud.syncStatus().pending,0);assert.equal(f.executions.length,25);assert.equal(yielded,true);
});
test('offline play persists a multi-command queue, survives restart and converges without uploading boards', async () => {
    const f = server(), a = await device(f, 'one', returningToolStock()); await a.cloud.connect(); const app = a.app();
    f.offline = true;
    await app.transact(() => app.start('fruit.intro.001'));
    await app.transact(() => app.useHint()); await win(app);
    await app.transact(() => app.start('fruit.intro.002'));
    await app.transact(() => app.useHint());
    const local = app.snapshot(), board = copy(local.activeRun.board), before = a.cloud.syncStatus().pending;
    assert.ok(before >= 5); assert.equal(local.inventory.hint, 1); assert.equal(local.levels['fruit.intro.001'].clears, 1);
    await assert.rejects(a.cloud.flush(), error => error.code === 'network_unavailable');
    const restarted = new CloudPlayTransactions(a.account, a.storage, undefined, undefined, { clock: () => f.now, random: () => .4, onQueued() {} });
    assert.equal(restarted.syncStatus().pending, before);
    assert.deepEqual(JSON.parse(restarted.storage.getItem(LOCAL_PLAY_SAVE_KEY)).activeRun.board, board);
    f.offline = false; await restarted.connect();
    assert.equal(restarted.syncStatus().pending, 0); assert.equal(restarted.syncStatus().conflicts, 0);
    const restored = new LocalPlaySession(restarted.storage, LOCAL_CAMPAIGN, () => f.now).snapshot();
    assert.equal(f.state.profile.inventory.hint, 1); assert.equal(f.state.profile.levels['fruit.intro.001'].clears, 1);
    assert.deepEqual(restored.wallet, f.state.profile.wallet); assert.deepEqual(restored.activeRun.board, board);
});
test('lost response is recovered by receipt after restart without spending a hint twice', async () => {
    const f = server(), a = await device(f); await a.cloud.connect(); const app = a.app();
    await app.transact(() => app.start('fruit.intro.001')); await a.cloud.flush();
    await app.transact(() => app.useHint()); f.drop = true;
    await assert.rejects(a.cloud.flush());
    assert.equal(app.snapshot().inventory.hint, 0); assert.equal(f.state.profile.inventory.hint, 0);
    const restored = new CloudPlayTransactions(a.account, a.storage, undefined, undefined, { onQueued() {} }); await restored.connect();
    assert.equal(restored.syncStatus().pending, 0); assert.equal(f.executions.filter(name => name === 'useHint').length, 1);
    assert.equal(new LocalPlaySession(restored.storage, LOCAL_CAMPAIGN).snapshot().inventory.hint, 0);
});
test('two offline devices with the same local run number submit distinct attempts and both debits are retained', async () => {
    const f = server(), a = await device(f, 'A', returningToolStock()); await a.cloud.connect(); const b = await device(f, 'B'); await b.cloud.connect();
    const appA = a.app(), appB = b.app();
    await appA.transact(() => appA.start('fruit.intro.001')); await appA.transact(() => appA.useHint());
    await appB.transact(() => appB.start('fruit.intro.001')); await appB.transact(() => appB.useHint());
    assert.equal(appA.snapshot().activeRun.context.runId, appB.snapshot().activeRun.context.runId);
    assert.notEqual(appA.snapshot().activeRun.context.syncId, appB.snapshot().activeRun.context.syncId);
    await a.cloud.flush(); await b.cloud.flush(); await a.cloud.connect();
    assert.equal(f.state.profile.inventory.hint, 1); assert.equal(Object.keys(f.state.runs).length, 2);
    assert.equal(a.cloud.syncStatus().conflicts, 0); assert.equal(b.cloud.syncStatus().conflicts, 0);
    assert.equal(appA.snapshot().activeRun.hintSequence, 1); assert.equal(appB.snapshot().activeRun.hintSequence, 1);
});
test('background acknowledgement does not overwrite a live board; apply at the next safe point', async () => {
    const f = server(); let safe = true; const a = await device(f, 'A', disk(), () => safe); await a.cloud.connect();
    const app = a.app(); await app.transact(() => app.start('fruit.intro.001')); safe = false;
    await app.transact(() => app.submit(app.hint())); const before = a.cloud.storage.getItem(LOCAL_PLAY_SAVE_KEY);
    await a.cloud.flush(); assert.equal(a.cloud.storage.getItem(LOCAL_PLAY_SAVE_KEY), before);
    assert.equal(a.cloud.reconcile(), false); safe = true; assert.equal(a.cloud.reconcile(), true);
    assert.deepEqual(app.snapshot().activeRun.board, JSON.parse(before).activeRun.board);
});
test('a failed journal write does not publish a spend; a failed compatibility mirror remains recoverable', async () => {
    const f = server(), a = await device(f); await a.cloud.connect(); const app = a.app();
    await app.transact(() => app.start('fruit.intro.001')); await a.cloud.flush();
    const save = a.storage.setItem, before = app.snapshot();
    a.storage.setItem = (key, value) => { if (key.startsWith('gameapi.outbox.v2:')) throw Error('quota'); save(key, value); };
    await assert.rejects(app.transact(() => app.useHint()), /quota/); assert.equal(app.snapshot().inventory.hint, before.inventory.hint);
    a.storage.setItem = (key, value) => { if (key === LOCAL_PLAY_SAVE_KEY) throw Error('mirror quota'); save(key, value); };
    await app.transact(() => app.useHint()); assert.equal(app.snapshot().inventory.hint, before.inventory.hint - 1);
    a.storage.setItem = save;
    const restored = new CloudPlayTransactions(a.account, a.storage, undefined, undefined, { onQueued() {} });
    assert.equal(new LocalPlaySession(restored.storage, LOCAL_CAMPAIGN).snapshot().inventory.hint, before.inventory.hint - 1);
    await restored.connect(); assert.equal(f.state.profile.inventory.hint, before.inventory.hint - 1);
});
test('malformed outbox is preserved and never replaced with an empty successful archive', () => {
    const storage = disk(), key = 'gameapi.outbox.v2:' + encodeURIComponent('guest'); storage.setItem(key, '{broken');
    assert.throws(() => new CloudPlayTransactions(null, storage), error => error.code === 'state_cache_invalid');
    assert.equal(storage.getItem(key), '{broken');
});
test('switching API environments does not adopt another environment player or assets', async () => {
    const f = server(), a = await device(f); await a.cloud.connect(); const app = a.app();
    await app.transact(() => app.claimSignIn()); await a.cloud.flush();
    assert.equal(app.snapshot().wallet.coins, 40);
    const other = new CloudPlayTransactions(null, a.storage, undefined, undefined, { scope: 'production:https://different.test:game_other', onQueued() {} });
    assert.equal(other.storage.getItem(LOCAL_PLAY_SAVE_KEY), null);
    assert.ok([...a.storage.values.keys()].some(key => key.endsWith(':foreign-scope')));
    const original = new CloudPlayTransactions(a.account, a.storage, undefined, undefined, { onQueued() {} });
    assert.equal(new LocalPlaySession(original.storage, LOCAL_CAMPAIGN).snapshot().wallet.coins, 40);
});
test('an ended stable attempt cannot be reused to create another rewarded run', async () => {
    const f = server(), a = await device(f); await a.cloud.connect(); const app = a.app();
    await app.transact(() => app.start('fruit.intro.001')); await win(app); await a.cloud.flush();
    const attemptId = app.snapshot().activeRun.context.syncId;
    assert.throws(() => evaluate({ mode: 'command', profile: f.state.profile, runs: f.state.runs, currentRun: f.state.current_run,
        command: { name: 'start', args: ['fruit.intro.001'], attemptId }, now: f.now, random: .4 }), /已结束/);
});
test('first cloud migration preserves a valid legacy board and imports its assets only once', async () => {
    const f=server(), storage=disk(), legacy=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>f.now,()=>.4);
    legacy.claimSignIn(); legacy.start('fruit.intro.001'); legacy.submit(legacy.hint());
    const board=copy(legacy.snapshot().activeRun.board), a=await device(f,'legacy',storage);
    await a.cloud.connect();
    assert.equal(a.app().snapshot().wallet.coins,40); assert.deepEqual(a.app().snapshot().activeRun.board,board);
    await a.cloud.connect();assert.equal(f.state.profile.wallet.coins,40);assert.equal(a.cloud.syncStatus().pending,0);
});
test('a failing status observer cannot make an already persisted local spend fail or repeat', async t => {
    const f=server(), a=await device(f);await a.cloud.connect();
    const original=console.warn;t.after(()=>{console.warn=original;});console.warn=()=>{};
    const cloud=new CloudPlayTransactions(a.account,a.storage,undefined,undefined,{clock:()=>f.now,onQueued(){},onStatus(){throw Error('view disposed');}});
    const app=new LocalPlaySession(cloud.storage,LOCAL_CAMPAIGN,()=>f.now);
    await app.transact(()=>app.start('fruit.intro.001'));await cloud.flush();await app.transact(()=>app.useHint());
    assert.equal(app.snapshot().inventory.hint,0);assert.equal(cloud.syncStatus().pending,1);
    await cloud.flush();assert.equal(f.state.profile.inventory.hint,0);assert.equal(f.executions.filter(name=>name==='useHint').length,1);
});

test('switching gardens reuses the original synced attempt, with its board and remaining moves', async () => {
    const f = server(), client = await device(f);
    await client.cloud.connect();
    const app = client.app(), level = 'fruit.intro.001';
    await app.transact(() => app.resumeOrStart(level));
    await app.transact(() => app.submit(app.hint()));
    const original = app.snapshot().activeRun;
    await app.transact(() => app.resumeOrStart('pet.intro.001'));
    await app.transact(() => app.resumeOrStart('ocean.intro.001'));
    await app.transact(() => app.resumeOrStart(level));
    await client.cloud.flush();
    const restored = client.app().snapshot().activeRun;
    assert.deepEqual(restored.board,original.board);
    assert.equal(restored.context.syncId,original.context.syncId);
    const remote = Object.values(f.state.runs);
    assert.equal(remote.length,3);
    assert.ok(remote.every(run=>!run.settlement&&run.summary.status==='ready'));
    assert.equal(f.state.runs[f.state.current_run].context.syncId,original.context.syncId);
});

test('a glove swap uploads one debit after offline moves and a lost receipt never replays it', async () => {
    const f = server(), a = await device(f);
    await a.cloud.connect();
    const app = a.app();
    for (const id of ['fruit.intro.001', 'fruit.intro.002', 'fruit.intro.003']) {
        await app.transact(() => app.start(id)); await win(app);
    }
    await app.transact(() => app.start('fruit.intro.004')); await a.cloud.flush();
    f.state.command_contract = 'guolianmeng.commands.v1';
    f.state.rules_version = '5221a22ed6a6bb27d618ae696668028669ba838a7fd947be0da1cdc19e1737be';
    await a.cloud.connect();
    const before = app.snapshot();
    const route = app.hint();
    await app.transact(() => app.submit(route.slice(0, 3)));
    const run = app.snapshot().activeRun;
    const left = run.board.cells.find(c => c.piece && run.board.cells.some(b => b.piece && b.piece.kind !== c.piece.kind && Math.abs(c.row-b.row)+Math.abs(c.col-b.col) === 1));
    const right = run.board.cells.find(b => b.piece && b.piece.kind !== left.piece.kind && Math.abs(left.row-b.row)+Math.abs(left.col-b.col) === 1);
    const token = {runId:run.context.runId, boardRevision:run.boardRevision, sequence:run.hintSequence};
    assert.ok((await app.transact(() => app.swapPieces(left.id, right.id, token))).accepted);
    await assert.rejects(a.cloud.flush(), {code:'rules_version_conflict'});
    assert.equal(f.executions.includes('swapPieces'), false);
    f.state.rules_version = CLOUD_RULES_VERSION; f.drop = true;
    await assert.rejects(a.cloud.connect());
    await a.cloud.connect();
    assert.equal(f.state.profile.inventory.hint, before.inventory.hint - 1);
    assert.equal(f.executions.filter(name => name === 'swapPieces').length, 1);
    assert.equal(a.cloud.syncStatus().conflicts, 0);
    const intent = f.calls.find(c => c.input?.command?.name === 'swapPieces').input.command;
    assert.deepEqual(intent.args, []);
    assert.equal(intent.summary.steps, run.board.steps);
});
