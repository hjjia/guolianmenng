const test=require('node:test'),assert=require('node:assert/strict');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {sampleLevel,LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {forestLevel}=require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const {prepareForestReward,awardForestReward,validForestEconomy}=require('../../temp/gameplay-tests/gameplay/application/ForestEconomy.js');
const {gardenMaterialsUnlocked}=require('../../temp/gameplay-tests/gameplay/application/GardenMaterialAccess.js');
const l=n=>sampleLevel('pet.intro.'+String(n).padStart(3,'0'));
const recolor=(level,session,kind='red')=>{const b=session.snapshot();for(const c of b.cells)if(c.piece){c.piece.kind=kind;delete c.piece.effect;}return new LevelSession(level.board,0,b);};
const home=(level,session)=>{for(const id of ['r1c3','r3c3','r5c3'])session.hammer(id);return session;};
test('historical V5 target bridge keeps 4/8/12 growth and exact restore',()=>{
 const level=forestLevel(l(4),{version:5,ordinal:4,layout:0,lesson:'bridge'});let s=new LevelSession(level.board,level.seed);
 s=recolor(level,s,'pink');s.submit(['r1c1','r1c2','r1c3']);assert.equal(s.snapshot().bridge.energy,0);
 for(let n=1;n<=3;n++){s=recolor(level,s);const r=s.submit(['r1c1','r1c2','r1c3','r2c3']);const b=s.snapshot();assert.equal(b.bridge.energy,n*4);assert.equal(b.bridge.cells.filter(id=>b.cells.find(c=>c.id===id).active).length,n);assert.deepEqual(r.energySources.length,4);assert.equal(validateSnapshot(b,level.board),true);assert.deepEqual(new LevelSession(level.board,0,b).snapshot(),b);}
 assert.equal(s.snapshot().status,'won');
});
test('new gates start visibly closed on left and first guided button link opens that side',()=>{
 const level=l(7),s=new LevelSession(level.board,level.seed);assert.equal(s.snapshot().mechanic.deviceProgress.gate,1);assert.deepEqual(s.hint(),['r1c2','r1c3','r1c4']);s.submit(s.hint());assert.equal(s.snapshot().mechanic.deviceProgress.gate,0);assert.equal(validateSnapshot(s.snapshot(),level.board),true);
});
test('treasure charges once per adjacent connection, survives restore and permits rescue before seeking it',()=>{
 const level=l(9);let s=home(level,new LevelSession(level.board,level.seed));assert.equal(s.snapshot().status,'ready');assert.equal(s.canFinishExploration(),true);
 s=recolor(level,s);s.hammer('r3c5');assert.equal(s.snapshot().mechanic.deviceProgress.treasureHits,0);
 s.submit(['r5c4','r5c5','r5c6']);assert.equal(s.snapshot().mechanic.deviceProgress.treasureHits,1);assert.equal(s.snapshot().status,'ready');assert.equal(validateSnapshot(s.snapshot(),level.board),true);
 s=recolor(level,s);s.submit(['r3c4','r3c5','r3c6']);assert.equal(s.snapshot().mechanic.deviceProgress.treasureFound,true);assert.equal(s.snapshot().status,'won');assert.equal(validateSnapshot(s.snapshot(),level.board),true);
});
test('manual finish is optional after rescue, mandatory goals cannot be skipped, and last move after rescue wins',()=>{
 const level=l(9),before=new LevelSession(level.board,level.seed);assert.equal(before.finishExploration().accepted,false);
 const s=home(level,before);assert.equal(s.finishExploration().accepted,true);assert.equal(s.snapshot().status,'won');assert.equal(s.snapshot().mechanic.deviceProgress.treasureFound,false);assert.equal(validateSnapshot(s.snapshot(),level.board),true);
 const short={...level,board:{...level.board,steps:1}};let last=home(short,new LevelSession(short.board,short.seed));last=recolor(short,last);last.submit(['r1c0','r1c1','r1c2']);assert.equal(last.snapshot().status,'won');assert.equal(validateSnapshot(last.snapshot(),short.board),true);
 const lost=recolor(short,new LevelSession(short.board,short.seed));lost.submit(['r1c0','r1c1','r1c2']);assert.equal(lost.snapshot().status,'lost');
});
function appFixture(stamina=true){const level=l(9),storage={raw:null,fail:false,getItem(){return this.raw;},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}},source={...LOCAL_CAMPAIGN,opening:[level],gardenAccess:()=>true,prepare:undefined,stamina,resolve:(id,p)=>id===level.id?level:LOCAL_CAMPAIGN.resolve(id,p)};
 const p=new LocalPlaySession(storage,source).snapshot();p.character.experience=200000;p.inventory.hammer=30;for(let n=1;n<9;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};for(let n=10;n<=21;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};storage.raw=JSON.stringify(p);const app=new LocalPlaySession(storage,source);app.start(level.id);for(const id of ['r1c3','r3c3','r5c3'])app.useBooster('hammer',id);return{app,storage,source,level};}
