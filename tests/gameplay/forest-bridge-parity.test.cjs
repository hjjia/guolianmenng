const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { forestLevel } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { generateGardenLevel } = require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, PLAYTEST_CAMPAIGN, sampleLevel } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');

const path = ['r1c1','r1c2','r1c3','r1c4','r1c5','r2c5','r2c4','r2c3','r2c2','r2c1'];
function colored(level, kind, special = false) {
    const board = new LevelSession(level.board, level.seed).snapshot();
    for (const c of board.cells) if (c.piece) { c.piece.kind = kind; delete c.piece.effect; }
    if (special) board.cells.find(c => c.id === path[0]).piece.effect = 'horizontal';
    return new LevelSession(level.board, 0, board);
}
test('new forest bridges inherit original garden thresholds at every tier and later stages', () => {
    for (const tier of ['intro','advanced','master']) for (const stage of [4,5,9,21,40]) {
        const base = generateGardenLevel('chapter.pet.' + tier, stage);
        const level = forestLevel(base, { version:7, ordinal:stage, layout:8, bridgeReady:true, featureReady:0,
            ...(stage===4?{lesson:'bridge'}:stage===5?{lesson:'bridge-rescue'}:{}) });
        assert.ok(level.board.bridgeCells.length);
        assert.equal(level.board.energyMode, base.board.energyMode);
        assert.equal(level.board.bridgeChargeThreshold, base.board.bridgeChargeThreshold);
        assert.equal(level.board.bridgeThreshold, base.board.bridgeThreshold);
        assert.equal(level.board.bridgeTarget, undefined);
        assert.deepEqual(level.board.objectives, []);
        const session = new LevelSession(level.board, level.seed);
        assert.equal(session.snapshot().bridge.threshold, base.board.bridgeChargeThreshold);
        assert.equal(validateSnapshot(session.snapshot(),level.board), true);
    }
});
test('all colors use feat/new-game bands: 3–5 add one, 6–9 add two, 10 add three', () => {
    const level = sampleLevel('pet.intro.004');
    for (const kind of ['pink','green']) for (const [length,energy] of [[3,1],[5,1],[6,2],[9,2],[10,3]]) {
        const s = colored(level,kind), move = s.submit(path.slice(0,length)), b = s.snapshot();
        assert.equal(move.accepted,true); assert.equal(b.bridge.energy,energy);
        assert.equal(b.bridge.cells.filter(id => b.cells.find(c => c.id === id).active).length,
            Math.floor(energy*b.bridge.cells.length/b.bridge.threshold));
        assert.equal(validateSnapshot(b,level.board),true);
        assert.deepEqual(new LevelSession(level.board,0,b).snapshot(),b);
    }
});
test('special chains do not add bridge charge, and hammers never charge the original bridge mode', () => {
    const level = sampleLevel('pet.intro.004'), s = colored(level,'pink',true);
    const move = s.submit(path.slice(0,3));
    assert.ok(move.cleared.length>3); assert.equal(s.snapshot().bridge.energy,1);
    const hammer = colored(level,'green',true), before = hammer.snapshot();
    assert.ok(hammer.hammer(path[0]).cleared.length>1);
    assert.equal(hammer.snapshot().bridge.energy,0); assert.equal(hammer.snapshot().steps,before.steps);
});
test('V5 formal attempts restore exactly; only a successful restart adopts the new course', () => {
    const storage = { raw:null,fail:false,getItem(){return this.raw;},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;} };
    const source = { ...LOCAL_CAMPAIGN,gardenAccess:()=>true,stamina:false }, id='pet.intro.004';
    const p = new LocalPlaySession(storage,source).snapshot();
    p.otherGardens={version:1,recipes:{[id]:{version:5,ordinal:4,layout:0,lesson:'bridge'}}};
    for(let n=1;n<=3;n++)p.levels['pet.intro.00'+n]={clears:1,bestScore:2000,bestStars:2};
    storage.raw=JSON.stringify(p);
    const old = new LocalPlaySession(storage,{...source,prepare:undefined}); old.start(id); old.submit(old.hint());
    const saved=old.snapshot(), bytes=storage.raw, current=new LocalPlaySession(storage,source);
    assert.equal(saved.activeRun.board.bridge.energyMode,'target-pieces');
    assert.deepEqual(current.snapshot(),saved);
    storage.fail=true; assert.throws(()=>current.start(id),/quota/);
    assert.equal(storage.raw,bytes); assert.deepEqual(current.snapshot(),saved);
    storage.fail=false; current.start(id);
    const restarted=current.snapshot();
    assert.equal(restarted.otherGardens.recipes[id].version,14);
    assert.equal(restarted.activeRun.board.bridge.energyMode,'connection-bands');
    assert.equal(restarted.activeRun.board.bridge.energy,0);
    assert.equal(current.level(id).companion.difficulty,'normal');
    assert.deepEqual(new LocalPlaySession(storage,source).snapshot(),restarted);
});
test('unreferenced V5 developer attempts restore before switching to the new sample', () => {
    const {openOtherGardenPlaytest}=require('../../temp/gameplay-tests/gameplay/application/OtherGardenPlaytest.js');
    const old={...forestLevel(sampleLevel('pet.intro.004'),{version:5,ordinal:4,layout:3,bridgeReady:true,featureReady:15,lesson:'bridge'}),prerequisiteLevelId:undefined};
    const values={}, storage={getItem:k=>values[k]||null,setItem:(k,v)=>values[k]=v};
    const archive=new LocalPlaySession(storage,{...PLAYTEST_CAMPAIGN,opening:[old],resolve:()=>old});
    archive.start(old.id);archive.submit(archive.hint());const saved=archive.snapshot().activeRun;
    assert.deepEqual(new LocalPlaySession(storage,PLAYTEST_CAMPAIGN).snapshot().activeRun,saved);
    openOtherGardenPlaytest(storage,'forest-bridge-lesson');
    const current=new LocalPlaySession(storage,PLAYTEST_CAMPAIGN).snapshot().activeRun;
    assert.equal(current.board.bridge.energyMode,'connection-bands');assert.equal(current.board.turn,0);
});
