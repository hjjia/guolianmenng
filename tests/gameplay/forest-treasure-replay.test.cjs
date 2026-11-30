const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,PLAYTEST_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {forestLevel}=require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const {generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {validOtherGardens}=require('../../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const id='pet.intro.009';
function fixture(campaign=LOCAL_CAMPAIGN){
    const storage={raw:null,fail:false,getItem(){return this.raw;},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}};
    const source={...campaign,gardenAccess:()=>true,stamina:false},p=new LocalPlaySession(storage,source).snapshot();
    p.character.experience=200000;p.inventory.hammer=30;
    for(let n=1;n<9;n++)p.levels['pet.intro.00'+n]={clears:1,bestScore:1000,bestStars:1};
    if(!campaign.playtest)p.otherGardens={version:1,forestBridgeLearned:true,forestBridgePracticed:true,forestDevicesLearned:15,
        recipes:{[id]:{version:8,ordinal:9,layout:8,lesson:'treasure',featureReady:15,bridgeReady:true}}};
    for(let n=10;n<=21;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
    storage.raw=JSON.stringify(p);const app=new LocalPlaySession(storage,source);app.start(id);return{app,storage,source};
}
function open(f){
    const p=f.app.snapshot();for(const c of p.activeRun.board.cells)if(c.piece){c.piece.kind='red';delete c.piece.effect;}
    f.storage.raw=JSON.stringify(p);f.app=new LocalPlaySession(f.storage,f.source);
    for(const path of [['r5c4','r5c5','r5c6'],['r3c4','r3c5','r3c6']])assert.equal(f.app.submit(path).accepted,true);
}

test('formal and developer replays remove a paid chest only on a successfully saved new attempt',()=>{
    for(const campaign of [LOCAL_CAMPAIGN,PLAYTEST_CAMPAIGN]){
        const f=fixture(campaign);open(f);for(const cell of ['r1c3','r3c3','r5c3'])f.app.useBooster('hammer',cell);
        const won=f.app.snapshot(),raw=f.storage.raw;assert.equal(won.activeRun.settlement.forestTreasure,1);
        assert.ok(won.activeRun.board.mechanic.devices.treasure);assert.deepEqual(new LocalPlaySession(f.storage,f.source).snapshot(),won);
        f.storage.fail=true;assert.throws(()=>f.app.start(id),/quota/);assert.deepEqual(f.app.snapshot(),won);assert.equal(f.storage.raw,raw);
        f.storage.fail=false;f.app.start(id);const replay=f.app.snapshot(),board=replay.activeRun.board;
        assert.equal(replay.otherGardens.recipes[id].treasureClaimed,true);assert.equal(board.mechanic.devices,undefined);
        assert.equal(f.app.level(id).forestLesson,undefined);assert.equal(f.app.level(id).title.zh,'森林救援');
        assert.ok(board.cells.find(c=>c.id==='r4c5').piece);assert.equal(board.cells.find(c=>c.id==='r4c5').fixture,undefined);
        assert.equal(validateSnapshot(board,f.app.level(id).board),true);assert.deepEqual(new LocalPlaySession(f.storage,f.source).snapshot(),replay);
        for(const cell of ['r1c3','r3c3','r5c3'])f.app.useBooster('hammer',cell);
        assert.equal(f.app.snapshot().activeRun.board.status,'won');assert.equal(f.app.settlement().forestTreasure||0,0);
    }
});

test('unclaimed chests remain after a failed attempt or a clear that skipped the chest',()=>{
    for(const campaign of [LOCAL_CAMPAIGN,PLAYTEST_CAMPAIGN])for(const skipped of [false,true]){
        const f=fixture(campaign);
        if(skipped){for(const cell of ['r1c3','r3c3','r5c3'])f.app.useBooster('hammer',cell);f.app.finishExploration();}
        else open(f);
        f.app.start(id);const p=f.app.snapshot();
        assert.ok(p.activeRun.board.mechanic.devices.treasure);assert.equal(p.otherGardens?.recipes[id]?.treasureClaimed,undefined);
        assert.equal(p.activeRun.context.forestReward.treasurePaid,false);
        assert.deepEqual(new LocalPlaySession(f.storage,f.source).snapshot(),p);
    }
});

test('removing a claimed chest preserves mushroom, gate and log rules across all tiers',()=>{
    for(const tier of ['intro','advanced','master'])for(const layout of [8,9,10]){
        const base=generateGardenLevel('chapter.pet.'+tier,40),ref={version:7,ordinal:40,layout,featureReady:15,bridgeReady:true};
        const original=forestLevel(base,ref),replay=forestLevel(base,{...ref,treasureClaimed:true});
        const plain=forestLevel(base,{...ref,featureReady:8,treasureClaimed:true});
        assert.equal(plain.board.mechanic.devices,undefined);assert.equal(plain.title.zh,'森林救援');
        assert.doesNotThrow(()=>new LevelSession(plain.board,plain.seed));
        const devices=JSON.parse(JSON.stringify(original.board.mechanic.devices)),cell=devices.treasure.cell;delete devices.treasure;
        assert.deepEqual(replay.board.mechanic.devices,devices);assert.deepEqual(replay.board.covers,original.board.covers);
        assert.deepEqual(replay.board.inactiveCells,original.board.inactiveCells);assert.deepEqual(replay.board.mechanic.trails,original.board.mechanic.trails);
        const s=new LevelSession(replay.board,replay.seed);assert.ok(s.snapshot().cells.find(c=>c.id===cell).piece);
        for(let turn=0;turn<3&&s.snapshot().status==='ready';turn++)assert.equal(s.submit(s.hint()).accepted,true);
        assert.equal(validateSnapshot(s.snapshot(),replay.board),true);
        assert.ok(forestLevel(base,ref).board.mechanic.devices.treasure,'the original recipe stays immutable');
    }
});

test('the frozen claimed-chest flag is accepted only as true on current forest recipes',()=>{
    const valid={version:1,recipes:{[id]:{version:7,ordinal:9,layout:8,treasureClaimed:true}}};assert.equal(validOtherGardens(valid),true);
    for(const value of [false,null,1,'true'])assert.equal(validOtherGardens({...valid,recipes:{[id]:{...valid.recipes[id],treasureClaimed:value}}}),false);
    assert.equal(validOtherGardens({...valid,recipes:{[id]:{...valid.recipes[id],version:6}}}),false);
    assert.equal(validOtherGardens({...valid,recipes:{'ocean.intro.009':{version:2,ordinal:9,layout:8,treasureClaimed:true}}}),false);
});
