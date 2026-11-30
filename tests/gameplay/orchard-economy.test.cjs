const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
function disk(){const data=new Map();return{fail:false,getItem:k=>data.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');data.set(k,v);}};}
const day=Date.parse('2026-11-13T04:00:00Z');
function fixture(clears=70,learned=7,sequence=1){const storage=disk(),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day),p=app.snapshot();
 for(let n=1;n<=clears;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestStars:2,bestScore:3000};
 p.nextRunSequence=sequence;p.fruitCampaign={version:1,learned,recipes:{}};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return{storage,app:new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day)};}
function win(app){for(let i=0;i<50&&app.snapshot().activeRun.board.status==='ready';i++)app.submit(growthConnection(app.snapshot().activeRun.board,areAdjacent)||app.hint());assert.equal(app.snapshot().activeRun.board.status,'won');}

test('learning irrigation keeps legacy side challenges valid and material entry resumes the suspended main board',()=>{
 const {storage,app}=fixture(200,255);app.start('fruit.intro.199');app.submit(app.hint());const main=app.snapshot().activeRun;
 app.startOrchardChallenge('harvest');const side=app.snapshot().activeRun,p=app.snapshot();
 assert.equal(p.orchardRewards.challenges[side.context.levelId].recipe.learned,127);
 const browsed=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,()=>day),before=storage.getItem(LOCAL_PLAY_SAVE_KEY),projected=browsed.snapshot();
 const {worldContinueId}=require('../../temp/gameplay-tests/gameplay/levels/WorldRoutes');
 assert.equal(worldContinueId('world.fruit',projected),main.context.levelId);assert.equal(projected.pendingMainBattle.context.runId,main.context.runId);
 assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),before);
 storage.fail=true;assert.throws(()=>browsed.resumeOrStart(main.context.levelId),/quota/);storage.fail=false;assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),before);
 browsed.resumeOrStart(main.context.levelId);const resumed=browsed.snapshot();assert.deepEqual(resumed.activeRun,main);
 assert.deepEqual(resumed.suspendedRuns[side.context.levelId],side);assert.equal(JSON.parse(storage.getItem(LOCAL_PLAY_SAVE_KEY)).pendingMainBattle,undefined);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),resumed);
});

test('new welcome badge is saved once and legacy raw material cannot purchase generic boosters',()=>{
 const {storage,app}=fixture(20,1);assert.equal(app.orchardStatus().welcome,true);const before=app.snapshot();
 storage.fail=true;assert.throws(()=>app.claimFruitWelcome(),/quota/);assert.deepEqual(app.snapshot(),before);storage.fail=false;
 assert.equal(app.claimFruitWelcome(),true);assert.equal(app.claimFruitWelcome(),false);assert.equal(app.snapshot().materials.harvestBadge,1);assert.equal(app.snapshot().materials.fruitDew,0);
 assert.equal(app.exchangeMaterial,undefined);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),app.snapshot());
});

test('first harvest has a score-tier reward and does not change main progression, XP or coins',()=>{
 const {storage,app}=fixture();const before=app.snapshot();assert.equal(app.orchardStatus().harvestPending,1);
 app.startOrchardChallenge('harvest');const opening=app.snapshot();assert.equal(opening.activeRun.context.side.reward,4);win(app);
 const won=app.snapshot();assert.equal(won.materials.fruitDew,5);assert.equal(won.activeRun.settlement.fruitDew,5);
 assert.deepEqual(won.levels,before.levels);assert.deepEqual(won.character,before.character);assert.deepEqual(won.wallet,before.wallet);
 assert.equal(app.orchardStatus().harvestPending,0);assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),won);
 app.start(opening.activeRun.context.levelId);win(app);assert.equal(app.snapshot().materials.fruitDew,5);assert.equal(app.settlement().firstClear,false);
});

