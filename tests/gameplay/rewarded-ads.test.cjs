const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {RewardedAdService}=require('../../temp/gameplay-tests/gameplay/application/RewardedAds.js');
const {WechatRewardedAds}=require('../../temp/gameplay-tests/gameplay/platform/WechatRewardedAds.js');
const {STAMINA}=require('../../temp/gameplay-tests/gameplay/application/Stamina.js');
function fixture(goal=6){const values=new Map(),disk={fail:false,getItem:k=>values.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');values.set(k,v);}};
 const clock={now:Date.parse('2026-11-13T04:00:00Z')},levels=Array.from({length:9},(_,i)=>{const id='fruit.intro.'+String(i+1).padStart(3,'0');return{id,worldId:'world.fruit',chapterId:'chapter.fruit.intro',seed:1,defaultThemeId:'fruit',starScores:[200,400],rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},board:{id,rulesVersion:'local-v5',rows:4,cols:4,steps:1,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:goal}]}};});
 const source={opening:levels,resolve:id=>levels.find(l=>l.id===id),stamina:true},app=new LocalPlaySession(disk,source,()=>clock.now),p=app.snapshot();
 for(const l of levels.slice(0,8))p.levels[l.id]={clears:1,bestScore:500,bestStars:3};disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 return{app,disk,clock,source,id:levels[8].id};}
