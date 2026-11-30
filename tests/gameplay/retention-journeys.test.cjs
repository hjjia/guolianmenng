const test=require('node:test'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require(root+'gameplay/application/LocalPlaySession');
const {LOCAL_CAMPAIGN}=require(root+'gameplay/levels/LocalLevelCatalog');
const {worldExperienceStatus,worldExperienceCampaign}=require(root+'gameplay/application/WorldExperience');
const {journeyGoal}=require(root+'gameplay/application/JourneyGoals');
const {claimFirstJourney,firstJourneyStatus,ensureGrowth,claimGrowthMilestone,validGrowth}=require(root+'gameplay/application/GrowthEconomy');
const {lessonBit}=require(root+'gameplay/levels/fruit/FruitCampaign');
const {growthConnection}=require('./helpers/fruit-growth-autoplay.cjs');
const {mechanicConnection}=require('./helpers/garden-mechanics-autoplay.cjs');
const {areAdjacent}=require(root+'gameplay/systems/BoardTopology');
const now=Date.parse('2026-11-23T04:00:00Z');
const id=n=>'fruit.intro.'+String(n).padStart(3,'0');
function fixture(clears=5,learned=0){
    const data=new Map(),storage={fail:false,getItem:k=>data.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');data.set(k,v);}};
    const seed=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now).snapshot();
    for(let n=1;n<=clears;n++)seed.levels[id(n)]={clears:1,bestScore:3000,bestStars:2};
    seed.fruitCampaign={version:1,learned,recipes:{}};storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(seed));
    return {storage,app:new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now)};
}
function finish(app,mechanic=false){
    for(let n=0;n<40&&app.snapshot().activeRun.board.status==='ready';n++){
        const board=app.snapshot().activeRun.board,path=mechanic?mechanicConnection(board,areAdjacent):growthConnection(board,areAdjacent);
        app.submit(path||app.hint());
    }
    return app.snapshot().activeRun.board.status;
}

test('free visits appear after three orchard first clears without granting permanent access',()=>{
    const {app}=fixture(2);let p=app.snapshot();
    assert.equal(worldExperienceStatus(p,'world.pet').available,false);
    p.levels[id(3)]={clears:1,bestScore:3000,bestStars:2};
    for(const world of ['world.pet','world.ocean'])assert.equal(worldExperienceStatus(p,world).available,true);
    assert.equal(worldExperienceStatus(p,'world.fruit').available,false);
    p.worldUnlocks={version:1,opened:['world.pet'],nextSequence:2};
    assert.equal(worldExperienceStatus(p,'world.pet').available,false);
});
for(const world of ['world.pet','world.ocean'])test(world+' visits play, restart and restore in their own archive, leaving the ongoing main run byte-identical',()=>{
    const {app,storage}=fixture(3);app.start(id(4));app.submit(app.hint());
    const raw=storage.getItem(LOCAL_PLAY_SAVE_KEY),main=app.snapshot(),source=worldExperienceCampaign(world);
    const visit=new LocalPlaySession(storage,source,()=>now);visit.start(source.opening[0].id);
    const opening=visit.snapshot().activeRun.board;
    assert.equal(visit.level(source.opening[0].id).experience,true);
    assert.equal(visit.staminaStatus().enabled,false);
    assert.equal(visit.canContinueWithAd(),false);
    assert.equal(visit.canEnter(world.slice(6)+'.intro.002'),false);
    assert.equal(finish(visit,true),'won');
    assert.equal(visit.settlement().coins,0);assert.equal(visit.settlement().experience,0);
    assert.equal(visit.settlement().forestEmblem,undefined);assert.equal(visit.settlement().tidalCrystal,undefined);
    const reloaded=new LocalPlaySession(storage,source,()=>now);
    reloaded.start(source.opening[0].id);assert.deepEqual(reloaded.snapshot().activeRun.board,opening);
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
    assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now).snapshot(),main);
    assert.equal(app.canEnter(world.slice(6)+'.intro.001'),false);
});

