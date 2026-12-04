const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,PLAYTEST_CAMPAIGN,localLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {formalFruitRecipe,FRUIT_LESSONS,lessonBit,fruitClears}=require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
function disk(){const m=new Map();return{fail:false,getItem:k=>m.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');m.set(k,v);}};}
function fixture(clears=0,learned=0){const storage=disk(),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN),p=app.snapshot();
 for(let n=1;n<=clears;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestStars:2,bestScore:3000};
 p.character.experience=clears*30; p.fruitCampaign={version:1,learned,recipes:{}};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return{storage,app:new LocalPlaySession(storage,LOCAL_CAMPAIGN)};}

test('formal opening reserves later mechanics; samples use another archive',()=>{
 const storage=disk(),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);app.start('fruit.intro.001');
 const before=storage.getItem(LOCAL_PLAY_SAVE_KEY),sample=new LocalPlaySession(storage,PLAYTEST_CAMPAIGN);sample.start('fruit.intro.010');
 assert.equal(sample.snapshot().activeRun.board.mechanic.plants.length,2);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),before);
 for(let n=1;n<=8;n++){
  const l=localLevel('fruit.intro.'+String(n).padStart(3,'0'));assert.equal(l.board.requireBridge,false);assert.equal(l.board.mechanic,undefined);assert.equal(l.board.obstacles,undefined);
 }
 assert.equal(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot().levels['fruit.intro.010'],undefined);
});

test('retired Blossom Brook entries stay closed while the main route continues its orchard lessons',()=>{
 const {app}=fixture(45,0);assert.equal(app.canEnter('fruit.advanced.001'),false);assert.throws(()=>app.start('fruit.advanced.001'),/尚未开放/);
 assert.equal(app.snapshot().fruitCampaign.learned,0);
 assert.equal(app.previewLevel('fruit.intro.046').fruit.recipe.lesson,'crate');
});

test('lesson completion saves atomically; a completed lesson retains its original recipe on replay',()=>{
 const {storage,app}=fixture(8,0);app.start('fruit.intro.009');const start=app.snapshot();
 assert.equal(app.level('fruit.intro.009').fruit.recipe.lesson,'crate');
 storage.fail=true;assert.throws(()=>app.submit(['r1c2','r1c3','r2c4']),/quota/);assert.deepEqual(app.snapshot(),start);storage.fail=false;
 while(app.snapshot().activeRun.board.status==='ready')app.submit(growthConnection(app.snapshot().activeRun.board,areAdjacent)||app.hint());
 assert.equal(app.snapshot().activeRun.board.status,'won');assert.equal(app.snapshot().fruitCampaign.learned,lessonBit('crate'));
 const fixed=app.level('fruit.intro.009');app.start('fruit.intro.009');assert.deepEqual(app.level('fruit.intro.009'),fixed);assert.equal(app.level('fruit.intro.009').fruit.recipe.lesson,'crate');
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot(),app.snapshot());assert.equal(fruitClears(app.snapshot()),9);
});

test('unlearned rules never enter generated templates; every declared lesson has a valid teaching board',()=>{
 let learned=0;
 for(const lesson of FRUIT_LESSONS.filter(item=>item.id!=='irrigation')){
  const base=localLevel('fruit.intro.200'),ref={version:1,ordinal:lesson.minimum+1,learned,lesson:lesson.id};
  const l=formalFruitRecipe(base,ref),game=new LevelSession(l.board,123);
  assert.ok(validateSnapshot(game.snapshot(),l.board),lesson.id);assert.equal(game.submit(['r1c2','r1c3','r2c4']).accepted,true);
  if(lesson.id==='plant')assert.equal(game.snapshot().mechanic.plants[0].mature,true);
  if(lesson.id==='ice')assert.equal(game.snapshot().cells.find(c=>c.id==='r1c2').cover,undefined);
  learned|=lessonBit(lesson.id);
 }
 for(const mask of [0,1,3,7,15,31,63,127])for(let n=1;n<=100;n++){
  const base=localLevel('fruit.master.'+String(n).padStart(3,'0')),l=formalFruitRecipe(base,{version:1,ordinal:250,learned:mask});
  const game=new LevelSession(l.board,n);assert.ok(validateSnapshot(game.snapshot(),l.board));
  if(!(mask&1))assert.equal(l.board.obstacles,undefined);if(!(mask&2))assert.equal(l.board.requireBridge,false);
  if(!(mask&4))assert.equal(l.board.mechanic,undefined);if(!(mask&32))assert.equal(l.board.covers,undefined);
  assert.ok(l.board.objectives.length+Number(!!l.board.clearCrates)+Number(!!l.board.clearIce)+Number(!!l.board.mechanic)<=3);
 }
});

