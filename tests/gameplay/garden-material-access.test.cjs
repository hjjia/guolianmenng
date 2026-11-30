const test=require('node:test'),assert=require('node:assert/strict');
const {gardenMaterialClears,gardenMaterialsUnlocked}=require('../../temp/gameplay-tests/gameplay/application/GardenMaterialAccess.js');
const {prepareForestReward,awardForestReward}=require('../../temp/gameplay-tests/gameplay/application/ForestEconomy.js');
const {prepareOceanReward}=require('../../temp/gameplay-tests/gameplay/application/OceanEconomy.js');
const {fruitMainReward}=require('../../temp/gameplay-tests/gameplay/application/OrchardEconomy.js');
const {generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
test('all three worlds drop materials immediately while workshop access needs twenty distinct wins',()=>{
    for(const prefix of ['fruit','pet','ocean'])for(const count of [0,5,19,20,21]){
        const p={levels:{}};for(let n=1;n<=count;n++)p.levels[prefix+'.intro.'+String(n).padStart(3,'0')]={clears:9,bestScore:1000,bestStars:1};
        p.levels[prefix+'.advanced.001']={clears:9};p.levels[prefix+'.master.001']={clears:9};p.levels[prefix+'.intro.999']={clears:0};p.levels['fruit.harvest.1']={clears:100};p.levels['fruit.daily.2026-11-16']={clears:100};
        const world='world.'+prefix,level=generateGardenLevel('chapter.'+prefix+'.intro',1000),before=structuredClone(p);
        assert.equal(gardenMaterialClears(p,world),count);assert.equal(gardenMaterialsUnlocked(p,world),count>=20);
        assert.deepEqual(p,before);
        const receipt=prefix==='pet'?prepareForestReward(p,level,[1000,2000]):prefix==='ocean'?prepareOceanReward(p,level,[1000,2000]):fruitMainReward(p,level);
        assert.ok(receipt);for(const other of ['fruit','pet','ocean'].filter(x=>x!==prefix))assert.equal(gardenMaterialsUnlocked(p,'world.'+other),false);
    }
});
test('forest early levels create receipts while old cleared chests cannot be claimed again',()=>{
    const level=generateGardenLevel('chapter.pet.intro',9),p={levels:{},materials:{fruitDew:4,forestEmblem:7}};
    assert.equal(prepareForestReward(p,level,[1000,2000]).paid,0);
    delete p.forestRewards;
    for(let n=1;n<=20;n++)p.levels['pet.intro.'+String(n).padStart(3,'0')]={clears:1};
    const r=prepareForestReward(p,level,[1000,2000]);assert.equal(r.paid,2);assert.equal(r.treasurePaid,true);
    assert.deepEqual(awardForestReward(p,{context:{levelId:level.id,forestReward:r},board:{status:'won',score:9000,mechanic:{kind:'forest-rescue',deviceProgress:{treasureFound:true}}}}),{amount:0,treasure:0});
    assert.equal(p.materials.forestEmblem,7);assert.equal(p.materials.fruitDew,4);
});
