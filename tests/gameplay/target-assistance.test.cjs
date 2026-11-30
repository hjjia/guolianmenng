const test=require('node:test'),assert=require('node:assert/strict');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,LOCAL_LEVELS,localLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {legacyFruitLevelRecipe}=require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitLevelRecipes.js');
const {balanceGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
function level(extra={}){return{id:'assist.test',rulesVersion:'local-v2',rows:6,cols:6,steps:8,kinds:['red','yellow','pink','green','purple'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:999}],...extra};}
const disk=()=>({raw:null,fail:false,getItem(){return this.raw;},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}});

test('explicit assistance controls both the opening and later refill, including zero and one',()=>{
 const full=new LevelSession(level({targetAssist:1}),123);assert.ok(full.snapshot().cells.every(c=>c.piece.kind==='red'));
 const result=full.submit(full.hint());assert.ok(result.moves.filter(m=>m.from===null).every(m=>m.kind==='red'));
 assert.equal(full.snapshot().targetAssist,1);
 const uniform=new LevelSession(level({targetAssist:0}),123);assert.equal(uniform.snapshot().targetAssist,0);
 assert.ok(uniform.snapshot().cells.some(c=>c.piece.kind!=='red'));assert.equal(validateSnapshot(uniform.snapshot(),level({targetAssist:0})),true);
});

test('historical absent policy follows exactly the original 35% random sequence without adding snapshot fields',()=>{
 const legacy=new LevelSession(level(),456),explicit=new LevelSession(level({targetAssist:.35}),456);
 for(let n=0;n<4;n++){
  const a=legacy.snapshot(),b=explicit.snapshot();assert.equal(Object.hasOwn(a,'targetAssist'),false);delete b.targetAssist;assert.deepEqual(a,b);
  const p=legacy.hint();assert.deepEqual(explicit.hint(),p);assert.deepEqual(legacy.submit(p),explicit.submit(p));
 }
});

test('new fruit tutorials freeze their explicit assistance while route gardens have no color assistance',()=>{
 for(const tier of ['intro','master'])for(const stage of [1,7,8,9,10,50]){
  const l=localLevel('fruit.'+tier+'.'+String(stage).padStart(3,'0'));assert.equal(l.board.targetAssist,.08);
  const s=new LevelSession(l.board,l.seed);assert.equal(s.snapshot().targetAssist,.08);assert.equal(validateSnapshot(s.snapshot(),l.board),true);
 }
 for(const stage of [1,7,8,9,10,50]){
  const l=localLevel('fruit.advanced.'+String(stage).padStart(3,'0'));assert.equal(l.board.targetAssist,0);assert.equal(l.board.objectives.length,0);
  assert.equal(new LevelSession(l.board,l.seed).snapshot().targetAssist,0);
 }
 for(const theme of ['pet','ocean'])for(const stage of [1,7,8,10,50]){
  const l=localLevel(theme+'.intro.'+String(stage).padStart(3,'0'));assert.equal(l.board.targetAssist,0);assert.equal(l.board.objectives.length,0);assert.ok(l.board.kinds.length>=5);
  assert.equal(new LevelSession(l.board,l.seed).snapshot().targetAssist,0);
 }
});

test('saved policy and future random refills restore exactly; changed or invalid policies are rejected',()=>{
 const def=level({targetAssist:.25}),game=new LevelSession(def,45);game.submit(game.hint());const saved=game.snapshot();
 const restored=new LevelSession(def,999,saved);for(let n=0;n<4;n++){const p=game.hint();assert.deepEqual(game.submit(p),restored.submit(p));assert.deepEqual(game.snapshot(),restored.snapshot());}
 for(const invalid of [-1,1.1,NaN,Infinity,null,'0.25']){assert.throws(()=>new LevelSession(level({targetAssist:invalid}),1));assert.equal(validateSnapshot({...saved,targetAssist:invalid},def),false);}
 assert.equal(validateSnapshot({...saved,targetAssist:.35},def),false);const missing={...saved};delete missing.targetAssist;assert.equal(validateSnapshot(missing,def),false);
});

