// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,LOCAL_LEVELS,localLevel,sampleLevel,recommendedLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {GARDEN_WORLDS,gardenLevelId,gardenFrontier,parseGardenLevelId}=require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
const {gardenChallenge,generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {gardenMapModel,gardenMapItem,gardenLoopWindow}=require('../../temp/gameplay-tests/ui/gameplay/GardenMapModel.js');
const {mapDestination}=require('../../temp/gameplay-tests/ui/gameplay/MapPageModel.js');
const {readParkProgress,parkAvailability}=require('../../temp/gameplay-tests/ui/gameplay/ParkMapThemes.js');
const disk=()=>({raw:null,fail:false,writes:0,getItem(){return this.raw},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;this.writes++}});
const clears=(garden,n)=>Object.fromEntries(Array.from({length:n},(_,i)=>[gardenLevelId(garden,i+1),{clears:1,bestScore:2000,bestStars:2}]));
function fixture(garden,n=6){const storage=disk(),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN),p=app.snapshot();p.levels=clears(garden,n);storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return {storage,app:new LocalPlaySession(storage,LOCAL_CAMPAIGN)};}
test('every garden resolves stable recipes through large chapter boundaries and rejects aliases',()=>{
 for(const w of GARDEN_WORLDS)for(const d of w.districts)for(const n of [1,6,7,10,11,12,13,99,100,101,999,1000,10001,1000001]){
  const id=gardenLevelId(d.id,n),level=localLevel(id);assert.deepEqual(parseGardenLevelId(id),{gardenId:d.id,stage:n});
  assert.deepEqual(level,localLevel(id));assert.equal(level.chapterId,d.id);assert.equal(level.defaultThemeId,w.themeId);
  const board=new LevelSession(level.board,level.seed);assert.ok(board.hint());assert.ok(validateSnapshot(board.snapshot(),level.board));
  for(let step=0;step<3&&board.snapshot().status==='ready';step++){board.submit(board.hint());assert.ok(validateSnapshot(board.snapshot(),level.board));}
 }
 for(const id of ['fruit.intro.000','fruit.intro.01','fruit.intro.0007','fruit.intro.007x','pet.missing.001','ocean.intro.9007199254740992'])assert.equal(localLevel(id),undefined);
});
test('difficulty starts at the requested park tier, grows gently, caps, and has relief after each trial',()=>{
 assert.equal(gardenChallenge('chapter.fruit.intro',7).rating,0);
 assert.equal(gardenChallenge('chapter.fruit.advanced',1).rating,1);assert.equal(gardenChallenge('chapter.pet.intro',1).rating,1);
 assert.equal(gardenChallenge('chapter.ocean.intro',1).rating,2);
 for(const w of GARDEN_WORLDS)for(const d of w.districts){
  assert.ok(gardenChallenge(d.id,1001).rating>gardenChallenge(d.id,1).rating);assert.ok(gardenChallenge(d.id,1000001).rating<=5);
  const trial=sampleLevel(gardenLevelId(d.id,20)),rest=sampleLevel(gardenLevelId(d.id,21));
  assert.equal(gardenChallenge(d.id,20).rhythm,'challenge');assert.equal(gardenChallenge(d.id,21).rhythm,'rest');if(w.themeId==='fruit')assert.ok(rest.board.steps>trial.board.steps);
  else {const make=require('../../temp/gameplay-tests/gameplay/levels/'+(w.themeId==='pet'?'forest/ForestCampaign.js':'ocean/OceanCampaign.js'))[w.themeId==='pet'?'forestLevel':'oceanLevel'];const base=generateGardenLevel(d.id,20);assert.ok(make({...base,stage:21},{version:2,ordinal:21,layout:0}).board.steps>make(base,{version:2,ordinal:20,layout:0}).board.steps);}
  const variants=Array.from({length:20},(_,i)=>sampleLevel(gardenLevelId(d.id,11+i)));
  assert.ok(new Set(variants.map(l=>JSON.stringify([l.board.rows,l.board.cols,l.board.inactiveCells,...(w.themeId==='fruit'?[]:[l.board.mechanic,l.board.obstacles,l.board.covers])]))).size>=6);
  if(w.themeId==='ocean')assert.ok(variants.some(l=>l.board.mechanic.tides.length)&&variants.some(l=>!l.board.mechanic.tides.length));
  else assert.ok(variants.some(l=>l.board.requireBridge)&&variants.some(l=>!l.board.requireBridge));
 }
});
test('the seventh stage persists and resumes exactly, fails atomically, and cannot skip its prerequisite',()=>{
 const {storage,app}=fixture('chapter.fruit.intro');assert.equal(app.canEnter('fruit.intro.007'),true);assert.equal(app.canEnter('fruit.intro.008'),false);
 app.start('fruit.intro.007');app.submit(app.hint());let saved=app.snapshot();
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),saved);
 const raw=storage.raw;storage.fail=true;assert.throws(()=>app.submit(app.hint()),/quota/);assert.equal(storage.raw,raw);assert.deepEqual(app.snapshot(),saved);
 storage.fail=false;app.submit(app.hint());saved=app.snapshot();assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),saved);
 assert.equal(mapDestination(saved).gardenId,'chapter.fruit.intro');
});
test('clearing six or twelve stages alone cannot open another world, and map reads never write saves',()=>{
 for(const count of [6,12]){
  const {storage,app}=fixture('chapter.fruit.intro',count),raw=storage.raw,writes=storage.writes;
  assert.equal(app.canEnter('fruit.advanced.001'),false);assert.equal(app.canEnter('pet.intro.001'),false);
  assert.equal(app.canEnter('fruit.intro.'+String(count+1).padStart(3,'0')),true);
  assert.deepEqual(parkAvailability('fruit',readParkProgress(storage)).gardens,[true,true,true]);
  assert.equal(storage.raw,raw);assert.equal(storage.writes,writes);
 }
});
test('legacy medium and ocean boards resume unchanged while new attempts use their higher tier',()=>{
 for(const id of ['pet.intro.001','ocean.intro.001']){
  const storage=disk(),p=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();
  const old=LOCAL_LEVELS.find(l=>l.id===id),custom=new LocalPlaySession(disk(),[{...old}]);custom.start(id);const oldRun=custom.snapshot().activeRun;
  p.activeRun=oldRun;p.nextRunSequence=2;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
  const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);assert.deepEqual(app.snapshot().activeRun.board,oldRun.board);
  app.submit(app.hint());assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),app.snapshot());
 }
});
test('an unfinished replay resumes; finishing it returns the default continuation to the garden frontier',()=>{
 const {app}=fixture('chapter.fruit.intro');app.start('fruit.intro.001');const p=app.snapshot();
 assert.equal(recommendedLevel(p.levels,id=>app.canEnter(id),p.activeRun.context.levelId,true).id,'fruit.intro.001');
 assert.equal(recommendedLevel(p.levels,id=>app.canEnter(id),p.activeRun.context.levelId).id,'fruit.intro.007');
});
test('large frontiers keep the node projection bounded and allow old levels to be rebound for replay',()=>{
 const {app}=fixture('chapter.fruit.intro',10001),p=app.snapshot(),m=gardenMapModel('chapter.fruit.intro',p,id=>app.canEnter(id));
 assert.equal(gardenFrontier(m.gardenId,p.levels),10002);assert.equal(m.maxPreview,10022);assert.equal(m.levels.length,51);
 assert.equal(gardenMapItem(m,1).state,'passed');assert.equal(gardenMapItem(m,10022).state,'locked');assert.equal(gardenMapItem(m,10023),undefined);
 for(const y of [0,2048,10000,1000000]){const indices=gardenLoopWindow(y,1251);assert.equal(indices.length,3);assert.equal(new Set(indices.map(i=>i%3)).size,3);assert.ok(indices.every(i=>i>=0&&i<1251));}
});
test('historical forest and ocean prototype runs upgrade using their authored definition',()=>{
 for(const id of ['pet.intro.001','ocean.intro.001']){
  const storage=disk(),p=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();
  const old=LOCAL_LEVELS.find(l=>l.id===id),definition={...old.board};delete definition.rulesVersion;delete definition.energyMode;delete definition.bridgeChargeThreshold;
  const oldApp=new LocalPlaySession(disk(),[{...old,board:definition}]);oldApp.start(id);oldApp.submit(oldApp.hint());
  p.activeRun=oldApp.snapshot().activeRun;p.nextRunSequence=2;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
  const before=p.activeRun.board,app=new LocalPlaySession(storage,LOCAL_CAMPAIGN),after=app.snapshot().activeRun.board;
  assert.equal(after.rulesVersion,'local-v2');assert.deepEqual(after.kinds,before.kinds);assert.deepEqual(after.objectives,before.objectives);
  assert.equal(after.steps,before.steps);assert.equal(after.score,before.score);assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),app.snapshot());
 }
});
