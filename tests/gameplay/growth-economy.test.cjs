const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../../temp/gameplay-tests/gameplay/application/GrowthEconomy.js');
const C=require('../../temp/gameplay-tests/gameplay/application/GrowthCatalog.js');
const W=require('../../temp/gameplay-tests/gameplay/application/GardenWorkshop.js');
const F=require('../../temp/gameplay-tests/gameplay/application/FeatureEconomy.js');
const {LocalPlaySession,LOCAL_PLAY_SAVE_KEY}=require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const {LOCAL_CAMPAIGN}=require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const stamp=Date.UTC(2026,10,18,4),allGardens=C.REGIONAL_MATERIALS.map(m=>m.garden);
function profile(){const p={schemaVersion:1,wallet:{coins:10000},character:{experience:10000},inventory:{hint:3,hammer:3,shuffle:3},features:F.newFeatures(),levels:{},nextRunSequence:1,activeRun:null,materials:{fruitDew:90,harvestBadge:0,forestEmblem:80,forestSeal:0,tidalCrystal:80,tideBadge:0}};
 for(const prefix of ['fruit','pet','ocean'])for(let n=1;n<=20;n++)p.levels[`${prefix}.intro.${String(n).padStart(3,'0')}`]={clears:1,bestScore:1000,bestStars:1};
 for(const m of C.REGIONAL_MATERIALS)p.materials[m.id]=100;F.prepareRewardDay(p,stamp);E.prepareGrowthDay(p,allGardens);return p;}
