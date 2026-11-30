const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {FRUIT_APPEARANCES}=require('../../temp/gameplay-tests/themes/FruitAppearances.js');
const {themeForPalette}=require('../../temp/gameplay-tests/themes/ThemeCatalog.js');
const {initialFruitVariety,selectFruitVariety,validFruitVariety,FRUIT_PALETTE_SLOTS}=require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitVariety.js');
const {CURRENT_FRUIT_RECIPE,prepareFruitRecipe,completeFruitLesson,formalFruitRecipe,validFruitCampaign}=require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,localLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
function disk(){const m=new Map();return{fail:false,getItem:k=>m.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');m.set(k,v);}};}
function fixture(clears=26,learned=3){const storage=disk(),clock={now:Date.parse('2026-11-13T04:00:00Z')},app=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>clock.now),p=app.snapshot();
 for(let n=1;n<=clears;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:10000,bestStars:3};
 p.fruitCampaign={version:1,learned,recipes:{}};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return{storage,clock,app:new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>clock.now)};}

test('all 32 fruit pictures have distinct IDs and real normal/selected resources; palettes never merge matching categories',()=>{
 assert.equal(FRUIT_APPEARANCES.length,32);assert.equal(new Set(FRUIT_APPEARANCES.map(f=>f.id)).size,32);
 const initial=initialFruitVariety();assert.ok(validFruitVariety(initial));
 for(const fruit of FRUIT_APPEARANCES){
  const palette={...initial.palette};
  if(!Object.values(palette).includes(fruit.id))palette.red=fruit.id;
  const theme=themeForPalette('fruit',palette);assert.equal(new Set(Object.values(theme.appearances).map(f=>f.path)).size,6);
  for(const suffix of ['', '_selected'])assert.ok(['.png','.webp'].some(ext=>fs.existsSync('assets/bundles/theme-fruit/'+fruit.path+suffix+ext)),fruit.id+suffix);
 }
 assert.equal(themeForPalette('pet').appearances.red.name,'小猫');assert.equal(themeForPalette('ocean').appearances.red.name,'小丑鱼');
 assert.throws(()=>themeForPalette('fruit',{...initial.palette,pink:'apple'}));
});

test('the full orchard curriculum introduces one fruit at a time, holds it for eight stages and revisits older fruit',()=>{
 const {app}=fixture(0),p=app.snapshot();p.fruitCampaign={version:1,learned:0,recipes:{}};
 const discoveries=[],seen=new Set(FRUIT_APPEARANCES.slice(0,6).map(f=>f.id));let previous=initialFruitVariety(),oldReturns=0;
 for(let n=1;n<=1400;n++){
  const id='fruit.intro.'+String(n).padStart(3,'0'),base=localLevel(id);prepareFruitRecipe(p,base);
  const ref=p.fruitCampaign.recipes[id],selection=ref.variety,level=formalFruitRecipe(base,ref),state=selection.state;
  assert.ok(validFruitVariety(state));assert.ok(validFruitCampaign({version:1,learned:ref.learned,recipes:{[id]:ref}}));
  const changed=FRUIT_PALETTE_SLOTS.filter(slot=>state.palette[slot]!==previous.palette[slot]);assert.ok(changed.length<=1);
  if(changed.length)assert.ok(n-previous.lastChangedAt>=8);
  if(selection.discovery){
   assert.equal(state.unlocked,previous.unlocked+1);assert.equal(changed.length,1);assert.ok(!seen.has(selection.discovery.id));
   assert.ok(!ref.lesson&&!ref.practice);assert.ok(['normal','rest'].includes(level.fruit.difficulty));
   assert.ok(level.board.kinds.includes(selection.discovery.slot));assert.ok(level.board.objectives.some(g=>g.kind===selection.discovery.slot));
   assert.equal(level.title.zh,FRUIT_APPEARANCES[state.unlocked-1].name+'初见');
   if(discoveries.length)assert.ok(n-discoveries.at(-1).ordinal>=25);
   discoveries.push({ordinal:n,id:selection.discovery.id});seen.add(selection.discovery.id);
  }else if(changed.length){oldReturns++;assert.ok(seen.has(state.palette[changed[0]]));}
  const latest=discoveries.at(-1);if(latest&&n<latest.ordinal+8)assert.ok(Object.values(state.palette).includes(latest.id));
  assert.ok(level.board.kinds.length<=7);assert.equal(new Set(level.board.kinds.map(k=>level.piecePalette[k])).size,level.board.kinds.length);
  if(level.board.mechanic?.kind==='fruit-growth')for(const plant of level.board.mechanic.plants)assert.ok(level.board.objectives.every(g=>g.kind!==plant.nutrient));
  if(selection.discovery)assert.ok(validateSnapshot(new LevelSession(level.board,n).snapshot(),level.board));
  completeFruitLesson(p,level);p.levels[id]={clears:1,bestScore:10000,bestStars:3};previous=state;
 }
 assert.equal(discoveries.length,26);assert.equal(seen.size,32);assert.equal(discoveries[0].ordinal,27);assert.ok(discoveries.at(-1).ordinal>1000);assert.ok(oldReturns>50);
});

