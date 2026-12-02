// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {gardenMapModel,gardenArtKey,saveGardenVisit,readGardenVisit,markGardenBattle,gardenBattleOrigin,GARDEN_VIEW_KEY,
 gardenMapItem,gardenRouteModel,gardenRouteLevelId,gardenRouteNumber,GARDEN_ROUTE_LAYOUT_VERSION}=require('../../temp/gameplay-tests/ui/gameplay/GardenMapModel.js');
const {bestConnection}=require('./helpers/garden-autoplay.cjs');
const {areAdjacent}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
function setup(cleared=0,experience=0){
 const data={},storage={getItem:k=>data[k]??null,setItem:(k,v)=>data[k]=v};let app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);
 const p=app.snapshot();p.character.experience=experience;for(let n=1;n<=cleared;n++)p.levels[`fruit.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:3000,bestStars:n%3+1};
 storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));app=new LocalPlaySession(storage,LOCAL_CAMPAIGN);return {data,storage,app};
}
const model=app=>gardenMapModel('chapter.fruit.intro',app.snapshot(),id=>app.canEnter(id));
test('garden browsing is read-only and the footer defaults to the frontier without a selected-level state',()=>{
 const {data,app}=setup(),before=JSON.stringify(data),m=model(app);
 assert.equal(m.currentNumber,1);assert.equal(m.maxPreview,21);assert.equal(m.levels.length,21);assert.equal(m.continueId,'fruit.intro.001');assert.equal(m.levels[1].state,'locked');assert.equal('selectedId' in m,false);assert.equal(JSON.stringify(data),before);
});
test('legacy selected-level preferences are ignored while valid scroll is preserved and saved without selection',()=>{
 const {storage,app}=setup(3),raw=storage.getItem(LOCAL_PLAY_SAVE_KEY);
 storage.setItem(GARDEN_VIEW_KEY,JSON.stringify({'chapter.fruit.intro':{selectedId:'fruit.intro.001',currentNumber:4,offset:315}}));
 const visit=readGardenVisit(storage,'chapter.fruit.intro');assert.deepEqual(visit,{currentNumber:4,offset:315});
 const m=model(app);assert.equal(m.continueId,'fruit.intro.004');assert.equal(m.currentNumber,4);assert.equal(m.maxPreview,24);assert.equal(m.levels[0].stars,2);
 saveGardenVisit(storage,'chapter.fruit.intro',{...visit,selectedId:'fruit.intro.002'});
 assert.equal(storage.getItem(GARDEN_VIEW_KEY).includes('selectedId'),false);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
});
test('changed road layouts discard old pixel offsets without touching the archive or other garden visits',()=>{
 const {storage}=setup(6),raw=storage.getItem(LOCAL_PLAY_SAVE_KEY);
 storage.setItem(GARDEN_VIEW_KEY,JSON.stringify({'chapter.fruit.intro':{currentNumber:7,offset:2900},'chapter.pet.intro':{currentNumber:2,offset:600,layoutVersion:2}}));
 assert.equal(readGardenVisit(storage,'chapter.fruit.intro',2),undefined);
 saveGardenVisit(storage,'chapter.fruit.intro',{currentNumber:7,offset:720,layoutVersion:2});
 assert.deepEqual(readGardenVisit(storage,'chapter.fruit.intro',2),{currentNumber:7,offset:720,layoutVersion:2});
 assert.equal(readGardenVisit(storage,'chapter.fruit.intro',3),undefined);
 assert.deepEqual(readGardenVisit(storage,'chapter.pet.intro',2),{currentNumber:2,offset:600,layoutVersion:2});
 assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
});
test('the footer resumes an actual unfinished replay without moving the progress marker or mutating the run',()=>{
 const {storage,app}=setup(6);app.start('fruit.intro.006');app.submit(app.hint());const raw=storage.getItem(LOCAL_PLAY_SAVE_KEY),m=model(app);
 assert.equal(m.continueId,'fruit.intro.006');assert.equal(m.currentNumber,7);assert.equal(m.maxPreview,27);assert.equal('selectedId' in m,false);assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
});
test('a settled replay returns the footer to the frontier, and an unfinished other garden does not hijack it',()=>{
 const {app}=setup(12,30*26*25);app.start('fruit.intro.001');
 const candidate=app.level('fruit.intro.001').fruit.recipe.candidate;
 if(candidate){const row=JSON.parse(require('fs').readFileSync('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json')).candidates.find(r=>r.candidate.id===candidate);
  for(const action of row.reference.actions)assert.equal(app.submit(action).accepted,true);
 }else for(let turn=0;app.snapshot().activeRun.board.status==='ready'&&turn<30;turn++){
  const board=app.snapshot().activeRun.board;assert.equal(app.submit(bestConnection(board,areAdjacent)||app.hint()).accepted,true);
 }
 assert.equal(app.settlement().outcome,'won');assert.equal(model(app).continueId,'fruit.intro.013');
 app.start('pet.intro.001');assert.equal(model(app).continueId,'fruit.intro.013');assert.equal(model(app).currentNumber,13);
});
test('new clears advance the footer directly and the seventh level remains playable',()=>{
 const {app}=setup(4);assert.equal(model(app).continueId,'fruit.intro.005');
 const done=setup(6),m=model(done.app);assert.equal(m.complete,false);assert.equal(m.currentNumber,7);assert.equal(m.maxPreview,27);assert.equal(m.continueId,'fruit.intro.007');assert.equal(done.app.canEnter(m.continueId),true);
});
test('a new player can enter the forest and invalid view preferences cannot replace gameplay data',()=>{
 const {data,storage,app}=setup();assert.equal(gardenMapModel('chapter.pet.intro',app.snapshot(),id=>app.canEnter(id)).currentNumber,1);storage.setItem(GARDEN_VIEW_KEY,'{bad');assert.equal(readGardenVisit(storage,'chapter.fruit.intro'),undefined);assert.equal(new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot().wallet.coins,0);assert.ok(data[LOCAL_PLAY_SAVE_KEY]);
});
test('battle return marker survives reload but cannot hijack a different attempt',()=>{
 const {storage,app}=setup(1);app.start('fruit.intro.001');markGardenBattle(storage,app.snapshot());assert.equal(gardenBattleOrigin(storage,new LocalPlaySession(storage,LOCAL_CAMPAIGN).snapshot()),'chapter.fruit.intro');app.start('fruit.intro.002');assert.equal(gardenBattleOrigin(storage,app.snapshot()),null);
});
test('art identity is bound to stable garden IDs rather than catalog ordering',()=>{
 const {GARDEN_WORLDS}=require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');GARDEN_WORLDS[1].districts.reverse();try{assert.equal(gardenArtKey('chapter.pet.intro'),'forest_pine');assert.equal(gardenArtKey('chapter.pet.master'),'forest_moon');assert.throws(()=>gardenArtKey('chapter.pet.fourth'),/尚未配置/);}finally{GARDEN_WORLDS[1].districts.reverse();}
});
for(const theme of ['fruit','pet','ocean'])test(`${theme} route keeps the first garden gameplay across scenery changes and into the infinite stretch`,()=>{
 const {app,storage}=setup(20);
 const profile=app.snapshot(),root=`chapter.${theme}.intro`;
 for(let n=1;n<=20;n++)profile.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:3000,bestStars:2};
 const m=gardenRouteModel(root,profile,()=>true);
 assert.equal(m.currentNumber,21);
 assert.equal(m.maxPreview,41);assert.equal(gardenMapItem(m,41).state,'locked');assert.equal(gardenMapItem(m,42),undefined);
 assert.equal(m.continueId,`${theme}.intro.021`);
 assert.equal(gardenMapItem(m,20).state,'passed');
 const boundaries=[[11,`${theme}.intro.011`],[14,`${theme}.intro.014`],[20,`${theme}.intro.020`],
  [21,`${theme}.intro.021`],[40,`${theme}.intro.040`],[41,`${theme}.intro.041`],[70,`${theme}.intro.070`],[10041,`${theme}.intro.10041`]];
 for(const [number,id] of boundaries){
  assert.equal(gardenRouteLevelId(root,number),id);
  assert.equal(gardenRouteNumber(id),number);
 }
 for(let number=21;number<=40;number++)profile.levels[gardenRouteLevelId(root,number)]={clears:1,bestScore:3000,bestStars:2};
 const finalStretch=gardenRouteModel(root,profile,()=>true);
 assert.equal(finalStretch.currentNumber,41);
 assert.equal(finalStretch.maxPreview,61);assert.equal(gardenMapItem(finalStretch,61).state,'locked');
 assert.equal(finalStretch.continueId,`${theme}.intro.041`);
 assert.equal(gardenRouteNumber(`${theme}.intro.021`),21);
 assert.equal(gardenRouteNumber(`${theme}.advanced.021`),undefined);
 saveGardenVisit(storage,root,{currentNumber:20,offset:75,layoutVersion:10});
 saveGardenVisit(storage,root,{currentNumber:21,offset:100,layoutVersion:GARDEN_ROUTE_LAYOUT_VERSION});
 assert.equal(readGardenVisit(storage,root,10).offset,75);
 assert.equal(readGardenVisit(storage,root,GARDEN_ROUTE_LAYOUT_VERSION).offset,100);
});
test('route previews expose the next twenty positions without rewriting earned progress or changing normal maps',()=>{
 const {GARDEN_PLAYTEST}=require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
 const {app,storage}=setup(),profile=app.snapshot(),before=storage.getItem(LOCAL_PLAY_SAVE_KEY);
 GARDEN_PLAYTEST.unlockAll=true;
 try{
  for(const theme of ['fruit','pet','ocean']){
   const m=gardenRouteModel(`chapter.${theme}.intro`,profile,()=>true);
   assert.equal(m.maxPreview,21);assert.equal(m.currentNumber,1);
   assert.equal(gardenMapItem(m,21).state,'unlocked');assert.equal(gardenMapItem(m,21).id,`${theme}.intro.021`);
   assert.equal(gardenMapItem(m,22),undefined);
  }
 }finally{GARDEN_PLAYTEST.unlockAll=false;}
 assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),before);
 assert.equal(model(app).maxPreview,21);
});
test('an unfinished run resumes only its own world route, with independent scroll preferences',()=>{
 const {app,storage}=setup(20,30*26*25);app.start('pet.intro.001');
 const p=app.snapshot();
 assert.equal(gardenRouteModel('chapter.pet.master',p,()=>true).continueId,'pet.intro.001');
 assert.equal(gardenRouteModel('chapter.fruit.intro',p,()=>true).continueId,'fruit.intro.021');
 for(const [i,theme]of ['fruit','pet','ocean'].entries())saveGardenVisit(storage,`chapter.${theme}.intro`,{currentNumber:21,offset:i*100,layoutVersion:GARDEN_ROUTE_LAYOUT_VERSION});
 for(const [i,theme]of ['fruit','pet','ocean'].entries())assert.equal(readGardenVisit(storage,`chapter.${theme}.intro`,GARDEN_ROUTE_LAYOUT_VERSION).offset,i*100);
});
