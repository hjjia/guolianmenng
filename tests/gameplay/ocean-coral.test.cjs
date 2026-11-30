const test=require('node:test'),assert=require('node:assert/strict');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {getCell}=require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const {oceanLevel}=require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,sampleLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
function level(){return oceanLevel(generateGardenLevel('chapter.ocean.intro',10),{version:6,ordinal:10,layout:0});}
function fixed(d,saved){const b=saved||new LevelSession(d,73).snapshot();for(const c of b.cells)if(c.piece)c.piece.kind='red';return new LevelSession(d,0,b);}
const feed=['r1c1','r1c2','r2c1'];
test('feeding coral revives exactly one ordered waterway segment per action and moves the pearl into it',()=>{
    const d=level().board,coral=d.mechanic.corals[0];let s=fixed(d);
    assert.equal(getCell(s.snapshot(),coral.cell).fixture,coral.id);assert.equal(s.hammer(coral.cell).accepted,false);
    for(let i=0;i<3;i++){
        s=fixed(d,s.snapshot());const r=s.submit(feed),b=s.snapshot();assert.equal(b.mechanic.coralProgress[coral.id],i+1);
        assert.deepEqual(r.activated,[coral.opens[i]]);assert.equal(r.mechanicProgress.filter(p=>p.id===coral.id).length,1);
        assert.equal(getCell(b,coral.opens[i]).cargo,'pearl-1');assert.equal(validateSnapshot(b,d),true);
        for(let n=i+1;n<3;n++)assert.equal(getCell(b,coral.opens[n]).active,false);
        assert.deepEqual(new LevelSession(d,0,b).snapshot(),b);
    }
    const before=s.snapshot().mechanic.coralProgress[coral.id];s=fixed(d,s.snapshot());s.submit(feed);assert.equal(s.snapshot().mechanic.coralProgress[coral.id],before);
});
test('the coral lesson starts with a legal feeding demonstration that restores the first segment',()=>{
    const {oceanOpeningGuide}=require('../../temp/gameplay-tests/gameplay/mechanics/ocean/OceanDeliveryGuide.js');
    const l=level(),s=new LevelSession(l.board,l.seed),path=oceanOpeningGuide(s.snapshot());assert.ok(path);assert.equal(path.length,3);
    const r=s.submit(path);assert.equal(r.accepted,true);assert.equal(s.snapshot().mechanic.coralProgress['coral-1'],1);assert.equal(oceanOpeningGuide(s.snapshot()),null);
});
test('coral ignores diagonals, wrong fish, remote clears, rejected links, hammers and shuffles',()=>{
    const d=level().board;let s=fixed(d);s.submit(['r1c1']);s.hammer('r2c1');s.shuffle();assert.equal(s.snapshot().mechanic.coralProgress['coral-1'],0);
    s=fixed(d,s.snapshot());s.submit(['r0c1','r1c0','r1c1']);assert.equal(s.snapshot().mechanic.coralProgress['coral-1'],0,'diagonal proximity cannot feed');
    let b=s.snapshot();for(const c of b.cells)if(c.piece)c.piece.kind='pink';s=new LevelSession(d,0,b);s.submit(feed);
    assert.equal(s.snapshot().mechanic.coralProgress['coral-1'],0,'wrong fish cannot feed');
});
test('special chains feed from actual neighboring target fish but still advance only one segment',()=>{
    const d=level().board,b=fixed(d).snapshot();getCell(b,'r2c0').piece.effect='horizontal';
    const s=new LevelSession(d,0,b),r=s.submit(['r0c1','r1c0','r2c0']);
    assert.ok(r.cleared.includes('r2c1'));assert.equal(s.snapshot().mechanic.coralProgress['coral-1'],1);
});
test('restoration rejects forged progress and prematurely opened or reordered segments',()=>{
    const d=level().board,b=fixed(d).snapshot();
    for(const mutate of [s=>s.mechanic.coralProgress['coral-1']=4,s=>s.mechanic.coralProgress.fake=1,
        s=>s.mechanic.corals[0].opens.reverse(),s=>getCell(s,'r3c2').active=true]){
        const bad=JSON.parse(JSON.stringify(b));mutate(bad);assert.equal(validateSnapshot(bad,d),false);
    }
    for(const mutate of [d=>d.mechanic.corals[0].cell='r4c1',d=>d.mechanic.corals[0].opens.reverse(),
        d=>d.mechanic.corals[0].nutrient='orange',d=>d.mechanic.corals.push({...d.mechanic.corals[0]})]){
        const bad=level().board;mutate(bad);assert.throws(()=>new LevelSession(bad,1));
    }
});
test('all coral layouts stay playable and stable across tiers, mixed mechanisms and late difficulty',()=>{
    let count=0;for(const tier of ['intro','advanced','master'])for(const n of [10,12,14,20,40,80,1001])for(let layout=0;layout<12;layout++){
        const l=oceanLevel(generateGardenLevel('chapter.ocean.'+tier,n),{version:6,ordinal:n,layout});
        const s=new LevelSession(l.board,l.seed);assert.equal(validateSnapshot(s.snapshot(),l.board),true);
        if(l.board.mechanic.corals)count++;s.submit(s.hint());assert.equal(validateSnapshot(s.snapshot(),l.board),true);
    }assert.ok(count>90);
    assert.equal(sampleLevel('ocean.advanced.049').board.mechanic.corals.length,2);
});
test('an unfinished V5 run preserves exact next moves and only a restart selects the new course',()=>{
    const base=generateGardenLevel('chapter.ocean.intro',1),ref={version:5,ordinal:10,layout:0},old=oceanLevel(base,ref);
    const a=new Map(),storage={getItem:k=>a.get(k)||null,setItem:(k,v)=>a.set(k,v)},archive=new LocalPlaySession(storage,[{...old,prerequisiteLevelId:undefined}]);
    archive.start(old.id);archive.submit(archive.hint());const p=archive.snapshot();p.otherGardens={version:1,recipes:{[old.id]:ref}};
    const b=new Map([[LOCAL_PLAY_SAVE_KEY,JSON.stringify(p)]]),copy={getItem:k=>b.get(k)||null,setItem:(k,v)=>b.set(k,v)};
    const app=new LocalPlaySession(copy,{...LOCAL_CAMPAIGN,gardenAccess:()=>true,stamina:false});
    assert.deepEqual(app.snapshot().activeRun,p.activeRun);assert.deepEqual(app.submit(app.hint()),archive.submit(archive.hint()));
    app.start(old.id);assert.equal(app.snapshot().otherGardens.recipes[old.id].version,10);assert.equal(app.snapshot().otherGardens.recipes[old.id].ordinal,1);assert.equal(app.level(old.id).companion.recipe.lesson,undefined);
});
