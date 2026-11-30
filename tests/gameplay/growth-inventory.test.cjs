const test=require('node:test'),assert=require('node:assert/strict');
const {ownedGrowthItems,filterGrowthItems,compactItemQuantity,signDayClaimed}=require('../../temp/gameplay-tests/ui/gameplay/GrowthInventoryData.js');
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {freshHubState}=require('../../temp/gameplay-tests/ui/gameplay/GrowthHubState.js');
function fixture(){const data=new Map(),s={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},app=new LocalPlaySession(s,LOCAL_CAMPAIGN);return app.snapshot();}
test('inventory shows only positive ownership and does not mutate a profile',()=>{
 const p=fixture(),before=structuredClone(p),items=ownedGrowthItems(p,{avatar:'boy'});
 assert.ok(items.every(i=>i.quantity>0));assert.equal(items.filter(i=>i.category==='avatars').length,2);assert.equal(items.find(i=>i.id==='avatar.boy').equipped,true);assert.deepEqual(p,before);
});
test('owned costumes and tickets retain independent quantity and equipment',()=>{
 const p=fixture();p.growth={version:1,sequence:1,rewardVersions:{},welcome:[],commissions:[],commissionDay:'',milestones:[],cosmetics:['frame.laurel','background.fruit'],coinStamina:{day:'',claims:0}};p.features.tickets=2;
 const items=ownedGrowthItems(p,{avatar:'girl',avatarFrame:'frame.laurel'});
 assert.equal(items.find(i=>i.id==='frame.laurel').equipped,true);assert.equal(items.find(i=>i.id==='background.fruit').permanent,true);assert.equal(items.find(i=>i.id==='ticket.wheel').quantity,2);assert.ok(!items.some(i=>i.id==='background.garden'));
});
test('retired raw materials stay hidden even with old UI preferences, while current materials retain identity',()=>{
 const p=fixture();p.materials={fruitDew:12,gardenFruitDew:14,pinecone:7,harvestBadge:1};const items=ownedGrowthItems(p,{avatar:'boy'}),s=freshHubState('backpack','world.fruit');
 s.bagTab='materials';
 assert.equal(filterGrowthItems(items,s).length,3);s.bagWorld='world.fruit';assert.deepEqual(filterGrowthItems(items,s).map(i=>i.id),['material.harvestBadge','material.gardenFruitDew']);
 s.bagWorld='world.pet';assert.deepEqual(filterGrowthItems(items,s).map(i=>i.id),['material.pinecone']);
 s.bagWorld='world.fruit';s.bagTab='all';s.legacy=true;assert.ok(!filterGrowthItems(items,s).some(i=>i.material==='fruitDew'));assert.equal(p.materials.fruitDew,12);
});
test('all, cosmetic and quantity filtering operate without changing ownership',()=>{
 const p=fixture();p.materials={gardenFruitDew:14,pinecone:70};const items=ownedGrowthItems(p,{avatar:'boy'}),s=freshHubState('backpack','world.fruit');s.bagTab='all';s.bagSort='quantity';
 assert.equal(filterGrowthItems(items,s)[0].id,'material.pinecone');s.bagTab='cosmetics';s.bagCosmetic='avatars';assert.equal(filterGrowthItems(items,s).length,2);assert.equal(items.filter(i=>i.category==='materials').length,2);
});
test('large grid quantities abbreviate while the underlying count stays exact',()=>{assert.equal(compactItemQuantity(9999),'9999');assert.equal(compactItemQuantity(999999),'99.9万');assert.equal(compactItemQuantity(10000),'1万');});
test('every unclaimed sign-in day stays closed, including today and the next cycle',()=>{
 assert.deepEqual(Array.from({length:7},(_,i)=>signDayClaimed(i,2,false)),[true,true,false,false,false,false,false]);
 assert.deepEqual(Array.from({length:7},(_,i)=>signDayClaimed(i,2,true)),[true,true,true,false,false,false,false]);
 assert.deepEqual(Array.from({length:7},(_,i)=>signDayClaimed(i,0,false)),Array(7).fill(false));
});
