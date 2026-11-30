const test=require('node:test'),assert=require('node:assert/strict');
const {campaignRhythm}=require('../../temp/gameplay-tests/gameplay/levels/CampaignRhythm.js');
const {planOceanStage,validOceanStagePlan}=require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanStagePlanner.js');
const {oceanLevel}=require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {validOtherGardens}=require('../../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
test('ocean uses the same five-normal two-relief two-hard one-trial rhythm and a relief after every trial',()=>{
    const recent=[];for(let ordinal=13;ordinal<=140;ordinal++){
        const p=planOceanStage(ordinal,ordinal*137,recent.slice(-12));assert.ok(validOceanStagePlan(p));
        if(ordinal>=21)assert.equal(p.difficulty,campaignRhythm(Math.floor((ordinal-1)/10))[(ordinal-1)%10]);
        const last=recent.at(-1);if(last?.difficulty==='trial')assert.equal(p.difficulty,'rest');
        if(['hard','trial'].includes(last?.difficulty))assert.ok(!['hard','trial'].includes(p.difficulty));
        assert.ok(!(p.mechanics.includes('coral')&&p.mechanics.includes('bubble')));recent.push(p);
    }
});
test('saved ocean plans reject invalid loads, cross-world placement and mixed recipe versions',()=>{
    const plan=planOceanStage(100,137),ref={version:7,ordinal:100,layout:0,oceanPlan:plan};
    const state=(r,id='ocean.intro.001')=>({version:1,recipes:{[id]:r}});
    assert.equal(validOtherGardens(state(ref)),true);
    for(const bad of [{...ref,version:6},{...ref,ordinal:12},{...ref,oceanPlan:undefined},
        ...[{...plan,pressure:9},{...plan,symmetry:4},{...plan,mechanics:['shell','shell']},
            {...plan,mechanics:['bubble','coral']},{...plan,route:'short',mechanics:['coral']}].map(oceanPlan=>({...ref,oceanPlan}))])
        assert.equal(validOtherGardens(state(bad)),false);
    assert.equal(validOtherGardens(state(ref,'pet.intro.001')),false);
});
test('V6 coral runs resume exactly; only a successfully saved new attempt upgrades to the new course',()=>{
    const ref={version:6,ordinal:49,layout:0},old=oceanLevel(generateGardenLevel('chapter.ocean.intro',1),ref);
    const data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
    const archive=new LocalPlaySession(storage,[{...old,prerequisiteLevelId:undefined}]);archive.start(old.id);archive.submit(archive.hint());
    const p=archive.snapshot();for(let n=2;n<=21;n++)p.levels['ocean.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};p.otherGardens={version:1,recipes:{[old.id]:ref}};
    let fail=false;const disk=new Map([[LOCAL_PLAY_SAVE_KEY,JSON.stringify(p)]]),copy={getItem:k=>disk.get(k)||null,setItem(k,v){if(fail)throw Error('quota');disk.set(k,v);}};
    const app=new LocalPlaySession(copy,{...LOCAL_CAMPAIGN,gardenAccess:()=>true,stamina:false});
    assert.deepEqual(app.snapshot().activeRun,p.activeRun);assert.deepEqual(app.snapshot().otherGardens,p.otherGardens);
    assert.deepEqual(app.submit(app.hint()),archive.submit(archive.hint()));
    const before=app.snapshot(),bytes=copy.getItem(LOCAL_PLAY_SAVE_KEY);fail=true;assert.throws(()=>app.start(old.id),/quota/);
    assert.deepEqual(app.snapshot(),before);assert.equal(copy.getItem(LOCAL_PLAY_SAVE_KEY),bytes);fail=false;app.start(old.id);
    assert.equal(app.snapshot().otherGardens.recipes[old.id].version,10);assert.ok(app.snapshot().otherGardens.recipes[old.id].companion);
    assert.ok(app.snapshot().activeRun.context.oceanReward);
});
test('V7 keeps all twelve opening lessons byte-identical and bounds later ocean workloads',()=>{
    for(const tier of ['intro','advanced','master'])for(let n=1;n<=12;n++)for(const layout of [0,4,8]){
        const base=generateGardenLevel('chapter.ocean.'+tier,n);assert.deepEqual(oceanLevel(base,{version:7,ordinal:n,layout}).board,oceanLevel(base,{version:6,ordinal:n,layout}).board);
    }
    for(const tier of ['intro','advanced','master'])for(const n of [13,20,21,40,80,1001])for(let seed=1;seed<=12;seed++){
        const base=generateGardenLevel('chapter.ocean.'+tier,n),plan=planOceanStage(n,seed*7919),level=oceanLevel(base,{version:7,ordinal:n,layout:0,oceanPlan:plan});
        const s=new LevelSession(level.board,seed);assert.equal(validateSnapshot(s.snapshot(),level.board),true);assert.ok(s.hint());
        s.submit(s.hint());assert.equal(validateSnapshot(s.snapshot(),level.board),true);assert.ok(level.board.steps>=16&&level.board.steps<=55);
    }
});
test('V8 tightens basic openings with five fish and preserves precise-feeding lessons',()=>{
    const budgets=[10,10,10,16,20,23,11,20,24,24,23,26];
    for(const tier of ['intro','advanced','master'])for(let n=1;n<=12;n++)for(const layout of [0,4,8]){
        const base=generateGardenLevel('chapter.ocean.'+tier,n),old=oceanLevel(base,{version:7,ordinal:n,layout}),current=oceanLevel(base,{version:8,ordinal:n,layout});
        assert.equal(current.board.steps,budgets[n-1]);assert.equal(current.board.kinds.length,[10,12].includes(n)?4:5);assert.equal(current.board.targetAssist,0);
        assert.deepEqual(current.board.mechanic,old.board.mechanic);
        const s=new LevelSession(current.board,n);assert.ok(s.hint());assert.equal(validateSnapshot(s.snapshot(),current.board),true);
    }
});
test('an active V7 board retains its original pool and random continuation until an explicit restart',()=>{
    const ref={version:7,ordinal:14,layout:0,oceanPlan:{difficulty:'normal',route:'bend',symmetry:0,mechanics:['shell'],pressure:0}};
    const old=oceanLevel(generateGardenLevel('chapter.ocean.intro',1),ref),data=new Map(),storage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
    const archive=new LocalPlaySession(storage,[{...old,prerequisiteLevelId:undefined}]);archive.start(old.id);archive.submit(archive.hint());
    const p=archive.snapshot();p.otherGardens={version:1,recipes:{[old.id]:ref}};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
    const restored=new Map(data),copy={getItem:k=>restored.get(k)||null,setItem:(k,v)=>restored.set(k,v)};
    const app=new LocalPlaySession(copy,{...LOCAL_CAMPAIGN,stamina:false,gardenAccess:()=>true});
    assert.deepEqual(app.snapshot().activeRun,p.activeRun);assert.deepEqual(app.submit(app.hint()),archive.submit(archive.hint()));
    app.start(old.id);assert.equal(app.snapshot().otherGardens.recipes[old.id].version,10);assert.equal(app.snapshot().activeRun.board.kinds.length,5);
});
