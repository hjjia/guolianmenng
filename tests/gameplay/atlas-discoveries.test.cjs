// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,localLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {ATLAS_GARDENS,atlasRegions,discoveryBatch}=require('../../temp/gameplay-tests/ui/gameplay/AtlasMapModel.js');
const disk=()=>({raw:null,fail:false,getItem(){return this.raw},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}});
const clear=(p,theme,total)=>{for(let n=1;n<=total;n++)p.levels[`${theme}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:3000,bestStars:3};};
const source={...LOCAL_CAMPAIGN,resolve(id){const l=localLevel(id);return l&&{...l,board:{...l.board,requireBridge:false,inactiveCells:[],bridgeCells:[],objectives:[{kind:'red',count:1}],steps:100}};}};
source.opening=LOCAL_CAMPAIGN.opening.map(l=>source.resolve(l.id));
function win(app,id){app.start(id);for(let n=0;app.snapshot().activeRun.board.status==='ready'&&n<100;n++)app.submit(app.hint());assert.equal(app.settlement().outcome,'won');}
function fixture(theme='fruit'){const storage=disk(),app=new LocalPlaySession(storage,source),p=app.snapshot();if(theme==='pet')clear(p,'fruit',12);clear(p,theme,11);const target=theme==='pet'?18:10;p.character.experience=30*target*(target-1)-localLevel(theme+'.intro.012').rewards.firstClearExperience;delete p.discoveries;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return {storage,app:new LocalPlaySession(storage,source)};}
test('atlas hides all contents of unknown biomes and starts with one playable garden',()=>{
 const s=disk(),p=new LocalPlaySession(s,LOCAL_CAMPAIGN).snapshot();let r=atlasRegions(p);
 assert.deepEqual(r.map(w=>w.revealed),[true,false,false]);assert.deepEqual(r.map(w=>w.gardens.length),[3,0,0]);assert.deepEqual(r[0].gardens.map(g=>g.open),[true,true,true]);
 clear(p,'fruit',12);assert.deepEqual(atlasRegions(p).map(w=>w.revealed),[true,false,false]);p.character.experience=30*10*9;r=atlasRegions(p);assert.deepEqual(r.map(w=>w.revealed),[true,true,false]);assert.deepEqual(r[1].gardens.map(g=>g.open),[true,true,true]);
 clear(p,'pet',12);p.character.experience=30*56*55;r=atlasRegions(p);assert.deepEqual(r.map(w=>w.revealed),[true,true,true]);assert.deepEqual(r[2].gardens.map(g=>g.open),[true,true,true]);
 assert.equal(new Set(ATLAS_GARDENS.map(g=>g.id)).size,9);
});
test('real settlement queues region and its first garden together, survives more play, and acknowledges once',()=>{
 const {storage,app}=fixture();win(app,'fruit.intro.012');
 assert.deepEqual(app.snapshot().discoveries.pending,['world.pet','chapter.pet.intro']);
 const b=discoveryBatch(app.snapshot());assert.equal(b.length,1);assert.equal(b[0].newRegion,true);assert.equal(b[0].gardens[0].id,'chapter.pet.intro');
 app.start('fruit.intro.013');let restored=new LocalPlaySession(storage,source);assert.deepEqual(restored.snapshot().discoveries.pending,['world.pet','chapter.pet.intro']);
 restored.acknowledgeDiscoveries(['world.pet','chapter.pet.intro']);restored=new LocalPlaySession(storage,source);assert.deepEqual(restored.snapshot().discoveries.pending,[]);
 win(restored,'fruit.intro.012');assert.deepEqual(restored.snapshot().discoveries.pending,[]);
});
test('ocean reveals only at the forest milestone, with an atomic retryable notice acknowledgement',()=>{
 const {storage,app}=fixture('pet');win(app,'pet.intro.012');assert.deepEqual(app.snapshot().discoveries.pending,['world.ocean','chapter.ocean.intro']);
 const raw=storage.raw;storage.fail=true;assert.throws(()=>app.acknowledgeDiscoveries(['world.ocean']),/quota/);assert.equal(storage.raw,raw);
 storage.fail=false;app.acknowledgeDiscoveries(['world.ocean']);assert.deepEqual(app.snapshot().discoveries.pending,['chapter.ocean.intro']);
 app.resetProgress();assert.deepEqual(app.snapshot().discoveries.pending,[]);assert.deepEqual(atlasRegions(app.snapshot()).map(r=>r.revealed),[true,false,false]);
});
test('crossing level six does not announce a second orchard route',()=>{
 const storage=disk(),app=new LocalPlaySession(storage,source),p=app.snapshot();clear(p,'fruit',11);p.character.experience=900-localLevel('fruit.intro.012').rewards.firstClearExperience;delete p.discoveries;storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
 const old=new LocalPlaySession(storage,source);assert.deepEqual(old.snapshot().discoveries.pending,[]);win(old,'fruit.intro.012');assert.deepEqual(old.snapshot().discoveries.pending,[]);
 assert.deepEqual(discoveryBatch(old.snapshot()),[]);
});
test('XP threshold access and discovery commit with the winning move and survive a failed save retry',()=>{
 const {storage,app}=fixture();app.start('fruit.intro.012');
 for(let n=0;app.snapshot().activeRun.board.status==='ready'&&n<100;n++){
  const before=app.snapshot(),raw=storage.raw,path=app.hint();storage.fail=true;
  assert.throws(()=>app.submit(path),/quota/);assert.deepEqual(app.snapshot(),before);assert.equal(storage.raw,raw);
  assert.equal(app.canEnter('pet.intro.001'),false);assert.deepEqual(app.snapshot().discoveries.pending,[]);
  storage.fail=false;app.submit(path);
 }
 assert.equal(app.settlement().outcome,'won');assert.equal(app.canEnter('pet.intro.001'),true);
 const restored=new LocalPlaySession(storage,source);assert.deepEqual(restored.snapshot().discoveries.pending,['world.pet','chapter.pet.intro']);
 assert.deepEqual(restored.snapshot(),app.snapshot());
});
test('native world atlas has three entries without clouds; current maps retain map-only announcements',()=>{
 const a=JSON.parse(fs.readFileSync('assets/scenes/AtlasMapV4.scene'));const scroll=a.find(o=>o.__type__==='cc.ScrollView');assert.equal(scroll.horizontal,false);assert.equal(scroll.vertical,true);assert.equal(scroll.elastic,false);
 const v=a.find(o=>Array.isArray(o.regionLabels)&&Array.isArray(o.entries));assert.equal(v.entries.length,3);assert.equal(v.clouds.filter(Boolean).length,0);
 for(const name of ['AtlasMapV4','GardenMapOrchard','GardenMapForest','GardenMapOcean']){const s=JSON.parse(fs.readFileSync('assets/scenes/'+name+'.scene'));assert.ok(s.some(o=>o.value==='DiscoveryNotice'));}
 const build=require('../../tools/config/gameplay-build.json');
 for(const name of build.scenes)assert.ok(fs.existsSync(build.sceneSources?.[name]||'assets/scenes/'+name+'.scene'));
 for(const name of ['AtlasMap','GardenMap']){assert.equal(build.scenes.includes(name),false);assert.equal(fs.existsSync('assets/scenes/'+name+'.scene'),false);}
});

test('map headings use the three canonical world names and the nine canonical garden names',()=>{
 const {GARDEN_WORLDS}=require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
 const {THEME_CATALOG}=require('../../temp/gameplay-tests/themes/ThemeCatalog.js');
 assert.deepEqual(GARDEN_WORLDS.map(w=>[w.name.zh,...w.districts.map(d=>d.name.zh)]),[
  ['晴风果乡','晨露果园','花溪庄园','金叶秘园'],['绒绒森境','松果营地','树屋聚落','月光秘林'],['珊瑚幻海','珍珠花园','珊瑚回廊','星潮海渊'],
 ]);
 for(const w of GARDEN_WORLDS)assert.equal(THEME_CATALOG[w.themeId].title,w.name.zh);
});