test('daily challenge unlocks at five first clears and freezes only already learned mechanics',()=>{
    assert.throws(()=>fixture(4).app.startOrchardChallenge('daily'));
    for(const mask of [0,lessonBit('crate'),lessonBit('crate')|lessonBit('bridge'),7,127,255]){
        const {app,storage}=fixture(5,mask);app.start(id(6));const main=app.snapshot().activeRun;
        app.startOrchardChallenge('daily');const p=app.snapshot(),level=app.level(p.activeRun.context.levelId),b=p.activeRun.board;
        assert.equal(p.orchardRewards.challenges[level.id].layout,3);
        assert.equal(p.activeRun.context.life.protected,true);
        if(b.cells.some(c=>c.obstacle))assert(mask&lessonBit('crate'));
        if(b.bridgeRequired)assert(mask&lessonBit('bridge'));
        if(b.mechanic?.kind==='fruit-growth')assert(mask&lessonBit('plant'));
        if(b.cells.some(c=>c.cover))assert(mask&lessonBit('ice'));
        assert.equal(level.fruit.recipe.lesson,undefined);
        app.start(level.id);assert.deepEqual(app.snapshot().activeRun.board,b);
        assert.deepEqual(new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now).snapshot().activeRun.board,b);
        app.leaveOrchardChallenge();assert.deepEqual(app.snapshot().activeRun,main);
    }
});

test('new daily rewards are craftable regional dew, bounded per date and preserved over midnight',()=>{
    const {app,storage}=fixture();app.startOrchardChallenge('daily');const daily=app.snapshot().activeRun.context.levelId;
    assert.equal(finish(app),'won');const first=app.snapshot(),amount=app.settlement().fruitDew;
    assert.equal(first.materials.gardenFruitDew,amount);assert.equal(first.materials.fruitDew,0);
    assert.equal(app.settlement().coins,0);assert.equal(app.settlement().experience,0);
    app.start(daily);assert.equal(finish(app),'won');assert.equal(app.snapshot().materials.gardenFruitDew,amount);
    assert.equal(app.orchardStatus().journal,1);
    const next=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now+86400000);next.startOrchardChallenge('daily');
    assert.notEqual(next.snapshot().activeRun.context.levelId,daily);
    assert.equal(next.orchardStatus().dailyClaimed,false);
});

test('published layout-two daily recipes, partial boards and old reward receipts keep their exact definition',()=>{
    const {app,storage}=fixture(70,7);app.startOrchardChallenge('daily');const p=app.snapshot(),daily=p.activeRun.context.levelId;
    p.activeRun=null;delete p.initialBoard;p.orchardRewards.challenges[daily].layout=2;
    storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
    const legacy=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now);legacy.start(daily);legacy.submit(legacy.hint());
    const board=legacy.snapshot().activeRun.board,recipe=legacy.snapshot().orchardRewards.challenges[daily];
    const restored=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now+86400000);
    assert.deepEqual(restored.snapshot().activeRun.board,board);assert.deepEqual(restored.snapshot().orchardRewards.challenges[daily],recipe);
    assert.equal(restored.orchardStatus().dailyResume,daily);
});

test('map browsing and a camp transaction preserve the new daily contract before restoring and rewarding the board',()=>{
    const {app,storage}=fixture();app.startOrchardChallenge('daily');app.submit(app.hint());
    const before=app.snapshot(),daily=before.activeRun.context.levelId,raw=storage.getItem(LOCAL_PLAY_SAVE_KEY);
    const map=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,()=>now);
    assert.equal(map.snapshot().orchardRewards.challenges[daily].layout,3);
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);
    map.claimSignIn();
    assert.equal(JSON.parse(storage.getItem(LOCAL_PLAY_SAVE_KEY)).orchardRewards.challenges[daily].layout,3);
    const restored=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,()=>now);restored.restoreBattle();
    assert.deepEqual(restored.snapshot().activeRun.board,before.activeRun.board);
    assert.equal(finish(restored),'won');
    assert.equal(restored.snapshot().materials.gardenFruitDew,restored.settlement().fruitDew);
    assert.equal(restored.snapshot().materials.fruitDew,0);
});

test('seven-day journey retains nonconsecutive historical sign-ins and grants exactly once',()=>{
    const {storage,app}=fixture(),p=app.snapshot();ensureGrowth(p);p.features.signIn.claimed=6;
    storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
    let current=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now);
    assert.equal(current.growthStatus().firstJourney.ready,false);
    current.claimSignIn();assert.equal(current.growthStatus().firstJourney.ready,true);
    const raw=storage.getItem(LOCAL_PLAY_SAVE_KEY),before=current.snapshot(),sequence=current.growthStatus().sequence;
    storage.fail=true;assert.throws(()=>current.claimFirstJourney(sequence),/quota/);
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY),raw);assert.deepEqual(current.snapshot(),before);
    storage.fail=false;assert.equal(current.claimFirstJourney(sequence),true);
    assert(current.snapshot().growth.cosmetics.includes('frame.laurel'));
    assert.equal(current.claimFirstJourney(current.growthStatus().sequence),false);
    current=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now+5*86400000);
    assert.equal(current.growthStatus().firstJourney.claimed,true);assert.equal(current.growthStatus().firstJourney.days,7);
});

