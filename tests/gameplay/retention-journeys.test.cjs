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

test('free visits stay retired when crossing the old three-clear threshold',()=>{
    const {app}=fixture(2);let p=app.snapshot();
    assert.equal(worldExperienceStatus(p,'world.pet').available,false);
    p.levels[id(3)]={clears:1,bestScore:3000,bestStars:2};
    for(const world of ['world.pet','world.ocean'])assert.equal(worldExperienceStatus(p,world).available,false);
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
    assert.equal(app.canEnter(world.slice(6)+'.intro.001'),true);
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

test('the next collection goal reports group clears and best stars for this garden',()=>{
    const p=fixture(3).app.snapshot();ensureGrowth(p);p.growth.target='portrait.pastry';
    const before=structuredClone(p),goal=journeyGoal(p,'world.fruit');
    assert.match(goal.title,/0\/2/);assert.match(goal.detail,/3\/5.*6\/12/);
    assert.match(journeyGoal(p,'world.fruit',true).detail,/Lv 1–5/);
    assert.deepEqual(p,before);
    for(let n=1;n<=25;n++)p.levels[id(n)]={clears:1,bestScore:3000,bestStars:3};
    assert.equal(journeyGoal(p,'world.fruit').kind,'collection');
    assert.equal(journeyGoal(p,'world.ocean').kind,'collection');
});

test('group settlement pays on clearing the group and again on reaching twelve historical stars',()=>{
    const {evaluate}=require(root+'gameplay/application/CloudEconomyRules');
    const {gardenAlbum}=require(root+'gameplay/application/GardenDiscoveries');
    const {durableProfile}=require(root+'gameplay/application/GameTransactions');
    const p=fixture(4).app.snapshot();
    let state=evaluate({mode:'initialize',profile:durableProfile(p),now,random:0.25});
    function play(stage,stars) {
        const step=command=>evaluate({mode:'command',profile:state.profile,runs:state.runs,currentRun:state.currentRun,command,now,random:0.25});
        state=step({name:'start',args:[id(stage)]});
        const run=state.runs[state.currentRun], score=stars>1?run.context.starScores[stars-2]:0;
        state=step({name:stars?'submit':'finalizeLoss',args:[],summary:{...run.summary,
            turn:1,validConnections:1,boardRevision:1,score,status:stars?'won':'lost',...(!stars?{lossFinalized:true}:{})}});
        return state.runs[state.currentRun].settlement;
    }
    assert.equal(play(5,0).discoveryReward,undefined);
    assert.deepEqual(play(5,3).discoveryReward,{pieces:1,slots:[2],bonusStarsNeeded:1});
    assert.match(journeyGoal(state.profile,'world.fruit').detail,/再补 1 星/);
    assert.equal(gardenAlbum(state.profile,'world.fruit')[2].art,'AT-GIFT-CLOSED');
    const replay=play(3,3);assert.equal(replay.firstClear,false);
    assert.deepEqual(replay.discoveryReward,{pieces:1,slots:[2]});
    assert.equal(gardenAlbum(state.profile,'world.fruit')[2].name,'蓝莓');
    assert.equal(play(3,3).discoveryReward,undefined);
    assert.equal(play(5,1).discoveryReward,undefined);
    assert.equal(state.profile.levels[id(5)].bestStars,3);
    assert.equal(gardenAlbum(state.profile,'world.pet')[2].held,0);
    assert.equal(journeyGoal(state.profile,'world.fruit').detail.startsWith('第6–10关'),true);
});

test('both group awards may arrive together and split across two discoveries',()=>{
    const {gardenAlbum,settledDiscovery}=require(root+'gameplay/application/GardenDiscoveries');
    const p=fixture(4).app.snapshot();
    p.levels[id(1)].bestStars=3;
    p.levels[id(5)]={clears:1,bestScore:3000,bestStars:3};
    assert.deepEqual(settledDiscovery(p,'world.fruit',5),{pieces:2,slots:[2]});
    for(let n=6;n<=10;n++)p.levels[id(n)]={clears:1,bestScore:3000,bestStars:3};
    for(let n=11;n<=15;n++)p.levels[id(n)]={clears:1,bestScore:3000,bestStars:3};
    const after=gardenAlbum(p,'world.fruit');
    assert.deepEqual(settledDiscovery(p,'world.fruit',15),{pieces:2,slots:[3,4]});
    assert.equal(after[3].owned,true);assert.equal(after[4].held,1);assert.equal(after[4].art,'AT-GIFT-CLOSED');
    for(let n=1;n<=4;n++)p.levels['ocean.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:3};
    assert.equal(gardenAlbum(p,'world.ocean')[2].held,0,'twelve stars require all five victories');
});

test('upgrading preserves each old discovery and partial piece exactly once across archive reload',()=>{
    const {gardenAlbum}=require(root+'gameplay/application/GardenDiscoveries');
    const {app,storage}=fixture(5),p=app.snapshot();delete p.albumLegacy;
    p.levels[id(6)]={clears:1,bestScore:3000,bestStars:2};
    storage.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
    const upgraded=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now);
    const held=profile=>gardenAlbum(profile,'world.fruit').slice(0,5).map(row=>row.held);
    assert.deepEqual(held(upgraded.snapshot()),[1,1,2,1,0]);
    upgraded.start(id(7));
    const reload=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>now);
    const ready=reload.snapshot();assert.deepEqual(held(ready),[1,1,2,1,0]);
    ready.levels[id(1)].bestStars=3;ready.levels[id(2)].bestStars=3;
    assert.deepEqual(held(ready),[1,1,2,2,0]);
});


const albums = [
    { theme: 'fruit', species: require(root+'themes/FruitAppearances').FRUIT_APPEARANCES, opening: ['apple','strawberry','blueberry','watermelon','starfruit'] },
    { theme: 'pet', species: require(root+'themes/PetAppearances').PET_APPEARANCES, opening: ['rabbit','squirrel','fox','hedgehog','raccoon'] },
    { theme: 'ocean', species: require(root+'themes/OceanAppearances').OCEAN_APPEARANCES, opening: ['clownfish','seahorse','sea_turtle','manta_ray','dolphin'] },
];
for (const {theme,species,opening} of albums) test(theme+' album preserves its first five discoveries and unlocks all 32 independently',()=>{
    const fs=require('node:fs'), path=require('node:path');
    const {gardenAlbum,settledDiscovery,validDiscoveryReward}=require(root+'gameplay/application/GardenDiscoveries');
    const p=fixture(0).app.snapshot(), world='world.'+theme, album=()=>gardenAlbum(p,world);
    const level=n=>theme+'.intro.'+String(n).padStart(3,'0');
    assert.equal(album().length,32);assert.ok(album().every(row=>!row.owned && row.art==='AT-GIFT-CLOSED'));
    for(let n=1;n<=360;n++)p.levels[level(n)]={clears:1,bestScore:3000,bestStars:3};
    assert.equal(album()[31].held,4);assert.equal(album()[31].art,'AT-GIFT-CLOSED');
    for(let n=361;n<=365;n++)p.levels[level(n)]={clears:1,bestScore:3000,bestStars:2};
    const finalReward=settledDiscovery(p,world,365);
    assert.deepEqual(finalReward.slots,[31]);assert.ok(validDiscoveryReward(finalReward,world));
    assert.equal(validDiscoveryReward({...finalReward,slots:[32]},world),false);
    for(const other of albums.filter(a=>a.theme!==theme))assert.ok(gardenAlbum(p,'world.'+other.theme).every(row=>row.held===0));
    assert.equal(journeyGoal(p,world).kind,'complete');
    const art=album().map(row=>row.art), prefix='species:'+theme+'/';
    assert.deepEqual(art.slice(0,5),opening.map(id=>prefix+id));
    assert.deepEqual(new Set(art),new Set(species.map(f=>prefix+f.id)));
    for(const row of species)assert.ok(['.webp','.png'].some(ext=>fs.existsSync(path.join(__dirname,'../../assets/bundles/theme-'+theme,'pieces',row.id+ext))));
});
