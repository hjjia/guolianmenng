const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { sampleLevel, LOCAL_CAMPAIGN, PLAYTEST_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { getCell, gravitySegments } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const logLevel = version => forestLevel(sampleLevel('pet.intro.008'), {version, ordinal:8, layout:7, lesson:'log', bridgeReady:true, featureReady:15});
const disk = () => ({raw:null, fail:false, getItem(){return this.raw;}, setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}});

test('the log blocks gravity until all supports clear, then releases its entire footprint in the same move', () => {
    const l=logLevel(7), s=new LevelSession(l.board,l.seed), log=l.board.mechanic.devices.log;
    const upper=getCell(s.snapshot(),'r5c3').piece.id;
    for(const id of log.supports.slice(0,2)) assert.equal(s.hammer(id).accepted,true);
    const before=s.snapshot();
    assert.equal(before.mechanic.deviceProgress.logFallen,false);
    assert.equal(getCell(before,'r5c3').piece.id,upper);
    assert.equal(getCell(before,log.cell).fixture,log.id);
    assert.equal(getCell(before,'r4c2').active,false);
    assert.equal(getCell(before,'r4c4').active,false);
    const upperIds=[2,3,4].map(col=>getCell(before,`r5c${col}`).piece.id);
    const move=s.hammer(log.supports[2]), after=s.snapshot();
    assert.equal(after.mechanic.deviceProgress.logFallen,true);
    for(const id of [...log.vacatedCells,...log.bridge]) {
        const c=getCell(after,id);
        assert.equal(c.active,true); assert.equal(c.fixture,undefined); assert.ok(c.piece);
        assert.ok(gravitySegments(after).some(segment=>segment.includes(c)));
    }
    for(const id of upperIds) assert.ok(move.moves.some(m=>m.pieceId===id&&Number(m.to.slice(1).split('c')[0])<5));
    assert.ok(['r2c3','r4c2','r4c4'].every(id=>move.activated.includes(id)));
    assert.equal(validateSnapshot(after,l.board),true);
    assert.deepEqual(new LevelSession(l.board,0,after).snapshot(),after);
    const gapPiece=getCell(after,log.cell).piece.id;
    const next=s.hammer('r3c3');
    assert.ok(next.moves.some(m=>m.pieceId===gapPiece&&m.to==='r3c3'));
    assert.equal(validateSnapshot(s.snapshot(),l.board),true);
});

test('normal connections also release the log only after reinforced support covers are fully removed', () => {
    const l=logLevel(7), log=l.board.mechanic.devices.log;
    l.board.covers.push(...log.supports.map(cell=>({cell,kind:'bramble',hp:2})));
    l.board.mechanic.trails.push(...log.supports.filter(id=>!l.board.mechanic.trails.includes(id)));
    let b=new LevelSession(l.board,l.seed).snapshot();
    for(let pass=0;pass<2;pass++) {
        for(const c of b.cells) if(c.piece){c.piece.kind='red';delete c.piece.effect;}
        const s=new LevelSession(l.board,0,b); assert.equal(s.submit(log.supports).accepted,true); b=s.snapshot();
        assert.equal(b.mechanic.deviceProgress.logFallen,pass===1);
        assert.equal(getCell(b,log.cell).fixture,pass===0?'log':undefined);
        assert.equal(validateSnapshot(b,l.board),true);
    }
});

test('log footprint and progress validation reject arbitrary terrain opening or ghost fixtures', () => {
    const l=logLevel(7), log=l.board.mechanic.devices.log;
    for(const footprint of [null,[],[log.cell],['r4c2',log.cell,log.cell],['r4c2',log.cell,'r0c3']]) {
        const invalid=JSON.parse(JSON.stringify(l.board)); invalid.mechanic.devices.log.vacatedCells=footprint;
        assert.throws(()=>new LevelSession(invalid,l.seed),/Invalid rolling log footprint/);
    }
    const s=new LevelSession(l.board,l.seed), initial=s.snapshot();
    const premature=JSON.parse(JSON.stringify(initial)); delete getCell(premature,log.cell).fixture;
    assert.equal(validateSnapshot(premature,l.board),false);
    getCell(initial,'r4c2').active=true; assert.equal(validateSnapshot(initial,l.board),false);
    for(const id of log.supports)s.hammer(id);
    const after=s.snapshot(); getCell(after,log.cell).fixture='log'; getCell(after,log.cell).piece=null;
    assert.equal(validateSnapshot(after,l.board),false);
});

