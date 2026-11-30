const test=require('node:test'),assert=require('node:assert/strict');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const W=require('../../temp/gameplay-tests/gameplay/application/GardenWorkshop.js');
const {backpackItems}=require('../../temp/gameplay-tests/gameplay/application/BackpackCatalog.js');
const {loadPreferences,savePreferences,SETTINGS_KEY}=require('../../temp/gameplay-tests/ui/gameplay/controllers/AdventurePreferences.js');
const oldAvatars=['orchard-guardian-boy','orchard-guardian-girl','forest-ranger-boy','forest-ranger-girl','ocean-warden-boy','ocean-warden-girl'];
function fixture(owned=[]){const m=new Map(),s={fail:false,getItem:k=>m.get(k)??null,setItem(k,v){if(this.fail)throw Error('quota');m.set(k,v);}},p=new LocalPlaySession(s,LOCAL_CAMPAIGN).snapshot();
 for(let n=1;n<=20;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};p.materials={fruitDew:200,forestEmblem:240,tidalCrystal:240,gardenFruitDew:100,harvestBadge:3};p.wallet.coins=900;p.workshop={version:1,sequence:7,ownedAvatars:[...owned]};s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));return{s,a:new LocalPlaySession(s,LOCAL_CAMPAIGN)};}

test('retired recipes and exchange API cannot spend any historical balance',()=>{
 const {a}=fixture(),before=a.snapshot();assert.equal(a.exchangeMaterial,undefined);assert.equal(a.workshopStatus,undefined);assert.equal(W.GARDEN_OFFERS,undefined);assert.equal(W.purchaseGardenOffer,undefined);
 for(const id of ['fruit.harvest-badge','pet.forest-seal','ocean.tide-badge',...oldAvatars.map(id=>(id.startsWith('ocean')?'ocean':id.startsWith('forest')?'pet':'fruit')+'.'+id)])assert.equal(a.purchaseOffer(id),false);
 assert.deepEqual(a.snapshot(),before);
});
test('all six previously redeemed portraits remain visible, equippable and persisted without granting unowned ones',()=>{
 const {s,a}=fixture(oldAvatars),before=a.snapshot();assert.equal(W.validWorkshop(before),true);
 for(const id of oldAvatars){const item=backpackItems(a.snapshot(),id).find(i=>i.avatar===id);assert.ok(item?.equipped);assert.equal(item.quantity,1);const pref=loadPreferences(s);pref.avatar=id;assert.ok(savePreferences(s,pref));assert.equal(loadPreferences(s).avatar,id);assert.deepEqual(new LocalPlaySession(s,LOCAL_CAMPAIGN).snapshot(),before);}
 const fresh=fixture().a.snapshot();assert.equal(backpackItems(fresh,'boy').filter(i=>i.category==='avatars').length,2);assert.deepEqual(fresh.workshop.ownedAvatars,[]);
});
test('regional crafting and collection redemption preserve historical avatars and retain atomic save rollback',()=>{
 const {s,a}=fixture(oldAvatars),before=a.snapshot(),seq=a.growthStatus().sequence;s.fail=true;
 assert.throws(()=>a.craftRegional('world.fruit',['gardenFruitDew'],2,seq),/quota/);assert.deepEqual(a.snapshot(),before);s.fail=false;
 assert.equal(a.craftRegional('world.fruit',['gardenFruitDew'],2,seq),true);assert.equal(a.craftRegional('world.fruit',['gardenFruitDew'],2,seq),false);
 assert.equal(a.snapshot().wallet.coins,300);assert.equal(a.snapshot().materials.gardenFruitDew,80);assert.equal(a.snapshot().materials.harvestBadge,5);
 const redeem=a.growthStatus().sequence,saved=a.snapshot();s.fail=true;assert.throws(()=>a.redeemCollection('portrait.healer',redeem),/quota/);assert.deepEqual(a.snapshot(),saved);s.fail=false;
 assert.equal(a.redeemCollection('portrait.healer',redeem),true);assert.equal(a.redeemCollection('portrait.healer',a.growthStatus().sequence),false);assert.deepEqual(a.snapshot().workshop.ownedAvatars,[...oldAvatars,'portrait.healer']);assert.equal(a.snapshot().materials.fruitDew,200);assert.equal(a.snapshot().materials.forestEmblem,240);assert.equal(a.snapshot().materials.tidalCrystal,240);assert.deepEqual(new LocalPlaySession(s,LOCAL_CAMPAIGN).snapshot(),a.snapshot());
});
test('historical booster receipts remain readable and unowned legacy portraits cannot be equipped',()=>{
 const {s,a}=fixture(),p=a.snapshot();p.orchardRewards={version:1,introduced:true,harvestIssued:0,harvestCompleted:0,nextHarvestAt:0,challenges:{},journalDates:[],journalPages:0,purchaseSequence:4,exchanges:{'fruit.hint':{period:'2026-11-13',count:1}}};
 s.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));const before=a.snapshot();assert(a.purchaseOffer('hint.single'));assert.equal(a.snapshot().inventory.hint,before.inventory.hint+1);assert.equal(a.snapshot().materials.fruitDew,200);
 s.setItem(SETTINGS_KEY,JSON.stringify({avatar:'orchard-guardian-girl'}));assert.equal(loadPreferences(s).avatar,'boy');
});
test('malformed workshop balances and duplicated or unknown ownership cannot overwrite the archive',()=>{
 const {s,a}=fixture(),base=a.snapshot();for(const change of [p=>p.materials.harvestBadge=-1,p=>p.workshop={version:1,sequence:0,ownedAvatars:[]},p=>p.workshop={version:1,sequence:1,ownedAvatars:['unknown']},p=>p.workshop={version:1,sequence:1,ownedAvatars:['orchard-guardian-boy','orchard-guardian-boy']}]){
  const p=structuredClone(base);change(p);const raw=JSON.stringify(p);s.setItem(LOCAL_PLAY_SAVE_KEY,raw);assert.throws(()=>new LocalPlaySession(s,LOCAL_CAMPAIGN));assert.equal(s.getItem(LOCAL_PLAY_SAVE_KEY),raw);
 }
});
test('test-archive avatar choices do not replace the equipped production exclusive',()=>{
 const {GARDEN_PLAYTEST}=require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');const {s}=fixture(['orchard-guardian-boy']);
 const p=loadPreferences(s);p.avatar='orchard-guardian-boy';assert(savePreferences(s,p));
 try { GARDEN_PLAYTEST.samples=true;const qa=loadPreferences(s);qa.avatar='girl';assert(savePreferences(s,qa));assert.equal(loadPreferences(s).avatar,'girl'); }
 finally { GARDEN_PLAYTEST.samples=false; }
 assert.equal(loadPreferences(s).avatar,'orchard-guardian-boy');
});