const path=['r0c0','r0c1','r0c2'];
const lose=f=>{f.app.start(f.id);f.app.submit(path);assert.equal(f.app.settlement().outcome,'lost');};
function deadEndDefeat(){
 const f=fixture(1000),level=f.source.opening[8];
 Object.assign(level.board,{rows:3,cols:3,kinds:['red','pink','yellow','green','purple','orange']});
 f.app=new LocalPlaySession(f.disk,f.source,()=>f.clock.now);f.app.start(f.id);f.app.submit(f.app.hint());
 assert.equal(f.app.snapshot().activeRun.board.status,'lost');assert.equal(f.app.hint(),null);
 return f;
}
test('a watched continuation repairs a terminal dead board before saving and remains playable after reload',async()=>{
 const f=deadEndDefeat(),before=f.app.snapshot().activeRun;let shown=0;
 const service=new RewardedAdService({platform:'test',available:()=>true,show:async()=>{shown++;return 'completed';}});
 assert.equal(await service.watch(f.app,'continue'),'granted');assert.equal(shown,1);
 const after=f.app.snapshot().activeRun;
 assert.equal(after.board.steps,3);assert.equal(after.board.turn,before.board.turn);assert.equal(after.board.score,before.board.score);
 assert.deepEqual(after.board.objectives,before.board.objectives);assert.equal(after.context.runId,before.context.runId);
 assert.ok(f.app.hint());assert.equal(f.app.canContinueWithAd(),false);assert.equal(f.app.snapshot().adRewards.pending,undefined);
 const restored=new LocalPlaySession(f.disk,f.source,()=>f.clock.now);
 assert.deepEqual(restored.snapshot(),f.app.snapshot());assert.equal(restored.submit(restored.hint()).accepted,true);
});
test('dead-board continuation retries the same completed video after a storage failure without replay or double reward',async()=>{
 const f=deadEndDefeat();let shown=0;
 const service=new RewardedAdService({platform:'test',available:()=>true,show:async()=>{shown++;f.disk.fail=true;return 'completed';}});
 assert.equal(await service.watch(f.app,'continue'),'save-failed');const before=f.app.snapshot(),raw=f.disk.getItem(LOCAL_PLAY_SAVE_KEY);
 assert.equal(service.hasEarnedReward('continue',f.app),true);
 assert.equal(await service.watch(f.app,'continue'),'save-failed');assert.deepEqual(f.app.snapshot(),before);assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 f.disk.fail=false;assert.equal(await service.watch(f.app,'continue'),'granted');assert.equal(shown,1);
 assert.equal(f.app.snapshot().activeRun.board.steps,3);assert.ok(f.app.hint());assert.equal(service.hasEarnedReward('continue',f.app),false);
});
test('continuation deadlock repair uses an unfrozen path and preserves the frozen pieces',()=>{
 const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
 const covered=['r0c1','r0c2','r1c0','r1c1','r1c2'];
 const definition={id:'ice.ad.retry',rulesVersion:'local-v7',rows:3,cols:3,steps:1,kinds:['red','pink','yellow','green'],
  inactiveCells:[],bridgeCells:[],bridgeThreshold:99,freezeIce:true,covers:covered.map(cell=>({cell,hp:1})),objectives:[{kind:'red',count:1000}]};
 const lost=new LevelSession(definition,1).snapshot();lost.steps=0;lost.turn=1;lost.status='lost';
 for(const cell of lost.cells)cell.piece.kind=definition.kinds[(cell.row+2*cell.col)%4];
 assert.equal(validateSnapshot(lost,definition),true);const before=covered.map(id=>lost.cells.find(c=>c.id===id));
 const game=new LevelSession(definition,1,lost);assert.equal(game.hint(),null);
 game.random.shuffle=()=>{};game.continueWithAd(3);
 assert.equal(validateSnapshot(game.snapshot(),definition),true);assert.ok(game.hint());
 assert.deepEqual(covered.map(id=>game.snapshot().cells.find(c=>c.id===id)),before);
 assert.ok(game.hint().every(id=>!covered.includes(id)));
});
test('pending defeat, continuation and victory are one saved run; gifted spare moves do not create bonus points',()=>{
 const f=fixture();lose(f);const failed=f.app.snapshot().activeRun,balance=f.app.snapshot().wallet.coins;
 assert.equal(failed.settlement,null);assert.equal(f.app.staminaStatus().lives,5);assert.equal(f.app.canContinueWithAd(),true);
 const token=f.app.prepareAdReward('continue'),saved=f.app.snapshot();f.disk.fail=true;assert.throws(()=>f.app.redeemAdReward(token),/quota/);assert.deepEqual(f.app.snapshot(),saved);f.disk.fail=false;
 assert.equal(f.app.redeemAdReward(token),true);assert.equal(f.app.redeemAdReward(token),false);const ready=f.app.snapshot().activeRun;
 assert.equal(ready.context.runId,failed.context.runId);assert.deepEqual(ready.board.cells,failed.board.cells);assert.equal(ready.board.randomState,failed.board.randomState);assert.equal(ready.board.steps,3);
 assert.deepEqual(new LocalPlaySession(f.disk,f.source,()=>f.clock.now).snapshot(),f.app.snapshot());f.app.submit(path);
 assert.equal(f.app.settlement().outcome,'won');assert.equal(f.app.settlement().score,300);assert.equal(f.app.snapshot().activeRun.board.discardedSteps,2);
 assert.equal(f.app.snapshot().activeRun.board.victoryBonus.spentSteps,0);assert.equal(f.app.staminaStatus().lives,5);assert.equal(f.app.snapshot().wallet.coins,balance+120);
 assert.equal(f.app.snapshot().features.daily.completed,1);assert.equal(f.app.snapshot().features.daily.wins,1);
});
test('continued defeat charges once, cannot continue again, survives reload, and cannot replay rewards',()=>{
 const f=fixture(99);lose(f);const token=f.app.prepareAdReward('continue');f.app.redeemAdReward(token);
 for(let n=0;n<3;n++)f.app.submit(path);assert.equal(f.app.canContinueWithAd(),false);assert.throws(()=>f.app.prepareAdReward('continue'));
 assert.equal(f.app.finalizeLoss(),false);assert.equal(f.app.staminaStatus().lives,4);assert.equal(f.app.settlement().coins,0);
 assert.equal(f.app.snapshot().features.daily.completed,1);assert.deepEqual(new LocalPlaySession(f.disk,f.source,()=>f.clock.now).snapshot(),f.app.snapshot());
});
test('five terminal losses gate new attempts; resume stays valid; recovery works offline, caps at five and resists rollback',()=>{
 const f=fixture(99);for(let n=0;n<5;n++){lose(f);f.app.finalizeLoss();}const before=f.app.snapshot();assert.equal(f.app.staminaStatus().lives,0);assert.throws(()=>f.app.start(f.id),/体力不足/);assert.deepEqual(f.app.snapshot(),before);
 f.clock.now+=STAMINA.recoveryMs;assert.equal(f.app.staminaStatus().lives,1);f.app.start(f.id);const ready=f.app.snapshot();assert.deepEqual(new LocalPlaySession(f.disk,f.source,()=>f.clock.now).snapshot(),ready);
 f.app.submit(path);f.app.finalizeLoss();assert.equal(f.app.staminaStatus().lives,0);f.clock.now-=86400000;assert.equal(f.app.staminaStatus().lives,0);
 f.clock.now+=86400000+10*STAMINA.recoveryMs;assert.equal(f.app.staminaStatus().lives,5);
});
test('stamina ads have daily limits, cancel and failed writes do not consume claims, and rollover cannot be rolled back',()=>{
 const f=fixture(99);lose(f);f.app.finalizeLoss();const token=f.app.prepareAdReward('stamina');f.app.cancelAdReward(token);assert.equal(f.app.staminaStatus().adRemaining,5);
 for(let n=0;n<5;n++){if(f.app.staminaStatus().lives===5){lose(f);f.app.finalizeLoss();}const t=f.app.prepareAdReward('stamina');f.app.redeemAdReward(t);assert.equal(f.app.redeemAdReward(t),false);}
 assert.equal(f.app.staminaStatus().adRemaining,0);lose(f);f.app.finalizeLoss();assert.throws(()=>f.app.prepareAdReward('stamina'));
 f.clock.now+=86400000;lose(f);f.app.finalizeLoss();const t=f.app.prepareAdReward('stamina');f.app.redeemAdReward(t);assert.equal(f.app.staminaStatus().adRemaining,4);
 f.clock.now-=86400000;assert.equal(f.app.staminaStatus().adRemaining,4);
});
test('completion proof survives a save retry in the runtime without playing a second video; concurrent requests are rejected',async()=>{
 const f=fixture(99);lose(f);f.app.finalizeLoss();let shown=0,done,started;const ready=new Promise(r=>started=r);
 const service=new RewardedAdService({platform:'test',available:()=>true,show:()=>{shown++;started();return new Promise(r=>done=r);}});
 const request=service.watch(f.app,'stamina');assert.equal(await service.watch(f.app,'stamina'),'busy');await ready;f.disk.fail=true;done('completed');assert.equal(await request,'save-failed');assert.equal(f.app.staminaStatus().lives,4);f.disk.fail=false;
 assert.equal(await service.watch(f.app,'stamina'),'granted');assert.equal(shown,1);assert.equal(f.app.staminaStatus().lives,5);assert.equal(f.app.staminaStatus().adRemaining,4);
});
test('new-player protection does not consume lives; restarting after a real operation costs one outside protection',()=>{
 const f=fixture(99),p=f.app.snapshot();p.levels={};delete p.campHome;f.disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));lose(f);f.app.finalizeLoss();assert.equal(f.app.staminaStatus().lives,5);
 const g=fixture(99);const level=g.source.opening[8];level.board.steps=3;g.app=new LocalPlaySession(g.disk,g.source,()=>g.clock.now);g.app.start(g.id);g.app.submit(path);g.app.start(g.id);assert.equal(g.app.staminaStatus().lives,4);
});
function sdk(){let close,error;const v={loads:0,shows:0,onClose:f=>close=f,offClose:f=>{if(close===f)close=null},onError:f=>error=f,offError:f=>{if(error===f)error=null},load(){this.loads++;return Promise.resolve()},show(){this.shows++;return Promise.resolve()}};return{v,api:{createRewardedVideoAd:()=>v},close:r=>close?.(r),error:()=>error?.({errCode:1004}),listener:()=>close,errorListener:()=>error};}
test('WeChat adapter requires explicit completed close, removes listeners and serializes shared advertising units',async()=>{
 const s=sdk(),p=new WechatRewardedAds(s.api,{stamina:'adunit-real123',continue:'adunit-real123'});let request=p.show('stamina');await new Promise(r=>setImmediate(r));assert.equal(await p.show('continue'),'busy');const duplicate=s.listener();s.close({isEnded:true});assert.equal(await request,'completed');duplicate({isEnded:true});assert.equal(s.listener(),null);
 for(const result of [undefined,{},{isEnded:false}]){request=p.show('continue');await new Promise(r=>setImmediate(r));s.close(result);assert.equal(await request,'cancelled');}
 request=p.show('stamina');await new Promise(r=>setImmediate(r));s.error();assert.equal(await request,'failed');assert.equal(s.listener(),null);
 assert.equal(new WechatRewardedAds(s.api,{}).available('stamina'),false);
});
test('a cache miss retries load/show once, and failed reload or second show never grants rewards',async()=>{
 for(const failing of ['load','show']){
  const s=sdk();s.v.show=()=>{s.v.shows++;return Promise.reject(Error('not ready'));};
  if(failing==='load')s.v.load=()=>{s.v.loads++;return Promise.reject(Error('network'));};
  const p=new WechatRewardedAds(s.api,{stamina:'adunit-real123'});assert.equal(await p.show('stamina'),'failed');
  assert.equal(s.v.shows,failing==='load'?1:2);assert.equal(s.listener(),null);
 }
});
test('availability checks do not create a video; first show shares one SDK instance and retries at most once',async()=>{
 const s=sdk();let created=0;s.api.createRewardedVideoAd=()=>{created++;return s.v;};
 s.v.show=()=>{s.v.shows++;if(s.v.shows===1){s.error();return Promise.reject(Error('not ready'));}return Promise.resolve();};
 const p=new WechatRewardedAds(s.api,{stamina:'adunit-real123',continue:'adunit-real123'});assert.equal(p.available('stamina'),true);assert.equal(p.available('continue'),true);assert.equal(created,0);assert.equal(s.v.loads,0);
 const request=p.show('continue');await new Promise(r=>setImmediate(r));assert.equal(s.v.shows,2);assert.equal(s.v.loads,1);
 assert.equal(created,1);
 s.close({isEnded:true});assert.equal(await request,'completed');assert.equal(s.listener(),null);
});

