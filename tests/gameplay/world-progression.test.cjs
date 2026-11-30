// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {LOCAL_CAMPAIGN, LOCAL_LEVELS,recommendedLevel,nextChapterLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {GARDEN_WORLDS,journeyExperience,earnedWorldAccess}=require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
function storage(){return {values:new Map(),writes:0,fail:false,getItem(k){return this.values.get(k)??null},setItem(k,v){if(this.fail)throw Error('quota');this.writes++;this.values.set(k,v)}};}
function fixture(records){const disk=storage(),app=new LocalPlaySession(disk, LOCAL_CAMPAIGN),value=app.snapshot();value.levels=records;disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(value));return {disk,app:new LocalPlaySession(disk, LOCAL_CAMPAIGN)};}
const completed=ids=>Object.fromEntries(ids.map(id=>[id,{clears:1,bestStars:1,bestScore:100}]));

test('three world routes open for free at XP levels one, ten and eighteen without inner garden gates',()=>{
 assert.deepEqual(GARDEN_WORLDS.map(w=>w.unlockLevel),[1,10,18]);
 for(const world of GARDEN_WORLDS)for(const garden of world.districts){
  const {disk,app}=fixture({}),p=app.snapshot(),xp=30*world.unlockLevel*(world.unlockLevel-1);
  if(xp){p.character.experience=xp-1;disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));assert.equal(app.canEnter(garden.levelIds[0]),false,garden.id);}
  p.character.experience=xp;disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));assert.equal(app.canEnter(garden.levelIds[0]),garden.tier==='intro',garden.id);
  assert.equal(app.canEnter(garden.levelIds[1]),false,'sequential puzzle prerequisite still applies');
  assert.deepEqual(app.snapshot().levels,{});
 }
 const {app}=fixture(completed(Array.from({length:12},(_,i)=>`fruit.intro.${String(i+1).padStart(3,'0')}`)));
 assert.equal(app.canEnter('fruit.advanced.001'),false,'retired orchard IDs are history only');
 assert.equal(app.canEnter('pet.intro.001'),false);
});
test('old clear milestones and saved unlock lists never bypass XP gates in entry or map projections',()=>{
 const {atlasRegions}=require('../../temp/gameplay-tests/ui/gameplay/AtlasMapModel.js');
 const {readParkProgress,parkAvailability}=require('../../temp/gameplay-tests/ui/gameplay/ParkMapThemes.js');
 const {mapDestination}=require('../../temp/gameplay-tests/ui/gameplay/MapPageModel.js');
 const {gardenMapModel}=require('../../temp/gameplay-tests/ui/gameplay/GardenMapModel.js');
 for(const version of [undefined,2,3]){
  const {disk,app}=fixture(completed(Array.from({length:12},(_,i)=>`fruit.intro.${String(i+1).padStart(3,'0')}`))),p=app.snapshot();
  if(version!==undefined)p.progressionVersion=version;
  p.unlockedGardenIds=GARDEN_WORLDS.flatMap(w=>w.districts.map(d=>d.id));p.wallet.coins=321;
  disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const raw=disk.getItem(LOCAL_PLAY_SAVE_KEY),writes=disk.writes;
  const restored=new LocalPlaySession(disk,LOCAL_CAMPAIGN);assert.deepEqual(restored.snapshot(),p);
  assert.equal(restored.canEnter('fruit.advanced.001'),false);assert.equal(restored.canEnter('pet.intro.001'),false);
  assert.deepEqual(atlasRegions(restored.snapshot()).map(r=>r.revealed),[true,false,false]);
  assert.deepEqual(parkAvailability('fruit',readParkProgress(disk)).gardens,[true,true,true]);
  assert.throws(()=>mapDestination(restored.snapshot(),'world.pet'),/尚未开放/);
  assert.throws(()=>gardenMapModel('chapter.pet.advanced',restored.snapshot(),id=>restored.canEnter(id)),/尚未开放/);
  assert.throws(()=>restored.start('pet.intro.001'),/尚未开放/);
  assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);assert.equal(disk.writes,writes);
  restored.start('fruit.intro.013');assert.equal(new LocalPlaySession(disk,LOCAL_CAMPAIGN).canEnter('pet.advanced.001'),false);
  const q=restored.snapshot();q.character.experience=900;disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(q));
  assert.equal(restored.canEnter('fruit.advanced.001'),false);assert.equal(restored.canEnter('pet.intro.001'),false);
 }
});
test('recommendation stays in the chosen garden and next never ends after six',()=>{
 const {app}=fixture(completed(GARDEN_WORLDS[0].districts[0].levelIds));
 assert.equal(recommendedLevel(app.snapshot().levels,id=>app.canEnter(id)).id,'fruit.intro.007');
 assert.equal(nextChapterLevel(LOCAL_LEVELS[4]).id,'fruit.intro.006');assert.equal(nextChapterLevel(LOCAL_LEVELS[5]).id,'fruit.intro.007');
 assert.equal(recommendedLevel(app.snapshot().levels,id=>app.canEnter(id),'fruit.intro.004').id,'fruit.intro.007');
});

