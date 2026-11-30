const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const levels=Array.from({length:6},(_,i)=>({id:`fruit.intro.00${i+1}`,chapterId:'chapter.fruit.intro',worldId:'world.fruit',defaultThemeId:'fruit',seed:24,
 board:{id:`fruit.intro.00${i+1}`,rows:2,cols:3,steps:8,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:3}]},
 rewards:{firstClearCoins:600,replayCoins:20,firstClearExperience:30},starScores:[100,150]}));
const {SHOP_OFFERS}=require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const price=id=>SHOP_OFFERS.find(o=>o.id===id).coins;
const path=['r0c0','r0c1','r0c2'];
function disk(){const data=new Map();return {fail:false,writes:0,getItem:k=>data.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');this.writes++;data.set(k,v)}};}
function setup(clears=3){const storage=disk(),time={now:Date.parse('2026-11-10T04:00:00Z')};const app=new LocalPlaySession(storage,levels,()=>time.now,()=>.01);for(let i=0;i<clears;i++){app.start(levels[i].id);app.submit(path);}return {storage,time,app};}
test('shop and stale battle instances share the latest wallet, board, inventory and exactly-once purchase sequence',()=>{
 const {storage,app}=setup(),battle=new LocalPlaySession(storage,levels);battle.start(levels[0].id);
 const sequence=app.snapshot().features.purchaseSequence,old=app.snapshot().wallet.coins;
 assert(app.purchaseOffer('hint.pack',sequence));assert(!app.purchaseOffer('hint.pack',sequence));
 battle.submit(path);const after=app.snapshot();assert.equal(after.inventory.hint,8);assert.equal(after.wallet.coins,old-price('hint.pack'));assert.equal(after.activeRun.board.status,'won');
});
test('hint stock persists across runs, can be used beyond three times, and uses no coins or steps',()=>{
 const {app}=setup();assert(app.purchaseOffer('hint.pack'));app.start(levels[0].id);const before=app.snapshot();
 for(let i=0;i<6;i++)assert(app.useHint());let after=app.snapshot();assert.equal(after.inventory.hint,2);assert.equal(after.wallet.coins,before.wallet.coins);assert.deepEqual(after.activeRun.board,before.activeRun.board);
 app.start(levels[1].id);assert.equal(app.snapshot().inventory.hint,2);assert(app.useHint());assert(app.useHint());assert.equal(app.useHint(),null);assert(app.hint());
});
test('hammer replenishment enables a fourth and later use in the same run',()=>{
 const {app}=setup(6);const level={...levels[0],board:{...levels[0].board,objectives:[{kind:'red',count:99}]}};
 const storage=disk(),p=app.snapshot();p.activeRun=null;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const run=new LocalPlaySession(storage,[level,...levels.slice(1)]);
 run.start(level.id);assert(run.purchaseBooster('hammer'));for(let i=0;i<6;i++)assert(run.useBooster('hammer','r0c0').accepted);assert.equal(run.snapshot().inventory.hammer,0);
});
test('old profiles gain hint inventory once without resetting wallet, progression or active board',()=>{
 const {storage,app}=setup();app.start(levels[0].id);const saved=app.snapshot(),before=structuredClone(saved);delete saved.features;delete saved.inventory.hint;delete saved.activeRun.validConnections;
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const migrated=new LocalPlaySession(storage,levels);assert.equal(migrated.snapshot().inventory.hint,3);assert.deepEqual(migrated.snapshot().activeRun.board,before.activeRun.board);
 assert(migrated.useHint());const reloaded=new LocalPlaySession(storage,levels);assert.equal(reloaded.snapshot().inventory.hint,2);assert.equal(reloaded.snapshot().wallet.coins,before.wallet.coins);assert.deepEqual(reloaded.snapshot().levels,before.levels);
});
test('seven cumulative sign-ins survive missed days, reset after day seven, and do not duplicate on rollback',()=>{
 const {app,time}=setup(1);const before=app.snapshot();let coins=0;
 for(let i=0;i<7;i++){const reward=app.claimSignIn();assert(reward);coins+=reward.coins||0;assert.equal(app.claimSignIn(),null);if(i<6)time.now+=i===2?3*86400000:86400000;}
 assert.equal(coins,250);assert.equal(app.snapshot().wallet.coins,before.wallet.coins+250);assert.equal(app.snapshot().inventory.hint,before.inventory.hint+3);assert.equal(app.snapshot().inventory.hammer,before.inventory.hammer+1);assert.equal(app.snapshot().inventory.shuffle,before.inventory.shuffle+1);
 time.now-=86400000;assert.equal(app.claimSignIn(),null);time.now+=2*86400000;assert.deepEqual(app.claimSignIn(),{coins:40});
});
test('reward dates change at UTC+8 midnight and one reward cannot be claimed through another scene',()=>{
 const {app,time,storage}=setup(1);time.now=Date.parse('2026-11-10T15:59:59Z');assert(app.claimSignIn());const other=new LocalPlaySession(storage,levels,()=>time.now);assert.equal(other.claimSignIn(),null);
 time.now+=1000;assert(other.claimSignIn());assert.equal(app.claimSignIn(),null);
});
test('spins commit prizes before presentation, spend free first, and preserve tickets across days',()=>{
 const {app,storage,time}=setup();for(let i=0;i<9;i++){app.start(levels[0].id);app.submit(path);}assert.equal(app.snapshot().features.tickets,1);
 const before=app.snapshot().wallet.coins,first=app.spin();assert.equal(first.index,0);assert.equal(app.snapshot().wallet.coins,before+20);assert.equal(app.snapshot().features.tickets,1);
 const second=new LocalPlaySession(storage,levels,()=>time.now,()=>.99999);assert.equal(second.spin().index,7);assert.equal(second.snapshot().features.tickets,0);assert.equal(app.spin(),null);
 assert.equal(new LocalPlaySession(storage,levels).snapshot().features.spin.result.index,7);time.now+=86400000;assert(app.spin());assert.equal(app.spin(),null);
});
test('welcome, opening-six and real star gifts can be claimed once together, including old progress',()=>{
 const {app,storage}=setup(6),ready=app.featureStatus().gifts.filter(g=>g.ready);assert.deepEqual(ready.map(g=>g.id),['welcome','garden.chapter.fruit.intro','stars.12']);
 const before=app.snapshot().wallet.coins,writes=storage.writes;assert.deepEqual(app.claimGifts(),{coins:330,shuffle:1});assert.equal(storage.writes,writes+1);assert.equal(app.snapshot().wallet.coins,before+330);assert.equal(app.claimGifts(),null);
 assert.equal(new LocalPlaySession(storage,levels).claimGifts(),null);
});
test('daily quests count committed connections and completed runs, auto-grant once, and reset on the next reward day',()=>{
 const {app,time}=setup();assert.equal(app.featureStatus().daily.connections,3);assert.deepEqual(app.featureStatus().daily.rewarded,['completed','wins']);
 const old=app.snapshot().wallet.coins;for(let i=0;i<9;i++){app.start(levels[0].id);app.submit(path);}
 assert.equal(app.snapshot().wallet.coins,old+25);assert.equal(app.snapshot().features.tickets,1);
 for(let i=0;i<3;i++){app.start(levels[0].id);app.submit(path);}assert.equal(app.snapshot().features.tickets,1);
 time.now+=86400000;app.start(levels[0].id);app.submit(path);assert.equal(app.featureStatus().daily.connections,1);assert.equal(app.featureStatus().daily.completed,1);
});
test('failed writes never spend hints, purchase coins, sign-ins, gifts, or spin eligibility',()=>{
 const {app,storage}=setup();app.start(levels[0].id);
 for(const action of [()=>app.useHint(),()=>app.purchaseOffer('hint.pack'),()=>app.claimSignIn(),()=>app.claimGifts(),()=>app.spin()]){
  const before=app.snapshot(),raw=storage.getItem(LOCAL_PLAY_SAVE_KEY);storage.fail=true;assert.throws(action,/quota/);storage.fail=false;assert.deepEqual(app.snapshot(),before);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 }
});
test('corrupt explicit feature state is reported without overwriting recoverable bytes',()=>{
 const {app,storage}=setup(),saved=app.snapshot();saved.features.tickets=-1;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const raw=storage.getItem(LOCAL_PLAY_SAVE_KEY);assert.throws(()=>new LocalPlaySession(storage,levels));assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
});
test('hint request tokens survive reload and expire on a changed board or run',()=>{
 const {app,storage}=setup();app.start(levels[0].id);
 const token=()=>{const r=app.snapshot().activeRun;return{runId:r.context.runId,boardRevision:r.boardRevision,sequence:r.hintSequence}};
 const first=token();assert(app.useHint(first));const old=app.snapshot();assert.equal(new LocalPlaySession(storage,levels).useHint(first),null);assert.deepEqual(app.snapshot(),old);
 const stale=token();assert(app.useBooster('shuffle').accepted);assert.equal(app.useHint(stale),null);
 const previous=token();app.start(levels[1].id);assert.equal(app.useHint(previous),null);
});
test('feature migration backs up the validated legacy bytes and preserves an existing backup',()=>{
 const {app,storage}=setup(1),old=app.snapshot();delete old.features;delete old.inventory.hint;const raw=JSON.stringify(old);storage.setItem(LOCAL_PLAY_SAVE_KEY,raw);
 new LocalPlaySession(storage,levels);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY+'.before-features'),raw);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 old.wallet.coins++;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(old));new LocalPlaySession(storage,levels);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY+'.before-features'),raw);
});
test('a fresh traveller can claim the first sign-in without a clear, while gifts and spins remain gated',()=>{
 const {app,storage,time}=setup(0),before=app.snapshot();
 assert.deepEqual(app.featureStatus().unlocked,{shop:true,signin:true,gifts:false,quests:false,spin:false});
 assert.equal(storage.writes,0);assert.equal(app.claimGifts(),null);assert.equal(app.spin(),null);assert.equal(storage.writes,0);
 assert.deepEqual(app.claimSignIn(),{coins:40});const after=app.snapshot();assert.equal(after.wallet.coins,40);assert.deepEqual(after.inventory,before.inventory);assert.deepEqual(after.levels,{});assert.equal(after.activeRun,null);
 assert.equal(new LocalPlaySession(storage,levels,()=>time.now).claimSignIn(),null);assert.equal(app.claimSignIn(),null);assert.equal(storage.writes,1);
 time.now+=86400000;app.start(levels[0].id);const run=app.snapshot().activeRun;assert.deepEqual(app.claimSignIn(),{hint:1});assert.equal(app.featureStatus().clears,0);assert.deepEqual(app.snapshot().activeRun,run);
});
test('camp activities open on one, two and three distinct first clears; replaying the first stage does not unlock them',()=>{
 const {app}=setup(0);app.start(levels[0].id);app.submit(path);
 assert.deepEqual(app.featureStatus().unlocked,{shop:true,signin:true,gifts:true,quests:false,spin:false});assert(app.featureStatus().gifts.find(g=>g.id==='welcome').ready);
 for(let i=0;i<2;i++){app.start(levels[0].id);app.submit(path)}assert.equal(app.featureStatus().clears,1);assert.equal(app.featureStatus().unlocked.quests,false);assert.equal(app.spin(),null);
 app.start(levels[1].id);app.submit(path);assert.equal(app.featureStatus().unlocked.quests,true);assert.equal(app.featureStatus().unlocked.spin,false);
 app.start(levels[2].id);app.submit(path);assert.equal(app.featureStatus().unlocked.spin,true);assert(app.spin());
});