test('full stamina and exhausted daily claims cannot create or load a video or issue a reward token',async()=>{
 for(const reason of ['full','quota','natural-recovery']){
  const f=fixture(99);if(reason!=='full'){lose(f);f.app.finalizeLoss();}
  if(reason==='quota'){const p=f.app.snapshot();p.adRewards={version:1,nextSequence:1,staminaDay:f.app.featureStatus().day,staminaClaims:STAMINA.dailyAds};f.disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));}
  if(reason==='natural-recovery')f.clock.now+=STAMINA.recoveryMs;
  const before=f.app.snapshot(),native=sdk();let creates=0;native.api.createRewardedVideoAd=()=>{creates++;return native.v;};
  const service=new RewardedAdService(new WechatRewardedAds(native.api,{stamina:'adunit-real123'}));
  assert.equal(await service.prepare('stamina',f.app),false,reason);assert.equal(await service.watch(f.app,'stamina'),'unavailable',reason);
  assert.equal(creates,0,reason);assert.equal(native.v.loads,0,reason);assert.equal(native.v.shows,0,reason);assert.deepEqual(f.app.snapshot(),before,reason);
 }
});

test('full stamina does not block the separate continuation placement',async()=>{
 const f=fixture(99);lose(f);assert.equal(f.app.staminaStatus().lives,5);
 const native=sdk();let creates=0;native.api.createRewardedVideoAd=()=>{creates++;return native.v;};
 const service=new RewardedAdService(new WechatRewardedAds(native.api,{stamina:'adunit-real123',continue:'adunit-real123'}));
 assert.equal(await service.prepare('stamina',f.app),false);assert.equal(creates,0);
 assert.equal(await service.prepare('continue',f.app),true);assert.equal(creates,1);assert.equal(native.v.loads,1);assert.equal(native.v.shows,0);
});

