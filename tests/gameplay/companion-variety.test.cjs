const test=require('node:test'),assert=require('node:assert/strict');
const {FRUIT_VARIETY}=require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitVariety.js');
const {FOREST_VARIETY}=require('../../temp/gameplay-tests/gameplay/levels/forest/ForestVariety.js');
const {OCEAN_VARIETY}=require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanVariety.js');
const {themeForPalette}=require('../../temp/gameplay-tests/themes/ThemeCatalog.js');
const {generateGardenLevel}=require('../../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const {newOtherGardenRef,completeOtherGardenLesson,validOtherGardens}=require('../../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const {forestLevel}=require('../../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const {oceanLevel}=require('../../temp/gameplay-tests/gameplay/levels/ocean/OceanCampaign.js');
const {LevelSession,validateSnapshot}=require('../../temp/gameplay-tests/gameplay/LevelSession.js');
test('forest and ocean share fruit discovery timing, show every discovered species and retain unique matching categories',()=>{
    assert.deepEqual(FOREST_VARIETY,FRUIT_VARIETY);assert.deepEqual(OCEAN_VARIETY,FRUIT_VARIETY);
    for(const prefix of ['pet','ocean']){
        const p={levels:{},otherGardens:{version:1,recipes:{}}},discoveries=[];let previous,returns=0,seven=0;
        for(let n=1;n<=1450;n++){
            const base=generateGardenLevel('chapter.'+prefix+'.intro',n),ref=newOtherGardenRef(base,p),state=ref.variety.state;
            p.otherGardens.recipes[base.id]=ref;assert.equal(validOtherGardens(p.otherGardens),true);
            const l=(prefix==='pet'?forestLevel:oceanLevel)(base,ref),theme=themeForPalette(prefix,l.piecePalette);
            assert.equal(new Set(l.board.kinds.map(k=>theme.appearances[k].path)).size,l.board.kinds.length);
            if(l.board.kinds.length===7)seven++;
            if(ref.variety.discovery){
                const d=ref.variety.discovery;assert.ok(l.board.kinds.includes(d.slot));assert.match(l.title.zh,/初见/);
                assert.equal(l.companion.difficulty,'normal');
                if(discoveries.length)assert.ok(n-discoveries.at(-1).n>=25);
                const s=new LevelSession(l.board,n);assert.equal(validateSnapshot(s.snapshot(),l.board),true);
                discoveries.push({n,id:d.id});
            }else if(previous&&state.lastChangedAt>previous.lastChangedAt)returns++;
            if(previous&&state.lastChangedAt>previous.lastChangedAt)assert.ok(n-previous.lastChangedAt>=8);
            completeOtherGardenLesson(p,l);p.levels[base.id]={clears:1,bestScore:3000,bestStars:3};previous=state;
        }
        assert.equal(discoveries.length,26);assert.equal(new Set(discoveries.map(d=>d.id)).size,26);assert.ok(discoveries[0].n>=27&&discoveries[0].n<=35);assert.ok(returns>50);
        assert.ok(seven>0);
    }
});
