const test=require('node:test'),assert=require('node:assert/strict');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {getCell,areAdjacent,gravitySegments}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {PLAYTEST_CAMPAIGN:LOCAL_CAMPAIGN,sampleLevel:localLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {generateGardenLevel,generateLegacyGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
function level(extra={}){return{id:'growth.test',rulesVersion:'local-v4',rows:5,cols:5,steps:8,kinds:['red','pink'],inactiveCells:['r4c3','r4c4'],bridgeCells:[],bridgeThreshold:99,
 objectives:[{kind:'red',count:999}],mechanic:{kind:'fruit-growth',plants:[{id:'apple',cell:'r2c2',nutrient:'red',required:2,opens:['r4c3','r4c4']}]},...extra};}
function prepared(def=level()){const b=new LevelSession(def,1).snapshot();for(const c of b.cells)if(c.piece)c.piece.kind='red';return new LevelSession(def,0,b);}
const path=['r1c1','r1c2','r1c3'];
const disk=()=>({raw:null,fail:false,getItem(){return this.raw;},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}});

test('a garden fixture has no ordinary piece, blocks selection and splits gravity independently of crates',()=>{
 const def=level(),s=prepared(def),b=s.snapshot();assert.equal(getCell(b,'r2c2').fixture,'apple');assert.equal(getCell(b,'r2c2').piece,null);
 assert.equal(areAdjacent(b,'r1c1','r2c2'),false);assert.deepEqual(gravitySegments(b).filter(a=>a[0].col===2).map(a=>a.map(c=>c.row)),[[0,1],[3,4]]);
 assert.equal(s.hammer('r2c2').accepted,false);assert.equal(s.submit(['r1c1','r2c2','r3c3']).accepted,false);assert.deepEqual(s.snapshot(),b);
 assert.equal(validateSnapshot(b,def),true);
});

test('only orthogonally adjacent cleared fruit of the configured kind supplies nutrients',()=>{
 const s=prepared();s.submit(['r0c0','r0c1','r1c1']);assert.equal(s.snapshot().mechanic.plants[0].progress,0);
 const b=s.snapshot();for(const id of path)getCell(b,id).piece.kind='pink';const pink=new LevelSession(level(),0,b);pink.submit(path);assert.equal(pink.snapshot().mechanic.plants[0].progress,0);
 const result=s.submit(path);assert.deepEqual(result.mechanicProgress,[{id:'apple',from:0,to:1,required:2,completed:false}]);
 assert.ok(s.snapshot().mechanic.plants[0].opens.every(id=>!getCell(s.snapshot(),id).active));
});

test('special chains count each actual adjacent nutrient once and ignore direct hits without fruit',()=>{
 const def=level();def.mechanic.plants[0].required=9;const b=prepared(def).snapshot();
 getCell(b,'r1c1').piece.effect='vertical';getCell(b,'r1c2').piece.effect='cross';getCell(b,'r1c3').piece.effect='vertical';
 const s=new LevelSession(def,0,b),result=s.submit(['r0c0','r1c1','r1c2']);
 assert.ok(result.triggered.length>=2);assert.equal(s.snapshot().mechanic.plants[0].progress,4);
 const direct=prepared(def).snapshot();for(const c of direct.cells)if(c.piece)c.piece.kind='pink';
 getCell(direct,'r2c0').piece.effect='horizontal';const game=new LevelSession(def,0,direct);game.hammer('r2c0');assert.equal(game.snapshot().mechanic.plants[0].progress,0);
});

test('maturity opens exactly its configured region, fills it immediately and persists stable capped progress',()=>{
 const def=level(),s=prepared(def);s.submit(path);const before=s.snapshot();
 const result=s.submit(path),after=s.snapshot();assert.deepEqual(result.activated,['r4c3','r4c4']);
 assert.deepEqual(after.mechanic.plants[0],{...def.mechanic.plants[0],progress:2,mature:true});
 assert.ok(result.moves.some(m=>m.to==='r4c3'&&m.from===null));assert.ok(after.cells.every(c=>!c.active||c.fixture||c.obstacle||c.piece));
 assert.equal(gravitySegments(after).filter(a=>a[0].col===2).length,2);
 s.submit(path);assert.equal(s.snapshot().mechanic.plants[0].progress,2);assert.equal(validateSnapshot(s.snapshot(),def),true);
 const replay=new LevelSession(def,42,before);assert.deepEqual(replay.submit(path),result);assert.deepEqual(replay.snapshot(),after);
});

test('two plants use independent nutrient kinds, progress and regions; the first mature plant cannot complete the other',()=>{
 const def=level({inactiveCells:['r4c0','r4c1','r4c3','r4c4'],objectives:[{kind:'red',count:3}],mechanic:{kind:'fruit-growth',plants:[
  {id:'apple',cell:'r2c1',nutrient:'red',required:1,opens:['r4c0','r4c1']},{id:'berry',cell:'r2c3',nutrient:'pink',required:1,opens:['r4c3','r4c4']} ]}});
 const s=prepared(def),r=s.submit(['r0c1','r1c2','r2c2']),b=s.snapshot();
 assert.deepEqual(r.activated,['r4c0','r4c1']);assert.deepEqual(b.mechanic.plants.map(p=>p.progress),[1,0]);assert.equal(b.objectives[0].remaining,0);assert.equal(b.status,'ready');
 assert.ok(['r4c3','r4c4'].every(id=>!getCell(b,id).active));
 const fixture=b;for(const id of ['r1c2','r2c2','r3c3'])getCell(fixture,id).piece.kind='pink';
 const right=new LevelSession(def,0,fixture);right.submit(['r1c2','r2c2','r3c3']);assert.equal(right.snapshot().status,'won');
});

test('the last move wins only when color and garden goals are both complete, with defeat checked after refill',()=>{
 for(const adjacent of [true,false]){
  const def=level({steps:1,objectives:[{kind:'red',count:3}]});def.mechanic.plants[0].required=1;
  const s=prepared(def);s.submit(adjacent?path:['r0c0','r0c1','r1c1']);const b=s.snapshot();
  assert.equal(b.objectives[0].remaining,0);assert.equal(b.status,adjacent?'won':'lost');assert.equal(validateSnapshot(b,def),true);
 }
});

test('crate destruction and growth resolve from one immutable clear, without counting the crate or new refill as nutrients',()=>{
 const def=level({obstacles:[{cell:'r1c2',hp:1}],clearCrates:true});def.mechanic.plants[0].required=1;
 const s=prepared(def),r=s.submit(['r0c1','r0c2','r0c3']);assert.equal(r.damagedObstacles[0].remaining,0);assert.equal(s.snapshot().mechanic.plants[0].progress,0);
 assert.ok(getCell(s.snapshot(),'r1c2').piece);assert.equal(s.snapshot().crateObjective.remaining,0);
 s.hammer('r1c2');assert.equal(s.snapshot().mechanic.plants[0].mature,true);assert.equal(s.snapshot().steps,def.steps-1);
});

test('shuffle preserves fixture identity, independent progress and region topology',()=>{
 const def=level(),s=prepared(def);s.submit(path);const before=s.snapshot();assert.equal(s.shuffle(),true);
 assert.deepEqual(s.snapshot().mechanic,before.mechanic);assert.deepEqual(getCell(s.snapshot(),'r2c2'),getCell(before,'r2c2'));
 assert.equal(validateSnapshot(s.snapshot(),def),true);
});

test('the extension hook observes opened and fully refilled terrain before the final outcome is decided',()=>{
 const {fruitGrowthRules}=require('../../temp/gameplay-tests/gameplay/mechanics/fruit/FruitGrowthRules.js');
 const def=level({steps:1,objectives:[{kind:'red',count:3}]});def.mechanic.plants[0].required=1;
 const s=prepared(def),original=fruitGrowthRules.afterRefill;let observed=0;
 try{
  fruitGrowthRules.afterRefill=board=>{observed++;assert.equal(board.status,'ready');assert.equal(board.mechanic.plants[0].mature,true);
   assert.ok(board.mechanic.plants[0].opens.every(id=>getCell(board,id).active&&getCell(board,id).piece));return[];};
  s.submit(path);assert.equal(observed,1);assert.equal(s.snapshot().status,'won');
 }finally{if(original)fruitGrowthRules.afterRefill=original;else delete fruitGrowthRules.afterRefill;}
});

test('strict restoration rejects mismatched mechanics, progress, fixtures and prematurely opened land',()=>{
 const def=level(),original=prepared(def).snapshot();
 const mutations=[b=>delete b.mechanic,b=>b.mechanic.kind='forest-rescue',b=>b.mechanic.plants[0].progress=-1,b=>b.mechanic.plants[0].progress=3,
 b=>b.mechanic.plants[0].mature=true,b=>b.mechanic.plants[0].opens=['r0c0'],b=>getCell(b,'r2c2').fixture='other',b=>delete getCell(b,'r2c2').fixture,
 b=>getCell(b,'r4c3').active=true,b=>getCell(b,'r2c2').piece={id:1,kind:'red'},b=>b.rulesVersion='local-v3',b=>b.mechanic.plants.reverse().push({...b.mechanic.plants[0]})];
 for(const mutate of mutations){const b=JSON.parse(JSON.stringify(original));mutate(b);assert.equal(validateSnapshot(b,def),false);}
 for(const mutate of [d=>d.mechanic.kind='unknown',d=>d.rulesVersion='local-v3',d=>d.mechanic.plants[0].opens=['r0c0'],
 d=>d.mechanic.plants[0].cell='r4c4',d=>d.mechanic.plants[0].required=0,d=>d.mechanic.plants.push({...d.mechanic.plants[0]}),
 d=>d.bridgeCells=['r4c3'],d=>d.obstacles=[{cell:'r2c2',hp:1}]]){const d=level();mutate(d);assert.throws(()=>new LevelSession(d,1));}
});

test('application rollback preserves growth, terrain, inventory and rewards; winning harvest and reload settle once',()=>{
 const def=level({kinds:['red'],steps:4,objectives:[{kind:'red',count:3}]});def.mechanic.plants[0].required=1;
 const play={id:def.id,worldId:'world.fruit',chapterId:'chapter.fruit.intro',defaultThemeId:'fruit',seed:1,board:def,rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[100,99999]};
 const storage=disk(),app=new LocalPlaySession(storage,[play]);app.start(play.id);const before=app.snapshot(),raw=storage.raw;
 storage.fail=true;assert.throws(()=>app.submit(path),/quota/);assert.deepEqual(app.snapshot(),before);assert.equal(storage.raw,raw);storage.fail=false;
 const result=app.submit(path),won=app.snapshot();assert.equal(won.activeRun.board.status,'won');assert.equal(result.victory.conversions.length,3);assert.equal(won.wallet.coins,120);
 assert.deepEqual(new LocalPlaySession(storage,[play]).snapshot(),won);assert.equal(app.submit(path).accepted,false);assert.equal(app.snapshot().wallet.coins,120);
});

test('old balanced and legacy recipes at growth sample IDs restore exact next moves before retry selects new mechanics',()=>{
 for(const stage of [8,9,10])for(const make of [generateGardenLevel,generateLegacyGardenLevel]){
  const old=make('chapter.fruit.intro',stage),previous=new LocalPlaySession(disk(),[{...old,prerequisiteLevelId:undefined}]);previous.start(old.id);previous.submit(previous.hint());
  const storage=disk(),profile=new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot();profile.activeRun=previous.snapshot().activeRun;profile.nextRunSequence=2;
  profile.levels['fruit.intro.'+String(stage-1).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};storage.raw=JSON.stringify(profile);const raw=storage.raw;
  const current=new LocalPlaySession(storage,LOCAL_CAMPAIGN);assert.deepEqual(current.snapshot().activeRun,previous.snapshot().activeRun);assert.equal(storage.raw,raw);
  assert.deepEqual(current.submit(current.hint()),previous.submit(previous.hint()));assert.deepEqual(current.snapshot().activeRun,previous.snapshot().activeRun);
  current.start(old.id);assert.equal(current.snapshot().activeRun.board.rulesVersion,'local-v4');assert.ok(current.snapshot().activeRun.board.mechanic);
 }
});

test('forest and ocean register their own mechanics without fruit plants',()=>{
 for(const theme of ['pet','ocean'])for(const stage of [7,8,9,10,50]){
  const l=localLevel(theme+'.intro.'+String(stage).padStart(3,'0')),s=new LevelSession(l.board,l.seed);
  assert.equal(l.board.mechanic.kind,theme==='pet'?'forest-rescue':'ocean-delivery');assert.equal(s.snapshot().mechanic.plants,undefined);
  assert.equal(validateSnapshot(s.snapshot(),l.board),true);
 }
});

test('all three isolated growth samples can be won without boosters and preserve stable valid snapshots',()=>{
 for(const stage of [8,9,10]){
  const sample=localLevel('fruit.intro.'+String(stage).padStart(3,'0'));let wins=0,losses=0;
  for(let n=1;n<=24;n++){
   const game=new LevelSession(sample.board,(sample.seed^Math.imul(n,0x9E3779B1))>>>0);
   while(game.snapshot().status==='ready')assert.equal(game.submit(growthConnection(game.snapshot(),areAdjacent)||game.hint()).accepted,true);
   const b=game.snapshot();assert.equal(validateSnapshot(b,sample.board),true);
   if(b.status==='won'){wins++;assert.ok(b.mechanic.plants.every(p=>p.mature));}else losses++;
  }
  assert.ok(wins>0&&losses>0,JSON.stringify({stage,wins,losses}));
 }
});
