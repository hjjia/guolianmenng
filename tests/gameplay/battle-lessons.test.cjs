const test=require('node:test'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession}=require(root+'gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,activeCampaign}=require(root+'gameplay/levels/LocalLevelCatalog.js');
const {GARDEN_PLAYTEST,ATLAS_PREVIEW_SAVE_KEY}=require(root+'gameplay/levels/WorldCatalog.js');
const {battleLessonKey,shouldExplainBattle}=require(root+'gameplay/application/BattleLessons.js');
const {lessonBit}=require(root+'gameplay/levels/fruit/FruitCampaign.js');
const id=(t,n)=>`${t}.intro.${String(n).padStart(3,'0')}`;
function disk(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}
function preview(fn){const previous={...GARDEN_PLAYTEST};GARDEN_PLAYTEST.atlas=true;GARDEN_PLAYTEST.unlockAll=true;
 try{const storage=disk(),source=activeCampaign(),app=new LocalPlaySession(storage,source);return fn({storage,source,app});}finally{Object.assign(GARDEN_PLAYTEST,previous);}}
test('free stage selection uses the selected route number while leaving actual progress, learned rules and production bytes untouched',()=>preview(({storage,app})=>{
 storage.setItem('guolianmeng.local.play.v1','production sentinel');const before=app.snapshot();
 const level=app.previewLevel(id('fruit',70));assert.equal(level.fruit.recipe.ordinal,70);assert.equal(level.fruit.difficulty,'normal');
 assert.equal(battleLessonKey(level,before),undefined);app.start(level.id);const p=app.snapshot();
 assert.equal(p.activeRun.context.levelId,id('fruit',70));assert.equal(p.fruitCampaign.recipes[level.id].ordinal,70);
 assert.deepEqual(p.levels,{});assert.equal(p.fruitCampaign.learned,0);assert.equal(p.character.experience,0);
 assert.equal(storage.getItem('guolianmeng.local.play.v1'),'production sentinel');
 assert.deepEqual(new LocalPlaySession(storage,activeCampaign()).snapshot().activeRun,p.activeRun);
}));
test('only genuine first-rule introductions explain themselves; normal, practice and appearance discoveries play without a lesson',()=>preview(({app})=>{
 const p=app.snapshot();
 for(const [n,rule]of [[1,'basics'],[3,'crate'],[9,'crate'],[21,'bridge'],[41,'plant'],[71,'dual'],[81,'reinforced'],[111,'ice'],[161,'double-ice'],[171,'irrigation']]){
  const l=app.previewLevel(id('fruit',n));assert.equal(l.fruit.recipe.ordinal,n);assert.equal(battleLessonKey(l,p),'fruit.'+rule,n);
 }
 for(const n of [2,8,20,22,23,27,40,42,43,70,172,173])assert.equal(shouldExplainBattle(app.previewLevel(id('fruit',n)),p),false,n);
 assert.ok(app.previewLevel(id('fruit',27)).fruit.recipe.variety.discovery);
}));
test('acknowledged rules stay acknowledged on failed retries without granting completion or learned mechanics',()=>preview(({app})=>{
 const level=app.previewLevel(id('fruit',9)),p=app.snapshot();
 assert.equal(shouldExplainBattle(level,p),true);assert.equal(shouldExplainBattle(level,p,['fruit.crate']),false);
 assert.deepEqual(p.levels,{});assert.equal(p.fruitCampaign,undefined);
 assert.equal(shouldExplainBattle(app.previewLevel(id('fruit',1)),p,[],true),false,'the initial connection guide already covers fruit basics');
}));
test('learned rules and cleared old teaching recipes never require another introduction',()=>preview(({app})=>{
 const level=app.previewLevel(id('fruit',21)),p=app.snapshot();p.fruitCampaign={version:1,learned:lessonBit('bridge'),recipes:{}};
 assert.equal(battleLessonKey(level,p),undefined);p.fruitCampaign.learned=0;p.levels[level.id]={clears:1,bestStars:2,bestScore:3000};
 assert.equal(battleLessonKey(level,p),undefined);
}));
test('forest practice and ordinary later routes are quiet, with introductions reserved for their new rules',()=>preview(({app})=>{
 const p=app.snapshot();
 for(const [n,key]of [[1,'pet.rescue-vines'],[9,'pet.bridge'],[21,'pet.mushroom'],[41,'pet.gates'],[71,'pet.log'],[111,'pet.treasure']])assert.equal(battleLessonKey(app.previewLevel(id('pet',n)),p),key,n);
 for(const n of [2,3,4,6,7,8,10,11,20,22,23,27,70,72,112])assert.equal(shouldExplainBattle(app.previewLevel(id('pet',n)),p,['pet.rescue-vines']),false,n);
 for(const [n,key]of [[1,'ocean.basics'],[9,'ocean.reef'],[21,'ocean.tide'],[41,'ocean.shell'],[71,'ocean.bubble'],[111,'ocean.coral']])assert.equal(battleLessonKey(app.previewLevel(id('ocean',n)),p),key,n);
 for(const n of [2,3,4,7,8,10,11,12,20,22,27,70,72,112])assert.equal(shouldExplainBattle(app.previewLevel(id('ocean',n)),p),false,n);
}));
test('an earlier all-stage preview with a stage-21 opening lesson is retired only in the independent preview save',()=>preview(({storage,source})=>{
 const old=new LocalPlaySession(storage,{...LOCAL_CAMPAIGN,saveKey:ATLAS_PREVIEW_SAVE_KEY});old.start(id('fruit',21));
 assert.equal(old.snapshot().fruitCampaign.recipes[id('fruit',21)].ordinal,1);
 const bytes=storage.getItem(ATLAS_PREVIEW_SAVE_KEY),app=LocalPlaySession.browse(storage,source),p=app.snapshot();
 assert.equal(p.pendingBattle,undefined);assert.equal(p.initialBoard,undefined);assert.equal(storage.getItem(ATLAS_PREVIEW_SAVE_KEY),bytes);
 const next=app.previewLevel(id('fruit',21));assert.equal(next.fruit.recipe.ordinal,21);assert.equal(next.fruit.recipe.lesson,'bridge');
 app.start(next.id);assert.equal(app.snapshot().fruitCampaign.recipes[next.id].ordinal,21);
 assert.equal(storage.getItem(ATLAS_PREVIEW_SAVE_KEY+'.before-route-preview-stages'),bytes);
}));
test('normal progression retains actual earned curriculum progress and its sequential entry gate',()=>{
 const previous={...GARDEN_PLAYTEST};GARDEN_PLAYTEST.atlas=false;GARDEN_PLAYTEST.unlockAll=false;
 try{const app=new LocalPlaySession(disk(),activeCampaign());assert.equal(app.canEnter(id('fruit',21)),false);
  assert.equal(app.previewLevel(id('fruit',21)).fruit.recipe.ordinal,1);assert.deepEqual(app.snapshot().levels,{});
 }finally{Object.assign(GARDEN_PLAYTEST,previous);}
});
