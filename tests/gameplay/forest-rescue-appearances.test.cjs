const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {forestRescueCharacterId}=require('../../temp/gameplay-tests/themes/ForestRescueAppearances');
const {PET_APPEARANCES}=require('../../temp/gameplay-tests/themes/PetAppearances');
const data=JSON.parse(fs.readFileSync('assets/bundles/theme-pet/rescue/ForestRescueActor.prefab'));
const pool=data.find(row=>Array.isArray(row.characters)).characters;
const slots=['red','yellow','orange','pink','purple','green','blue'];
test('authored rescue characters stay outside every rotating seven-animal board palette',()=>{
    const choices=pool.map(c=>({id:c.id,icon:c.id}));
    for(let offset=0;offset<PET_APPEARANCES.length;offset++){
        const pieces=Array.from({length:7},(_,n)=>PET_APPEARANCES[(offset+n)%PET_APPEARANCES.length].id);
        const selected=slots.map(slot=>forestRescueCharacterId(choices,pieces,slot));
        assert(selected.every(id=>!pieces.includes(id)));assert.equal(new Set(selected).size,slots.length);
    }
});
test('rescue appearance selection is stable across refresh and does not mutate candidates or piece identities',()=>{
    const choices=pool.map(c=>({id:c.id,icon:c.frame.__uuid__})),pieces=choices.slice(0,7).map(c=>c.icon),before=structuredClone({choices,pieces});
    const a=forestRescueCharacterId(choices,pieces,'red');
    assert.equal(forestRescueCharacterId(choices,[...pieces].reverse(),'red'),a);assert.equal(forestRescueCharacterId(choices,pieces,'red'),a);
    assert.deepEqual({choices,pieces},before);
});
test('an exhausted or invalid authored character list reports a configuration error instead of showing a matching piece',()=>{
    assert.throws(()=>forestRescueCharacterId([{id:'fox',icon:'fox'}],['fox'],'red'),/outside the board palette/);
    assert.throws(()=>forestRescueCharacterId([{id:'fox',icon:''}],[],'red'),/outside the board palette/);
    assert.equal(forestRescueCharacterId([{id:'fox',icon:'piece'},{id:'fox',icon:'spare'},{id:'koala',icon:'koala'}],['piece'],'red'),'koala');
});
