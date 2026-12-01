const { test } = require('node:test'), assert = require('node:assert/strict');
const { AccountClient } = require('../../temp/gameplay-tests/gameplay/platform/gameapi/client.js');
const { AccountError } = require('../../temp/gameplay-tests/gameplay/platform/gameapi/types.js');
const { CloudPlayTransactions } = require('../../temp/gameplay-tests/gameplay/application/CloudPlayTransactions.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { evaluate } = require('../../temp/gameplay-tests/gameplay/application/CloudEconomyRules.js');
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
            if (input.rules_version !== CLOUD_RULES_VERSION) throw new AccountError('rules_version_conflict', 409);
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
test('a bulk purchase keeps one durable intent and a lost response recovers the same batch receipt',async()=>{
 const f=server(),storage=disk(),initial=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>f.now).snapshot();initial.wallet.coins=10000;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(initial));
 const first=await device(f,'bulk',storage);await first.cloud.connect();const app=first.app(),before=app.snapshot();f.offline=true;
 assert.equal(await app.transact(()=>app.purchaseOffer('hint.single',before.features.purchaseSequence,{version:2,coins:90},3)),true);
 assert.equal(first.cloud.syncStatus().pending,1);assert.equal(app.snapshot().wallet.coins,before.wallet.coins-270);assert.equal(app.snapshot().inventory.hint,before.inventory.hint+3);
 f.offline=false;f.drop=true;await assert.rejects(first.cloud.flush(),error=>error.code==='network_unavailable');const restored=await device(f,'bulk',storage);await restored.cloud.connect();await restored.cloud.flush();
 assert.equal(restored.cloud.syncStatus().pending,0);assert.equal(f.executions.filter(n=>n==='purchaseOffer').length,1);assert.equal(restored.app().snapshot().wallet.coins,before.wallet.coins-270);assert.equal(restored.app().snapshot().inventory.hint,before.inventory.hint+3);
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
    const f = server(), a = await device(f); await a.cloud.connect(); const app = a.app();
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
    assert.equal(app.snapshot().inventory.hint, 2); assert.equal(f.state.profile.inventory.hint, 2);
    const restored = new CloudPlayTransactions(a.account, a.storage, undefined, undefined, { onQueued() {} }); await restored.connect();
    assert.equal(restored.syncStatus().pending, 0); assert.equal(f.executions.filter(name => name === 'useHint').length, 1);
    assert.equal(new LocalPlaySession(restored.storage, LOCAL_CAMPAIGN).snapshot().inventory.hint, 2);
});
test('two offline devices with the same local run number submit distinct attempts and both debits are retained', async () => {
    const f = server(), a = await device(f, 'A'); await a.cloud.connect(); const b = await device(f, 'B'); await b.cloud.connect();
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
    assert.equal(app.snapshot().inventory.hint,2);assert.equal(cloud.syncStatus().pending,1);
    await cloud.flush();assert.equal(f.state.profile.inventory.hint,2);assert.equal(f.executions.filter(name=>name==='useHint').length,1);
});