test('unfinished main and harvest boards retain their exact run identities and random continuations',()=>{
 const {storage,app}=fixture();app.start('fruit.intro.071');app.submit(app.hint());const main=app.snapshot().activeRun;
 app.startOrchardChallenge('harvest');app.submit(app.hint());const harvest=app.snapshot().activeRun;
 assert.deepEqual(app.snapshot().suspendedRuns.main,main);app.leaveOrchardChallenge();assert.deepEqual(app.snapshot().activeRun,main);
 const restored=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day);restored.startOrchardChallenge('harvest');assert.deepEqual(restored.snapshot().activeRun,harvest);
 restored.leaveOrchardChallenge();assert.deepEqual(restored.snapshot().activeRun,main);
});

test('a failure never awards fruit dew or consumes the pending harvest; reward saves roll back as one transaction',()=>{
 let failed;
 for(let sequence=1;sequence<=16&&!failed;sequence++){
  const candidate=fixture(70,7,sequence),{storage,app}=candidate;app.startOrchardChallenge('harvest');
  // A bounded legal strategy deliberately avoids supplying the plant; no board data is forged.
  while(app.snapshot().activeRun.board.status==='ready'){
   const before=app.snapshot(),b=before.activeRun.board,cells=b.cells.filter(c=>c.piece&&!c.piece.effect&&!b.mechanic.plants.some(p=>{const a=b.cells.find(n=>n.id===p.cell);return c.piece.kind===p.nutrient&&Math.abs(a.row-c.row)+Math.abs(a.col-c.col)===1;}));
   let path;for(const a of cells){for(const z of cells.filter(c=>c!==a&&c.piece.kind===a.piece.kind&&areAdjacent(b,a.id,c.id))){const end=cells.find(c=>c!==a&&c!==z&&c.piece.kind===a.piece.kind&&areAdjacent(b,z.id,c.id));if(end){path=[a.id,z.id,end.id];break;}}if(path)break;}
   path ||= app.hint();storage.fail=true;assert.throws(()=>app.submit(path),/quota/);assert.deepEqual(app.snapshot(),before);storage.fail=false;app.submit(path);
  }
  if(app.snapshot().activeRun.board.status==='lost')failed=candidate;
 }
 assert.ok(failed,'Legal play must be able to fail an unfinished plant objective');const {app,storage}=failed,p=app.snapshot();
 assert.equal(p.materials.fruitDew,0);assert.equal(app.orchardStatus().harvestPending,1);assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),p);
 app.startOrchardChallenge('harvest');win(app);assert.ok([4,5,6].includes(app.snapshot().materials.fruitDew));
});

test('daily victories use date entitlements, persist a three-date journal and resist clock rollback',()=>{
 const {storage,app}=fixture();app.startOrchardChallenge('harvest');win(app);let p=app.snapshot();
 // Two completed, genuine harvest entitlements make the daily mode eligible.
 p.orchardRewards.harvestIssued=2;p.orchardRewards.nextHarvestAt=80;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 app.startOrchardChallenge('harvest');win(app);assert.equal(app.orchardStatus().dailyUnlocked,true);
 const before=app.snapshot().materials.fruitDew;let expected=3;
 for(let i=0;i<3;i++){
  const current=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day+i*86400000);current.startOrchardChallenge('daily');win(current);const score=current.settlement().score;expected+=score>=16000?4:score>=12000?3:2;
  assert.equal(current.orchardStatus().dailyClaimed,true);
 }
 const after=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day+2*86400000);assert.equal(after.snapshot().materials.fruitDew,before);assert.equal(after.snapshot().materials.gardenFruitDew,expected);
 assert.equal(after.orchardStatus().pages,1);assert.equal(after.orchardStatus().journal,0);
 const rolledBack=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day);assert.equal(rolledBack.orchardStatus().dailyClaimed,true);
});