test('a failed save rolls back the released footprint, falling pieces and consumed hammer together', () => {
    const l=logLevel(7), storage=disk();
    const source={...LOCAL_CAMPAIGN,opening:[l],prepare:undefined,stamina:false,gardenAccess:()=>true,
        resolve:(id,p)=>id===l.id?l:LOCAL_CAMPAIGN.resolve(id,p)};
    const p=new LocalPlaySession(storage,source).snapshot(); p.character.experience=200000; p.inventory.hammer=20;
    for(let n=1;n<8;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
    storage.raw=JSON.stringify(p); const app=new LocalPlaySession(storage,source); app.start(l.id);
    const log=l.board.mechanic.devices.log;
    for(const id of log.supports.slice(0,2))app.useBooster('hammer',id);
    const before=app.snapshot(),raw=storage.raw; storage.fail=true;
    assert.throws(()=>app.useBooster('hammer',log.supports[2]),/quota/);
    assert.deepEqual(app.snapshot(),before); assert.equal(storage.raw,raw);
    storage.fail=false; app.useBooster('hammer',log.supports[2]);
    assert.equal(app.snapshot().activeRun.board.mechanic.deviceProgress.logFallen,true);
    assert.ok(log.vacatedCells.every(id=>getCell(app.snapshot().activeRun.board,id).piece));
    assert.deepEqual(new LocalPlaySession(storage,source).snapshot(),app.snapshot());
});

test('V6 attempts keep their saved topology, and restarting adopts the new course', () => {
    const l=logLevel(6), storage=disk(), ref={version:6,ordinal:8,layout:7,lesson:'log',bridgeReady:true,featureReady:15};
    const archive=new LocalPlaySession(storage,[{...l,prerequisiteLevelId:undefined}]); archive.start(l.id);
    const p=archive.snapshot();
    // Persist an already-rolled historical board without changing its deterministic piece layout.
    const old=new LevelSession(l.board,l.seed); for(const id of l.board.mechanic.devices.log.supports)old.hammer(id);
    p.activeRun.board=old.snapshot(); p.otherGardens={version:1,recipes:{[l.id]:ref},forestBridgeLearned:true,forestBridgePracticed:true,forestDevicesLearned:3};
    p.character.experience=200000;
    for(let n=1;n<8;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
    storage.raw=JSON.stringify(p);
    const source={...LOCAL_CAMPAIGN,gardenAccess:()=>true,stamina:false}, current=new LocalPlaySession(storage,source);
    assert.deepEqual(current.snapshot().activeRun.board,p.activeRun.board);
    assert.equal(getCell(current.snapshot().activeRun.board,'r4c3').fixture,'log');
    current.start(l.id); assert.equal(current.snapshot().otherGardens.recipes[l.id].version,14);
    assert.equal(current.level(l.id).companion.difficulty,'normal');
    assert.equal(current.level(l.id).companion.recipe.lesson,undefined);
    // Developer samples did not store recipe references; they must still restore before a restart.
    const sampleStorage=disk(); sampleStorage.raw=JSON.stringify({...p,otherGardens:undefined});
    const sample=new LocalPlaySession(sampleStorage,PLAYTEST_CAMPAIGN);
    assert.deepEqual(sample.snapshot().activeRun.board,p.activeRun.board);
});

test('ordinary wooden fences release gravity as soon as their final layer breaks', () => {
    const l=sampleLevel('pet.intro.001'), s=new LevelSession(l.board,l.seed);
    const fence=s.snapshot().cells.find(c=>c.obstacle), upper=getCell(s.snapshot(),`r${fence.row+1}c${fence.col}`).piece.id;
    assert.ok(!gravitySegments(s.snapshot()).some(segment=>segment.some(c=>c.id===fence.id)));
    for(let i=0;i<fence.obstacle.hp;i++)s.hammer(fence.id);
    const after=s.snapshot(); assert.equal(getCell(after,fence.id).obstacle,undefined);
    assert.equal(getCell(after,fence.id).piece.id,upper);
    assert.equal(validateSnapshot(after,l.board),true);
});