test('legacy free-preview skins normalize to the owning garden atomically, preserving the entire board and economy',()=>{
 const disk=storage(),app=new LocalPlaySession(disk, LOCAL_CAMPAIGN);app.start(LOCAL_LEVELS[0].id);const value=app.snapshot();
 value.activeRun.context.themeId='ocean';disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(value));const raw=disk.getItem(LOCAL_PLAY_SAVE_KEY);
 disk.fail=true;assert.throws(()=>new LocalPlaySession(disk, LOCAL_CAMPAIGN),/quota/);assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 disk.fail=false;const normalized=new LocalPlaySession(disk, LOCAL_CAMPAIGN).snapshot();
 assert.equal(normalized.activeRun.context.themeId,'fruit');assert.deepEqual(normalized.activeRun.board,value.activeRun.board);
 for(const key of ['wallet','character','levels','inventory','nextRunSequence'])assert.deepEqual(normalized[key],value[key]);
 assert.equal(earnedWorldAccess(GARDEN_WORLDS[2],normalized),false);
});

test('reset API clears new-game assets and tutorial state in one write, keeps other archives and never reuses a run ID',()=>{
 const disk=storage(),app=new LocalPlaySession(disk, LOCAL_CAMPAIGN);app.start(LOCAL_LEVELS[0].id);app.submit(app.hint());
 disk.setItem('old.player.archive','untouched');const before=app.snapshot(),raw=disk.getItem(LOCAL_PLAY_SAVE_KEY);
 disk.fail=true;assert.throws(()=>app.resetProgress(),/quota/);assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);assert.deepEqual(app.snapshot(),before);
 disk.fail=false;const writes=disk.writes;app.resetProgress();const fresh=app.snapshot();
 assert.equal(disk.writes,writes+1);assert.deepEqual(fresh.wallet,{coins:0});assert.deepEqual(fresh.character,{experience:0});assert.deepEqual(fresh.levels,{});
 assert.deepEqual(fresh.inventory,{hint:3,hammer:3,shuffle:3});assert.equal(fresh.activeRun,null);assert.equal(fresh.tutorial.firstConnectionComplete,false);
 assert.equal(disk.getItem('old.player.archive'),'untouched');assert.notEqual(app.start(LOCAL_LEVELS[0].id).runId,before.activeRun.context.runId);
 assert.deepEqual(new LocalPlaySession(disk, LOCAL_CAMPAIGN).snapshot(),app.snapshot());
});

test('required bridges are real goals: collecting with a hammer does not win until a connection opens the route',()=>{
 const definition={id:'bridge.required',rulesVersion:'local-v2',rows:3,cols:3,steps:5,kinds:['red'],inactiveCells:['r1c1'],bridgeCells:['r1c1'],bridgeThreshold:3,requireBridge:true,objectives:[{kind:'red',count:1}]};
 const game=new LevelSession(definition,21);game.hammer('r0c0');let board=game.snapshot();
 assert.equal(board.objectives[0].remaining,0);assert.equal(board.status,'ready');assert.equal(board.bridge.energy,0);assert.ok(validateSnapshot(board,definition));
 game.submit(game.hint());board=game.snapshot();assert.equal(board.bridge.activated,true);assert.equal(board.status,'won');assert.ok(board.cells.find(c=>c.id==='r1c1').piece);
 assert.equal(validateSnapshot({...board,bridgeRequired:false},definition),false);
});

test('experience levels are derived from preserved XP at exact thresholds, including large valid totals',()=>{
 assert.deepEqual(journeyExperience(0),{level:1,earned:0,needed:60,progress:0,nextTotal:60});
 assert.equal(journeyExperience(59).level,1);assert.equal(journeyExperience(60).level,2);assert.equal(journeyExperience(180).level,3);
 assert.equal(journeyExperience(90).earned,30);assert.ok(journeyExperience(Number.MAX_SAFE_INTEGER).level>1000000);
});