test('map previews and failed saves do not discover fruit; retries, reloads and a completed replay preserve or advance the right palette',()=>{
 const {storage,clock,app}=fixture(),id='fruit.intro.027',before=storage.getItem(LOCAL_PLAY_SAVE_KEY),preview=app.previewLevel(id);
 assert.equal(preview.fruit.recipe.variety.discovery.id,'banana');assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),before);
 storage.fail=true;assert.throws(()=>app.start(id),/quota/);storage.fail=false;assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),before);
 let tries=0;
 while(!app.snapshot().levels[id]&&tries++<12){
  app.finalizeLoss();if(!app.staminaStatus().lives)clock.now+=30*60*1000;app.start(id);
  assert.deepEqual(app.level(id).piecePalette,preview.piecePalette);assert.equal(app.snapshot().fruitCampaign.variety?.unlocked||6,6);
  const bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY),restored=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>clock.now);
  assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);assert.deepEqual(restored.snapshot(),app.snapshot());assert.deepEqual(restored.level(id).piecePalette,preview.piecePalette);
  while(app.snapshot().activeRun.board.status==='ready'){const b=app.snapshot().activeRun.board;app.submit(growthConnection(b,areAdjacent)||app.hint());}
 }
 assert.ok(app.snapshot().levels[id]);const state=app.snapshot().fruitCampaign.variety;assert.equal(state.unlocked,7);assert.equal(state.nextAt,52);
 const fixed=app.level(id);app.start(id);assert.deepEqual(app.level(id),fixed);assert.equal(app.level(id).fruit.recipe.variety.discovery.id,'banana');assert.deepEqual(app.snapshot().fruitCampaign.variety,state);
});

test('overdue legacy progress discovers only one fruit and forged or duplicate palettes are rejected',()=>{
 const {app}=fixture(200,255),level=app.previewLevel('fruit.intro.201'),r=level.fruit.recipe;
 assert.equal(r.variety.state.unlocked,7);assert.equal(r.variety.state.nextAt,r.ordinal+25);
 const state={version:1,learned:r.learned,recipes:{[level.id]:r}};assert.ok(validFruitCampaign(state));
 const forged=JSON.parse(JSON.stringify(state));forged.recipes[level.id].variety.state.palette.pink=forged.recipes[level.id].variety.state.palette.red;assert.equal(validFruitCampaign(forged),false);
 const skipped=JSON.parse(JSON.stringify(state));skipped.recipes[level.id].variety.discovery.id='guava';assert.equal(validFruitCampaign(skipped),false);
 const blocked=selectFruitVariety(undefined,200,{familiar:false,plant:false});assert.equal(blocked.discovery,undefined);assert.equal(blocked.state.unlocked,6);
});

test('a v6 board has its original pictures and bytes until an explicit restart prepares the v7 palette',()=>{
 const storage=disk(),id='fruit.intro.001',oldSource={...LOCAL_CAMPAIGN,prepare(p,l){
  p.fruitCampaign={version:1,learned:0,recipes:{[l.id]:{version:6,ordinal:1,learned:0,plan:{family:'collect',difficulty:'teaching',shape:0,pressure:.98}}}};
 }};
 const old=new LocalPlaySession(storage,oldSource);old.start(id);old.submit(old.hint().slice(0,3));
 const saved=old.snapshot(),bytes=storage.getItem(LOCAL_PLAY_SAVE_KEY),app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);
 assert.deepEqual(app.snapshot(),saved);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);assert.equal(app.level(id).piecePalette,undefined);
 const preview=app.previewLevel(id);assert.equal(preview.fruit.recipe.version,CURRENT_FRUIT_RECIPE);assert.equal(preview.piecePalette.red,'apple');assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
 app.start(id);assert.equal(app.level(id).fruit.recipe.version,CURRENT_FRUIT_RECIPE);assert.deepEqual(app.level(id).piecePalette,preview.piecePalette);
});