test('leaving an unclaimed continuation after a failed save cannot block later stamina advertisements',async()=>{
 const f=fixture(99);lose(f);let shown=0;const service=new RewardedAdService({platform:'test',available:()=>true,show:async()=>{shown++;f.disk.fail=true;return 'completed';}});
 assert.equal(await service.watch(f.app,'continue'),'save-failed');f.disk.fail=false;f.app.finalizeLoss();assert.equal(f.app.staminaStatus().lives,4);
 service.provider.show=async()=>{shown++;return 'completed';};assert.equal(await service.watch(f.app,'stamina'),'granted');assert.equal(shown,2);assert.equal(f.app.staminaStatus().lives,5);
 assert.equal(f.app.snapshot().activeRun.board.adSteps,undefined);
});

test('pending defeat and reload do not debit; confirmed abandonment saves the debit and final result atomically once',()=>{
 const f=fixture(99);f.app.start(f.id);const opening=f.app.snapshot();f.disk.fail=true;assert.throws(()=>f.app.submit(path),/quota/);assert.deepEqual(f.app.snapshot(),opening);f.disk.fail=false;
 f.app.submit(path);assert.equal(f.app.staminaStatus().lives,5);assert.equal(f.app.snapshot().activeRun.lifeDebit,undefined);
 assert.equal(new LocalPlaySession(f.disk,f.source,()=>f.clock.now).staminaStatus().lives,5);const pending=f.app.snapshot();
 f.disk.fail=true;assert.throws(()=>f.app.finalizeLoss(),/quota/);assert.deepEqual(f.app.snapshot(),pending);f.disk.fail=false;
 assert.equal(f.app.finalizeLoss(),true);assert.equal(f.app.snapshot().activeRun.lifeDebit,1);assert.equal(f.app.staminaStatus().lives,4);
 f.app.finalizeLoss();assert.equal(new LocalPlaySession(f.disk,f.source,()=>f.clock.now).staminaStatus().lives,4);
});
test('legacy ready and pending-defeat runs adopt life accounting without changing their board, seed or rewards',()=>{
 for(const pending of [false,true]){const f=fixture(99);f.app.start(f.id);if(pending)f.app.submit(path);const p=f.app.snapshot(),before=structuredClone(p.activeRun.board);
  delete p.activeRun.context.life;delete p.activeRun.lifeDebit;delete p.stamina;
  if(pending)p.activeRun.context.life={version:1,protected:false};
  if(pending)p.stamina={version:1,lives:5,recoveryAt:f.clock.now,lastAt:f.clock.now};
  f.disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const app=new LocalPlaySession(f.disk,f.source,()=>f.clock.now);
  assert.deepEqual(app.snapshot().activeRun.board,before);assert.deepEqual(app.snapshot().activeRun.context.rewards,p.activeRun.context.rewards);assert.equal(app.snapshot().activeRun.context.runId,p.activeRun.context.runId);
  assert.equal(app.staminaStatus().lives,5);if(!pending)app.submit(path);assert.equal(app.staminaStatus().lives,5);app.finalizeLoss();assert.equal(app.staminaStatus().lives,4);
  assert.deepEqual(new LocalPlaySession(f.disk,f.source,()=>f.clock.now).snapshot(),app.snapshot());
 }
});
test('older already-debited pending runs refund once on victory; unpaid runs never mint a life',()=>{
 const f=fixture();lose(f);const old=f.app.snapshot();old.stamina.lives=4;old.activeRun.lifeDebit=1;f.disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(old));
 const token=f.app.prepareAdReward('continue');f.app.redeemAdReward(token);f.clock.now+=STAMINA.recoveryMs;f.app.submit(path);
 assert.equal(f.app.staminaStatus().lives,5);assert.equal(f.app.snapshot().activeRun.lifeRefunded,true);const won=f.app.snapshot();f.app.settlement();assert.deepEqual(new LocalPlaySession(f.disk,f.source,()=>f.clock.now).snapshot(),won);
 const g=fixture();g.app.start(g.id);const p=g.app.snapshot();p.stamina.lives=0;g.disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));g.app.submit(path);assert.equal(g.app.snapshot().activeRun.lifeDebit,undefined);
 g.app.redeemAdReward(g.app.prepareAdReward('continue'));g.app.submit(path);assert.equal(g.app.staminaStatus().lives,0);assert.equal(g.app.snapshot().activeRun.lifeRefunded,undefined);
});
test('cancelled and failed continuation videos preserve the pending run and its life until abandonment',async()=>{
 for(const outcome of ['cancelled','failed','unavailable']){
  const f=fixture(99);lose(f);const board=f.app.snapshot().activeRun.board;
  const s=new RewardedAdService({platform:'test',available:()=>true,show:async()=>outcome});
  assert.equal(await s.watch(f.app,'continue'),outcome);assert.equal(f.app.staminaStatus().lives,5);
  assert.deepEqual(f.app.snapshot().activeRun.board,board);assert.equal(f.app.canContinueWithAd(),true);
  f.app.finalizeLoss();assert.equal(f.app.staminaStatus().lives,4);assert.equal(f.app.canContinueWithAd(),false);
 }
});
test('preflight shares a native load, caches successful inventory, and never shows or rewards a video',async()=>{
 const s=sdk();let done;s.v.load=()=>{s.v.loads++;return new Promise(resolve=>done=resolve);};
 const p=new WechatRewardedAds(s.api,{stamina:'adunit-real123',continue:'adunit-real123'});
 const a=p.prepare('continue'),b=p.prepare('stamina');assert.equal(s.v.loads,1);assert.equal(s.v.shows,0);done();
 assert.deepEqual(await Promise.all([a,b]),[true,true]);assert.equal(await p.prepare('continue'),true);assert.equal(s.v.loads,1);assert.equal(s.errorListener(),null);
 const show=p.show('continue');await new Promise(r=>setImmediate(r));s.close({isEnded:false});assert.equal(await show,'cancelled');
 const next=p.prepare('continue');assert.equal(s.v.loads,2);done();assert.equal(await next,true);
});
test('SDK no-fill and creation errors fail preflight, remove listeners and allow a later retry',async()=>{
 const s=sdk();s.v.load=()=>{s.v.loads++;s.error();return Promise.reject(Error('no fill'));};
 const p=new WechatRewardedAds(s.api,{continue:'adunit-real123'});assert.equal(await p.prepare('continue'),false);assert.equal(s.v.shows,0);assert.equal(s.errorListener(),null);
 s.v.load=()=>{s.v.loads++;return Promise.resolve();};assert.equal(await p.prepare('continue'),true);assert.equal(s.v.loads,2);
 const q=new WechatRewardedAds({createRewardedVideoAd:()=>{throw Error('unsupported');}},{continue:'adunit-real123'});assert.equal(await q.prepare('continue'),false);
});
test('an unresponsive SDK load has a bounded preflight and cleans up its callbacks',async()=>{
 const s=sdk();s.v.load=()=>new Promise(()=>{});const p=new WechatRewardedAds(s.api,{continue:'adunit-real123'},10);
 assert.equal(await p.prepare('continue'),false);assert.equal(s.errorListener(),null);assert.equal(s.v.shows,0);
});
test('unavailable inventory cannot issue an ad token or modify the saved run before explicit defeat settlement',async()=>{
 const f=fixture(99);lose(f);const before=f.app.snapshot();let shows=0;
 const s=new RewardedAdService({platform:'test',available:()=>true,prepare:async()=>false,show:async()=>{shows++;return 'completed';}});
 assert.equal(await s.prepare('continue',f.app),false);assert.equal(await s.watch(f.app,'continue'),'unavailable');assert.equal(shows,0);assert.deepEqual(f.app.snapshot(),before);
 f.app.finalizeLoss();assert.equal(f.app.staminaStatus().lives,4);f.app.finalizeLoss();assert.equal(f.app.staminaStatus().lives,4);
});
test('completed proof remains claimable without inventory; an old-run proof cannot advertise a new continuation',async()=>{
 for(const abandon of [false,true]){const f=fixture(99);lose(f);let available=true,shows=0;
  const s=new RewardedAdService({platform:'test',available:()=>available,prepare:async()=>available,show:async()=>{shows++;f.disk.fail=true;return 'completed';}});
  assert.equal(await s.watch(f.app,'continue'),'save-failed');f.disk.fail=false;available=false;
  if(abandon){f.app.finalizeLoss();f.app.start(f.id);f.app.submit(path);assert.equal(await s.prepare('continue',f.app),false);assert.equal(s.hasEarnedReward('continue',f.app),false);}
  else{assert.equal(await s.prepare('continue',f.app),true);assert.equal(await s.watch(f.app,'continue'),'granted');assert.equal(f.app.snapshot().activeRun.board.steps,3);}
  assert.equal(shows,1);
 }
});