test('single, dual and triple recipes charge exactly 300 coins per output in every world',()=>{
 for(const world of C.GROWTH_WORLDS)for(const [types,quantity,units] of [[1,1,10],[2,2,4],[3,5,2]]){
  const p=profile(),sequence=p.growth.sequence,materials=C.REGIONAL_MATERIALS.filter(m=>m.world===world).map(m=>m.id),inputs=materials.slice(0,types);
  p.wallet.coins=quantity*300;
  assert.equal(E.craftRegional(p,world,inputs,quantity,sequence),true);
  assert.equal(p.wallet.coins,0);
  assert.equal(p.materials[C.craftedForWorld(world)],quantity);
  for(const id of materials)assert.equal(p.materials[id],inputs.includes(id)?100-units*quantity:100);
  const after=JSON.stringify(p);assert.equal(E.craftRegional(p,world,inputs,quantity,sequence),false);assert.equal(JSON.stringify(p),after);
 }
});
test('invalid recipes, insufficiency and overflow never partly deduct',()=>{
 for(const input of [['gardenFruitDew','gardenFruitDew'],['pinecone','gardenFruitDew'],[],['not-a-material']]){const p=profile(),before=JSON.stringify(p);assert.equal(E.craftRegional(p,'world.fruit',input,1,p.growth.sequence),false);assert.equal(JSON.stringify(p),before);}
 const p=profile();p.wallet.coins=299;let before=JSON.stringify(p);assert.equal(E.craftRegional(p,'world.fruit',['gardenFruitDew'],1,p.growth.sequence),false);assert.equal(JSON.stringify(p),before);
 p.wallet.coins=300;p.materials.harvestBadge=Number.MAX_SAFE_INTEGER;before=JSON.stringify(p);assert.throws(()=>E.craftRegional(p,'world.fruit',['gardenFruitDew'],1,p.growth.sequence));assert.equal(JSON.stringify(p),before);
});
test('permanent avatar redemption preserves old ownership while legacy recipes are retired',()=>{
 const p=profile();p.materials.harvestBadge=4;p.workshop={version:1,sequence:7,ownedAvatars:['orchard-guardian-boy']};
 assert.equal(E.redeemCollection(p,'portrait.healer',p.growth.sequence),true);assert.equal(p.wallet.coins,10000);assert.deepEqual(p.workshop.ownedAvatars,['orchard-guardian-boy','portrait.healer']);assert.equal(W.validWorkshop(p),true);
 const before=JSON.stringify(p);assert.equal(E.redeemCollection(p,'portrait.healer',p.growth.sequence),false);assert.equal(JSON.stringify(p),before);
 assert.equal(W.purchaseGardenOffer,undefined);assert.equal(p.materials.fruitDew,90);assert.equal(p.wallet.coins,10000);
});
test('all portraits use the new badge tiers in the shop and redeem only with enough of their own world badges',()=>{
 const {products}=require('../../assets/bundles/growth-ui/shop-catalog.json');
 const entryTier=new Set(['portrait.herbalist','portrait.healer','portrait.druid','portrait.diver']);
 for(const avatar of C.COLLECTION_AVATARS){
  const cost=entryTier.has(avatar.id)?4:10;
  assert.equal(avatar.cost,cost,avatar.id);
  assert.equal(products.find(p=>p.id===avatar.id).price.amount,cost,avatar.id);
  const p=profile(),badge=C.craftedForWorld(avatar.world);
  for(const world of C.GROWTH_WORLDS)p.materials[C.craftedForWorld(world)]=50;
  p.materials[badge]=cost-1;
  p.growth.target=avatar.id;
  const before=JSON.stringify(p);
  assert.equal(E.redeemCollection(p,avatar.id,p.growth.sequence),false);
  assert.equal(JSON.stringify(p),before);
  p.materials[badge]=cost;
  assert.equal(E.redeemCollection(p,avatar.id,p.growth.sequence),true);
  for(const world of C.GROWTH_WORLDS)assert.equal(p.materials[C.craftedForWorld(world)],world===avatar.world?0:50);
  assert.equal(p.wallet.coins,10000);
  assert.equal(p.growth.target,undefined);
  assert.equal(W.avatarOwned(p,avatar.id),true);
 }
});
test('coin stamina quotes enforce price, day, cap, natural recovery and three purchases',()=>{
 const p=profile();p.stamina={version:1,lives:0,recoveryAt:stamp,lastAt:stamp};
 for(const [i,price]of [900,1200,1800].entries()){const quote={day:p.features.lastDay,sequence:p.growth.sequence,price,lives:i};assert.equal(E.buyCoinLife(p,quote,stamp),true);assert.equal(E.buyCoinLife(p,quote,stamp),false);}
 assert.equal(p.wallet.coins,6100);assert.equal(E.buyCoinLife(p,{day:p.features.lastDay,sequence:p.growth.sequence,price:1800,lives:3},stamp),false);
 F.prepareRewardDay(p,stamp+86400000);E.prepareGrowthDay(p,allGardens);assert.equal(p.growth.coinStamina.claims,0);
 const before=JSON.stringify(p);assert.equal(E.buyCoinLife(p,{day:p.features.lastDay,sequence:p.growth.sequence,price:900,lives:3},stamp+86400000),false);assert.equal(JSON.stringify(p),before);
});
test('new material redirection pays no duplicate legacy currency and freezes run identity',()=>{
 const p=profile(),level={id:'pet.intro.021',chapterId:'chapter.pet.intro',worldId:'world.pet'};
 const receipt=E.prepareGrowthRun(p,level);assert.equal(receipt.regional,true);assert.equal(receipt.material,'treeResin');
 p.materials.forestEmblem+=2;p.levels[level.id]={clears:1,bestScore:3000,bestStars:3};const run={context:{...level,levelId:level.id,growthRun:receipt},board:{status:'won'},settlement:{forestEmblem:2}};
 E.awardGrowthSettlement(p,run);assert.equal(p.materials.forestEmblem,80);assert.equal(p.materials.treeResin,102);assert.deepEqual(run.settlement.growthReward,{material:'treeResin',amount:2,welcomeBadge:1});assert.equal(E.validGrowthRun(p,run),true);
 const legacy=E.prepareGrowthRun(p,{id:'pet.intro.001',chapterId:level.chapterId,worldId:level.worldId});assert.equal(legacy.regional,false);
});
test('a frozen pre-gate receipt keeps its old allowance; welcome has one identity',()=>{
 const p=profile();p.growth.welcome=[];p.materials.fruitDew+=3;
 const run={context:{levelId:'fruit.intro.020',chapterId:'chapter.fruit.intro',worldId:'world.fruit',growthRun:{version:1,day:p.features.lastDay,material:'gardenFruitDew',regional:true,unlocked:false,commissions:[]}},board:{status:'won'},settlement:{fruitDew:3,fruitDewWelcome:true}};
 E.awardGrowthSettlement(p,run);assert.equal(p.materials.gardenFruitDew,100);assert.equal(p.materials.fruitDew,90);assert.equal(p.materials.harvestBadge,1);
 assert.equal(E.growthStatus(p,'world.fruit',allGardens).milestones[1].claimed,false);
 assert.equal(E.claimGrowthMilestone(p,'world.fruit',20,p.growth.sequence),true);assert.equal(p.materials.harvestBadge,1);
 assert.equal(E.claimGrowthMilestone(p,'world.fruit',20,p.growth.sequence),false);
});
test('commissions use at most three eligible gardens, retain earned overnight rewards, and claim once',()=>{
 const p=profile();assert.equal(p.growth.commissions.length,3);const c=p.growth.commissions[0];c.wins=2;const oldDay=p.features.lastDay;
 F.prepareRewardDay(p,stamp+86400000);E.prepareGrowthDay(p,allGardens);assert.equal(p.growth.commissions.filter(c=>c.day===p.features.lastDay).length,3);assert.ok(p.growth.commissions.some(c=>c.day===oldDay&&c.wins===2));
 const before=p.materials[c.material];assert.equal(E.claimCommission(p,c.id,p.growth.sequence),true);assert.equal(p.materials[c.material],before+3);assert.equal(E.claimCommission(p,c.id,p.growth.sequence),false);
 const future=p.features.lastDay;F.prepareRewardDay(p,stamp);E.prepareGrowthDay(p,allGardens);assert.equal(p.features.lastDay,future);
});
test('cross-midnight active run retains and advances its original commission',()=>{
 const p=profile(),c=p.growth.commissions[0],m=C.REGIONAL_MATERIALS.find(m=>m.id===c.material);
 const receipt={version:1,day:c.day,material:m.id,regional:false,unlocked:true,commissions:[c.id]};
 p.activeRun={context:{levelId:m.garden.replace('chapter.','')+'.001',chapterId:m.garden,worldId:m.world,growthRun:receipt},board:{status:'ready'},settlement:null};
 F.prepareRewardDay(p,stamp+86400000);E.prepareGrowthDay(p,allGardens);assert.ok(p.growth.commissions.some(x=>x.id===c.id));p.activeRun.board.status='won';p.activeRun.settlement={};E.awardGrowthSettlement(p,p.activeRun);assert.equal(c.wins,1);
});
test('milestones and cosmetics cannot be claimed or purchased twice',()=>{
 const p=profile();for(let n=21;n<=30;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};assert.equal(E.claimGrowthMilestone(p,'world.pet',30,p.growth.sequence),true);assert.ok(p.growth.cosmetics.includes('background.pet'));assert.equal(E.claimGrowthMilestone(p,'world.pet',30,p.growth.sequence),false);
 assert.equal(E.buyGrowthCosmetic(p,'frame.laurel',p.growth.sequence),true);assert.equal(p.wallet.coins,8200);assert.equal(E.buyGrowthCosmetic(p,'frame.laurel',p.growth.sequence),false);
});
test('permanent stamps share the old milestone ledger and leave consumable balances intact',()=>{
 const p=profile(),world='world.ocean',before=structuredClone({materials:p.materials,inventory:p.inventory,wallet:p.wallet});
 p.growth.milestones.push(world+':10');p.growth.welcome.push(world);
 const milestones=E.growthStatus(p,world,allGardens).milestones;
 assert.deepEqual(milestones.map(stamp=>[stamp.name,stamp.ready,stamp.claimed]),[['贝湾初航',true,true],['珊瑚漫游',true,false],['星潮远行',false,false],['逐浪同行',false,false],['百潮拾光',false,false],['幻海知己',false,false]]);
 assert.equal(E.claimGrowthMilestone(p,world,10,p.growth.sequence),false);
 assert.equal(E.claimGrowthMilestone(p,world,30,p.growth.sequence),false);
 assert.equal(E.claimGrowthMilestone(p,world,20,p.growth.sequence),true);
 assert.deepEqual({materials:p.materials,inventory:p.inventory,wallet:p.wallet},before);
 assert.ok(E.validGrowth(p));
 const orchard=profile();assert.equal(E.claimGrowthOrchardWelcome(orchard),true);assert.equal(orchard.materials.harvestBadge,1);
 assert.equal(E.claimGrowthOrchardWelcome(orchard),false);assert.deepEqual(orchard.growth.milestones,[]);
});
test('application transaction retains archive and in-memory balances if saving fails',()=>{
 let raw=JSON.stringify(profile()),fail=false;const storage={getItem:key=>key===LOCAL_PLAY_SAVE_KEY?raw:null,setItem:(key,value)=>{if(fail)throw Error('full');if(key===LOCAL_PLAY_SAVE_KEY)raw=value;}};
 const app=new LocalPlaySession(storage,LOCAL_CAMPAIGN,()=>stamp);const before=app.snapshot(),old=raw;fail=true;
 assert.throws(()=>app.craftRegional('world.fruit',['gardenFruitDew'],1,app.growthStatus().sequence),/full/);assert.equal(raw,old);assert.deepEqual(app.snapshot(),before);
});
test('corrupt growth archives are rejected without resetting or rewriting them',()=>{
 const p=profile();p.growth.coinStamina.claims=4;const raw=JSON.stringify(p),writes=[];assert.throws(()=>new LocalPlaySession({getItem:()=>raw,setItem:(...a)=>writes.push(a)},LOCAL_CAMPAIGN,()=>stamp),/无效/);assert.equal(writes.length,0);
});