test('the structure pool varies actual terrain and difficulty stays bounded at large level numbers',()=>{
 const layouts=new Set(),difficulties=new Set();
 for(let n=1;n<=200;n++){
  const l=formalFruitRecipe(localLevel('fruit.intro.'+String(n).padStart(3,'0')),{version:1,ordinal:250,learned:0});
  layouts.add(JSON.stringify(l.board.inactiveCells));difficulties.add(l.fruit.difficulty);assert.ok(l.board.steps>=9&&l.board.steps<=16);
 }
 assert.equal(layouts.size,18);assert.deepEqual([...difficulties].sort(),['hard','normal','rest','trial']);
 const large=formalFruitRecipe(localLevel('fruit.master.1000001'),{version:1,ordinal:1000001,learned:127});assert.ok(new LevelSession(large.board,2).hint());
});

test('retry uses the original lesson recipe after learning or changing gardens',()=>{
 const {storage,app}=fixture(40,3);app.start('fruit.intro.041');const expected=app.level('fruit.intro.041');
 const p=app.snapshot();p.fruitCampaign.learned=127;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const restored=new LocalPlaySession(storage,LOCAL_CAMPAIGN);restored.start('fruit.intro.041');assert.deepEqual(restored.level('fruit.intro.041'),expected);
});

test('new recipes avoid repeating layouts within a cycle and calibrate moves by family while retaining v1',()=>{
 const shapes=new Set(),budgets=new Map();
 for(let n=1;n<=180;n++){
  const base=localLevel('fruit.intro.'+String(n).padStart(3,'0'));
  const current=formalFruitRecipe(base,{version:2,ordinal:250,learned:127}),old=formalFruitRecipe(base,{version:1,ordinal:250,learned:127});
  assert.ok(validateSnapshot(new LevelSession(current.board,n).snapshot(),current.board));
  if(n<=18)shapes.add(current.fruit.shape);
  assert.ok(current.board.steps>=7&&current.board.steps<=18);
  const key=current.fruit.family+':'+current.fruit.difficulty;if(!current.board.mechanic||current.board.mechanic.plants.length===1)budgets.set(key,current.board.steps);
  assert.equal(old.fruit.recipe.version,1);
 }
 assert.equal(shapes.size,18);assert.ok(budgets.get('crate:normal')<budgets.get('plant:normal'));
 assert.ok(budgets.get('crate:hard')<budgets.get('crate:normal'));
});

test('legacy players practice between overdue lessons instead of receiving consecutive new rules',()=>{
 const {storage,app}=fixture(200,1),p=app.snapshot();p.fruitCampaign.lessonAt=200;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const current=new LocalPlaySession(storage,LOCAL_CAMPAIGN);assert.equal(current.level('fruit.intro.201').fruit.recipe.lesson,undefined);
 const next=current.snapshot();for(let n=201;n<=204;n++)next.levels['fruit.intro.'+n]={clears:1,bestStars:2,bestScore:3000};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(next));assert.equal(new LocalPlaySession(storage,LOCAL_CAMPAIGN).level('fruit.intro.205').fruit.recipe.lesson,'bridge');
});

