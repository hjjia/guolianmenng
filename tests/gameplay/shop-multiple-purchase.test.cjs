const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {SHOP_OFFERS,FEATURE_ECONOMY_VERSION,MAX_SHOP_PURCHASE_QUANTITY}=require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const {CAMP_GARDEN_CATALOG_VERSION}=require('../../temp/gameplay-tests/gameplay/application/CampGardenCatalog.js');
const {durableProfile}=require('../../temp/gameplay-tests/gameplay/application/GameTransactions.js');
const { quoteShopItem, purchaseShopItem } = require('../../temp/gameplay-tests/gameplay/application/ShopPurchase.js');
const { CAMP_GARDEN_PRODUCTS } = require('../../temp/gameplay-tests/gameplay/application/CampGardenCatalog.js');
const { evaluate } = require('../../temp/gameplay-tests/gameplay/application/CloudEconomyRules.js');
const now=Date.UTC(2026,11,1,5),quote=offer=>({version:FEATURE_ECONOMY_VERSION,coins:offer.coins});
function fixture(coins=100000){const values=new Map(),disk={fail:false,getItem:k=>values.get(k)??null,setItem(k,v){if(this.fail)throw Error('disk failed');values.set(k,v);}},seed=new LocalPlaySession(disk,LOCAL_CAMPAIGN,()=>now),p=seed.snapshot();p.wallet.coins=coins;p.levels['fruit.intro.001']={clears:1,bestScore:1000,bestStars:2};p.campHome={version:1,revision:1,baselineClears:0,invited:true,houseLevel:0};disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return{disk,app:new LocalPlaySession(disk,LOCAL_CAMPAIGN,()=>now),raw:()=>disk.getItem(LOCAL_PLAY_SAVE_KEY)};}
test('several offer packs preserve unit prices and contents in one purchase sequence',()=>{
 for(const id of ['hint.single','hammer.pack','explorer.pack']){
  const {app,disk}=fixture(),before=app.snapshot(),offer=SHOP_OFFERS.find(r=>r.id===id);
  assert.equal(app.purchaseOffer(id,before.features.purchaseSequence,quote(offer),3),true);
  const after=app.snapshot();assert.equal(after.wallet.coins,before.wallet.coins-3*offer.coins);assert.equal(after.features.purchaseSequence,before.features.purchaseSequence+1);
  for(const key of ['hint','hammer','shuffle'])assert.equal(after.inventory[key],before.inventory[key]+3*(offer.reward[key]||0));
  assert.deepEqual(new LocalPlaySession(disk,LOCAL_CAMPAIGN,()=>now).snapshot(),after);
  const raw=disk.getItem(LOCAL_PLAY_SAVE_KEY);assert.equal(app.purchaseOffer(id,before.features.purchaseSequence,quote(offer),3),false);assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 }
});
test('invalid quantity, insufficient total, stale unit price and failed writes preserve all archive bytes',()=>{
 const {app,disk,raw}=fixture(200),offer=SHOP_OFFERS.find(r=>r.id==='hint.single'),before=raw(),sequence=app.snapshot().features.purchaseSequence;
 for(const quantity of [0,-1,1.5,null,'2',NaN,Infinity,MAX_SHOP_PURCHASE_QUANTITY+1]){assert.equal(app.purchaseOffer(offer.id,sequence,quote(offer),quantity),false);assert.equal(raw(),before);}
 assert.equal(app.purchaseOffer(offer.id,sequence,quote(offer),3),false);assert.equal(raw(),before);
 assert.equal(app.purchaseOffer(offer.id,sequence,{...quote(offer),coins:offer.coins-1},2),false);assert.equal(raw(),before);
 disk.fail=true;assert.throws(()=>app.purchaseOffer(offer.id,sequence,quote(offer),2),/disk failed/);disk.fail=false;assert.equal(raw(),before);assert.equal(app.snapshot().features.purchaseSequence,sequence);
 assert.equal(app.purchaseOffer(offer.id,sequence,quote(offer)),true,'the previous three-argument single purchase remains compatible');
});
test('seed packs multiply their existing contents with one garden revision, rejecting stale and invalid requests',()=>{
 const {app,disk,raw}=fixture();assert.equal(app.campGardenCommand({type:'claimSeeds',revision:0}),true);
 const status=app.campGardenStatus(),offer=status.products.find(p=>p.id==='garden.seed.moon'),before=app.snapshot();
 const command={type:'buy',productId:offer.id,revision:status.revision,catalogVersion:CAMP_GARDEN_CATALOG_VERSION,coins:offer.coins,quantity:3};
 assert.equal(app.campGardenCommand(command),true);const after=app.snapshot();assert.equal(after.wallet.coins,before.wallet.coins-3*offer.coins);assert.equal(after.campGarden.stocks.moon.seeds,before.campGarden.seeds+3*offer.amount);assert.equal(after.campGarden.revision,status.revision+1);assert.equal(after.campGarden.purchases[offer.id],3);
 const saved=raw();assert.equal(app.campGardenCommand(command),false);assert.equal(raw(),saved);
 for(const quantity of [0,-1,2.5,'2',100]){assert.equal(app.campGardenCommand({...command,revision:after.campGarden.revision,quantity}),false);assert.equal(raw(),saved);}
 disk.fail=true;assert.throws(()=>app.campGardenCommand({...command,revision:after.campGarden.revision}),/disk failed/);disk.fail=false;assert.equal(raw(),saved);
});
test('generated authoritative server rules execute one batch intent and reject duplicate purchase sequence',()=>{
 const {app}=fixture(),offer=SHOP_OFFERS.find(p=>p.id==='hint.pack'),before=app.snapshot();
 const draft=app.draft(()=>app.purchaseOffer(offer.id,before.features.purchaseSequence,quote(offer),4));assert.equal(draft.commands.length,1);assert.deepEqual(draft.commands[0].args,[offer.id,before.features.purchaseSequence,quote(offer),4]);
 const context={};vm.runInNewContext(fs.readFileSync('../gameapi/internal/games/guolianmeng/economy.bundle.js','utf8'),context);
 const input={mode:'command',profile:durableProfile(before),runs:{},currentRun:'',command:draft.commands[0],now,random:.4};
 const server=JSON.parse(context.gameEconomy(JSON.stringify(input)));assert.equal(server.result,true);assert.equal(server.profile.wallet.coins,before.wallet.coins-4*offer.coins);assert.equal(server.profile.inventory.hint,before.inventory.hint+4*offer.reward.hint);
 const duplicate=JSON.parse(context.gameEconomy(JSON.stringify({...input,profile:server.profile})));assert.equal(duplicate.result,false);assert.deepEqual(duplicate.profile,server.profile);
});

