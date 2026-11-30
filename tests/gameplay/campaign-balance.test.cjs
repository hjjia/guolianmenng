const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {LevelSession}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {PLAYTEST_CAMPAIGN,LOCAL_LEVELS,sampleLevel:localLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {generateLegacyGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
const LOCAL_CAMPAIGN={...PLAYTEST_CAMPAIGN,playtest:false};
const disk=()=>({raw:null,getItem(){return this.raw},setItem(k,v){this.raw=v;}});

test('intro and defeat prefabs contain three independently bound objective slots',()=>{
 for(const name of ['DialogIntro','DialogLoss']){
  const data=JSON.parse(fs.readFileSync('assets/bundles/dialog-ui/dialogs/'+name+'.prefab'));
  for(const slot of ['RedGoal','PurpleGoal','ThirdGoal'])for(const suffix of ['', 'Icon', 'Value'])
   assert.ok(data.some(o=>o.__type__==='cc.Node'&&o._name===slot+suffix),name+': '+slot+suffix);
  const retry=data.find(o=>Array.isArray(o.goalIcons));
  if(retry){assert.equal(retry.goalIcons.length,3);assert.equal(retry.goalValues.length,3);}
 }
});

test('existing authored and infinite attempts retain their exact board, moves and economy after retuning',()=>{
 for(const old of [LOCAL_LEVELS[0],generateLegacyGardenLevel('chapter.fruit.intro',15),generateLegacyGardenLevel('chapter.pet.intro',7),generateLegacyGardenLevel('chapter.ocean.intro',50)]){
  const storage=disk(),profile=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();
  const previous=new LocalPlaySession(disk(),[{...old,prerequisiteLevelId:undefined}]);
  previous.start(old.id);previous.submit(previous.hint());
  profile.activeRun=previous.snapshot().activeRun;profile.nextRunSequence=2;
  profile.character.experience=30*76*75;
  if(old.prerequisiteLevelId)profile.levels[old.prerequisiteLevelId]={clears:1,bestScore:3000,bestStars:3};
  storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(profile));const raw=storage.raw;
  const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);
  assert.deepEqual(app.snapshot().activeRun.board,profile.activeRun.board);
  assert.deepEqual({...app.snapshot().activeRun.context,life:undefined},{...profile.activeRun.context,life:undefined});
  assert.ok(app.snapshot().activeRun.context.life);assert.deepEqual(app.snapshot().wallet,profile.wallet);
  const upgraded=storage.raw;new LocalPlaySession(storage,LOCAL_CAMPAIGN);assert.equal(storage.raw,upgraded);
  app.submit(app.hint());assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),app.snapshot());
  app.start(old.id);
  assert.equal(app.snapshot().activeRun.board.steps,localLevel(old.id).board.steps);
  assert.notEqual(app.snapshot().activeRun.board.steps,old.board.steps);
  assert.deepEqual(app.snapshot().wallet,profile.wallet);assert.deepEqual(app.snapshot().inventory,profile.inventory);
 }
});

test('the first orchard trial permits real wins and defeats using legal target-aware play without boosters',()=>{
 const level=localLevel('fruit.intro.006');let wins=0,losses=0;
 for(let n=1;n<=24;n++){
  const run=new LevelSession(level.board,(level.seed^Math.imul(n,0x9E3779B1))>>>0);
  while(run.snapshot().status==='ready')assert.equal(run.submit(bestConnection(run.snapshot(),areAdjacent)||run.hint()).accepted,true);
  if(run.snapshot().status==='won')wins++;else losses++;
 }
 assert.ok(wins>0&&losses>0,JSON.stringify({wins,losses}));
});

test('a historical campaign defeat grants no clear or reward, survives reload and retries with a new playable attempt',()=>{
 const storage=disk(),p=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();
 p.levels['fruit.intro.004']={clears:1,bestScore:3000,bestStars:3};p.wallet.coins=333;p.character.experience=120;
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);
 app.start('fruit.intro.005');const before=app.snapshot();
 while(app.snapshot().activeRun.board.status==='ready')app.submit(app.hint());
 const lost=app.snapshot(),raw=storage.raw;
 assert.equal(lost.activeRun.board.status,'lost');assert.equal(lost.activeRun.board.steps,0);
 assert.ok(lost.activeRun.board.objectives.some(g=>g.remaining>0));
 assert.deepEqual([app.settlement().coins,app.settlement().experience,app.settlement().stars],[0,0,0]);
 for(const key of ['levels','wallet','character','inventory'])assert.deepEqual(lost[key],before[key]);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),lost);assert.equal(storage.raw,raw);
 assert.equal(app.canEnter('fruit.intro.006'),false);
 app.start('fruit.intro.005');const retry=app.snapshot().activeRun;
 assert.notEqual(retry.context.runId,lost.activeRun.context.runId);assert.equal(retry.context.seed,lost.activeRun.context.seed);
 assert.deepEqual(retry.board,before.activeRun.board);assert.equal(retry.board.status,'ready');assert.equal(retry.board.turn,0);assert.ok(app.hint());
});