test('locked modes and forged balances or entitlements cannot enter a valid archive',()=>{
 const {storage,app}=fixture(4,0);assert.equal(app.claimFruitWelcome(),false);assert.throws(()=>app.startOrchardChallenge('harvest'));assert.throws(()=>app.startOrchardChallenge('daily'));
 const before=app.snapshot();for(const bad of [-1,NaN,Number.MAX_SAFE_INTEGER+1]){
  const p=JSON.parse(JSON.stringify(before));p.materials={fruitDew:bad};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));assert.throws(()=>new LocalPlaySession(storage,LOCAL_CAMPAIGN));
 }
 assert.equal(app.exchangeMaterial,undefined);
});

test('ordinary first wins introduce material once, freeze difficulty rewards, and never pay same-tier replays or losses',()=>{
 const storage=disk(),catalog=Array.from({length:23},(_,i)=>{const id='fruit.intro.'+String(i+1).padStart(3,'0');return{id,worldId:'world.fruit',chapterId:'chapter.fruit.intro',defaultThemeId:'fruit',seed:i+1,
  rewards:{firstClearCoins:10,replayCoins:2,firstClearExperience:2},starScores:[999,9999],fruit:{recipe:{version:2,ordinal:i+1,learned:0},family:'collect',difficulty:i===20?'hard':i===21?'trial':'normal'},
  board:{id,rulesVersion:'local-v5',rows:4,cols:4,steps:1,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:3}],
   ...(i===22?{covers:[{cell:'r0c0',hp:2}],clearIce:true}:{})}};});
 const app=new LocalPlaySession(storage,catalog),p=app.snapshot();for(let n=1;n<=19;n++)p.levels[catalog[n-1].id]={clears:1,bestScore:3000,bestStars:2};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const play=n=>{app.start(catalog[n-1].id);app.submit(['r0c0','r0c1','r0c2']);};
 play(20);assert.equal(app.settlement().fruitDew,4);play(21);assert.equal(app.settlement().fruitDew,2);play(21);assert.equal(app.settlement().fruitDew,undefined);
 play(22);assert.equal(app.settlement().fruitDew,2);assert.equal(app.snapshot().materials.fruitDew,8);play(23);
 assert.equal(app.settlement().outcome,'lost');assert.equal(app.snapshot().materials.fruitDew,8);assert.deepEqual(new LocalPlaySession(storage,catalog).snapshot(),app.snapshot());
});

test('a daily board started yesterday resumes with its old date and leaves today separately eligible',()=>{
 const {storage,app}=fixture(),p=app.snapshot();p.orchardRewards={version:1,introduced:true,harvestIssued:2,harvestCompleted:2,nextHarvestAt:75,purchaseSequence:1,exchanges:{},journalDates:[],journalPages:0,challenges:{}};p.materials={fruitDew:0};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 app.startOrchardChallenge('daily');app.submit(app.hint());const original=app.snapshot().activeRun;app.leaveOrchardChallenge();
 const tomorrow=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day+86400000);assert.equal(tomorrow.orchardStatus().dailyResume,original.context.levelId);
 tomorrow.startOrchardChallenge('daily');assert.deepEqual(tomorrow.snapshot().activeRun,original);win(tomorrow);assert.equal(tomorrow.orchardStatus().dailyClaimed,false);
 tomorrow.startOrchardChallenge('daily');assert.notEqual(tomorrow.snapshot().activeRun.context.levelId,original.context.levelId);
 win(tomorrow);assert.equal(tomorrow.orchardStatus().journal,1,'Old and current daily wins on the same actual day count once toward the journal');
});

test('the dedicated development entry can test ice and shop transactions without touching the campaign',()=>{
 const {openOrchardPlaytest}=require('../../temp/gameplay-tests/gameplay/application/OrchardPlaytest.js'),{PLAYTEST_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
 const {storage,app}=fixture(20,1),before=storage.getItem(LOCAL_PLAY_SAVE_KEY);openOrchardPlaytest(storage,'ice');
 const sample=new LocalPlaySession(storage,PLAYTEST_CAMPAIGN);assert.match(sample.snapshot().activeRun.context.runId,/^playtest\./);assert.ok(sample.snapshot().activeRun.board.iceObjective);
 assert.equal(sample.purchaseOffer('hint.single'),true);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),before);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),app.snapshot());
});