for (const [id, catalog] of [['hint.single', SHOP_OFFERS], ['garden.seed.moon', CAMP_GARDEN_PRODUCTS]]) {
    test(id + ' confirms the same timed quantity discount locally and on the server', async t => {
        const offer = catalog.find(row => row.id === id);
        const basePrice = offer.coins, salePrice = basePrice - 10;
        offer.discount = { unitCoins: salePrice, minQuantity: 3, startsAt: now, endsAt: now + 1000 };
        t.after(() => { delete offer.discount; });
        let clock = now;
        const { disk } = fixture(1000);
        const app = new LocalPlaySession(disk, LOCAL_CAMPAIGN, () => clock);
        const garden = catalog === CAMP_GARDEN_PRODUCTS;
        if (garden) assert.equal(app.campGardenCommand({ type: 'claimSeeds', revision: 0 }), true);
        const revision = () => garden ? app.campGardenStatus().revision : app.snapshot().features.purchaseSequence;
        const stock = p => garden ? p.campGarden.stocks.moon.seeds : p.inventory.hint;
        assert.equal(quoteShopItem(offer, 2, revision(), now).totalCoins, 2 * basePrice);
        assert.equal(quoteShopItem(offer, 3, revision(), now - 1).totalCoins, 3 * basePrice);
        assert.equal(quoteShopItem(offer, 3, revision(), now + 1000).totalCoins, 3 * basePrice);
        const order = quoteShopItem(offer, 3, revision(), now);
        const before = app.snapshot();
        assert.equal(order.totalCoins, 3 * salePrice);
        assert.equal(await purchaseShopItem(app, { ...order, totalCoins: order.totalCoins - 1 }), false);
        assert.equal(await purchaseShopItem(app, { ...order, unitCoins: 1, totalCoins: 3 }), false);
        assert.deepEqual(app.snapshot(), before);
        assert.equal(await purchaseShopItem(app, order), true);
        const command = garden
            ? { name: 'campGardenCommand', args: [{ type: 'buy', productId: id, quantity: 3, revision: order.expectedRevision, catalogVersion: CAMP_GARDEN_CATALOG_VERSION, coins: salePrice }] }
            : { name: 'purchaseOffer', args: [id, order.expectedRevision, { version: FEATURE_ECONOMY_VERSION, coins: salePrice }, 3] };
        const settle = when => evaluate({ mode: 'command', profile: durableProfile(before), runs: {}, currentRun: '', command, now: when, random: .4 });
        const accepted = settle(now);
        assert.equal(accepted.result, true);
        assert.deepEqual(accepted.profile, durableProfile(app.snapshot()));
        assert.equal(accepted.profile.wallet.coins, before.wallet.coins - order.totalCoins);
        assert.equal(stock(accepted.profile), stock(before) + 3 * (garden ? offer.amount : offer.reward.hint));
        const expired = settle(now + 1000);
        assert.equal(expired.result, false);
        assert.equal(expired.profile.wallet.coins, before.wallet.coins);
        assert.equal(stock(expired.profile), stock(before));
        const nextOrder = quoteShopItem(offer, 3, revision(), now);
        const after = app.snapshot();
        clock = now + 1000;
        assert.equal(await purchaseShopItem(app, nextOrder), false);
        assert.deepEqual(app.snapshot(), after);
    });
}
