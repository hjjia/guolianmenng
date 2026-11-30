const test=require('node:test'),assert=require('node:assert/strict');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {getCell,gravitySegments}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const definition=(extra={})=>({id:'ice.test',rulesVersion:'local-v5',rows:5,cols:5,steps:3,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,
 objectives:[{kind:'red',count:3}],covers:[{cell:'r1c2',hp:2}],clearIce:true,...extra});
const path=['r1c1','r1c2','r1c3'];

test('ice does not block input or gravity, stays on its terrain and requires separate hits',()=>{
 const def=definition(),game=new LevelSession(def,2),before=game.snapshot();
 assert.equal(gravitySegments(before).filter(s=>s[0].col===2).length,1);
 const result=game.submit(path),after=game.snapshot();
 assert.deepEqual(result.damagedCovers,[{cell:'r1c2',before:2,remaining:1}]);
 assert.equal(after.objectives[0].remaining,0);assert.equal(after.status,'ready');
 assert.equal(getCell(after,'r1c2').cover.hp,1);assert.notEqual(getCell(after,'r1c2').piece.id,getCell(before,'r1c2').piece.id);
 assert.equal(after.iceObjective.remaining,1);assert.ok(validateSnapshot(after,def));
 const restored=new LevelSession(def,999,after);
 assert.deepEqual(restored.submit(path),game.submit(path));assert.deepEqual(restored.snapshot(),game.snapshot());
 assert.equal(game.snapshot().status,'won');assert.equal(game.snapshot().iceObjective.remaining,0);
});

test('adjacent clears and shuffle leave ice intact; hammer and chained effects damage it once',()=>{
 const def=definition({steps:20,objectives:[{kind:'red',count:999}]}),game=new LevelSession(def,1);
 game.submit(['r0c0','r0c1','r0c2']);assert.equal(getCell(game.snapshot(),'r1c2').cover.hp,2);
 game.shuffle();assert.equal(getCell(game.snapshot(),'r1c2').cover.hp,2);
 const b=game.snapshot();getCell(b,'r1c0').piece.effect='horizontal';getCell(b,'r1c4').piece.effect='horizontal';
 const chain=new LevelSession(def,0,b),r=chain.hammer('r1c0');
 assert.ok(r.triggered.length>=2);assert.deepEqual(r.damagedCovers,[{cell:'r1c2',before:2,remaining:1}]);
 assert.equal(chain.snapshot().steps,b.steps);chain.hammer('r1c2');assert.equal(chain.snapshot().iceObjective.remaining,0);
});

test('the final move wins only if the last ice layer and collection goals are both complete',()=>{
 for(const hp of [1,2]){
  const def=definition({steps:1,covers:[{cell:'r1c2',hp}]}),game=new LevelSession(def,1);game.submit(path);
  assert.equal(game.snapshot().status,hp===1?'won':'lost');assert.ok(validateSnapshot(game.snapshot(),def));
 }
});

test('invalid cover definitions and forged ice state are rejected',()=>{
 for(const extra of [{rulesVersion:'local-v4'},{covers:[{cell:'r9c9',hp:1}]},{covers:[{cell:'r1c2',hp:3}]},
  {covers:[{cell:'r1c2',hp:1},{cell:'r1c2',hp:2}]},{inactiveCells:['r1c2']},{obstacles:[{cell:'r1c2',hp:1}]},{covers:[]}])
  assert.throws(()=>new LevelSession(definition(extra),1));
 const def=definition(),saved=new LevelSession(def,1).snapshot();
 for(const mutate of [b=>getCell(b,'r1c2').cover.hp=3,b=>getCell(b,'r0c0').cover={kind:'ice',hp:1},
  b=>b.iceObjective.remaining=0,b=>b.iceObjective.required=2,b=>b.rulesVersion='local-v3']){
  const b=JSON.parse(JSON.stringify(saved));mutate(b);assert.equal(validateSnapshot(b,def),false);
 }
});

test('winning ice hit, booster inventory and reward roll back together on failed storage',()=>{
 let raw=null,fail=false;const disk={getItem:()=>raw,setItem:(k,v)=>{if(fail)throw Error('quota');raw=v;}};
 const board=definition({covers:[{cell:'r1c2',hp:1}]}),play={id:board.id,worldId:'world.fruit',chapterId:'chapter.fruit.intro',defaultThemeId:'fruit',seed:1,
  board,rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[100,9999]};
 const app=new LocalPlaySession(disk,[play]);app.start(board.id);const before=app.snapshot(),bytes=raw;
 fail=true;assert.throws(()=>app.submit(path),/quota/);assert.deepEqual(app.snapshot(),before);assert.equal(raw,bytes);fail=false;
 app.submit(path);const won=app.snapshot();assert.equal(won.wallet.coins,120);assert.equal(won.activeRun.board.iceObjective.remaining,0);
 assert.deepEqual(new LocalPlaySession(disk,[play]).snapshot(),won);assert.equal(app.submit(path).accepted,false);assert.equal(app.snapshot().wallet.coins,120);
});