test('finish exploration is atomic, rewards once, reloads exactly, and never consumes a booster or connection',()=>{
 const {app,storage,source}=appFixture(),p=app.snapshot(),raw=storage.raw;storage.fail=true;assert.throws(()=>app.finishExploration(),/quota/);assert.deepEqual(app.snapshot(),p);assert.equal(storage.raw,raw);storage.fail=false;app.finishExploration();assert.equal(app.settlement().outcome,'won');assert.deepEqual(app.snapshot().inventory,p.inventory);assert.equal(app.snapshot().activeRun.validConnections,p.activeRun.validConnections);assert.equal(app.finishExploration().accepted,false);assert.deepEqual(new LocalPlaySession(storage,source).snapshot(),app.snapshot());
});
test('restarting an optional treasure phase finalizes the rescue as a win without charging stamina',()=>{
 for(const stamina of [true,false]) { const {app,storage,source,level}=appFixture(stamina),before=app.snapshot();app.start(level.id);assert.equal(app.snapshot().stamina?.lives,before.stamina?.lives);assert.equal(app.snapshot().levels[level.id].clears,1);assert.ok(app.snapshot().materials.pinecone>=1);assert.deepEqual(new LocalPlaySession(storage,source).snapshot(),app.snapshot()); }
});
test('forest economy costs 40/6, opens at 20 clears, pays 1/1/2 plus one treasure, preserves old high-water claims',()=>{
 const p={levels:{},materials:{fruitDew:180,forestEmblem:240}};for(let n=1;n<20;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1};assert.equal(gardenMaterialsUnlocked(p,'world.pet'),false);p.levels['pet.intro.020']={clears:1};assert.equal(gardenMaterialsUnlocked(p,'world.pet'),true);
 for(const [score,expected]of [[0,1],[1000,1],[2000,2]]){const q={levels:{...p.levels},materials:{fruitDew:0}};delete q.levels['pet.intro.009'];q.levels['pet.intro.021']={clears:1};const level=l(9),receipt=prepareForestReward(q,level,[1000,2000]),run={context:{levelId:level.id,forestReward:receipt},board:{status:'won',score,mechanic:{kind:'forest-rescue',deviceProgress:{treasureFound:true}}}};assert.equal(awardForestReward(q,run).amount,expected+1);assert.equal(validForestEconomy(q),true);}
 const q={levels:p.levels,materials:{fruitDew:0,forestEmblem:9},forestRewards:{version:1,levels:{'pet.intro.009':{version:1,scores:[1000,2000],paid:4,treasurePaid:true}}}},level=l(9),receipt=prepareForestReward(q,level,[1,2]);assert.equal(receipt.version,2);assert.equal(awardForestReward(q,{context:{levelId:level.id,forestReward:receipt},board:{status:'won',score:9000}}).amount,0);assert.equal(q.materials.forestEmblem,9);assert.equal(validForestEconomy(q),true);
});
test('historical V4 bridge and treasure recipes retain their original rules',()=>{
 const bridge=forestLevel(l(4),{version:4,ordinal:4,layout:0,lesson:'bridge'});assert.equal(bridge.board.energyMode,'connection-bands');assert.deepEqual(bridge.board.objectives,[]);
 const chest=forestLevel(l(9),{version:4,ordinal:9,layout:8,lesson:'treasure'});assert.equal(chest.board.mechanic.devices.treasure.mode,undefined);assert.equal(home(chest,new LevelSession(chest.board,chest.seed)).snapshot().status,'won');
});

test('historical V5 target bridge keeps target hits from special effects and hammers',()=>{
 const level=forestLevel(l(4),{version:5,ordinal:4,layout:0,lesson:'bridge'});let s=recolor(level,new LevelSession(level.board,level.seed),'pink'),b=s.snapshot();
 b.cells.find(c=>c.id==='r2c1').piece.effect='horizontal';for(const id of ['r2c4','r2c5'])b.cells.find(c=>c.id===id).piece.kind='red';
 s=new LevelSession(level.board,0,b);const result=s.submit(['r2c1','r2c2','r2c3']);assert.equal(s.snapshot().bridge.energy,2);assert.deepEqual(result.energySources,['r2c4','r2c5']);
 b=s.snapshot();b.cells.find(c=>c.id==='r1c0').piece.kind='red';s=new LevelSession(level.board,0,b);s.hammer('r1c0');assert.equal(s.snapshot().bridge.energy,3);assert.equal(validateSnapshot(s.snapshot(),level.board),true);
});

test('finishing optional exploration cannot bypass independent collection targets',()=>{
 const level=l(9);level.board={...level.board,objectives:[{kind:'green',count:20}]};const s=home(level,recolor(level,new LevelSession(level.board,level.seed)));assert.equal(s.snapshot().mechanic.rescued.length,1);assert.equal(s.canFinishExploration(),false);assert.equal(s.finishExploration().accepted,false);assert.equal(validateSnapshot(s.snapshot(),level.board),true);
});

test('unreferenced V4 developer samples restore before replacing their course with V6',()=>{
 const {PLAYTEST_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js'),{openOtherGardenPlaytest}=require('../../temp/gameplay-tests/gameplay/application/OtherGardenPlaytest.js');
 for(const [n,lesson,entry] of [[4,'bridge','forest-bridge-lesson'],[7,'gates','forest-gates']]){
  const level=forestLevel(l(n),{version:4,ordinal:n,layout:n-1,bridgeReady:true,featureReady:15,lesson}),old={...level,prerequisiteLevelId:undefined},values={},storage={getItem:k=>values[k]||null,setItem:(k,v)=>values[k]=v};
  const app=new LocalPlaySession(storage,{...PLAYTEST_CAMPAIGN,opening:[old],resolve:()=>old});app.start(old.id);app.submit(app.hint());
  const saved=app.snapshot().activeRun;assert.deepEqual(new LocalPlaySession(storage,PLAYTEST_CAMPAIGN).snapshot().activeRun,saved);openOtherGardenPlaytest(storage,entry);
  const current=new LocalPlaySession(storage,PLAYTEST_CAMPAIGN).snapshot().activeRun;assert.equal(current.board.turn,0);assert.equal(n===4?current.board.bridge.energyMode:current.board.mechanic.devices.gates.initial,n===4?'connection-bands':1);
 }
});
