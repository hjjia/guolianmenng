const test=require('node:test'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require(root+'gameplay/levels/LocalLevelCatalog.js');
const R=require(root+'gameplay/levels/WorldRoutes.js');
const {INTRO_ROUTE_BACKUP_SUFFIX}=require(root+'gameplay/application/IntroWorldRouteMigration.js');
const {fruitClears,fruitRef}=require(root+'gameplay/levels/fruit/FruitCampaign.js');
const {newOtherGardenRef}=require(root+'gameplay/levels/OtherGardenCampaign.js');
const {gardenMaterialClears}=require(root+'gameplay/application/GardenMaterialAccess.js');
const {gardenRouteModel,gardenMapItem}=require(root+'ui/gameplay/GardenMapModel.js');
const {retiredFixture}=require('./helpers/retired-garden-fixtures.cjs');
const backupKey=LOCAL_PLAY_SAVE_KEY+'.'+INTRO_ROUTE_BACKUP_SUFFIX;
for(const theme of ['fruit','pet','ocean'])for(const tier of ['advanced','master'])test(`${theme}.${tier}: only intro progress survives as a playable route; retired assets and receipts remain`,()=>{
 const {storage,saved,id}=retiredFixture(theme,tier);
 saved.worldRoutes={version:1,aliases:{[`${theme}.intro.021`]:`${theme}.${tier}.001`}};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY),writes=storage.writes;
 const app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN),p=app.snapshot();
 const model=gardenRouteModel(`chapter.${theme}.${tier}`,p,i=>app.canEnter(i));
 assert.equal(model.gardenId,`chapter.${theme}.intro`);assert.equal(model.currentNumber,21);
 assert.equal(model.continueId,`${theme}.intro.021`);assert.equal(gardenMapItem(model,21).id,model.continueId);
 assert.equal(p.activeRun,null);assert.equal(p.pendingBattle,undefined);assert.equal(p.initialBoard,undefined);
 assert.equal(p.fruitCampaign?.recipes[id]||p.otherGardens?.recipes[id],undefined);
 for(const key of ['levels','wallet','character','inventory','materials','growth','forestRewards','oceanRewards','orchardRewards','workshop'])assert.deepEqual(p[key],saved[key],key);
 assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);assert.equal(storage.writes,writes);assert.equal(storage.getItem(backupKey),null);
 assert.equal(app.canEnter(id),false);assert.throws(()=>app.start(id),/尚未开放/);
 app.resumeOrStart(model.continueId);const after=app.snapshot();
 assert.equal(after.activeRun.context.chapterId,`chapter.${theme}.intro`);assert.equal(after.activeRun.board.turn,0);
 assert.equal(after.activeRun.context.growthRun.routeNumber,21);
 assert.equal(storage.getItem(backupKey),bytes);assert.deepEqual(after.levels,saved.levels);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),after);
});
test('retired boards never block loading even if their board payload is broken',()=>{
 const {storage,saved}=retiredFixture('ocean','master');saved.activeRun.board=null;delete saved.initialBoard;
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);
 assert.equal(app.snapshot().activeRun,null);assert.equal(R.worldContinueId('world.ocean',app.snapshot()),'ocean.intro.021');
});
test('intro boards and frozen openings resume exactly while a stale retired suspended board is removed',()=>{
 const {storage,source,saved}=retiredFixture('pet','master');const old=saved.activeRun;
 saved.activeRun=null;delete saved.initialBoard;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));
 const previous=new LocalPlaySession(storage,source);previous.start('fruit.intro.021');previous.submit(previous.hint());
 const p=previous.snapshot(),run=p.activeRun,opening=p.initialBoard;p.suspendedRuns={main:old};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY);
 const app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN);app.resumeOrStart('fruit.intro.021');
 assert.deepEqual(app.snapshot().activeRun,run);assert.deepEqual(app.snapshot().initialBoard,opening);
 assert.deepEqual(app.snapshot().suspendedRuns,{});assert.equal(storage.getItem(backupKey),bytes);
});
test('unfinished retired attempts refund recorded boosters and hints once, and leave settled rewards unchanged',()=>{
 const {storage,old}=retiredFixture();assert.ok(old.useBooster('shuffle').accepted);assert.ok(old.useHint());
 const saved=old.snapshot();storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));
 const app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN),p=app.snapshot();
 assert.equal(p.inventory.shuffle,saved.inventory.shuffle+1);assert.equal(p.inventory.hint,saved.inventory.hint+1);
 assert.deepEqual(p.wallet,saved.wallet);assert.deepEqual(p.materials,saved.materials);
 app.resumeOrStart('fruit.intro.021');const after=app.snapshot();
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot().inventory,after.inventory);
 assert.equal(after.inventory.shuffle,p.inventory.shuffle);assert.equal(after.inventory.hint,p.inventory.hint);
});
test('backup or archive write failure preserves original bytes and allows one compensated migration on retry',()=>{
 for(const failKey of [backupKey,LOCAL_PLAY_SAVE_KEY]){
  const {storage,old}=retiredFixture();assert.ok(old.useBooster('shuffle').accepted);
  const saved=old.snapshot(),bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY),app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN),before=app.snapshot();
  storage.failKey=failKey;assert.throws(()=>app.start('fruit.intro.021'),/quota/);
  assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);assert.deepEqual(app.snapshot(),before);
  storage.failKey=null;app.start('fruit.intro.021');
  assert.equal(app.snapshot().inventory.shuffle,saved.inventory.shuffle+1);assert.equal(storage.getItem(backupKey),bytes);
 }
});
test('the first migration backup is immutable and invalid permanent assets still fail without overwriting the save',()=>{
 const {storage,saved}=retiredFixture();storage.setItem(backupKey,'original backup');
 const app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN);app.start('fruit.intro.021');assert.equal(storage.getItem(backupKey),'original backup');
 saved.wallet.coins=-1;const bytes=JSON.stringify(saved);storage.setItem(LOCAL_PLAY_SAVE_KEY,bytes);
 assert.throws(()=>LocalPlaySession.browse(storage,LOCAL_CAMPAIGN),/档案无效/);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
});
test('a running side challenge survives while its retired suspended main and pending continuation are removed',()=>{
 const {storage,old}=retiredFixture('fruit','advanced',40),draft=old.snapshot();
 draft.fruitCampaign={version:1,learned:7,recipes:{}};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(draft));
 old.startOrchardChallenge('harvest');const saved=old.snapshot();
 const main=saved.suspendedRuns.main,side=saved.activeRun;
 saved.adRewards={version:1,nextSequence:2,staminaDay:'',staminaClaims:0,
  pending:{sequence:1,placement:'continue',day:'2026-11-21',runId:main.context.runId}};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN),p=app.snapshot();
 assert.deepEqual(p.activeRun,side);assert.deepEqual(p.suspendedRuns,{});assert.equal(p.adRewards.pending,undefined);
 assert.equal(R.worldContinueId('world.fruit',p),'fruit.intro.041');assert.deepEqual(p.orchardRewards,saved.orchardRewards);
});
test('retiring an unsettled continued run refunds its charged life once and a settled old result gains no compensation',()=>{
 const {storage,saved}=retiredFixture();saved.stamina.lives=3;saved.activeRun.lifeDebit=1;
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN);
 assert.equal(app.snapshot().stamina.lives,4);app.start('fruit.intro.021');
 assert.equal(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot().stamina.lives,4);
 saved.activeRun.board.status='won';saved.activeRun.settlement={outcome:'won'};
 saved.activeRun.boostersUsed.shuffle=2;saved.activeRun.hintSequence=2;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));
 const settled=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN).snapshot();
 assert.deepEqual(settled.inventory,saved.inventory);assert.deepEqual(settled.stamina,saved.stamina);
 assert.deepEqual(settled.wallet,saved.wallet);assert.deepEqual(settled.levels,saved.levels);
});
test('all world counters, workshop gates, new curricula and drops ignore retired records and old aliases',()=>{
 const {saved}=retiredFixture('fruit','advanced',8);
 for(const theme of ['fruit','pet','ocean']){
  assert.equal(R.worldRouteFrontier('world.'+theme,saved),9);assert.equal(gardenMaterialClears(saved,'world.'+theme),8);
  assert.equal(R.worldContinueId('world.'+theme,saved),`${theme}.intro.009`);
 }
 assert.equal(fruitClears(saved),8);
 const {localLevel}=require(root+'gameplay/levels/LocalLevelCatalog.js');
 assert.equal(fruitRef(localLevel('fruit.intro.009'),saved).ordinal,9);
 for(const theme of ['pet','ocean'])assert.equal(newOtherGardenRef(localLevel(`${theme}.intro.009`),saved).ordinal,9);
});
test('retired-only history starts at level one and an explicit reset persists the same fresh route across reload',()=>{
 const {storage}=retiredFixture('fruit','master',0),app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN);
 for(const theme of ['fruit','pet','ocean'])assert.equal(R.worldContinueId('world.'+theme,app.snapshot()),`${theme}.intro.001`);
 app.start('fruit.intro.001');app.resetProgress();
 assert.deepEqual(app.snapshot().worldRoutes,{version:2});assert.deepEqual(app.snapshot().levels,{});
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),app.snapshot());
});
