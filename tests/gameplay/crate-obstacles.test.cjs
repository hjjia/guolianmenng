const test = require('node:test'), assert = require('node:assert/strict');
const {LevelSession, validateSnapshot} = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {getCell, areAdjacent, gravitySegments} = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {LocalPlaySession, LOCAL_PLAY_SAVE_KEY} = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {PLAYTEST_CAMPAIGN:LOCAL_CAMPAIGN, sampleLevel:localLevel} = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {generateGardenLevel, generateLegacyGardenLevel} = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {bestConnection} = require('./helpers/garden-autoplay.cjs');
function level(extra={}) {return {id:'crate.test', rulesVersion:'local-v3',rows:5,cols:5,steps:10,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,
 objectives:[{kind:'red',count:999}],obstacles:[{cell:'r2c2',hp:2}],clearCrates:true,...extra};}
const path=['r1c1','r1c2','r1c3'];
const disk=()=>({raw:null, fail:false,getItem(){return this.raw;},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}});

test('crates occupy active terrain, block input and gravity, and do not change eight-way connections',()=>{
 const def=level(),s=new LevelSession(def,2),b=s.snapshot();
 assert.equal(getCell(b,'r2c2').active,true);assert.equal(getCell(b,'r2c2').piece,null);
 assert.equal(areAdjacent(b,'r1c1','r2c2'),false);assert.equal(areAdjacent(b,'r1c2','r2c3'),true);
 assert.deepEqual(gravitySegments(b).filter(seg=>seg[0].col===2).map(seg=>seg.map(c=>c.row)),[[0,1],[3,4]]);
 const before=s.snapshot();assert.equal(s.submit(['r1c1','r2c2','r3c3']).accepted,false);assert.deepEqual(s.snapshot(),before);
 assert.equal(validateSnapshot(b,def),true);
});

test('several adjacent clears and chained specials share one durability hit; destroyed cells refill and merge gravity',()=>{
 const def=level(),b=new LevelSession(def,1).snapshot();
 getCell(b,'r1c1').piece.effect='vertical';getCell(b,'r1c2').piece.effect='vertical';getCell(b,'r3c1').piece.effect='horizontal';
 const s=new LevelSession(def,0,b),r=s.submit(path);
 assert.ok(r.triggered.length>=3);assert.deepEqual(r.damagedObstacles,[{cell:'r2c2',before:2,remaining:1}]);
 assert.equal(s.snapshot().crateObjective.remaining,1);assert.equal(getCell(s.snapshot(),'r2c2').piece,null);
 const afterHit=s.snapshot(),restored=new LevelSession(def,123,afterHit);
 const r2=s.submit(path);assert.deepEqual(restored.submit(path),r2);assert.deepEqual(restored.snapshot(),s.snapshot());
 assert.deepEqual(r2.damagedObstacles,[{cell:'r2c2',before:1,remaining:0}]);
 assert.equal(s.snapshot().crateObjective.remaining,0);assert.ok(getCell(s.snapshot(),'r2c2').piece);
 assert.equal(gravitySegments(s.snapshot()).filter(seg=>seg[0].col===2).length,1);assert.equal(validateSnapshot(s.snapshot(),def),true);
});

test('diagonal clears do not damage crates, while distant line, cross and burst hits do',()=>{
 const def=level(),s=new LevelSession(def,2);
 assert.equal(s.submit(['r0c0','r1c0','r1c1']).damagedObstacles,undefined);
 for(const [effect,source] of [['horizontal','r2c0'],['vertical','r0c2'],['cross','r0c2'],['burst','r0c2']]){
  const b=new LevelSession(def,2).snapshot();getCell(b,source).piece.effect=effect;
  const game=new LevelSession(def,0,b),result=game.hammer(source);
  assert.deepEqual(result.damagedObstacles,[{cell:'r2c2',before:2,remaining:1}],effect);
  assert.equal(game.snapshot().steps,def.steps);
 }
});

test('surviving crates keep upper and lower pieces separated; breaking the crate lets survivors fall through',()=>{
 const def=level(),s=new LevelSession(def,3),before=s.snapshot();
 const upper=getCell(before,'r3c2').piece.id;
 s.submit(['r0c1','r0c2','r0c3']);
 assert.equal(getCell(s.snapshot(),'r3c2').piece.id,upper);assert.equal(getCell(s.snapshot(),'r0c2').piece.id,getCell(before,'r1c2').piece.id);
 s.submit(path);const second=s.snapshot(),upper2=getCell(second,'r3c2').piece.id;
 const result=s.submit(path);assert.equal(getCell(s.snapshot(),'r1c2').piece.id,upper2);
 assert.ok(result.moves.some(m=>m.pieceId===upper2&&m.from==='r3c2'&&m.to==='r1c2'));
});

test('color goals alone cannot win; the last move can clear the final layer and win before defeat',()=>{
 for(const hp of [1,2]){
  const def=level({steps:1,objectives:[{kind:'red',count:3}],obstacles:[{cell:'r2c2',hp}]}),s=new LevelSession(def,1);
  s.submit(path);const b=s.snapshot();assert.equal(b.objectives[0].remaining,0);
  assert.equal(b.status,hp===1?'won':'lost');assert.equal(b.crateObjective.remaining,hp===1?0:1);
  assert.equal(validateSnapshot(b,def),true);
 }
});