test('score thresholds include their boundary and harvests pay first-clear tiers and only higher-tier differences thereafter',()=>{
 const {fruitDewForScore}=require('../../temp/gameplay-tests/gameplay/application/OrchardEconomy.js');
 const rule={version:1,scores:[18000,21000],amounts:[18,21,24]};
 assert.deepEqual([0,17999,18000,20999,21000,999999].map(s=>fruitDewForScore(rule,s)),[18,18,21,21,24,24]);
 const {storage,app}=fixture(70,7,4);app.startOrchardChallenge('harvest');const id=app.snapshot().activeRun.context.levelId;
 win(app);assert.equal(app.settlement().fruitDew,4);assert.equal(app.snapshot().materials.fruitDew,4);
 app.start(id);win(app);assert.equal(app.settlement().firstClear,false);assert.equal(app.settlement().fruitDew,1);
 assert.equal(app.snapshot().materials.fruitDew,5);assert.equal(app.snapshot().orchardRewards.harvestCompleted,1);
 app.start(id);win(app);assert.equal(app.settlement().fruitDew,undefined);assert.equal(app.snapshot().materials.fruitDew,5);
 app.start(id);win(app);assert.equal(app.settlement().fruitDew,1);assert.equal(app.snapshot().materials.fruitDew,6);
 assert.equal(app.snapshot().orchardRewards.challenges[id].awarded,4,'Original first-win receipt remains unchanged');
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),app.snapshot());
});

test('mainline rewards survive saving failure, pay only the highest achieved tier and preserve the frozen score thresholds',()=>{
 const catalog=Array.from({length:21},(_,i)=>({id:'fruit.intro.'+String(i+1).padStart(3,'0'),worldId:'world.fruit',chapterId:'chapter.fruit.intro',defaultThemeId:'fruit',seed:i+1,
  fruit:{recipe:{version:4,ordinal:i+1,learned:0},family:'collect',difficulty:'normal'},rewards:{firstClearCoins:10,replayCoins:2,firstClearExperience:2},starScores:[1000,2000],
  board:{id:'fruit.intro.'+String(i+1).padStart(3,'0'),rulesVersion:'local-v5',rows:4,cols:4,steps:1,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:3}]}}));
 const storage=disk(),app=new LocalPlaySession(storage,catalog,()=>day),p=app.snapshot(),id=catalog[20].id;
 for(const l of catalog.slice(0,20))p.levels[l.id]={clears:1,bestScore:3000,bestStars:3};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 app.claimFruitWelcome();const prepared=app.snapshot();prepared.orchardRewards.mainDew={[id]:{rule:{version:3,scores:[200,400],amounts:[1,2,3]},paid:0}};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(prepared));app.start(id);const opening=app.snapshot();
 assert.deepEqual(opening.activeRun.context.starScores,[200,400]);storage.fail=true;
 assert.throws(()=>app.submit(['r0c0','r0c1','r0c2']),/quota/);assert.deepEqual(app.snapshot(),opening);storage.fail=false;
 app.submit(['r0c0','r0c1','r0c2']);assert.equal(app.settlement().fruitDew,1);assert.equal(app.snapshot().materials.fruitDew,4);
 app.start(id);app.submit(['r0c0','r0c1','r0c2']);assert.equal(app.settlement().fruitDew,undefined);
 app.start(id);app.submit(['r0c0','r0c1','r0c2','r0c3','r1c3','r1c2']);assert.equal(app.settlement().fruitDew,2);
 assert.equal(app.snapshot().materials.fruitDew,6);assert.equal(app.snapshot().character.experience,2);
 assert.deepEqual(new LocalPlaySession(storage,catalog,()=>day).snapshot(),app.snapshot());
});