test('existing seven-day players can collect the new gift, and prior frame owners receive tools once',()=>{
    for(const owns of [false,true]){
        const {app}=fixture(),p=app.snapshot();ensureGrowth(p);p.features.signIn.claimed=35;
        if(owns)p.growth.cosmetics.push('frame.laurel');
        const before=structuredClone(p.inventory);
        assert.equal(firstJourneyStatus(p).ready,true);
        assert.equal(claimFirstJourney(p,p.growth.sequence),true);
        assert.equal(p.growth.cosmetics.filter(id=>id==='frame.laurel').length,1);
        assert.equal(p.inventory.hammer,before.hammer+Number(owns));assert.equal(p.inventory.shuffle,before.shuffle+Number(owns));
        assert.equal(claimFirstJourney(p,p.growth.sequence),false);assert.equal(validGrowth(p),true);
    }
});

test('late milestones share the existing ledger without resetting early stamps or consuming assets',()=>{
    const {app}=fixture(200),p=app.snapshot();ensureGrowth(p);p.growth.milestones=['world.fruit:10','world.fruit:20','world.fruit:30'];
    const before=structuredClone({wallet:p.wallet,materials:p.materials,inventory:p.inventory});
    for(const step of [50,100,200]){
        assert.equal(claimGrowthMilestone(p,'world.fruit',step,p.growth.sequence),true);
        assert.equal(claimGrowthMilestone(p,'world.fruit',step,p.growth.sequence),false);
    }
    assert.equal(p.growth.milestones.length,6);assert.equal(validGrowth(p),true);
    assert.deepEqual({wallet:p.wallet,materials:p.materials,inventory:p.inventory},before);
});

test('map/result journey goals are read-only, expose early visits and preserve a selected collection target',()=>{
    const {app}=fixture(3),p=app.snapshot(),before=structuredClone(p);
    assert.equal(journeyGoal(p,'world.fruit').kind,'experience');assert.deepEqual(p,before);
    for(let n=4;n<=20;n++)p.levels[id(n)]={clears:1,bestScore:3000,bestStars:2};
    ensureGrowth(p);p.growth.milestones=['world.fruit:10','world.fruit:20'];p.growth.target='portrait.pastry';
    p.materials={fruitDew:0,gardenFruitDew:8,flowerHoney:8,harvestBadge:2};
    const frozen=structuredClone(p),goal=journeyGoal(p,'world.fruit');
    assert.equal(goal.kind,'collection');assert.match(goal.title,/莓莓甜点师.*2\/10/);assert.match(goal.detail,/花蜜8\/10/);
    assert.deepEqual(p,frozen);
});

test('world map experience copy shares individual visit and permanent-access rules at any eligible progress',()=>{
    const {app}=fixture(20),p=app.snapshot(),state={},options={experienceState:state,prioritizeExperience:true};
    const before=structuredClone(p);
    assert.match(journeyGoal(p,'world.fruit',false,options).title,/森林与海洋/);
    state.worldExperienceVisits=['world.pet'];assert.match(journeyGoal(p,'world.fruit',false,options).title,/珊瑚幻海/);
    state.worldExperienceVisits=['world.ocean'];assert.match(journeyGoal(p,'world.fruit',false,options).title,/绒绒森境/);
    state.worldExperienceVisits=['world.pet','world.ocean'];assert.notEqual(journeyGoal(p,'world.fruit',false,options).kind,'experience');
    assert.deepEqual(p,before);
    state.worldExperienceVisits=[];p.worldUnlocks={version:1,opened:['world.pet'],nextSequence:2};
    assert.match(journeyGoal(p,'world.fruit',false,options).title,/珊瑚幻海/);
    p.worldUnlocks.opened.push('world.ocean');assert.notEqual(journeyGoal(p,'world.fruit',false,options).kind,'experience');
});
test('world map copy provides an action on the current map and leaves unqualified progress unchanged',()=>{
    const options={experienceState:{},prioritizeExperience:true},p=fixture(2).app.snapshot();
    assert.notEqual(journeyGoal(p,'world.fruit',false,options).kind,'experience');
    p.levels[id(3)]={clears:1,bestScore:3000,bestStars:2};
    const goal=journeyGoal(p,'world.fruit',false,options),before=structuredClone(p);
    assert.equal(goal.detail,'点击未开放的园区入口，免费体验一关');
    assert.match(journeyGoal(p,'world.fruit',true,options).detail,/Tap a locked world entrance/);
    assert.deepEqual(p,before);assert.deepEqual(options,{experienceState:{},prioritizeExperience:true});
});
