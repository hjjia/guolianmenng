// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const assert=require('node:assert/strict');
const test=require('node:test');
const {GARDEN_WORLDS,districtRoute,gardenJourney,currentGarden,earnedGardenAccess}=require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
const {LOCAL_LEVELS,buildLocalLevels,localLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {PRESENTATION_STYLES}=require('../../temp/gameplay-tests/themes/PresentationCatalog.js');
const copy=value=>JSON.parse(JSON.stringify(value));
const opening=(energyMode='connection-bands')=>({id:'energy.test',rulesVersion:'local-v2',rows:6,cols:6,steps:20,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:8,bridgeChargeThreshold:6,energyMode,objectives:[{kind:'red',count:200}]});
const path=count=>Array.from({length:count},(_,i)=>`r${Math.floor(i/6)}c${Math.floor(i/6)%2?5-i%6:i%6}`);

test('legacy scenery districts share their world gate despite old individual unlock metadata',()=>{
 const world=copy(GARDEN_WORLDS[0]);
 world.districts.forEach((d,i)=>{d.unlockLevel=i+1;});
 for(let i=3;i<8;i++)world.districts.push({...copy(world.districts[0]),id:'chapter.fruit.extra.'+i,levelIds:['fruit.extra.'+i],unlockLevel:i+1});
 const records={},progress={levels:records,character:{experience:0}};
 for(let cleared=0;cleared<world.districts.length;cleared++){
  progress.character.experience=30*(cleared+1)*cleared;
  const entries=gardenJourney(world,progress),locked=entries.filter(e=>!e.open);
  assert.equal(entries.filter(e=>e.open).length,world.districts.length);
  assert.deepEqual(locked,[]);
  assert.equal(currentGarden(world,progress,world.districts[0].id).id,world.districts[0].id);
  for(const id of world.districts[cleared].levelIds)records[id]={clears:1};
 }
 assert.equal(gardenJourney(world,progress).filter(e=>!e.open).length,0);
 assert.equal(currentGarden(world,progress).id,world.districts.at(-1).id);
});
test('an unopened park hides all stage-bearing gardens and exposes at most two real closed entrances',()=>{
 const world=GARDEN_WORLDS[1],before=JSON.stringify(world),entries=gardenJourney(world,{levels:{}});
 assert.equal(entries.length,2);assert.ok(entries.every(e=>!e.open));
 assert.equal(JSON.stringify(world),before);
 const records={};
 const progress={levels:records,character:{experience:30*26*25}};
 const opened=gardenJourney(world,progress);assert.equal(opened.filter(e=>e.open).length,3);assert.equal(opened.filter(e=>!e.open).length,0);
 assert.equal(currentGarden(world,progress,world.districts[2].id).id,world.districts[2].id);
});
test('all nine authored gardens have distinct normalized layouts while variable counts retain route endpoints',()=>{
 const districts=GARDEN_WORLDS.flatMap(w=>w.districts);
 assert.equal(new Set(districts.map(d=>JSON.stringify(d.route))).size,9);
 for(const district of districts){
  assert.ok(district.route.every(p=>p.x>.1&&p.x<.9&&p.y>.05&&p.y<.95));
  for(const count of [1,2,9,30]){
   const changed={...district,levelIds:Array.from({length:count},(_,i)=>'test.'+i)};
   assert.deepEqual(districtRoute(changed,0),district.route[0]);
   if(count>1)assert.deepEqual(districtRoute(changed,count-1),district.route.at(-1));
  }
 }
});

test('a fourth district with a different stage count is consumed by the shared level builder and application',()=>{
 const worlds=copy(GARDEN_WORLDS),district=copy(worlds[0].districts[2]);
 district.id='chapter.fruit.festival';district.name={zh:'丰收庭院',en:'Harvest Court'};district.levelIds=['fruit.festival.001','fruit.festival.002'];
 district.unlockLevel=26;district.mapPath='maps/festival';district.seedOffset=90909;
 worlds[0].districts.push(district);const levels=buildLocalLevels(worlds);
 assert.equal(levels.length,56);assert.equal(levels.find(l=>l.id==='fruit.festival.001').order,19);
 for(const old of LOCAL_LEVELS)assert.deepEqual(levels.find(l=>l.id===old.id),old);
 let raw;const app=new LocalPlaySession({getItem:()=>raw??null,setItem:(_,v)=>raw=v},{opening:levels,resolve:localLevel,gardenAccess:(id,p)=>earnedGardenAccess(worlds.flatMap(w=>w.districts).find(d=>d.id===id),p)});
 assert.equal(app.canEnter('fruit.festival.001'),true);app.start('fruit.festival.001');
 assert.deepEqual(districtRoute(district,0),district.route[0]);assert.deepEqual(districtRoute(district,1),district.route[district.route.length-1]);
});
test('approved park and district display names change without changing stable archive identities',()=>{
 assert.deepEqual(GARDEN_WORLDS.map(w=>w.name.zh),['晴风果乡','绒绒森境','珊瑚幻海']);
 assert.deepEqual(GARDEN_WORLDS[0].districts.map(d=>d.name.zh),['晨露果园','花溪庄园','金叶秘园']);
 assert.equal(LOCAL_LEVELS[0].id,'fruit.intro.001');assert.equal(LOCAL_LEVELS[0].seed,20261105);
 assert.ok(GARDEN_WORLDS.every(w=>w.districts.every(d=>d.journey.zh===d.name.zh)));
});
test('connection length awards 1, 2 or 3 local energy rather than one unit per cleared fruit',()=>{
 for(const [count,energy] of [[3,1],[5,1],[6,2],[9,2],[10,3],[14,3]]){
  const level=opening(),game=new LevelSession(level,100);assert.equal(game.submit(path(count)).accepted,true);
  assert.equal(game.snapshot().bridge.energy,energy);assert.equal(game.snapshot().bridge.threshold,6);
  assert.equal(validateSnapshot(game.snapshot(),level),true);
 }
});
test('old per-piece snapshots restore their original energy and threshold under the new catalog',()=>{
 const original=opening(undefined);delete original.energyMode;
 const old=new LevelSession(original,100);old.submit(path(3));const saved=old.snapshot();
 assert.equal(saved.bridge.energy,3);assert.equal(saved.bridge.threshold,8);assert.equal(saved.bridge.energyMode,undefined);
 const restored=new LevelSession(opening(),0,saved);restored.submit(path(3));
 assert.equal(restored.snapshot().bridge.energy,6);assert.equal(restored.snapshot().bridge.threshold,8);
});
test('new local-energy modes survive deterministic reload, exclude hammer charge and reject forged thresholds',()=>{
 const level=opening(),first=new LevelSession(level,100);first.submit(path(6));const saved=first.snapshot();
 const next=new LevelSession(level,0,saved);assert.equal(next.hammer('r0c0').accepted,true);assert.equal(next.snapshot().bridge.energy,2);
 const malformed=copy(saved);malformed.bridge.threshold=7;assert.equal(validateSnapshot(malformed,level),false);
 malformed.bridge.threshold=6;malformed.bridge.energyMode='unlimited';assert.equal(validateSnapshot(malformed,level),false);
});
test('each park defines a complete distinct presentation while shared currencies and rules remain outside the skin',()=>{
 assert.deepEqual(Object.keys(PRESENTATION_STYLES),['fruit','pet','ocean']);
 assert.deepEqual(Object.values(PRESENTATION_STYLES).map(s=>s.device.zh),['萌芽栈桥','藤蔓栈道','珊瑚潮径']);
 for(const style of Object.values(PRESENTATION_STYLES)){
  for(const key of ['ink','muted','face','rim','shadow','accent','energy','glow','future','gap','effect','backdrop'])assert.match(style[key],/^#[0-9A-Fa-f]{6}$/);
  assert.equal(style.wallet,undefined);assert.equal(style.scoreMultiplier,undefined);
 }
});
