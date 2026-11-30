const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,localLevel,classicFruitLevel,PLAYTEST_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {CURRENT_FRUIT_RECIPE,fruitRef,prepareFruitRecipe,completeFruitLesson,formalFruitRecipe,validFruitCampaign}=require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const {FRUIT_PRESSURE,planFruitStage}=require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
function disk(){const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};}

test('joint planning limits pure collection, repeats no recent shape, spaces pressure and keeps every learned mechanic in rotation',()=>{
 let recent=[];const plans=[];
 for(let ordinal=171;ordinal<=370;ordinal++){
  const plan=planFruitStage({version:5,ordinal,learned:127},20261113+ordinal,recent);
  assert.ok(!recent.some(p=>p.shape===plan.shape));
  if(recent.length&&['hard','trial'].includes(recent.at(-1).difficulty))assert.equal(plan.difficulty,'rest');
  plans.push(plan);recent=[...recent,{...plan,ordinal}].slice(-8);
 }
 for(let i=0;i<=plans.length-8;i++){
  const window=plans.slice(i,i+8);for(const mechanic of ['crate','bridge','plant','ice'])assert.ok(window.some(p=>p.family.includes(mechanic)),`${mechanic} absent for eight stages`);
 }
 for(let i=0;i<=plans.length-5;i++)assert.ok(plans.slice(i,i+5).filter(p=>p.family==='collect').length<=1);
});

test('a full curriculum introduces each rule once, focuses practice and never enables an unlearned family',()=>{
 const storage=disk(),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN),p=app.snapshot(),lessons=[];
 for(let n=1;n<=190;n++){
  const id='fruit.intro.'+String(n).padStart(3,'0'),base=localLevel(id);prepareFruitRecipe(p,base);const ref=p.fruitCampaign.recipes[id],l=formalFruitRecipe(base,ref);
  if(ref.lesson)lessons.push(ref.lesson);
  if(ref.practice)assert.notEqual(l.fruit.difficulty,'teaching');
  assert.equal(ref.version,CURRENT_FRUIT_RECIPE);assert.ok(validFruitCampaign(p.fruitCampaign));
  assert.ok(validateSnapshot(new LevelSession(l.board,n).snapshot(),l.board));
  if(n>3&&l.board.obstacles)assert.ok(l.board.obstacles.length>=(ref.irrigation?1:3));
  if(n<=8)assert.ok(!['hard','trial'].includes(l.fruit.difficulty));
  if(ref.lesson||ref.practice)assert.ok(!['hard','trial'].includes(l.fruit.difficulty));
  completeFruitLesson(p,l);p.levels[id]={clears:1,bestScore:3000,bestStars:2};
 }
 assert.deepEqual(lessons,['crate','bridge','plant','dual','reinforced','ice','double-ice','irrigation']);
 assert.equal(p.fruitCampaign.recent.length,8);
});

test('normal and relaxed plant boards provide an actual initial feeding path without increasing refill assistance',()=>{
 for(const version of [5,8])for(const family of ['plant','crate-plant','ice-plant'])for(let shape=0;shape<18;shape++){
  const level=formalFruitRecipe(localLevel('fruit.intro.200'),{version,ordinal:200,learned:127,plan:{family,difficulty:'normal',shape,pressure:FRUIT_PRESSURE.normal}});
  const b=new LevelSession(level.board,shape+1).snapshot();assert.equal(b.targetAssist,.25);
  for(const plant of b.mechanic.plants){
   const anchor=b.cells.find(c=>c.id===plant.cell),starts=b.cells.filter(c=>c.piece?.kind===plant.nutrient&&Math.abs(c.row-anchor.row)+Math.abs(c.col-anchor.col)===1);
   assert.ok(starts.some(a=>b.cells.some(z=>z.piece?.kind===plant.nutrient&&z!==a&&areAdjacent(b,a.id,z.id)&&b.cells.some(y=>y!==z&&y!==a&&y.piece?.kind===plant.nutrient&&areAdjacent(b,z.id,y.id)))),`${family}/${shape}/${plant.id}`);
  }
 }
});

test('a saved old lesson continues exactly and a completed replay retains its original template',()=>{
 const storage=disk(),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN),p=app.snapshot();for(let n=1;n<=17;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestStars:2,bestScore:3000};
 p.fruitCampaign={version:1,learned:0,recipes:{}};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app.start('fruit.intro.018');
 const saved=app.snapshot(),ref={version:4,ordinal:18,learned:0,lesson:'crate'};saved.fruitCampaign.recipes['fruit.intro.018']=ref;
 const old=formalFruitRecipe(localLevel('fruit.intro.018'),ref);saved.activeRun.board=new LevelSession(old.board,saved.activeRun.context.seed).snapshot();saved.activeRun.context.rulesVersion=old.board.rulesVersion;
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved));const restored=new LocalPlaySession(storage,LOCAL_CAMPAIGN);assert.deepEqual(restored.snapshot(),saved);
 while(restored.snapshot().activeRun.board.status==='ready'){const b=restored.snapshot().activeRun.board;restored.submit(growthConnection(b,areAdjacent)||restored.hint());}
 assert.equal(restored.settlement().outcome,'won');restored.start('fruit.intro.018');
 assert.equal(restored.level('fruit.intro.018').fruit.recipe.version,4);assert.equal(restored.level('fruit.intro.018').fruit.difficulty,'teaching');
 assert.deepEqual(restored.level('fruit.intro.018').board,old.board);
});

