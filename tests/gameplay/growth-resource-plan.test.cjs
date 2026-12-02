const test=require('node:test'),assert=require('node:assert/strict');
const {growthPageArt,growthPrefetchArt,HUB_REWARD_ART}=require('../../temp/gameplay-tests/ui/gameplay/GrowthResourcePlan.js');
const {freshHubState}=require('../../temp/gameplay-tests/ui/gameplay/GrowthHubState.js');
const {LocalPlaySession}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const {COLLECTION_AVATARS,REGIONAL_MATERIALS}=require('../../temp/gameplay-tests/gameplay/application/GrowthCatalog.js');
const catalog=require('../../assets/bundles/growth-ui/shop-catalog.json');
const prefs={avatar:'boy'};
function fixture(){const data=new Map();return new LocalPlaySession({getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},LOCAL_CAMPAIGN).snapshot();}
const portrait=id=>/^(AV|XF)-/.test(id);
test('first shop and camp entry exclude the full portrait catalog and historical avatars',()=>{
 const p=fixture(),s=freshHubState('camp','world.fruit');assert.deepEqual(growthPageArt(s,p,prefs,catalog),[...HUB_REWARD_ART]);
 s.page='supply';const ids=growthPageArt(s,p,prefs,catalog);assert.deepEqual(ids.filter(portrait),[]);assert.ok(!catalog.categories.some(c=>c.id==='avatars'||c.id==='planting'));assert.ok(!ids.some(id=>id.startsWith('avatar:')));assert.ok(!ids.includes('POST-ocean'));
});
test('album thumbnails reveal species only after all their source stages are clear',()=>{
 const p=fixture(),s=freshHubState('collection','world.pet');
 p.levels={};const locked=growthPageArt(s,p,prefs,catalog);
 assert.ok(locked.includes('AT-GIFT-CLOSED'));assert.ok(!locked.some(id=>id.startsWith('species:')));
 p.levels['pet.intro.001']={clears:1,bestStars:1,bestScore:100};
 assert.ok(growthPageArt(s,p,prefs,catalog).includes('species:pet/rabbit'));
});

test('workshop loads its three materials without retired collection targets without unrelated art',()=>{
 const p=fixture(),before=structuredClone(p),s=freshHubState('workshop','world.pet');p.growth.target='portrait.night';
 const ids=growthPageArt(s,p,prefs,catalog);assert.deepEqual(ids.filter(id=>id.startsWith('MT-')),['MT-04','MT-05','MT-06']);assert.deepEqual(ids.filter(portrait),[]);assert.ok(ids.includes('BD-02'));
 delete p.growth.target;assert.deepEqual(p,before);
});
test('backpack loads only owned items in its selected filter, including redeemed historical avatars',()=>{
 const p=fixture(),s=freshHubState('backpack','world.fruit');p.workshop={ownedAvatars:['ocean-warden-boy']};p.materials={pearlSand:5};
 assert.equal(s.bagTab,'all');s.bagTab='materials';
 const materials=growthPageArt(s,p,prefs,catalog);assert.ok(materials.includes('MT-07'));assert.ok(!materials.some(id=>id.startsWith('avatar:')));
 s.bagTab='cosmetics';s.bagCosmetic='avatars';const avatars=growthPageArt(s,p,prefs,catalog);assert.ok(avatars.includes('avatar:boy'));assert.ok(avatars.includes('avatar:girl'));assert.ok(avatars.includes('avatar:ocean-warden-boy'));assert.ok(!avatars.includes('avatar:ocean-warden-girl'));assert.ok(!avatars.includes('MT-07'));
});
test('background plans cover the other hub tabs and prioritize light shop categories',()=>{
 const p=fixture(),s=freshHubState('supply','world.fruit');p.materials={pearlSand:5};const before=structuredClone(p);
 const shop=growthPrefetchArt('Shop',s,p,prefs,catalog);
 assert.equal(new Set(shop.filter(portrait)).size,0);
 assert.ok(shop.includes('CU-02') && shop.includes('VS-background'));
 const bag=growthPrefetchArt('Backpack',s,p,prefs,catalog);
 assert.ok(bag.includes('MT-07'));assert.ok(bag.includes('avatar:boy'));
 const camp=growthPrefetchArt('Camp',s,p,prefs,catalog);
 assert.deepEqual(camp,[],'optional camp pages and portraits load only after the player opens them');
 assert.deepEqual(p,before);
});
test('collection backgrounds prepare the selected world only, and activity commissions cover all nine gardens',()=>{
 const p=fixture(),s=freshHubState('collection','world.ocean');s.collectionTab='backgrounds';const before=structuredClone(p),backgrounds=growthPageArt(s,p,prefs,catalog);
 assert.ok(backgrounds.includes('POST-ocean'));assert.ok(!backgrounds.includes('POST-fruit'));assert.ok(!backgrounds.some(portrait));
 const commission=growthPageArt(s,p,prefs,catalog,'commissions');assert.deepEqual(commission.filter(id=>id.startsWith('MT-')),REGIONAL_MATERIALS.map(m=>m.art));assert.deepEqual(p,before);
});
