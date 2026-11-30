const test=require('node:test'),assert=require('node:assert/strict');
const {forestTreasureContents}=require('../../temp/gameplay-tests/gameplay/application/ForestEconomy.js');
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {sampleLevel,LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');

function fixture(steps=16){
    const original=sampleLevel('pet.intro.009'),level={...original,board:{...original.board,steps}};
    const storage={raw:null,fail:false,getItem(){return this.raw;},setItem(k,v){if(this.fail)throw Error('quota');this.raw=v;}};
    const source={...LOCAL_CAMPAIGN,opening:[level],gardenAccess:()=>true,prepare:undefined,stamina:false,resolve:(id,p)=>id===level.id?level:LOCAL_CAMPAIGN.resolve(id,p)};
    const p=new LocalPlaySession(storage,source).snapshot();p.character.experience=200000;p.inventory.hammer=30;
    for(let n=1;n<9;n++)p.levels['pet.intro.00'+n]={clears:1,bestScore:1000,bestStars:1};
    for(let n=10;n<=21;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
    storage.raw=JSON.stringify(p);const app=new LocalPlaySession(storage,source);app.start(level.id);
    return{app,storage,source,level};
}
function red(app,storage,source){
    const p=app.snapshot();for(const c of p.activeRun.board.cells)if(c.piece){c.piece.kind='red';delete c.piece.effect;}
    storage.raw=JSON.stringify(p);return new LocalPlaySession(storage,source);
}
const beside=[['r5c4','r5c5','r5c6'],['r3c4','r3c5','r3c6']];

test('treasure content display uses the frozen receipt, distinguishes already claimed rewards, and never writes',()=>{
    const {app}=fixture(),run=app.snapshot().activeRun;
    assert.equal(forestTreasureContents(run),undefined);
    run.board.mechanic.deviceProgress.treasureFound=true;
    for(const version of [1,2]){
        run.context.forestReward.version=version;run.context.forestReward.treasurePaid=false;
        const before=JSON.stringify(run),amount=version===1?2:1;
        assert.deepEqual(forestTreasureContents(run),{amount,status:'pending'});assert.equal(JSON.stringify(run),before);
        run.settlement={forestTreasure:amount};assert.deepEqual(forestTreasureContents(run),{amount,status:'awarded'});
        run.context.forestReward.treasurePaid=true;run.settlement=null;
        assert.deepEqual(forestTreasureContents(run),{amount,status:'claimed'});
    }
    delete run.context.forestReward;assert.deepEqual(forestTreasureContents(run),{amount:0,status:'unavailable'});
    delete run.board.mechanic;assert.equal(forestTreasureContents(run),undefined);
});

test('opening only reveals the bonus: save failure reveals nothing, victory pays once, and replay is marked claimed',()=>{
    const f=fixture();let app=red(f.app,f.storage,f.source);
    app.submit(beside[0]);const before=app.snapshot(),raw=f.storage.raw;
    f.storage.fail=true;assert.throws(()=>app.submit(beside[1]),/quota/);
    assert.equal(forestTreasureContents(app.snapshot().activeRun),undefined);assert.deepEqual(app.snapshot(),before);assert.equal(f.storage.raw,raw);
    f.storage.fail=false;app.submit(beside[1]);
    assert.deepEqual(forestTreasureContents(app.snapshot().activeRun),{amount:1,status:'pending'});
    assert.equal(app.snapshot().materials?.forestEmblem||0,0);
    for(const id of ['r1c3','r3c3','r5c3'])app.useBooster('hammer',id);
    const won=app.snapshot();assert.deepEqual(forestTreasureContents(won.activeRun),{amount:1,status:'awarded'});
    assert.equal(won.materials.pinecone,won.activeRun.settlement.forestEmblem);
    assert.deepEqual(new LocalPlaySession(f.storage,f.source).snapshot(),won);
    app.start(f.level.id);app=red(app,f.storage,f.source);for(const path of beside)app.submit(path);
    assert.deepEqual(forestTreasureContents(app.snapshot().activeRun),{amount:1,status:'claimed'});
    for(const id of ['r1c3','r3c3','r5c3'])app.useBooster('hammer',id);
    assert.equal(app.settlement().forestTreasure||0,0);
});

test('opening a chest on a losing last move never reports its reward as awarded',()=>{
    const f=fixture(2),app=red(f.app,f.storage,f.source);for(const path of beside)app.submit(path);
    assert.equal(app.snapshot().activeRun.board.status,'lost');
    assert.deepEqual(forestTreasureContents(app.snapshot().activeRun),{amount:1,status:'pending'});
    assert.equal(app.snapshot().materials?.forestEmblem||0,0);
    assert.equal(app.settlement()?.forestTreasure||0,0);
});
