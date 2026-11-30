const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN,sampleLevel}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {backpackItems}=require('../../temp/gameplay-tests/gameplay/application/BackpackCatalog.js');
const {loadPreferences,savePreferences}=require('../../temp/gameplay-tests/ui/gameplay/controllers/AdventurePreferences.js');
function disk(){const data=new Map();return {fail:false,getItem:k=>data.get(k)||null,setItem(k,v){if(this.fail)throw Error('quota');data.set(k,v);}};}
function fixture(clears=20){
    const base=sampleLevel('ocean.intro.001'),level={...base,starScores:[100,300],board:{id:base.id,rulesVersion:'local-v7',rows:3,cols:3,steps:1,kinds:['red','pink'],inactiveCells:[],bridgeCells:[],bridgeThreshold:99,objectives:[],
        mechanic:{kind:'ocean-delivery',pearls:[{id:'pearl',cell:'r2c1'}],exits:['r0c1'],tides:[]}}};
    const source={...LOCAL_CAMPAIGN,opening:[level],resolve:(id,p)=>id===level.id?level:LOCAL_CAMPAIGN.resolve(id,p),prepare:undefined,legacy:undefined,stamina:false,gardenAccess:()=>true},s=disk();
    const p=new LocalPlaySession(s,source).snapshot();
    for(let n=2;n<clears+2;n++)p.levels['ocean.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
    s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return {s,source,level,app:new LocalPlaySession(s,source)};
}
function red(f,special=false){const p=f.app.snapshot();for(const c of p.activeRun.board.cells)if(c.piece)c.piece.kind='red';
    if(special)p.activeRun.board.cells.find(c=>c.id==='r1c0').piece.effect='cross';f.s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));}