test('the current opening teaches a real six-fruit chain and reserves pressure for later stages',()=>{
 const {storage,app}=fixture(0,0);
 for(let cleared=0;cleared<8;cleared++){
  const p=app.snapshot();for(let n=1;n<=cleared;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestStars:2,bestScore:3000};
  storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const current=new LocalPlaySession(storage,LOCAL_CAMPAIGN),l=current.level('fruit.intro.'+String(cleared+1).padStart(3,'0'));
  assert.ok(!['hard','trial'].includes(l.fruit.difficulty));assert.equal(l.board.requireBridge,false);if(cleared===2)assert.deepEqual(l.board.obstacles,[{cell:'r3c3',hp:1}]);else assert.equal(l.board.obstacles,undefined);
  if(cleared===2){const game=new LevelSession(l.board,123),r=game.submit(Array.from({length:6},(_,c)=>'r1c'+c));assert.equal(r.accepted,true);assert.equal(r.generated.length,1);}
 }
});

test('post-lesson practice focuses on the learned rule at normal difficulty',()=>{
 const {storage,app}=fixture(9,1),p=app.snapshot();p.fruitCampaign.lessonAt=9;p.fruitCampaign.lastLesson='crate';storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const next=new LocalPlaySession(storage,LOCAL_CAMPAIGN),l=next.level('fruit.intro.010');assert.equal(l.fruit.recipe.practice,'crate');assert.equal(l.fruit.family,'crate');assert.equal(l.fruit.difficulty,'normal');
 assert.ok(l.board.obstacles);assert.equal(l.board.mechanic,undefined);
});


test('milestones introduce permanent template eligibility and learned rules can recur in consecutive levels',()=>{
 const seen=new Set(),consecutive=new Set();let previous=[];
 for(let n=171;n<=370;n++){
  const level=formalFruitRecipe(localLevel('fruit.intro.'+String(n).padStart(3,'0')),{version:4,ordinal:n,learned:127});
  const rules=[...(level.board.obstacles?.length?['crate']:[]),...(level.board.requireBridge?['bridge']:[]),...(level.board.mechanic?['plant']:[]),...(level.board.covers?.length?['ice']:[])];
  for(const r of rules){seen.add(r);if(previous.includes(r))consecutive.add(r);}previous=rules;
 }
 assert.deepEqual([...seen].sort(),['bridge','crate','ice','plant']);assert.deepEqual([...consecutive].sort(),['bridge','crate','ice','plant']);
 for(const lesson of ['dual','reinforced','double-ice'])for(let n=1;n<=4;n++){
  const level=formalFruitRecipe(localLevel('fruit.intro.'+String(170+n).padStart(3,'0')),{version:4,ordinal:170+n,learned:127,practice:lesson});
  if(lesson==='dual')assert.equal(level.board.mechanic.plants.length,2);
  if(lesson==='reinforced')assert.ok(level.board.obstacles.some(c=>c.hp===2));
  if(lesson==='double-ice')assert.ok(level.board.covers.some(c=>c.hp===2));
 }
});

test('the orchard opening preserves published v12 attempts and leaves a turning apple chain after the teaching move',()=>{
 const id='fruit.intro.001', {storage,app}=fixture(0,0);
 const old=app.snapshot(), ref={...app.previewLevel(id).fruit.recipe};delete ref.openingCourse;
 old.fruitCampaign={version:1,learned:0,recipes:{[id]:ref}};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(old));
 const legacy=new LocalPlaySession(storage,LOCAL_CAMPAIGN);legacy.start(id);
 assert.equal(legacy.level(id).fruit.recipe.openingCourse,undefined);
 assert.ok(legacy.submit(legacy.hint()).accepted);
 const before=legacy.snapshot().activeRun;
 assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot().activeRun,before);

 const fresh=fixture(0,0).app;fresh.start(id);
 assert.ok(fresh.submit(['r0c1','r0c2','r1c2']).accepted);
 assert.equal(fresh.snapshot().activeRun.board.objectives[0].remaining,9);
 assert.ok(fresh.submit(['r4c4','r4c5','r5c5','r5c6','r6c6','r6c5']).accepted);
 assert.equal(fresh.snapshot().activeRun.board.objectives[0].remaining,3);
});
