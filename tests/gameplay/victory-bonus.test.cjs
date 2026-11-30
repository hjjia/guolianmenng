const test=require('node:test'),assert=require('node:assert/strict');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const level=(extra={})=>({id:'harvest.test',rulesVersion:'local-v2',rows:5,cols:5,steps:20,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:3}],...extra});
const path=['r0c0','r0c1','r0c2'];
const catalog=board=>[{id:board.id,worldId:'orchard',chapterId:'sprouts',defaultThemeId:'fruit',seed:17,board,
 rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[1000,2000]}];
const storage=()=>({raw:null,writes:0,fail:false,getItem(){return this.raw},setItem(key,value){assert.equal(key,LOCAL_PLAY_SAVE_KEY);if(this.fail)throw Error('quota');this.raw=value;this.writes++}});

test('spare steps reserve distinct ordinary targets, spend every move and score each cleared piece once',()=>{
 const config=level(),game=new LevelSession(config,83);game.submit(path);const opening=game.snapshot();
 const plan=game.finishVictory(),final=game.snapshot();
 assert.equal(plan.conversions.length,19);assert.deepEqual(plan.conversions.map(c=>c.remaining),Array.from({length:19},(_,i)=>18-i));
 assert.equal(new Set(plan.conversions.map(c=>c.target)).size,19);assert.ok(plan.conversions.every(c=>['horizontal','vertical'].includes(c.effect)));
 const cleared=plan.waves.flatMap(w=>w.cleared);assert.equal(new Set(cleared).size,cleared.length);
 assert.equal(plan.score,plan.waves.reduce((s,w)=>s+w.score,0));assert.equal(final.score,opening.score+plan.score);
 assert.equal(final.steps,0);assert.equal(final.turn,1);assert.deepEqual(final.victoryBonus,{spentSteps:19,score:plan.score});
 assert.ok(final.cells.every(c=>c.active&&c.piece&&!c.piece.effect));assert.ok(validateSnapshot(final,config));
 assert.equal(game.finishVictory(),null);assert.deepEqual(game.snapshot(),final);
});

test('zero spare moves still trigger existing specials with the original range and bonus score',()=>{
 const config=level({steps:1}),base=new LevelSession(config,9).snapshot();base.cells.find(c=>c.id==='r4c4').piece.effect='burst';
 const game=new LevelSession(config,9,base);game.submit(path);const plan=game.finishVictory();
 assert.deepEqual(plan.conversions,[]);assert.equal(plan.waves.length,1);assert.equal(plan.waves[0].cleared.length,6);
 assert.deepEqual(plan.waves[0].triggered,[{cell:'r4c4',effect:'burst'}]);assert.equal(plan.score,1750);
 assert.equal(game.snapshot().score,1900);assert.ok(validateSnapshot(game.snapshot(),config));
});

test('specials created by the winning connection participate in the finale and deterministic reload keeps the plan',()=>{
 const config=level(),first=new LevelSession(config,38),saved=first.snapshot(),second=new LevelSession(config,0,saved);
 const six=['r0c0','r0c1','r0c2','r0c3','r0c4','r1c4'];
 const move=first.submit(six);second.submit(six);assert.equal(move.generated.length,1);
 const plan=first.finishVictory();assert.deepEqual(second.finishVictory(),plan);
 const generated=move.generated[0];assert.equal(plan.opening.cells.find(c=>c.id===generated.target).piece.effect,generated.effect);
 assert.ok(plan.waves.flatMap(w=>w.triggered).some(t=>t.cell===generated.target&&t.effect===generated.effect));
 assert.ok(!plan.conversions.some(c=>c.target===generated.target));assert.deepEqual(first.snapshot(),second.snapshot());
});

test('excess spare steps cannot stall a full-special board or reuse targets',()=>{
 const config=level({steps:80}),game=new LevelSession(config,31);game.submit(path);const plan=game.finishVictory();
 assert.equal(plan.conversions.length,79);assert.equal(plan.conversions.filter(c=>c.target).length,25);
 assert.equal(plan.conversions.filter(c=>!c.target).length,54);assert.equal(game.snapshot().steps,0);
 assert.ok(validateSnapshot(game.snapshot(),config));
});

test('victory bonus, final stars, rewards and the refilled board commit once; failed writes and reload cannot duplicate them',()=>{
 const store=storage(),config=level(),app=new LocalPlaySession(store,catalog(config));app.start(config.id);
 const before=app.snapshot(),raw=store.raw,writes=store.writes;store.fail=true;
 assert.throws(()=>app.submit(path),/quota/);assert.deepEqual(app.snapshot(),before);assert.equal(store.raw,raw);
 store.fail=false;const result=app.submit(path),after=app.snapshot();assert.ok(result.victory);
 assert.equal(store.writes,writes+1);assert.equal(after.activeRun.settlement.score,after.activeRun.board.score);
 assert.equal(after.activeRun.settlement.stars,3);assert.equal(after.wallet.coins,140);assert.equal(after.character.experience,30);
 assert.deepEqual(new LocalPlaySession(store,catalog(config)).snapshot(),after);
 assert.equal(app.submit(path).accepted,false);assert.deepEqual(app.snapshot(),after);assert.equal(store.writes,writes+1);
});

test('defeats and historical rules do not run a harvest; malformed bonus bookkeeping is rejected',()=>{
 const config=level(),game=new LevelSession(config,13);assert.equal(game.finishVictory(),null);game.submit(path);game.finishVictory();
 const final=game.snapshot();for(const bad of [{spentSteps:-1,score:0},{spentSteps:18,score:0},{spentSteps:19,score:-1},{spentSteps:19,score:final.score+1}]){
  assert.equal(validateSnapshot({...final,victoryBonus:bad},config),false);
 }
 const oldConfig=level({rulesVersion:undefined}),old=new LevelSession(oldConfig,13);old.submit(path);
 const won=old.snapshot();assert.equal(old.finishVictory(),null);assert.deepEqual(old.snapshot(),won);
 const lostConfig=level({steps:1,objectives:[{kind:'red',count:99}]}),lost=new LevelSession(lostConfig,13);lost.submit(path);
 assert.equal(lost.snapshot().status,'lost');assert.equal(lost.finishVictory(),null);
});
