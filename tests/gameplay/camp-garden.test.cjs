const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {validCampGarden}=require('../../temp/gameplay-tests/gameplay/application/CampGarden.js');
const {ownedGrowthItems}=require('../../temp/gameplay-tests/ui/gameplay/GrowthInventoryData.js');
function fixture(){
 const values=new Map(),disk={fail:false,writes:0,getItem:k=>values.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');values.set(k,v);this.writes++;}};
 const levels=['fruit.intro.001','fruit.intro.002','fruit.intro.003','pet.intro.001','ocean.intro.001','fruit.intro.004','fruit.intro.005'].map(id=>({id,worldId:'world.'+id.split('.')[0],chapterId:'chapter.'+id.split('.').slice(0,2).join('.'),defaultThemeId:id.split('.')[0],seed:1,starScores:[100,200],rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},board:{id,rulesVersion:'local-v7',rows:3,cols:3,steps:5,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:3}]}}));
 let now=7_200_000_000_000;const clock=()=>now,app=new LocalPlaySession(disk,levels,clock);
 const win=id=>{app.start(id);app.submit(app.hint());assert.equal(app.settlement().outcome,'won');};
 const act=(action,plot=-1)=>app.campGardenAction(action,plot,app.campGardenStatus().revision);
 const open=()=>{win(levels[0].id);app.inviteCampFox(app.campHomeStatus().revision);};
 return {app,disk,levels,clock,win,act,open,advance:ms=>{now+=ms;}};
}
test('garden browse is read only and starter is granted once after invitation',()=>{
 const f=fixture();assert.equal(f.act('seeds'),false);f.open();const raw=f.disk.getItem(LOCAL_PLAY_SAVE_KEY),writes=f.disk.writes;
 for(let i=0;i<3;i++)assert.equal(f.app.campGardenStatus().pendingSeeds,3);
 assert.equal(f.disk.writes,writes);assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 assert.equal(f.act('seeds'),true);assert.equal(f.app.campGardenStatus().seeds,3);
 assert.equal(f.app.campGardenAction('seeds',-1,0),false);assert.equal(f.act('seeds'),false);
 assert.equal(new LocalPlaySession(f.disk,f.levels,f.clock).campGardenStatus().seeds,3);
});
test('first flower is five minutes from watering; later moon flowers take two hours, including after restart',()=>{
 const f=fixture();f.open();f.act('seeds');f.act('plant',0);f.advance(900_000);
 assert.equal(f.app.campGardenStatus().plots[0].stage,'dry');assert.equal(f.act('harvest',0),false);
 assert.equal(f.act('water',0),true);assert.equal(f.act('water',0),false);
 assert.equal(f.app.campGardenStatus().plots[0].remainingMs,300_000);f.advance(299_999);
 assert.equal(f.act('harvest',0),false);f.advance(1);assert.equal(f.act('harvest',0),true);
 assert.equal(f.app.campGardenStatus().seeds,3);assert.equal(f.app.campGardenStatus().flowers,1);
 f.act('plant',0);f.act('water',0);assert.equal(f.app.campGardenStatus().plots[0].remainingMs,7_200_000);
 f.advance(7_200_000);const app=new LocalPlaySession(f.disk,f.levels,f.clock);assert.equal(app.campGardenStatus().plots[0].stage,'bloom');
 assert.equal(validCampGarden(app.snapshot()),true);
});
test('new main first clears reward seeds, replay and previous clears do not',()=>{
 const f=fixture();f.open();f.win('fruit.intro.002');f.act('seeds');assert.equal(f.app.campGardenStatus().pendingSeeds,0);
 f.win('fruit.intro.002');assert.equal(f.app.campGardenStatus().pendingSeeds,0);
 f.win('pet.intro.001');f.win('ocean.intro.001');assert.equal(f.app.campGardenStatus().pendingSeeds,2);
 const rev=f.app.campGardenStatus().revision;assert.equal(f.act('seeds'),true);assert.equal(f.app.campGardenStatus().seeds,5);
 assert.equal(f.app.campGardenAction('seeds',-1,rev),false);assert.equal(f.act('seeds'),false);
});
test('harvest and delivery have durable revisions and flower purpose; later bouquets require three',()=>{
 const f=fixture();f.open();f.act('seeds');for(let i=0;i<3;i++){f.act('plant',i);f.act('water',i);}f.advance(7_200_000);
 for(let i=0;i<3;i++)assert.equal(f.act('harvest',i),true);
 const coins=f.app.snapshot().wallet.coins,rev=f.app.campGardenStatus().revision;
 assert.equal(f.act('deliver'),true);assert.equal(f.app.snapshot().wallet.coins,coins+60);
 assert.equal(f.app.campGardenAction('deliver',-1,rev),false);assert.equal(f.act('deliver'),false);
 assert.equal(f.app.campGardenStatus().flowers,2);assert.equal(f.app.campGardenStatus().orderSize,3);
 f.act('plant',0);f.act('water',0);f.advance(7_200_000);f.act('harvest',0);assert.equal(f.act('deliver'),true);
 assert.equal(f.app.snapshot().wallet.coins,coins+330);assert.equal(validCampGarden(f.app.snapshot()),true);
 const items=ownedGrowthItems(f.app.snapshot(),{avatar:'girl'});assert.equal(items.some(i=>i.id.startsWith('garden.')),false);
});
test('failed writes and stale sessions preserve all resources and an active battle',()=>{
 const f=fixture();f.open();f.act('seeds');f.app.start('fruit.intro.002');
 const old=f.app.snapshot(),raw=f.disk.getItem(LOCAL_PLAY_SAVE_KEY);f.disk.fail=true;
 assert.throws(()=>f.act('plant',0),/quota/);assert.deepEqual(f.app.snapshot(),old);assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 f.disk.fail=false;const browsing=LocalPlaySession.browse(f.disk,f.levels,f.clock);
 assert.equal(browsing.campGardenAction('plant',0,browsing.campGardenStatus().revision),true);
 const restored=new LocalPlaySession(f.disk,f.levels,f.clock).snapshot();assert.deepEqual(restored.activeRun,old.activeRun);
 assert.equal(f.app.campGardenAction('plant',1,old.campGarden.revision),false);
});
test('invalid actions, rollback clock and available beds preserve garden invariants',()=>{
 const f=fixture();f.open();f.act('seeds');for(const i of [-1,6,NaN,1.5])assert.equal(f.act('plant',i),false);
 for(let i=0;i<3;i++)f.act('plant',i);assert.equal(f.act('plant',3),false);assert.equal(f.act('plant',0),false);
 f.act('water',0);f.advance(-60_000);assert.equal(f.act('harvest',0),false);assert.equal(f.app.campGardenStatus().plots[0].remainingMs,300_000);
 assert.equal(validCampGarden(f.app.snapshot()),true);
});
test('players choose which of eighteen plots to reclaim; price and debit are atomic and durable',()=>{
 const f=fixture();f.open();f.act('seeds');const before=f.app.snapshot(),rev=f.app.campGardenStatus().revision;
 assert.equal(f.app.campGardenStatus().plots.length,18);assert.equal(f.app.campGardenStatus().opened,3);
 assert.equal(f.act('plant',17),false);assert.equal(f.app.campGardenStatus().openCost,100);
 f.disk.fail=true;assert.throws(()=>f.act('open',17),/quota/);assert.deepEqual(f.app.snapshot(),before);f.disk.fail=false;
 assert.equal(f.act('open',17),true);assert.equal(f.app.snapshot().wallet.coins,before.wallet.coins-100);
 assert.equal(f.app.campGardenStatus().plots[17].stage,'empty');assert.equal(f.app.campGardenStatus().plots[3].stage,'locked');
 assert.equal(f.app.campGardenStatus().openCost,150);assert.equal(f.app.campGardenAction('open',16,rev),false);
 assert.equal(f.act('open',17),false);assert.equal(f.act('open',18),false);assert.equal(f.act('plant',17),true);
 assert.equal(validCampGarden(new LocalPlaySession(f.disk,f.levels,f.clock).snapshot()),true);
 const p=f.app.snapshot();p.wallet.coins=0;f.disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));assert.equal(f.act('open',5),false);
});
test('flower deliveries grant fertilizer, watering precedes it, and each plant accepts one acceleration',()=>{
 const f=fixture();f.open();f.act('seeds');f.act('plant',0);assert.equal(f.act('fertilize',0),false);f.act('water',0);f.advance(300_000);f.act('harvest',0);f.act('deliver');
 assert.equal(f.app.campGardenStatus().fertilizer,1);f.act('plant',0);assert.equal(f.act('fertilize',0),false);f.act('water',0);
 const rev=f.app.campGardenStatus().revision;assert.equal(f.act('fertilize',0),true);assert.equal(f.app.campGardenStatus().plots[0].remainingMs,4_800_000);
 assert.equal(f.app.campGardenAction('fertilize',0,rev),false);assert.equal(f.act('fertilize',0),false);assert.equal(f.app.campGardenStatus().fertilizer,0);
 f.advance(4_800_000);assert.equal(f.act('harvest',0),true);assert.equal(validCampGarden(f.app.snapshot()),true);
});
test('corrupt garden data is reported without resetting the source save',()=>{
 const f=fixture();f.open();f.act('seeds');f.act('plant',0);f.act('water',0);const good=f.app.snapshot();
 for(const mutate of [p=>p.campGarden=null,p=>p.campGarden.seeds++,p=>p.campGarden.plots[0].readyAt++,p=>p.campGarden.plots.pop(),p=>p.campGarden.revision=0]){
  const p=structuredClone(good);mutate(p);assert.equal(validCampGarden(p),false);const raw=JSON.stringify(p);f.disk.setItem(LOCAL_PLAY_SAVE_KEY,raw);
  assert.throws(()=>new LocalPlaySession(f.disk,f.levels,f.clock),/S04/);assert.equal(f.disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 }
});
test('house placement is independent, durable and cannot move before a dwelling exists',()=>{
 const f=fixture();f.open();assert.equal(f.app.placeCampHouse({u:.2,v:.8},f.app.campHomeStatus().revision),false);
 f.win('fruit.intro.002');f.app.buildCampHome(f.app.campHomeStatus().revision);const rev=f.app.campHomeStatus().revision;
 for(const p of [{u:-1,v:0},{u:0,v:NaN},{u:1.1,v:0}])assert.equal(f.app.placeCampHouse(p,rev),false);
 const before=f.app.snapshot();f.disk.fail=true;assert.throws(()=>f.app.placeCampHouse({u:.2,v:.8},rev),/quota/);assert.deepEqual(f.app.snapshot(),before);
 f.disk.fail=false;assert.equal(f.app.placeCampHouse({u:.2,v:.8},rev),true);assert.equal(f.app.placeCampHouse({u:.9,v:.1},rev),false);
 assert.deepEqual(new LocalPlaySession(f.disk,f.levels,f.clock).campHomeStatus().housePlacement,{u:.2,v:.8});
 assert.equal(f.app.snapshot().campInventory,undefined);assert.equal(f.app.snapshot().campGarden,undefined);
});