test('strict restore rejects forged durability, missing pieces, invalid positions and incorrect crate counts',()=>{
 const def=level(),b=new LevelSession(def,1).snapshot();
 for(const mutate of [x=>getCell(x,'r2c2').obstacle.hp=3,x=>getCell(x,'r2c2').piece={id:1,kind:'red'},
  x=>getCell(x,'r0c0').obstacle={kind:'crate',hp:1},x=>x.crateObjective.remaining=0,x=>x.crateObjective.required=2,
  x=>x.rulesVersion='local-v2',x=>getCell(x,'r0c0').piece=null]){
  const bad=JSON.parse(JSON.stringify(b));mutate(bad);assert.equal(validateSnapshot(bad,def),false);
 }
 for(const extra of [{rulesVersion:'local-v2'},{obstacles:[{cell:'r9c0',hp:1}]},{inactiveCells:['r2c2']},
  {obstacles:[{cell:'r2c2',hp:1},{cell:'r2c2',hp:2}]}])assert.throws(()=>new LevelSession(level(extra),1));
});

test('crate transactions and rewards roll back on storage failure; a winning hammer and harvest settle exactly once',()=>{
 const definition=level({steps:3,objectives:[{kind:'red',count:3}]}),play={id:definition.id,worldId:'world.fruit',chapterId:'chapter.fruit.intro',
  defaultThemeId:'fruit',seed:1,rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[100,99999],board:definition};
 const storage=disk(),app=new LocalPlaySession(storage,[play]);app.start(play.id);
 const before=app.snapshot(),raw=storage.raw;storage.fail=true;assert.throws(()=>app.submit(path),/quota/);
 assert.deepEqual(app.snapshot(),before);assert.equal(storage.raw,raw);storage.fail=false;
 storage.fail=true;assert.throws(()=>app.useBooster('hammer','r2c2'),/quota/);assert.deepEqual(app.snapshot(),before);assert.equal(storage.raw,raw);storage.fail=false;
 // A hammer removes one layer without spending a move or connection energy.
 app.useBooster('hammer','r2c2');assert.equal(app.snapshot().activeRun.board.steps,3);assert.equal(app.snapshot().activeRun.board.bridge.energy,0);
 const middle=app.snapshot();assert.deepEqual(new LocalPlaySession(storage,[play]).snapshot(),middle);
 const result=app.submit(path);const won=app.snapshot();assert.equal(won.activeRun.board.status,'won');assert.equal(won.wallet.coins,120);
 assert.equal(result.victory.conversions.length,2);assert.equal(won.activeRun.board.victoryBonus.spentSteps,2);
 assert.deepEqual(new LocalPlaySession(storage,[play]).snapshot(),won);assert.equal(app.submit(path).accepted,false);assert.equal(app.snapshot().wallet.coins,120);
});

test('shuffle preserves crate positions, durability and goals while keeping ordinary pieces playable',()=>{
 const def=level({kinds:['red','yellow','pink']}),s=new LevelSession(def,7),before=s.snapshot();
 assert.equal(s.shuffle(),true);const after=s.snapshot();
 assert.deepEqual(after.crateObjective,before.crateObjective);assert.deepEqual(getCell(after,'r2c2'),getCell(before,'r2c2'));
 assert.equal(after.steps,before.steps);assert.ok(s.hint());assert.equal(validateSnapshot(after,def),true);
});

test('pre-obstacle v2 balanced and legacy attempts restore byte-identically; retry uses the new map sample',()=>{
 for(const old of [generateGardenLevel('chapter.fruit.intro',7),generateLegacyGardenLevel('chapter.fruit.intro',7)]){
  const storage=disk(),prior=new LocalPlaySession(disk(),[{...old,prerequisiteLevelId:undefined}]);
  prior.start(old.id);prior.submit(prior.hint());const original=prior.snapshot();
  const profile=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();profile.activeRun=original.activeRun;profile.nextRunSequence=2;
  profile.levels['fruit.intro.006']={clears:1,bestScore:9999,bestStars:3};storage.raw=JSON.stringify(profile);const raw=storage.raw;
  const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);assert.deepEqual(app.snapshot().activeRun,original.activeRun);assert.equal(storage.raw,raw);
  assert.deepEqual(app.hint(),prior.hint());assert.deepEqual(app.submit(app.hint()),prior.submit(prior.hint()));
  assert.deepEqual(app.snapshot().activeRun,prior.snapshot().activeRun);
  assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),app.snapshot());
  app.start(old.id);assert.equal(app.snapshot().activeRun.board.rulesVersion,'local-v3');assert.equal(app.snapshot().activeRun.board.crateObjective.remaining,6);
 }
});

test('the isolated crate sample has real wins and defeats without using boosters',()=>{
 const sample=localLevel('fruit.intro.007');let wins=0,losses=0;
 for(let n=1;n<=24;n++){
  const run=new LevelSession(sample.board,(sample.seed^Math.imul(n,0x9E3779B1))>>>0);
  while(run.snapshot().status==='ready')assert.equal(run.submit(bestConnection(run.snapshot(),areAdjacent)||run.hint()).accepted,true);
  const b=run.snapshot();assert.equal(validateSnapshot(b,sample.board),true);
  if(b.status==='won'){wins++;assert.equal(b.crateObjective.remaining,0);}else losses++;
 }
 assert.ok(wins>0&&losses>0,JSON.stringify({wins,losses}));
});
