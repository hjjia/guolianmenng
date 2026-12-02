const test = require('node:test'), assert = require('node:assert/strict');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { validCampGarden } = require('../../temp/gameplay-tests/gameplay/application/CampGarden.js');
const { durableProfile } = require('../../temp/gameplay-tests/gameplay/application/GameTransactions.js');
const { evaluate } = require('../../temp/gameplay-tests/gameplay/application/CloudEconomyRules.js');
function fixture() {
    const values = new Map(), disk = { fail: false, writes: 0, getItem: key => values.get(key) ?? null, setItem(key, value) { if (this.fail) throw Error('quota'); values.set(key, value); this.writes++; } };
    const levels = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ id: 'fruit.intro.' + String(n).padStart(3, '0'), worldId: 'world.fruit', chapterId: 'chapter.fruit.intro', defaultThemeId: 'fruit', seed: 1, starScores: [100, 200], rewards: { firstClearCoins: 100, replayCoins: 20, firstClearExperience: 30 }, board: { id: 'fruit.intro.' + String(n).padStart(3, '0'), rulesVersion: 'local-v7', rows: 3, cols: 3, steps: 5, kinds: ['red'], inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [{ kind: 'red', count: 3 }] } }));
    let now = 1_800_000_000_000; const clock = () => now, app = new LocalPlaySession(disk, levels, clock);
    const win = n => { app.start(levels[n - 1].id); app.submit(app.hint()); assert.equal(app.settlement().outcome, 'won'); };
    win(1); app.inviteCampFox(app.campHomeStatus().revision);
    const status = () => app.campGardenStatus(), act = input => app.campGardenCommand({ revision: status().revision, ...input });
    const plant = (cropId, plot = 0) => { assert.equal(act({ type: 'plant', cropId, plot }), true); assert.equal(act({ type: 'water', plot }), true); };
    const starter = () => { assert.equal(act({ type: 'claimSeeds' }), true); };
    const welcome = () => { starter(); plant('moon'); now += 300_000; act({ type: 'harvest', plot: 0 }); assert.equal(act({ type: 'deliver', orderId: 'welcome' }), true); };
    return { app, disk, levels, clock, win, status, act, plant, starter, welcome, advance: ms => { now += ms; } };
}
test('three crop choices unlock through actual orders and retain distinct offline growth', () => {
    const f = fixture(); f.starter();
    assert.deepEqual(f.status().crops.map(c => c.unlocked), [true, false, false, false, false, false]);
    assert.equal(f.act({ type: 'plant', cropId: 'daisy', plot: 0 }), false);
    for (let i = 0; i < 3; i++) f.plant('moon', i);
    assert.equal(f.status().plots[0].remainingMs, 300_000); assert.equal(f.status().plots[1].remainingMs, 7_200_000);
    f.advance(300_000); f.act({ type: 'harvest', plot: 0 });
    const coins = f.app.snapshot().wallet.coins;
    assert.equal(f.act({ type: 'deliver', orderId: 'welcome' }), true);
    assert.equal(f.app.snapshot().wallet.coins, coins + 60);
    assert.equal(f.status().crops.find(c => c.id === 'daisy').seeds, 3);
    assert.equal(f.act({ type: 'deliver', orderId: 'welcome' }), false);
    for (let i = 0; i < 2; i++) { f.plant('daisy'); f.advance(1_800_000); f.act({ type: 'harvest', plot: 0 }); }
    f.advance(7_200_000); f.act({ type: 'harvest', plot: 1 }); f.act({ type: 'harvest', plot: 2 });
    assert.equal(f.act({ type: 'deliver', orderId: 'mixed' }), true);
    assert.equal(f.status().crops.find(c => c.id === 'bell').seeds, 2);
    assert.equal(f.act({ type: 'deliver', orderId: 'mixed' }), false);
    f.plant('bell', 0); f.plant('daisy', 1); f.plant('moon', 2);
    assert.deepEqual(f.status().plots.slice(0, 3).map(p => p.remainingMs), [21_600_000, 1_800_000, 7_200_000]);
    assert.equal(f.act({ type: 'fertilize', plot: 0 }), true);
    assert.equal(f.status().plots[0].remainingMs, 14_400_000);
    f.advance(14_400_000);
    const restored = new LocalPlaySession(f.disk, f.levels, f.clock);
    assert.deepEqual(restored.campGardenStatus().plots.slice(0, 3).map(p => p.stage), ['bloom', 'bloom', 'bloom']);
    assert.equal(validCampGarden(restored.snapshot()), true);
});
test('original camp milestones unlock real garden purchases on first clears, independently of house upgrades', () => {
    const f = fixture(); f.starter();
    const buy = (productId, coins) => f.act({ type: 'buy', productId, catalogVersion: 2, coins });
    const available = () => f.status().milestones.map(row => row.unlocked);
    assert.deepEqual(available(), [false, false, false]);
    assert.equal(buy('garden.fertilizer', 90), false);
    f.win(2); assert.deepEqual(available(), [true, false, false]);
    assert.equal(buy('garden.seed.daisy', 60), true);
    f.plant('daisy'); f.win(2); assert.deepEqual(available(), [true, false, false]);
    f.win(3); assert.equal(buy('garden.fertilizer', 90), false);
    f.win(4); assert.deepEqual(available(), [true, true, false]);
    assert.equal(buy('garden.fertilizer', 90), true); assert.equal(f.act({ type: 'fertilize', plot: 0 }), true);
    for (const n of [5, 6, 7]) f.win(n);
    assert.equal(buy('garden.seed.bell', 180), false);
    f.win(8); assert.deepEqual(available(), [true, true, true]);
    const before = f.app.snapshot(), command = { type: 'buy', productId: 'garden.seed.bell', catalogVersion: 2, coins: 180, quantity: 2, revision: f.status().revision };
    const server = evaluate({ mode: 'command', profile: durableProfile(before), command: { name: 'campGardenCommand', args: [command] }, now: f.clock(), random: .5 });
    assert.equal(server.result, true); assert.equal(f.act(command), true);
    assert.equal(server.profile.wallet.coins, before.wallet.coins - 360);
    assert.equal(server.profile.campGarden.stocks.bell.seeds, before.campGarden.stocks.bell.seeds + 6);
    assert.deepEqual(server.profile.campGarden, f.app.snapshot().campGarden);
    assert.equal(f.act(command), false); f.plant('bell', 1);
    assert.deepEqual(new LocalPlaySession(f.disk, f.levels, f.clock).campGardenStatus(), f.status());
    assert.equal(f.app.campHomeStatus().level, 0);
});
test('order unlocks and a legacy fertilizer purchase remain usable before the clear milestones', () => {
    const f = fixture(); f.welcome();
    assert.deepEqual(f.status().milestones.map(row => row.unlocked), [true, true, false]);
    f.win(2); assert.equal(f.status().milestones.some(row => row.reachedThisClear), false);
    const old = fixture(); old.starter();
    const profile = old.app.snapshot();
    profile.campGarden.purchases['garden.fertilizer'] = 1;
    profile.campGarden.fertilizer = 3; profile.wallet.coins -= 90;
    old.disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    assert.equal(validCampGarden(profile), true);
    assert.equal(old.status().products.find(row => row.id === 'garden.fertilizer').available, true);
    old.plant('moon'); assert.equal(old.act({ type: 'fertilize', plot: 0 }), true);
    assert.equal(old.status().fertilizer, 2);
});
test('garden purchases validate unlock, quote, balance and revision before atomically granting a pack', () => {
    const f = fixture(); f.starter();
    const before = f.disk.getItem(LOCAL_PLAY_SAVE_KEY), balance = f.app.snapshot().wallet.coins;
    assert.equal(f.act({ type: 'buy', productId: 'garden.seed.daisy', catalogVersion: 2, coins: 60 }), false);
    assert.equal(f.act({ type: 'buy', productId: 'garden.seed.moon', catalogVersion: 2, coins: 89 }), false);
    assert.equal(f.act({ type: 'buy', productId: 'garden.seed.moon', catalogVersion: 0, coins: 90 }), false);
    assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), before);
    const revision = f.status().revision;
    f.disk.fail = true;
    assert.throws(() => f.act({ type: 'buy', productId: 'garden.seed.moon', catalogVersion: 2, coins: 90 }), /quota/);
    assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), before); f.disk.fail = false;
    assert.equal(f.act({ type: 'buy', productId: 'garden.seed.moon', catalogVersion: 2, coins: 90 }), true);
    assert.equal(f.app.snapshot().wallet.coins, balance - 90); assert.equal(f.status().crops[0].seeds, 6);
    const paid = f.disk.getItem(LOCAL_PLAY_SAVE_KEY);
    assert.equal(f.app.campGardenCommand({ type: 'buy', productId: 'garden.seed.moon', catalogVersion: 2, coins: 90, revision }), false);
    assert.equal(f.act({ type: 'buy', productId: 'garden.fertilizer', catalogVersion: 2, coins: 90 }), false);
    assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), paid);
});
test('legacy stocks and running thirty-minute crops migrate only after a successful operation', () => {
    const f = fixture(), profile = f.app.snapshot(), now = f.clock();
    profile.campGarden = { version: 1, revision: 8, baselineClears: 1, claimedClears: 1, seeds: 2, flowers: 2, plantedCount: 3, harvestedCount: 2, ordersCompleted: 0, lastActionAt: now,
        plots: [{ sequence: 3, plantedAt: now - 900_000, wateredAt: now - 900_000, readyAt: now + 900_000 }, ...Array(17).fill(null)], opened: [0, 1, 2], fertilizer: 0, fertilizedCount: 0 };
    f.disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile)); const raw = f.disk.getItem(LOCAL_PLAY_SAVE_KEY), writes = f.disk.writes;
    for (let i = 0; i < 3; i++) assert.equal(f.status().plots[0].remainingMs, 900_000);
    assert.equal(f.disk.writes, writes); assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    f.disk.fail = true; assert.throws(() => f.act({ type: 'open', plot: 17 }), /quota/); f.disk.fail = false;
    assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    assert.equal(f.act({ type: 'open', plot: 17 }), true);
    const migrated = f.app.snapshot().campGarden;
    assert.equal(migrated.version, 3); assert.equal(migrated.plots[0].readyAt, now + 900_000); assert.equal(migrated.plots[0].growMs, 1_800_000);
    assert.equal(migrated.stocks.moon.seeds, 2); assert.equal(migrated.stocks.moon.flowers, 2);
    f.plant('moon', 1); assert.equal(f.status().plots[1].remainingMs, 7_200_000);
    assert.equal(validCampGarden(f.app.snapshot()), true);
});
test('a failed order preserves its flowers, unlock and reward together with an unfinished board', () => {
    const f = fixture(); f.starter(); f.plant('moon'); f.advance(300_000); f.act({ type: 'harvest', plot: 0 }); f.app.start(f.levels[1].id);
    const before = f.app.snapshot(), raw = f.disk.getItem(LOCAL_PLAY_SAVE_KEY), revision = f.status().revision;
    f.disk.fail = true; assert.throws(() => f.act({ type: 'deliver', orderId: 'welcome' }), /quota/);
    assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw); assert.deepEqual(f.app.snapshot(), before); f.disk.fail = false;
    assert.equal(f.act({ type: 'deliver', orderId: 'welcome' }), true);
    assert.deepEqual(f.app.snapshot().activeRun, before.activeRun);
    assert.equal(f.app.campGardenCommand({ type: 'deliver', orderId: 'welcome', revision }), false);
    assert.equal(f.status().crops[1].seeds, 3);
});
test('commands cannot provide a clock, reward, unknown crop, missing plot or inherited operation', () => {
    const f = fixture(); f.starter(); const before = f.disk.getItem(LOCAL_PLAY_SAVE_KEY);
    for (const input of [{ type: 'plant', cropId: 'moon' }, { type: 'plant', cropId: 'unknown', plot: 0 }, { type: 'water', plot: 0, now: f.clock() + 1e9 },
        { type: 'buy', productId: 'garden.seed.moon', catalogVersion: 2, coins: 90, reward: 999 }, { type: '__proto__' }, { type: 'constructor' }]) assert.equal(f.act(input), false);
    assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), before);
});
test('corrupt per-crop balances and repeated one-off order receipts reject the whole archive', () => {
    const f = fixture(); f.welcome(); const good = f.app.snapshot();
    for (const mutate of [p => p.campGarden.stocks.daisy.seeds++, p => p.campGarden.completedOrders.welcome = 2,
        p => p.campGarden.stocks.unknown = {}, p => p.campGarden.purchases['garden.seed.moon']++, p => p.campGarden.legacyOrdersCompleted++]) {
        const profile = structuredClone(good); mutate(profile); const raw = JSON.stringify(profile); f.disk.setItem(LOCAL_PLAY_SAVE_KEY, raw);
        assert.equal(validCampGarden(profile), false); assert.throws(() => new LocalPlaySession(f.disk, f.levels, f.clock), /S04/); assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    }
});
test('the shared server rules execute the same purchase and expose each crop as a distinct asset', () => {
    const f = fixture(); f.welcome(); const profile = durableProfile(f.app.snapshot());
    const result = evaluate({ mode: 'command', profile, command: { name: 'campGardenCommand', args: [{ type: 'buy', productId: 'garden.seed.daisy', catalogVersion: 2, coins: 60, revision: profile.campGarden.revision }] }, now: f.clock(), random: .4 });
    assert.equal(result.result, true); assert.equal(result.profile.wallet.coins, profile.wallet.coins - 60);
    assert.equal(result.assets['garden.seeds'], 3); assert.equal(result.assets['garden.seeds.daisy'], 6);
    assert.equal(result.entitlements['garden-order-v2:welcome'], 1);
    const rejected = evaluate({ mode: 'command', profile: result.profile, command: { name: 'campGardenCommand', args: [{ type: 'buy', productId: 'garden.seed.bell', catalogVersion: 2, coins: 180, revision: result.profile.campGarden.revision }] }, now: f.clock(), random: .4 });
    assert.equal(rejected.result, false); assert.equal(rejected.profile.wallet.coins, result.profile.wallet.coins);
});
test('the first bouquet grants one overnight seed atomically and never counts its gift as another order', () => {
    const f = fixture(); f.welcome();
    const profile = f.app.snapshot(), garden = profile.campGarden;
    assert.equal(garden.version, 3); assert.equal(garden.stocks.orchid.seeds, 1);
    assert.equal(garden.completedOrders.overnight, 1); assert.equal(garden.ordersCompleted, 1);
    assert.equal(f.act({ type: 'deliver', orderId: 'overnight' }), false);
    assert.equal(f.act({ type: 'buy', productId: 'garden.seed.orchid', catalogVersion: 1, coins: 360 }), false);
    const shared = evaluate({ mode: 'command', profile: durableProfile(profile), command: { name: 'campGardenCommand', args: [{ type: 'plant', cropId: 'orchid', plot: 0, revision: garden.revision }] }, now: f.clock(), random: .3 });
    assert.equal(shared.result, true); assert.equal(shared.assets['garden.seeds.orchid'], 0);
    assert.equal(shared.entitlements['garden-order-v2:overnight'], 1);
});
test('a three-flower v2 archive keeps stocks and timers, and can claim its missing overnight gift exactly once', () => {
    const f = fixture(); f.welcome(); f.plant('moon', 1); f.act({ type: 'fertilize', plot: 1 });
    const profile = f.app.snapshot(), garden = profile.campGarden, oldIds = ['moon','daisy','bell'];
    garden.version = 2;
    garden.stocks = Object.fromEntries(oldIds.map(id => [id, garden.stocks[id]]));
    garden.completedOrders = Object.fromEntries(['welcome','moon','daisy','mixed','bell'].map(id => [id, garden.completedOrders[id]]));
    garden.purchases = Object.fromEntries(['garden.seed.moon','garden.seed.daisy','garden.seed.bell','garden.fertilizer'].map(id => [id,garden.purchases[id]]));
    garden.seeds = Object.values(garden.stocks).reduce((n, stock) => n + stock.seeds, 0);
    assert.equal(validCampGarden(profile), true); f.disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    const before = f.disk.getItem(LOCAL_PLAY_SAVE_KEY), timer = structuredClone(garden.plots[1]), writes = f.disk.writes;
    assert.equal(f.status().orders[0].id, 'overnight'); assert.equal(f.status().crops[3].seeds, 0);
    assert.equal(f.disk.writes, writes); assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), before);
    f.disk.fail = true; assert.throws(() => f.act({ type: 'deliver', orderId: 'overnight' }), /quota/); f.disk.fail = false;
    assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY), before);
    assert.equal(f.act({ type: 'deliver', orderId: 'overnight' }), true);
    const next = f.app.snapshot(); assert.equal(next.campGarden.version, 3); assert.equal(next.campGarden.stocks.orchid.seeds, 1);
    assert.deepEqual(next.campGarden.plots[1], timer); assert.deepEqual(next.wallet, profile.wallet);
    assert.equal(next.campGarden.ordersCompleted, garden.ordersCompleted); assert.equal(next.campGarden.fertilizer, garden.fertilizer);
    assert.equal(f.act({ type: 'deliver', orderId: 'overnight' }), false);
});
test('long flower orders unlock through harvested crops and survive next-day offline growth with a two-hour fertilizer cap', () => {
    const f = fixture(); f.welcome();
    f.plant('moon', 0); f.plant('moon', 1); f.plant('daisy', 2); f.advance(7_200_000);
    for (const plot of [0,1,2]) assert.equal(f.act({type:'harvest',plot}),true);
    f.plant('daisy',2);f.advance(1_800_000);f.act({type:'harvest',plot:2});
    assert.equal(f.act({type:'deliver',orderId:'mixed'}),true);
    f.plant('bell',0);f.plant('orchid',1);f.advance(43_200_000);
    f.act({type:'harvest',plot:0});f.act({type:'harvest',plot:1});
    assert.equal(f.act({type:'deliver',orderId:'daylight'}),true);assert.equal(f.status().crops[4].seeds,2);
    f.plant('orchid',0);f.plant('peony',1);f.advance(72_000_000);
    f.act({type:'harvest',plot:0});f.act({type:'harvest',plot:1});
    assert.equal(f.act({type:'deliver',orderId:'frost'}),true);assert.equal(f.status().crops[5].seeds,1);
    f.plant('orchid',0);f.plant('peony',1);f.plant('lotus',2);
    assert.deepEqual(f.status().plots.slice(0,3).map(row=>row.remainingMs),[43_200_000,72_000_000,129_600_000]);
    for(const plot of [0,1,2]){assert.equal(f.act({type:'fertilize',plot}),true);assert.equal(f.act({type:'fertilize',plot}),false);}
    assert.deepEqual(f.status().plots.slice(0,3).map(row=>row.remainingMs),[36_000_000,64_800_000,122_400_000]);
    f.advance(64_800_000);let restored=new LocalPlaySession(f.disk,f.levels,f.clock);
    assert.deepEqual(restored.campGardenStatus().plots.slice(0,3).map(row=>row.stage),['bloom','bloom','bud']);
    f.advance(57_600_000);restored=new LocalPlaySession(f.disk,f.levels,f.clock);
    assert.equal(restored.campGardenStatus().plots[2].stage,'bloom');assert.equal(f.act({type:'harvest',plot:2}),true);
    const coins=f.app.snapshot().wallet.coins;assert.equal(f.act({type:'deliver',orderId:'lotus'}),true);
    assert.equal(f.app.snapshot().wallet.coins,coins+1200);assert.equal(validCampGarden(f.app.snapshot()),true);
    assert.equal(f.act({type:'deliver',orderId:'daylight'}),false);assert.equal(f.act({type:'deliver',orderId:'frost'}),false);
});
