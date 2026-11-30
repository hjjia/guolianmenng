const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { getCell } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { oceanLevel } = require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { oceanRouteCells, oceanTileFlow } = require('../../temp/gameplay-tests/gameplay/mechanics/ocean/OceanDeliveryGuide.js');
const { pearlMotion } = require('../../temp/gameplay-tests/gameplay/mechanics/ocean/OceanRoutes.js');
const route = ['r4c1','r3c1','r3c2','r3c3','r2c3','r1c3','r0c3'];
function definition() { return { id:'currents',rulesVersion:'local-v7',rows:6,cols:6,steps:30,kinds:['red','pink'],
    inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[{kind:'red',count:999}],
    mechanic:{kind:'ocean-delivery',pearls:[{id:'pearl',cell:route[0]}],exits:['r0c3'],tides:[],routes:[{pearl:'pearl',cells:[...route]}]} }; }
function allRed(def, snapshot) { const b=snapshot||new LevelSession(def,73).snapshot();for(const c of b.cells)if(c.piece)c.piece.kind='red';return new LevelSession(def,0,b); }
test('routed pearls stay anchored under gravity and turn only through cleared cells',()=>{
    const d=definition(),s=allRed(d);s.submit(['r0c0','r1c0','r2c0']);
    assert.equal(getCell(s.snapshot(),route[0]).cargo,'pearl','unrelated vertical gravity cannot move routed cargo');
    const game=allRed(d,s.snapshot()),result=game.submit(['r3c1','r3c2','r3c3']);
    assert.ok(result.accepted);assert.equal(getCell(game.snapshot(),'r3c3').cargo,'pearl');
    assert.ok(getCell(game.snapshot(),'r2c3').piece,'occupied next cell stops the pearl');
    assert.equal(validateSnapshot(game.snapshot(),d),true);
    assert.deepEqual(pearlMotion(d.mechanic,'pearl','r4c1','r3c3'),route.slice(0,4));
    const restored=new LevelSession(d,0,game.snapshot());assert.deepEqual(restored.snapshot(),game.snapshot());
    const end=allRed(d,restored.snapshot()),r=end.submit(['r2c3','r1c3','r0c3']);
    assert.equal(end.snapshot().mechanic.delivered.length,1);assert.equal(r.mechanicProgress.filter(p=>p.id==='pearl').length,1);
    assert.equal(validateSnapshot(end.snapshot(),d),true);
});
test('routed cargo cannot be forged onto an off-route cell, and crossing or rising routes need valid lifts',()=>{
    const d=definition(),b=allRed(d).snapshot();getCell(b,route[0]).piece=getCell(b,'r4c2').piece;delete getCell(b,route[0]).cargo;
    getCell(b,'r4c2').piece=null;getCell(b,'r4c2').cargo='pearl';assert.equal(validateSnapshot(b,d),false);
    for(const cells of [[...route.slice(0,3),'r4c2',...route.slice(3)],[...route.slice(0,3),'r3c1',...route.slice(3)]]){
        const bad=definition();bad.mechanic.routes[0].cells=cells;assert.throws(()=>new LevelSession(bad,1));
    }
});
test('three-layer coral obstacles require three independent hits and preserve their remaining layers on restore',()=>{
    const d=definition();d.obstacles=[{cell:'r2c2',hp:3}];d.clearCrates=true;
    let s=allRed(d);for(const remaining of [2,1,0]){
        const r=s.hammer('r2c2');assert.equal(r.damagedObstacles[0].remaining,remaining);
        assert.equal(getCell(s.snapshot(),'r2c2').obstacle?.hp||0,remaining);
        assert.equal(s.snapshot().crateObjective.remaining,Number(remaining>0));assert.equal(validateSnapshot(s.snapshot(),d),true);
        s=new LevelSession(d,0,s.snapshot());
    }
    const bad=definition();delete bad.mechanic;bad.obstacles=[{cell:'r2c2',hp:3}];assert.throws(()=>new LevelSession(bad,1),/crate/);
});
test('adjacent clears damage a reef once per action even when several fish touch it',()=>{
    const d=definition();d.obstacles=[{cell:'r2c2',hp:3}];const s=allRed(d),r=s.submit(['r1c2','r2c1','r3c2']);
    assert.equal(r.damagedObstacles.length,1);assert.equal(getCell(s.snapshot(),'r2c2').obstacle.hp,2);
});
function bubbleDefinition(){const d=definition();d.inactiveCells=['r2c2'];d.mechanic.pearls[0].cell='r1c2';
    d.mechanic.routes[0].cells=['r1c2','r3c2','r3c3','r2c3','r1c3','r0c3'];
    d.mechanic.bubbles=[{id:'bubble',cell:'r1c2',landing:'r3c2',required:2}];return d;}
