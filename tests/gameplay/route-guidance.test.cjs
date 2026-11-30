const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const root='../../temp/gameplay-tests/';
const {boardRouteGuides}=require(root+'gameplay/mechanics/BoardRouteGuides');
const {LevelSession}=require(root+'gameplay/LevelSession');
const {constructCompanionLevel}=require(root+'gameplay/levels/CompanionCandidates');
const {COMPANION_CANDIDATES}=require(root+'gameplay/levels/CompanionCandidateData');
const {generateGardenLevel}=require(root+'gameplay/levels/InfiniteGardenLevels');
const {sampleLevel}=require(root+'gameplay/levels/LocalLevelCatalog');
const {pearlRoute}=require(root+'gameplay/mechanics/ocean/OceanRoutes');
const {irrigationBoard}=require(root+'gameplay/levels/fruit/FruitIrrigationCampaign');
const {FRUIT_IRRIGATION_CANDIDATES}=require(root+'gameplay/levels/fruit/FruitIrrigationCandidateData');
const {brookWaterRoutes,brookTreeInlets}=require(root+'gameplay/mechanics/fruit/BrookWater');
function check(board){const before=JSON.stringify(board),guides=boardRouteGuides(board);assert.equal(JSON.stringify(board),before,'guidance must not mutate gameplay state');
 for(const g of guides){assert.ok(g.cells.length>=2);assert.equal(new Set(g.cells).size,g.cells.length);assert.equal(g.open.length,g.cells.length-1);assert.ok(g.open.every(v=>typeof v==='boolean'));}
 return guides;
}
test('all 541 companion openings guide every pending animal or pearl to its actual destination without changing state',()=>{
 for(const c of COMPANION_CANDIDATES){const l=constructCompanionLevel(generateGardenLevel('chapter.'+c.world+'.intro',200),c),b=new LevelSession(l.board,c.seed).snapshot(),guides=check(b),s=b.mechanic;
  if(c.world==='pet'){
   assert.equal(guides.length,s.animals.length-s.rescued.length,c.id);
   for(const g of guides){assert.equal(g.cells[0],s.animals.find(a=>a.id===g.id).cell);assert.equal(g.cells.at(-1),s.camp);assert.ok(g.cells.every(id=>s.trails.includes(id)));
    if(s.devices?.gates)assert.ok(s.devices.gates.doors.filter(id=>g.cells.includes(id)).length<=1,'a route cannot require both mutually exclusive gates');
    for(let i=1;i<g.cells.length;i++){const a=b.cells.find(c=>c.id===g.cells[i-1]),z=b.cells.find(c=>c.id===g.cells[i]),m=s.devices?.mushroom;
     assert.ok(Math.abs(a.row-z.row)+Math.abs(a.col-z.col)===1||m&&(a.id===m.cell&&z.id===m.landing||a.id===m.landing&&z.id===m.cell),c.id);
    }
   }
  }else{
   assert.equal(guides.length,s.pearls.length-s.delivered.length,c.id);
   for(const g of guides){const current=b.cells.find(c=>c.cargo===g.id).id,path=pearlRoute(s,g.id);assert.deepEqual(g.cells,path.slice(path.indexOf(current)));}
  }
 }
});
test('a not-yet-charged mushroom hop and closed bridge stay marked as blocked in planned rescue paths',()=>{
 for(const feature of ['bridge','mushroom']){const c=COMPANION_CANDIDATES.find(c=>c.world==='pet'&&c.colors===5&&c.features.join()===feature),l=constructCompanionLevel(generateGardenLevel('chapter.pet.intro',9),c),b=new LevelSession(l.board,c.seed).snapshot(),g=check(b)[0];
  if(feature==='bridge')assert.ok(g.cells.some((id,i)=>i>0&&!g.open[i-1]&&(b.bridge.cells.includes(id)||b.bridge.cells.includes(g.cells[i-1]))));
  else{const m=b.mechanic.devices.mushroom,index=g.cells.findIndex((id,i)=>i>0&&(id===m.cell&&g.cells[i-1]===m.landing||id===m.landing&&g.cells[i-1]===m.cell));assert.ok(index>0);assert.equal(g.open[index-1],false);}
 }
});
test('all 53 irrigation openings guide spring water through real channels to unwatered trees, never through rocks or diagonals',()=>{
 for(const c of FRUIT_IRRIGATION_CANDIDATES){const d=irrigationBoard('fruit.intro.171',c),b=new LevelSession(d,c.seed).snapshot(),guides=check(b),s=b.mechanic,wet=brookWaterRoutes(s.source,s.opened),done=brookTreeInlets(s,wet);
  assert.equal(guides.length,s.trees.length-done.size,c.id);
  for(const g of guides){assert.equal(g.cells[0],s.source);assert.equal(g.cells.at(-1),g.id);assert.ok(s.trees.includes(g.id));assert.ok(g.cells.slice(1,-1).every(id=>s.channels.includes(id)&&!s.rocks?.includes(id)));
   for(let i=1;i<g.cells.length;i++){const a=b.cells.find(c=>c.id===g.cells[i-1]),z=b.cells.find(c=>c.id===g.cells[i]);assert.equal(Math.abs(a.row-z.row)+Math.abs(a.col-z.col),1);assert.equal(g.open[i-1],wet.has(a.id)&&wet.has(z.id));}
  }
 }
});
test('guides follow real progress, remove delivered routes and hide completely when the board ends',()=>{
 const archive=JSON.parse(fs.readFileSync('docs/game-renewal/inventory/companion-candidates-2026-11-22.json'));
 for(const world of ['pet','ocean'])for(const row of archive.candidates.filter(r=>r.candidate.world===world).slice(0,5)){
  const c=row.candidate,l=constructCompanionLevel(generateGardenLevel('chapter.'+world+'.intro',200),c),g=new LevelSession(l.board,c.seed);
  for(const action of row.reference.actions){check(g.snapshot());assert.equal((action?g.submit(action):g.finishExploration()).accepted,true);}
  assert.equal(g.snapshot().status,'won');assert.deepEqual(check(g.snapshot()),[]);
 }
});
test('legacy straight pearl routes remain accurate and ordinary harvest boards have no navigation overlay',()=>{
 const l=sampleLevel('ocean.intro.003'),b=new LevelSession(l.board,l.seed).snapshot();
 for(const g of check(b))assert.deepEqual(g.cells,pearlRoute(b.mechanic,g.id).slice(pearlRoute(b.mechanic,g.id).indexOf(b.cells.find(c=>c.cargo===g.id).id)));
 const fruit=sampleLevel('fruit.intro.001');assert.deepEqual(check(new LevelSession(fruit.board,fruit.seed).snapshot()),[]);
});
