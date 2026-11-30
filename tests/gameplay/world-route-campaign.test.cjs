const test=require('node:test'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'gameplay/application/LocalPlaySession');
const {LOCAL_CAMPAIGN,localLevel,nextChapterLevel}=require(root+'gameplay/levels/LocalLevelCatalog');
const {prepareGardenLevelRecipe}=require(root+'gameplay/levels/GardenLevelRecipes');
const {GARDEN_PLAYTEST,GARDEN_WORLDS}=require(root+'gameplay/levels/WorldCatalog');
const R=require(root+'gameplay/levels/WorldRoutes');
const {regionalDrop,nextRegionalDrop}=require(root+'gameplay/application/RegionalDrops');
const {REGIONAL_MATERIALS}=require(root+'gameplay/application/GrowthCatalog');
const E=require(root+'gameplay/application/GrowthEconomy');
const {gardenMaterialsUnlocked}=require(root+'gameplay/application/GardenMaterialAccess');
GARDEN_PLAYTEST.unlockAll=false;
const record=()=>({clears:1,bestStars:2,bestScore:3000});
const id=(theme,n)=>`${theme}.intro.${String(n).padStart(3,'0')}`;
function disk(){const m=new Map();return {writes:0,fail:false,getItem:k=>m.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');this.writes++;m.set(k,v);}};}
const source={...LOCAL_CAMPAIGN,stamina:false};
function fixture(){const s=disk(),p=new LocalPlaySession(s,source).snapshot();p.character.experience=30*56*55;p.materials={fruitDew:0};p.features.lastDay='2026-11-21';return {s,p};}

test('new routes retain intro gameplay, prerequisites and world-only destinations across every boundary',()=>{
 const {s,p}=fixture();
 for(const world of GARDEN_WORLDS){
  for(let n=1;n<=70;n++)p.levels[id(world.themeId,n)]=record();
 }
 s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const app=new LocalPlaySession(s,source);
 assert.deepEqual(LOCAL_CAMPAIGN.destinations(app.snapshot()),GARDEN_WORLDS.flatMap(w=>[w.id,`chapter.${w.themeId}.intro`]));
 for(const world of GARDEN_WORLDS)for(const n of [20,21,40,41,60,61,70]){
  const l=app.level(id(world.themeId,n));
  assert.equal(l.chapterId,`chapter.${world.themeId}.intro`);assert.equal(l.order,n);
  assert.equal(l.prerequisiteLevelId,id(world.themeId,n-1));
  assert.equal(nextChapterLevel(l,p).id,id(world.themeId,n+1));
  if(world.themeId==='fruit')assert.notEqual(l.board.mechanic?.kind,'brook-irrigation');
  else assert.equal(l.board.mechanic.kind,world.themeId==='pet'?'forest-rescue':'ocean-delivery');
 }
 assert.equal(app.canEnter('fruit.intro.071'),true);assert.equal(app.canEnter('fruit.intro.072'),false);
});
test('retired clears and V1 aliases cannot change intro progress or duplicate historical rewards',()=>{
 const {s,p}=fixture();for(let n=1;n<=20;n++)p.levels[id('fruit',n)]=record();
 p.levels['fruit.advanced.001']=record();p.levels['fruit.master.001']=record();p.wallet.coins=4321;
 p.worldRoutes={version:1,aliases:{'fruit.intro.021':'fruit.advanced.001'}};
 s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const bytes=s.getItem(LOCAL_PLAY_SAVE_KEY),writes=s.writes;
 const app=LocalPlaySession.browse(s,source),before=app.snapshot();
 assert.equal(R.worldRouteLevelId('world.fruit',21,before),'fruit.intro.021');
 assert.equal(R.worldRouteNumber('fruit.master.001',before),undefined);
 assert.equal(R.worldContinueId('world.fruit',before),'fruit.intro.021');
 assert.equal(app.canEnter('fruit.intro.021'),true);assert.equal(app.canEnter('fruit.intro.022'),false);
 assert.equal(app.canEnter('fruit.advanced.001'),false);assert.equal(s.getItem(LOCAL_PLAY_SAVE_KEY),bytes);assert.equal(s.writes,writes);
 s.fail=true;assert.throws(()=>app.start('fruit.intro.021'),/quota/);s.fail=false;assert.equal(s.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
 app.start('fruit.intro.021');const after=app.snapshot();
 assert.deepEqual(after.worldRoutes,{version:2});
 for(const key of ['levels','wallet','character','inventory','materials'])assert.deepEqual(after[key],before[key]);
 assert.equal(Object.hasOwn(after.levels,'fruit.intro.021'),false);
 assert.deepEqual(new LocalPlaySession(s,source).snapshot(),after);
 assert.equal(s.getItem(LOCAL_PLAY_SAVE_KEY+'.before-intro-routes-v2'),bytes);
});
test('an unfinished retired Brook board is discarded while the next intro level remains playable',()=>{
 const {s,p}=fixture();for(let n=1;n<=20;n++)p.levels[id('fruit',n)]=record();
 p.levels['fruit.advanced.001']=record();s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const legacy={...source,migrateProfile:undefined,gardenAccess:()=>true,prepare:prepareGardenLevelRecipe},old=new LocalPlaySession(s,legacy);
 old.start('fruit.advanced.002');old.submit(old.hint());const saved=old.snapshot(),bytes=s.getItem(LOCAL_PLAY_SAVE_KEY);
 const app=LocalPlaySession.browse(s,source),profile=app.snapshot();
 assert.equal(R.worldContinueId('world.fruit',profile),'fruit.intro.021');
 assert.equal(profile.pendingBattle,undefined);assert.equal(profile.activeRun,null);
 assert.equal(s.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
 app.resumeOrStart(R.worldContinueId('world.fruit',profile));
 assert.equal(app.snapshot().activeRun.context.levelId,'fruit.intro.021');
 for(const key of ['levels','wallet','character','inventory','materials'])assert.deepEqual(app.snapshot()[key],saved[key]);
 assert.deepEqual(new LocalPlaySession(s,source).snapshot(),app.snapshot());
});
test('route aliases reject duplicate sources, intro replacements and cross-world records',()=>{
 const state={version:1,aliases:{'fruit.intro.021':'fruit.advanced.001'}};assert.equal(R.validWorldRoutes(state),true);
 for(const aliases of [ {'fruit.intro.021':'pet.advanced.001'}, {'fruit.advanced.001':'fruit.master.001'},
  {'fruit.intro.021':'fruit.intro.001'}, {'fruit.intro.021':'fruit.master.001','fruit.intro.022':'fruit.master.001'} ])
  assert.equal(R.validWorldRoutes({version:1,aliases}),false);
});
test('failed intro attempts and retired records keep independent historical identities',()=>{
 const {p}=fixture();for(let n=1;n<=20;n++)p.levels[id('fruit',n)]=record();p.levels['fruit.advanced.001']=record();
 p.activeRun={context:{levelId:'fruit.intro.021',chapterId:'chapter.fruit.intro'},board:{status:'lost'}};
 assert.equal(R.worldRouteLevelId('world.fruit',21,p),'fruit.intro.021');
 assert.equal(R.worldRouteLevelId('world.fruit',22,p),'fruit.intro.022');
 R.prepareWorldRoutes(p);p.activeRun=null;p.levels['fruit.intro.021']=record();
 assert.equal(R.worldRouteFrontier('world.fruit',p),22);assert.equal(Object.keys(p.levels).length,22);
});
test('all three worlds introduce materials for twenty positions each then cycle once per position',()=>{
 for(const world of GARDEN_WORLDS){
  const materials=REGIONAL_MATERIALS.filter(m=>m.world===world.id);
  for(const [n,index]of [[1,0],[20,0],[21,1],[40,1],[41,2],[60,2],[61,0],[62,1],[63,2],[64,0],[1000001,1]])
   assert.equal(regionalDrop(world.id,n).id,materials[index].id,world.id+'/'+n);
  assert.equal(nextRegionalDrop(world.id,materials[0].id,21),61);
  assert.equal(nextRegionalDrop(world.id,materials[1].id,21),21);
  assert.equal(nextRegionalDrop(world.id,materials[2].id,61),63);
 }
});
test('new run receipts freeze stage material while historical receipts retain their original material',()=>{
 const {p}=fixture();
 for(const n of [1,20,21,40,41,60,61,62,63]){
  const l=localLevel(id('fruit',n),p),r=E.prepareGrowthRun(p,l),run={context:{...l,levelId:l.id,growthRun:r},board:{status:'ready'},settlement:null};
  assert.equal(r.version,2);assert.equal(r.routeNumber,n);assert.equal(r.material,regionalDrop('world.fruit',n).id);assert.equal(r.unlocked,true);
  assert.equal(E.validGrowthRun(p,run),true);
  assert.equal(E.validGrowthRun(p,{...run,context:{...run.context,growthRun:{...r,routeNumber:n+1}}}),false);
  assert.deepEqual(E.prepareGrowthRun(p,l),r);
 }
 const r={version:1,day:p.features.lastDay,material:'flowerHoney',regional:false,unlocked:false,commissions:[]};
 assert.equal(E.validGrowthRun(p,{context:{worldId:'world.fruit',chapterId:'chapter.fruit.advanced',levelId:'fruit.advanced.001',growthRun:r},board:{status:'ready'}}),true);
});
test('a first-level victory grants a regional material before workshop access without paying a replay twice',()=>{
 const s=disk(),base=localLevel('fruit.intro.001');
 const l={...base,board:{id:base.id,rulesVersion:'local-v7',rows:3,cols:3,steps:3,kinds:['red'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:3}]}};
 const simple={...source,prepare:undefined,opening:[l],resolve:()=>l};const app=new LocalPlaySession(s,simple);
 app.start(l.id);assert.equal(app.snapshot().activeRun.context.growthRun.material,'gardenFruitDew');
 app.submit(['r0c0','r0c1','r0c2']);const won=app.snapshot();
 assert.equal(won.materials.gardenFruitDew,1);assert.equal(gardenMaterialsUnlocked(won,'world.fruit'),false);
 assert.equal(app.settlement().growthReward.amount,1);
 app.start(l.id);app.submit(['r0c0','r0c1','r0c2']);assert.equal(app.snapshot().materials.gardenFruitDew,1);
 assert.deepEqual(new LocalPlaySession(s,simple).snapshot(),app.snapshot());
});