test('normal, hard and trial browser fixtures exercise the new planner in a separate archive',()=>{
 const {openOrchardPlaytest}=require('../../temp/gameplay-tests/gameplay/application/OrchardPlaytest.js');
 const storage=disk(),prod=new LocalPlaySession(storage,LOCAL_CAMPAIGN);prod.start('fruit.intro.001');const bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY);
 for(const difficulty of ['normal','hard','trial']){
  openOrchardPlaytest(storage,difficulty);const app=new LocalPlaySession(storage,PLAYTEST_CAMPAIGN);
  assert.equal(app.level(app.snapshot().activeRun.context.levelId).fruit.difficulty,difficulty);
  assert.equal(app.snapshot().activeRun.board.kinds.length,6);
  assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
 }
});

test('published V8 palettes keep four kinds for the first lesson and five or six by pressure',()=>{
 for(const tier of ['intro','advanced','master'])for(const ordinal of [1,2,3,4,8,14,30,111,250])for(const difficulty of ['teaching','rest','normal','hard','trial']){
  if(ordinal<=3&&difficulty!=='teaching')continue;
  const base=localLevel(`fruit.${tier}.200`),ref={version:8,ordinal,learned:127,plan:{family:'collect',difficulty,shape:ordinal%18,pressure:FRUIT_PRESSURE[difficulty]}};
  const level=formalFruitRecipe(base,ref),expected=ordinal===1?4:['hard','trial'].includes(difficulty)?6:5;
  assert.equal(level.board.kinds.length,expected,`${tier}/${ordinal}/${difficulty}`);
  assert.ok(validateSnapshot(new LevelSession(level.board,ordinal).snapshot(),level.board));
  assert.ok(level.board.objectives.every(g=>level.board.kinds.includes(g.kind)));
  assert.equal(level.board.targetAssist,.25);
 }
});

test('published recipe versions one through five retain their exact terrain, palette, targets and budget',()=>{
 const {createHash}=require('node:crypto'),outputs=[];
 for(const version of [1,2,3,4,5])for(const tier of ['intro','advanced','master'])for(const ordinal of [1,2,3,8,18,111,250])for(const difficulty of ['normal','hard','trial']){
  const ref={version,ordinal,learned:127,...(version===5?{plan:{family:ordinal%2?'ice-plant':'crate-bridge',difficulty,shape:ordinal%18,pressure:FRUIT_PRESSURE[difficulty]}}:{})};
  outputs.push(formalFruitRecipe(classicFruitLevel(`fruit.${tier}.200`),ref));
 }
 // Only obsolete unlock metadata was removed; terrain, recipes and rewards are unchanged.
 assert.equal(createHash('sha256').update(JSON.stringify(outputs)).digest('hex'),'fb7cc4a9f23189d4b35d2e8de57c5f27ffef456674f2f71c3e2e36ed0ecf07e1');
});

test('a saved three-kind v5 run resumes byte-for-byte and a deliberate restart opts into the new four-kind recipe',()=>{
 const storage=disk(),id='fruit.intro.001';
 const oldSource={...LOCAL_CAMPAIGN,prepare(p,l){p.fruitCampaign={version:1,learned:0,recipes:{[l.id]:{version:5,ordinal:1,learned:0,plan:{family:'collect',difficulty:'teaching',shape:0,pressure:FRUIT_PRESSURE.teaching}}}};}};
 const oldApp=new LocalPlaySession(storage,oldSource);oldApp.start(id);oldApp.submit(oldApp.hint().slice(0,3));
 const saved=oldApp.snapshot(),bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);
 assert.equal(saved.activeRun.board.kinds.length,3);assert.deepEqual(app.snapshot(),saved);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
 assert.equal(app.level(id).fruit.recipe.version,5);app.start(id);
 assert.equal(app.level(id).fruit.recipe.version,CURRENT_FRUIT_RECIPE);assert.equal(app.snapshot().activeRun.board.kinds.length,4);
 assert.deepEqual(app.snapshot().wallet,saved.wallet);assert.deepEqual(app.snapshot().inventory,saved.inventory);assert.deepEqual(app.snapshot().materials,saved.materials);
 const state=app.snapshot().fruitCampaign;assert.ok(validFruitCampaign(state));delete state.recipes[id].plan;assert.equal(validFruitCampaign(state),false);
});