const path=['r0c1','r1c1','r1c0'];
test('ocean materials start with the first win and replay only pays an improved allowance',()=>{
    for(const clears of [0,5,19]){
        const f=fixture(clears);f.app.start(f.level.id);assert.equal(f.app.snapshot().activeRun.context.oceanReward.paid,0);
        red(f);f.app.submit(path);assert.equal(f.app.settlement().tidalCrystal,1);assert.equal(f.app.snapshot().materials.pearlSand,1);
        if(clears===19){f.app.start(f.level.id);assert.equal(f.app.snapshot().activeRun.context.oceanReward.paid,1);
            red(f,true);f.app.submit(path);assert.equal(f.app.settlement().tidalCrystal,1);assert.equal(f.app.snapshot().materials.pearlSand,2);}
    }
});
test('a saved pre-gate ocean reward contract still settles once without confiscating prior materials',()=>{
    const f=fixture();f.app.start(f.level.id);red(f);const old=f.app.snapshot();old.levels={};old.materials={fruitDew:0,tidalCrystal:7};delete old.activeRun.context.growthRun;delete old.growth.rewardVersions[f.level.id];
    f.s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(old));const app=new LocalPlaySession(f.s,f.source);assert.deepEqual(app.snapshot(),old);
    app.submit(path);assert.equal(app.snapshot().materials.tidalCrystal,8);const won=app.snapshot();
    assert.deepEqual(new LocalPlaySession(f.s,f.source).snapshot(),won);app.start(f.level.id);assert.equal(app.snapshot().activeRun.context.oceanReward.paid,1);
    assert.equal(app.snapshot().materials.tidalCrystal,8);
});
test('ocean material pays one win allowance, only an improved score difference, and never repeats on reload',()=>{
    const f=fixture();f.app.start(f.level.id);red(f);f.app.submit(path);
    assert.equal(f.app.settlement().stars,2);assert.equal(f.app.settlement().tidalCrystal,1);assert.equal(f.app.snapshot().materials.pearlSand,1);
    const won=f.app.snapshot();new LocalPlaySession(f.s,f.source).settlement();f.app.submit(path);assert.deepEqual(f.app.snapshot(),won);
    f.app.start(f.level.id);red(f,true);f.app.submit(path);assert.equal(f.app.settlement().stars,3);assert.equal(f.app.settlement().tidalCrystal,1);
    assert.equal(f.app.snapshot().materials.pearlSand,2);
    f.app.start(f.level.id);red(f,true);f.app.submit(path);assert.equal(f.app.settlement().tidalCrystal,undefined);assert.equal(f.app.snapshot().materials.pearlSand,2);
    assert.deepEqual(new LocalPlaySession(f.s,f.source).snapshot(),f.app.snapshot());
});
test('defeat and boosters grant no ocean material; a failed victory save rolls back the full reward',()=>{
    const f=fixture();f.app.start(f.level.id);red(f);f.app.useBooster('shuffle');assert.equal(f.app.snapshot().materials?.tidalCrystal,undefined);
    red(f);const before=f.app.snapshot(),bytes=f.s.getItem(LOCAL_PLAY_SAVE_KEY);f.s.fail=true;assert.throws(()=>f.app.submit(path),/quota/);
    assert.deepEqual(f.app.snapshot(),before);assert.equal(f.s.getItem(LOCAL_PLAY_SAVE_KEY),bytes);f.s.fail=false;f.app.submit(path);assert.equal(f.app.snapshot().materials.pearlSand,1);
    f.app.start(f.level.id);red(f);f.app.submit(['r0c0','r1c0','r2c0']);assert.equal(f.app.settlement().outcome,'lost');assert.equal(f.app.snapshot().materials.pearlSand,1);
});
test('old active ocean attempts keep their reward contract and gain material only on a new attempt',()=>{
    const f=fixture();f.app.start(f.level.id);red(f);const old=f.app.snapshot();delete old.oceanRewards;delete old.activeRun.context.oceanReward;
    f.s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(old));const app=new LocalPlaySession(f.s,f.source);assert.deepEqual(app.snapshot(),old);app.submit(path);
    assert.equal(app.settlement().tidalCrystal,undefined);assert.equal(app.snapshot().materials?.tidalCrystal,undefined);
    app.start(f.level.id);assert.ok(app.snapshot().activeRun.context.oceanReward);
});
test('ocean rewards reject corrupt balances, allowances and claimed settlement amounts without overwriting data',()=>{
    const f=fixture();f.app.start(f.level.id);const base=f.app.snapshot();
    for(const mutate of [p=>p.materials={fruitDew:0,tidalCrystal:-1},p=>p.oceanRewards.levels[f.level.id].paid=3,
        p=>p.activeRun.context.oceanReward.paid=2,p=>p.oceanRewards.levels['pet.intro.001']=p.oceanRewards.levels[f.level.id]]){
        const p=structuredClone(base);mutate(p);const bytes=JSON.stringify(p);f.s.setItem(LOCAL_PLAY_SAVE_KEY,bytes);
        assert.throws(()=>new LocalPlaySession(f.s,f.source));assert.equal(f.s.getItem(LOCAL_PLAY_SAVE_KEY),bytes);
    }
});
function workshopFixture(clears=20){const s=disk(),app=new LocalPlaySession(s,LOCAL_CAMPAIGN),p=app.snapshot();
    for(let n=1;n<=clears;n++){const tier=['intro','advanced','master'][(n-1)%3],stage=Math.floor((n-1)/3)+1;p.levels['ocean.'+tier+'.'+String(stage).padStart(3,'0')]={clears:1,bestScore:2000,bestStars:2};}
    p.materials={fruitDew:17,forestEmblem:19,tidalCrystal:240};s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return {s,app:new LocalPlaySession(s,LOCAL_CAMPAIGN)};}
test('historically redeemed ocean portraits remain equippable without the old exchange API',()=>{
    const {s,app}=workshopFixture(),p=app.snapshot();p.workshop={version:1,sequence:8,ownedAvatars:['ocean-warden-boy','ocean-warden-girl']};p.materials.tideBadge=2;s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
    const restored=new LocalPlaySession(s,LOCAL_CAMPAIGN);assert.equal(restored.exchangeMaterial,undefined);assert.deepEqual(restored.snapshot(),p);
    const item=backpackItems(p,'ocean-warden-boy').find(i=>i.avatar==='ocean-warden-boy');assert.equal(item.source,'ocean');assert.equal(item.equipped,true);
    const prefs=loadPreferences(s);prefs.avatar='ocean-warden-boy';assert.ok(savePreferences(s,prefs));assert.equal(loadPreferences(s).avatar,'ocean-warden-boy');
    assert.deepEqual(new LocalPlaySession(s,LOCAL_CAMPAIGN).snapshot(),p);
});