test('legacy active boards retain their fixed contract, and the next replay cannot regain already-paid fruit dew',()=>{
 const {storage,app}=fixture();app.startOrchardChallenge('harvest');const p=app.snapshot(),c=p.orchardRewards.challenges[p.activeRun.context.levelId];
 delete c.scoreReward;delete c.paid;delete p.activeRun.context.fruitDewScore;c.reward=18;p.activeRun.context.side.reward=18;p.activeRun.context.starScores=[600,1000];
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const legacy=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day);win(legacy);
 assert.equal(legacy.settlement().fruitDew,18);legacy.start(legacy.snapshot().activeRun.context.levelId);win(legacy);
 assert.equal(legacy.snapshot().materials.fruitDew,18);assert.equal(legacy.settlement().fruitDew,undefined);
});

test('completed harvests and daily boards can be replayed from camp, cap rewards per entitlement, and resume without duplicating journal dates',()=>{
 const {storage,app}=fixture(),p=app.snapshot();p.orchardRewards={version:1,introduced:true,harvestIssued:2,harvestCompleted:2,nextHarvestAt:75,purchaseSequence:1,exchanges:{},journalDates:[],journalPages:0,challenges:{}};p.materials={fruitDew:0};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 app.startOrchardChallenge('daily');win(app);const first=app.snapshot(),amount=first.materials.gardenFruitDew;
 assert.ok(amount>=2&&amount<=4);assert.equal(app.orchardStatus().journal,1);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),first);
 app.startOrchardChallenge('daily');app.submit(app.hint());const repeat=app.snapshot().activeRun;assert.equal(repeat.board.status,'ready');
 app.leaveOrchardChallenge();assert.equal(app.orchardStatus().dailyResume,repeat.context.levelId);
 app.startOrchardChallenge('daily');assert.deepEqual(app.snapshot().activeRun,repeat);win(app);
 assert.ok(app.snapshot().materials.gardenFruitDew>=amount&&app.snapshot().materials.gardenFruitDew<=4);assert.equal(app.orchardStatus().journal,1);
 assert.equal(app.orchardStatus().pages,0);
 const paid=app.snapshot().materials.gardenFruitDew;assert.equal(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot().materials.gardenFruitDew,paid);
});

test('a main stage has a finite dew entitlement even after 100 wins and higher non-tier scores',()=>{
 const id='fruit.intro.021',content={id,worldId:'world.fruit',chapterId:'chapter.fruit.intro',defaultThemeId:'fruit',seed:1,
  fruit:{recipe:{version:4,ordinal:21,learned:0},family:'collect',difficulty:'normal'},rewards:{firstClearCoins:100,replayCoins:20,firstClearExperience:30},starScores:[200,400],
  board:{id,rulesVersion:'local-v5',rows:4,cols:4,steps:1,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:3}]}};
 const catalog=Array.from({length:21},(_,i)=>({...structuredClone(content),id:'fruit.intro.'+String(i+1).padStart(3,'0'),board:{...structuredClone(content.board),id:'fruit.intro.'+String(i+1).padStart(3,'0')}}));
 const s=disk(),app=new LocalPlaySession(s,catalog,()=>day),p=app.snapshot();for(const l of catalog.slice(0,20))p.levels[l.id]={clears:1,bestScore:500,bestStars:3};
 p.materials={fruitDew:50};p.orchardRewards={version:1,introduced:true,harvestIssued:0,harvestCompleted:0,nextHarvestAt:0,purchaseSequence:1,exchanges:{},journalDates:[],journalPages:0,challenges:{},mainDew:{[id]:{rule:{version:3,scores:[200,400],amounts:[1,1,2]},paid:0}}};s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const low=['r0c0','r0c1','r0c2'],high=['r0c0','r0c1','r0c2','r0c3','r1c3','r1c2'];
 app.start(id);app.submit(low);assert.equal(app.settlement().fruitDew,1);assert.equal(app.settlement().coins,100);
 app.start(id);app.submit(['r0c0','r0c1','r0c2','r0c3']);assert.equal(app.settlement().stars,2);assert.equal(app.settlement().fruitDew,undefined);assert.equal(app.settlement().coins,20);
 app.start(id);app.submit(high);assert.equal(app.settlement().fruitDew,1);assert.equal(app.settlement().coins,20);
 for(let i=0;i<100;i++){app.start(id);app.submit(i%2?high:low);assert.equal(app.settlement().fruitDew,undefined);assert.equal(app.settlement().coins,0);}
 assert.equal(app.snapshot().materials.fruitDew,52);assert.equal(app.snapshot().character.experience,30);
 assert.deepEqual(new LocalPlaySession(s,catalog,()=>day).snapshot(),app.snapshot());
});

