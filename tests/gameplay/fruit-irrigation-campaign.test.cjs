const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const root='../../temp/gameplay-tests/';
const {LevelSession,validateSnapshot}=require(root+'gameplay/LevelSession');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'gameplay/application/LocalPlaySession');
const {LOCAL_CAMPAIGN,localLevel}=require(root+'gameplay/levels/LocalLevelCatalog');
const {fruitRef,prepareFruitRecipe,completeFruitLesson,formalFruitRecipe,validFruitCampaign}=require(root+'gameplay/levels/fruit/FruitCampaign');
const {FRUIT_PRESSURE}=require(root+'gameplay/levels/fruit/FruitStagePlanner');
const {initialFruitVariety}=require(root+'gameplay/levels/fruit/FruitVariety');
const {FRUIT_IRRIGATION_CANDIDATES}=require(root+'gameplay/levels/fruit/FruitIrrigationCandidateData');
const {irrigationBoard}=require(root+'gameplay/levels/fruit/FruitIrrigationCampaign');
const report=JSON.parse(fs.readFileSync('docs/game-renewal/inventory/fruit-irrigation-v1.json'));
const levelId=n=>'fruit.intro.'+String(n).padStart(3,'0');
const record=()=>({clears:1,bestScore:3000,bestStars:2});
function disk(){const m=new Map();return {fail:false,getItem:k=>m.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');m.set(k,v);}};}

test('irrigation follows double ice, has two focused practice stages, then joins learned combinations',()=>{
 const p={levels:{},fruitCampaign:{version:1,learned:0,recipes:{}}},lessons=[],practice=[],families=new Set();
 for(let n=1;n<=500;n++){
  const base=localLevel(levelId(n));prepareFruitRecipe(p,base);const ref=p.fruitCampaign.recipes[base.id],l=formalFruitRecipe(base,ref);
  assert.ok(validFruitCampaign(p.fruitCampaign),String(n));
  if(ref.lesson)lessons.push([n,ref.lesson]);
  if(n<171)assert.equal(ref.irrigation,undefined);
  if(ref.practice==='irrigation')practice.push(n);
  if(ref.irrigation){families.add(l.fruit.family);assert.equal(l.board.mechanic.kind,'brook-irrigation');assert.ok(l.board.objectives.length>=2);}
  completeFruitLesson(p,l);p.levels[base.id]=record();
 }
 assert.deepEqual(lessons,[[9,'crate'],[21,'bridge'],[41,'plant'],[71,'dual'],[81,'reinforced'],[111,'ice'],[161,'double-ice'],[171,'irrigation']]);
 assert.deepEqual(practice,[172,173]);assert.equal(p.fruitCampaign.learned,255);
 assert.deepEqual([...families].sort(),['irrigation','irrigation-crate','irrigation-crate-ice','irrigation-ice']);
});
test('every immutable irrigation candidate wins both harvest and water goals with its certified actions and color renaming',()=>{
 assert.equal(FRUIT_IRRIGATION_CANDIDATES.length,53);
 for(const c of FRUIT_IRRIGATION_CANDIDATES){
  const row=report.candidates.find(r=>r.candidate.id===c.id);assert.deepEqual(row.candidate,c);
  const ref={version:12,calibration:1,ordinal:200,learned:255,irrigation:c.id,colorSeed:123456,
   ...(c.difficulty==='teaching'?{lesson:'irrigation'}:c.practice?{practice:'irrigation',practiceIndex:1}:{}),
   plan:{family:c.family,difficulty:c.difficulty,shape:c.layout,pressure:FRUIT_PRESSURE[c.difficulty]},variety:{state:initialFruitVariety()}};
  assert.ok(validFruitCampaign({version:1,learned:255,recipes:{[levelId(200)]:ref}}));
  const l=formalFruitRecipe(localLevel(levelId(200)),ref),game=new LevelSession(l.board,l.seed),raw=new LevelSession(irrigationBoard(l.id,c),c.seed);
  assert.ok(l.board.objectives.length>=2);assert.equal(!!l.board.obstacles,c.family.includes('crate'));assert.equal(!!l.board.covers,c.family.includes('ice'));
  for(const action of row.reference.actions){
   assert.equal(game.submit(action).accepted,true,c.id);assert.equal(raw.submit(action).accepted,true,c.id);
   assert.equal(game.snapshot().randomState,raw.snapshot().randomState,'color renaming preserves RNG consumption');
  }
  assert.equal(game.snapshot().status,'won',c.id);assert.ok(game.snapshot().steps>0,c.id);assert.ok(validateSnapshot(game.snapshot(),l.board));
 }
});
test('harvest and water are independent mandatory objectives on a combined board',()=>{
 const base={id:'both-goals',rulesVersion:'local-v7',freezeIce:true,rows:3,cols:5,steps:20,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,
  objectives:[{kind:'red',count:1}],mechanic:{kind:'brook-irrigation',source:'r1c0',trees:['r1c4'],rocks:[],channels:['r1c1','r1c2','r1c3']}};
 const harvest=new LevelSession(base,1);harvest.hammer('r0c0');
 assert.equal(harvest.snapshot().objectives[0].remaining,0);assert.equal(harvest.snapshot().status,'ready');
 for(const cell of base.mechanic.channels)harvest.hammer(cell);assert.equal(harvest.snapshot().status,'won');
 const water=new LevelSession({...base,objectives:[{kind:'red',count:5}]},1);
 for(const cell of base.mechanic.channels)water.hammer(cell);
 assert.equal(water.snapshot().objectives[0].remaining,2);assert.equal(water.snapshot().status,'ready');
 water.hammer('r0c0');water.hammer('r0c1');assert.equal(water.snapshot().status,'won');
});
test('the new main-line lesson is saved, retryable and atomic through the full campaign entry path',()=>{
 const s=disk(),source={...LOCAL_CAMPAIGN,stamina:false};let app=new LocalPlaySession(s,source),p=app.snapshot();
 for(let n=1;n<=170;n++)p.levels[levelId(n)]=record();p.fruitCampaign={version:1,learned:127,recipes:{}};
 s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(s,source);
 const bytes=s.getItem(LOCAL_PLAY_SAVE_KEY);s.fail=true;assert.throws(()=>app.start(levelId(171)),/quota/);s.fail=false;assert.equal(s.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
 app.start(levelId(171));const opening=app.snapshot(),ref=opening.fruitCampaign.recipes[levelId(171)];
 assert.equal(ref.lesson,'irrigation');assert.equal(opening.activeRun.board.objectives.length,2);
 const row=report.candidates.find(r=>r.candidate.id===ref.irrigation);
 app.submit(row.reference.actions[0]);assert.deepEqual(new LocalPlaySession(s,source).snapshot(),app.snapshot());
 app.start(levelId(171));assert.deepEqual(app.snapshot().activeRun.board,opening.activeRun.board);
 for(const action of row.reference.actions)assert.equal(app.submit(action).accepted,true);
 assert.equal(app.settlement().outcome,'won');assert.equal(app.snapshot().fruitCampaign.learned,255);
 const material=app.settlement().growthReward.material,balance=app.snapshot().materials[material];
 app.start(levelId(171));assert.deepEqual(app.snapshot().activeRun.board,opening.activeRun.board);
 for(const action of row.reference.actions)assert.equal(app.submit(action).accepted,true);
 assert.equal(app.snapshot().materials[material],balance);
 assert.deepEqual(new LocalPlaySession(s,source).snapshot(),app.snapshot());
});
