const test=require('node:test'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/gameplay/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require(root+'levels/LocalLevelCatalog.js');
const {initialFruitVariety}=require(root+'levels/fruit/FruitVariety.js');
const {initialForestVariety}=require(root+'levels/forest/ForestVariety.js');
const {initialOceanVariety}=require(root+'levels/ocean/OceanVariety.js');
const {migrateIntroWorldRoutes,ROUTE_CLOCK_BACKUP_SUFFIX}=require(root+'application/IntroWorldRouteMigration.js');
const now=()=>Date.parse('2026-11-22T08:00:00Z');
const copy=value=>JSON.parse(JSON.stringify(value));
function fixture(){
 const data=new Map(),storage={failKey:null,writes:0,getItem:k=>data.get(k)??null,setItem(k,v){if(this.failKey===k)throw Error('quota');this.writes++;data.set(k,v);}};
 const app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,now),p=app.snapshot();
 for(let n=1;n<=71;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:17300,bestStars:3};
 p.wallet.coins=14960;p.character.experience=6300;
 p.fruitCampaign={version:1,learned:127,lastLesson:'dual',lessonAt:120,
  recipes:{'fruit.intro.071':{version:1,ordinal:121,learned:0}},
  variety:{...initialFruitVariety(),unlocked:9,lastChangedAt:120,nextAt:145}};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return{storage,saved:p};
}
test('an already migrated legacy archive can open 72 after 71 while preserving discovered pieces and assets',()=>{
 const {storage,saved}=fixture(),bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY),writes=storage.writes;
 const app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,now),p=app.snapshot();
 assert.equal(p.fruitCampaign.variety.lastChangedAt,71);assert.equal(p.fruitCampaign.variety.nextAt,96);assert.equal(p.fruitCampaign.lessonAt,71);
 assert.equal(p.fruitCampaign.variety.unlocked,saved.fruitCampaign.variety.unlocked);
 assert.deepEqual(p.fruitCampaign.variety.palette,saved.fruitCampaign.variety.palette);
 assert.deepEqual(p.fruitCampaign.recipes,saved.fruitCampaign.recipes);
 assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);assert.equal(storage.writes,writes);
 app.resumeOrStart('fruit.intro.072');const after=app.snapshot();assert.equal(after.activeRun.context.levelId,'fruit.intro.072');
 for(const key of ['wallet','character','inventory','levels'])assert.deepEqual(after[key],saved[key],key);
 assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY+'.'+ROUTE_CLOCK_BACKUP_SUFFIX),bytes);
 assert.deepEqual(LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,now).snapshot().pendingBattle.context.levelId,'fruit.intro.072');
 app.start('fruit.intro.071');assert.equal(app.snapshot().activeRun.context.levelId,'fruit.intro.071');
});
test('lesson clocks are repaired even with world-routes v2 and without appearance state',()=>{
 const {saved}=fixture();delete saved.fruitCampaign.variety;
 assert.equal(migrateIntroWorldRoutes(saved),ROUTE_CLOCK_BACKUP_SUFFIX);assert.equal(saved.fruitCampaign.lessonAt,71);
 assert.equal(migrateIntroWorldRoutes(saved),undefined);
});
test('rebasing permanent clocks keeps a resumable legacy board and its frozen definition byte-for-byte',()=>{
 const {storage,saved}=fixture();delete saved.levels['fruit.intro.071'];storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));
 const legacy={...LOCAL_CAMPAIGN,migrateProfile:undefined,prepare(){}};
 const old=new LocalPlaySession(storage,legacy,now);old.start('fruit.intro.071');old.submit(old.hint());
 const before=old.snapshot();assert.equal(before.activeRun.board.status,'ready');
 const current=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,now);current.resumeOrStart('fruit.intro.071');
 assert.deepEqual(current.snapshot().activeRun,before.activeRun);assert.deepEqual(current.snapshot().initialBoard,before.initialBoard);
 assert.deepEqual(current.snapshot().fruitCampaign.recipes,before.fruitCampaign.recipes);
 assert.equal(current.snapshot().fruitCampaign.variety.lastChangedAt,70);
});
test('forest and ocean permanent clocks rebase to their own intro-route counts without editing frozen recipe selections',()=>{
 for(const [world,initial,key]of [['pet',initialForestVariety,'forestVariety'],['ocean',initialOceanVariety,'oceanVariety']]){
  const {saved}=fixture();delete saved.fruitCampaign;
  for(let n=1;n<=8;n++)saved.levels[world+'.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};
  saved.otherGardens={version:1,recipes:{},[key]:{...initial(),unlocked:9,lastChangedAt:120,nextAt:145}};
  const original=copy(saved.otherGardens[key]);
  assert.equal(migrateIntroWorldRoutes(saved),ROUTE_CLOCK_BACKUP_SUFFIX);
  assert.equal(saved.otherGardens[key].lastChangedAt,8);assert.equal(saved.otherGardens[key].nextAt,33);
  assert.deepEqual({...saved.otherGardens[key],lastChangedAt:original.lastChangedAt,nextAt:original.nextAt},original);
 }
});
test('failed backup or save preserves legacy bytes and permits exactly one migration on retry',()=>{
 for(const failKey of [LOCAL_PLAY_SAVE_KEY,LOCAL_PLAY_SAVE_KEY+'.'+ROUTE_CLOCK_BACKUP_SUFFIX]){
  const {storage,saved}=fixture(),bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY),app=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,now),before=app.snapshot();
  storage.failKey=failKey;assert.throws(()=>app.resumeOrStart('fruit.intro.072'),/quota/);
  assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);assert.deepEqual(app.snapshot(),before);
  storage.failKey=null;app.resumeOrStart('fruit.intro.072');
  assert.equal(app.snapshot().wallet.coins,saved.wallet.coins);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY+'.'+ROUTE_CLOCK_BACKUP_SUFFIX),bytes);
  assert.equal(app.snapshot().fruitCampaign.variety.lastChangedAt,71);
 }
});
test('invalid permanent appearance ownership still rejects the archive without overwriting it',()=>{
 const {storage,saved}=fixture();saved.fruitCampaign.variety.palette.red='unknown-fruit';
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY);
 assert.throws(()=>LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,now),/档案无效/);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
});