test('an old per-run harvest archive keeps its receipt and possessions, then converts to a fully claimed cap',()=>{
 const {storage,app}=fixture();app.startOrchardChallenge('harvest');const old=app.snapshot(),id=old.activeRun.context.levelId,c=old.orchardRewards.challenges[id];
 c.reward=18;c.scoreReward={version:2,scores:[18000,21000],amounts:[18,21,24]};c.paid=0;old.activeRun.context.side.reward=18;
 old.activeRun.context.fruitDewScore={rule:structuredClone(c.scoreReward),paid:0};old.materials={fruitDew:200,harvestBadge:2};old.workshop={version:1,sequence:9,ownedAvatars:['orchard-guardian-boy']};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(old));win(app);const won=app.snapshot();assert.equal(app.settlement().fruitDew,21);assert.equal(won.materials.fruitDew,221);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),won);
 app.start(id);win(app);assert.equal(app.settlement().fruitDew,undefined);assert.equal(app.snapshot().materials.fruitDew,221);
 assert.equal(app.snapshot().orchardRewards.challenges[id].legacyAwarded,21);assert.deepEqual(app.snapshot().workshop,old.workshop);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),app.snapshot());
});

test('historical main stages cannot regain dew when their reward policy upgrades or material unlocks later',()=>{
 const {storage,app}=fixture(70),p=app.snapshot(),id='fruit.intro.021';
 p.materials={fruitDew:123};p.orchardRewards={version:1,introduced:true,harvestIssued:0,harvestCompleted:0,nextHarvestAt:0,purchaseSequence:1,exchanges:{},journalDates:[],journalPages:0,challenges:{},mainDew:{[id]:{rule:{version:2,scores:[3000,5000],amounts:[2,3,4]},paid:0}}};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app.start(id);let state=app.snapshot();assert.equal(state.materials.fruitDew,123);
 assert.equal(state.activeRun.context.fruitDewScore.rule.version,3);assert.equal(state.activeRun.context.fruitDewScore.paid,state.activeRun.context.fruitDewScore.rule.amounts[2]);
 app.start('fruit.intro.001');state=app.snapshot();assert.equal(state.activeRun.context.fruitDewScore.paid,state.activeRun.context.fruitDewScore.rule.amounts[2]);
 assert.equal(state.materials.fruitDew,123);assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),state);
});

test('an active legacy main run settles its frozen high reward once and subsequent attempts cannot repeat it',()=>{
 const {storage,app}=fixture(20,1);app.claimFruitWelcome();app.start('fruit.intro.021');const p=app.snapshot(),run=p.activeRun,id=run.context.levelId;
 const frozen={rule:{version:2,scores:run.context.starScores,amounts:[2,3,4]},paid:0};
 p.orchardRewards.mainDew[id]=structuredClone(frozen);run.context.fruitDewScore=structuredClone(frozen);run.context.fruitDew=2;delete run.context.coinScore;
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));win(app);const receipt=app.settlement(),balance=app.snapshot().materials.fruitDew;
 assert.ok(receipt.fruitDew>=2&&receipt.fruitDew<=4);assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).settlement(),receipt);
 app.start(id);win(app);assert.equal(app.settlement().fruitDew,undefined);assert.equal(app.snapshot().materials.fruitDew,balance);
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>day).snapshot(),app.snapshot());
});