test('bubble lift charges once per 4+ clear, not hammer or 3-link; upper landing must also be clear',()=>{
    const d=bubbleDefinition();let s=allRed(d);
    s.hammer('r3c2');assert.equal(s.snapshot().mechanic.charges.bubble,0);assert.equal(getCell(s.snapshot(),'r1c2').cargo,'pearl');
    s=allRed(d,s.snapshot());s.submit(['r0c0','r1c0','r2c0']);assert.equal(s.snapshot().mechanic.charges.bubble,0);
    for(const expected of [1,2]){s=allRed(d,s.snapshot());s.submit(['r0c0','r1c0','r2c0','r3c0']);assert.equal(s.snapshot().mechanic.charges.bubble,expected);}
    assert.equal(getCell(s.snapshot(),'r1c2').cargo,'pearl','charging alone cannot pass an occupied landing');
    s.hammer('r3c2');assert.equal(getCell(s.snapshot(),'r3c2').cargo,'pearl');assert.equal(validateSnapshot(s.snapshot(),d),true);
    assert.deepEqual(new LevelSession(d,0,s.snapshot()).snapshot(),s.snapshot());
    const bad=s.snapshot();bad.mechanic.charges.bubble=3;assert.equal(validateSnapshot(bad,d),false);
});
test('visual channel cells and corners describe the actual route, without changing legacy vertical recipes',()=>{
    const d=definition(),b=allRed(d).snapshot();assert.deepEqual(oceanRouteCells(b),route);
    assert.deepEqual(oceanTileFlow(b,'r3c1'),{angle:0,mirrorX:false,curve:true});
    assert.deepEqual(oceanTileFlow(b,'r3c2'),{angle:90,mirrorX:false,curve:false});
    assert.deepEqual(oceanTileFlow(b,'r3c3'),{angle:90,mirrorX:true,curve:true});
    const base=generateGardenLevel('chapter.ocean.intro',14),old=oceanLevel(base,{version:4,ordinal:14,layout:3});
    const state=new LevelSession(old.board,1).snapshot();assert.equal(Object.hasOwn(state.mechanic,'routes'),false);assert.equal(Object.hasOwn(state.mechanic,'charges'),false);
});
test('all five ocean mechanics have valid openings, real route turns, and stable snapshots across tiers and layouts',()=>{
    for(const tier of ['intro','advanced','master'])for(const ordinal of [4,5,6,8,9,10,21,60,2001])for(let layout=0;layout<12;layout++){
        const l=oceanLevel(generateGardenLevel('chapter.ocean.'+tier,ordinal),{version:5,ordinal,layout});
        const s=new LevelSession(l.board,l.seed);assert.equal(validateSnapshot(s.snapshot(),l.board),true,`${tier}:${ordinal}:${layout}`);
        assert.ok(s.hint());s.submit(s.hint());assert.equal(validateSnapshot(s.snapshot(),l.board),true);
    }
});
test('an active V4 ocean attempt restores exact next moves and upgrades only on a deliberate restart',()=>{
    const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
    const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
    const base=generateGardenLevel('chapter.ocean.intro',1),ref={version:4,ordinal:14,layout:3};
    const old=oceanLevel(base,ref),values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
    const archive=new LocalPlaySession(storage,[{...old,prerequisiteLevelId:undefined}]);archive.start(old.id);archive.submit(archive.hint());
    const saved=archive.snapshot();saved.otherGardens={version:1,recipes:{[old.id]:ref}};
    const separate=new Map([[LOCAL_PLAY_SAVE_KEY,JSON.stringify(saved)]]),restoredStorage={getItem:k=>separate.get(k)||null,setItem:(k,v)=>separate.set(k,v)};
    const app=new LocalPlaySession(restoredStorage,{...LOCAL_CAMPAIGN,gardenAccess:()=>true,stamina:false});
    assert.deepEqual(app.snapshot().activeRun,saved.activeRun);assert.deepEqual(app.submit(app.hint()),archive.submit(archive.hint()));
    app.start(old.id);assert.equal(app.snapshot().otherGardens.recipes[old.id].version,10);assert.ok(app.snapshot().activeRun.board.mechanic.routes);
});