test('old authored, balanced, crate and growth attempts resume the original policy and exact next operations',()=>{
 const levels=[...LOCAL_LEVELS.filter(l=>l.chapterId==='chapter.fruit.intro').map(balanceGardenLevel),
  ...[7,8,9,10].map(n=>legacyFruitLevelRecipe(generateGardenLevel('chapter.fruit.intro',n))),
  generateGardenLevel('chapter.fruit.intro',50),generateGardenLevel('chapter.fruit.intro',90)];
 for(const old of levels){
  const previous=new LocalPlaySession(disk(),[{...old,prerequisiteLevelId:undefined}]);previous.start(old.id);previous.submit(previous.hint());
  const storage=disk(),profile=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();profile.activeRun=previous.snapshot().activeRun;profile.nextRunSequence=2;
  profile.character.experience=30*76*75;
  if(old.prerequisiteLevelId)profile.levels[old.prerequisiteLevelId]={clears:1,bestScore:3000,bestStars:3};
  storage.raw=JSON.stringify(profile);const raw=storage.raw,current=new LocalPlaySession(storage,LOCAL_CAMPAIGN);
  assert.deepEqual(current.snapshot().activeRun.board,previous.snapshot().activeRun.board);
  assert.deepEqual({...current.snapshot().activeRun.context,life:undefined},{...previous.snapshot().activeRun.context,life:undefined});
  const upgraded=storage.raw;new LocalPlaySession(storage,LOCAL_CAMPAIGN);assert.equal(storage.raw,upgraded);
  assert.deepEqual(current.submit(current.hint()),previous.submit(previous.hint()));assert.deepEqual(current.snapshot().activeRun.board,previous.snapshot().activeRun.board);
  assert.equal(current.snapshot().activeRun.board.targetAssist,undefined);
  current.start(old.id);assert.equal(current.snapshot().activeRun.board.targetAssist,old.chapterId==='chapter.fruit.advanced'?0:.08);
 }
});

test('there is no plant-specific refill assistance, and the collection bonus stops when collection goals finish',()=>{
 const def=level({rulesVersion:'local-v4',targetAssist:1,inactiveCells:['r5c5'],mechanic:{kind:'fruit-growth',plants:[{id:'plant',cell:'r3c3',nutrient:'pink',required:99,opens:['r5c5']}]}});
 const game=new LevelSession(def,14),opening=game.snapshot();assert.ok(opening.cells.filter(c=>c.piece).every(c=>c.piece.kind==='red'));
 const saved=opening;saved.objectives[0].remaining=0;const afterCollect=new LevelSession(def,0,saved);let ordinaryColors=0;
 for(let n=0;n<4;n++){const r=afterCollect.submit(afterCollect.hint());ordinaryColors+=r.moves.filter(m=>m.from===null&&m.kind!=='red').length;}
 assert.ok(ordinaryColors>0);assert.equal(afterCollect.snapshot().targetAssist,1);
});

test('a failed write rolls back a tuned attempt without changing its policy or random continuation',()=>{
 const storage=disk(),profile=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();profile.levels['fruit.intro.006']={clears:1,bestScore:3000,bestStars:3};storage.raw=JSON.stringify(profile);
 const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);app.start('fruit.intro.007');const before=app.snapshot(),raw=storage.raw;
 storage.fail=true;assert.throws(()=>app.submit(app.hint()),/quota/);assert.deepEqual(app.snapshot(),before);assert.equal(storage.raw,raw);storage.fail=false;
 const isolated=disk();isolated.raw=raw;const restored=new LocalPlaySession(isolated,LOCAL_CAMPAIGN);
 assert.deepEqual(app.submit(app.hint()),restored.submit(restored.hint()));assert.equal(app.snapshot().activeRun.board.targetAssist,before.activeRun.board.targetAssist);
});

test('a published saved rate survives later catalog tuning while retry uses the new catalog rate',()=>{
 const storage=disk(),profile=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();profile.levels['fruit.intro.006']={clears:1,bestScore:3000,bestStars:3};storage.raw=JSON.stringify(profile);
 const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);app.start('fruit.intro.007');app.submit(app.hint());const before=app.snapshot(),raw=storage.raw;
 const next=localLevel('fruit.intro.007'),future={...LOCAL_CAMPAIGN,resolve:id=>id===next.id?{...next,board:{...next.board,targetAssist:.15}}:LOCAL_CAMPAIGN.resolve(id)};
 const resumed=new LocalPlaySession(storage,future);assert.deepEqual(resumed.snapshot(),before);assert.equal(storage.raw,raw);
 const reference=disk();reference.raw=raw;const old=new LocalPlaySession(reference,LOCAL_CAMPAIGN);
 assert.deepEqual(resumed.submit(resumed.hint()),old.submit(old.hint()));assert.equal(resumed.snapshot().activeRun.board.targetAssist,before.activeRun.board.targetAssist);
 resumed.start(next.id);assert.equal(resumed.snapshot().activeRun.board.targetAssist,.15);
});
