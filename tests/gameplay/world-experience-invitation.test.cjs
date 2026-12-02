const test=require('node:test'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession}=require(root+'gameplay/application/LocalPlaySession');
const {LOCAL_CAMPAIGN}=require(root+'gameplay/levels/LocalLevelCatalog');
const {availableWorldExperiences,pendingWorldExperiences,worldExperienceInvitationDue,recordWorldExperienceInvitation,recordWorldExperienceVisit,worldExperienceDay}=require(root+'gameplay/application/WorldExperience');
const {loadPreferences,savePreferences,defaultPreferences}=require(root+'ui/gameplay/controllers/AdventurePreferences');
function profile(clears){const p=new LocalPlaySession({getItem:()=>null,setItem(){}},LOCAL_CAMPAIGN).snapshot();for(let n=1;n<=clears;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};return p;}
test('new and returning players can play both other gardens without trial invitations',()=>{
    for (const clears of [0,2,3,20]) {
        const p=profile(clears),before=structuredClone(p);
        assert.deepEqual(availableWorldExperiences(p),[]);assert.deepEqual(p,before);
    }
});
test('XP-open worlds do not receive a redundant trial invitation',()=>{
    const p=profile(3);p.character.experience=30*18*17;assert.deepEqual(availableWorldExperiences(p),[]);
});
test('old preferences remain eligible and acknowledged invitations stay acknowledged across reload',()=>{
    const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
    const old=loadPreferences(storage);assert.notEqual(old.worldExperienceInviteSeen,true);
    const preferences={...defaultPreferences(),worldExperienceInviteSeen:true,sound:false,vibration:false};
    assert.equal(savePreferences(storage,preferences),true);assert.equal(loadPreferences(storage).worldExperienceInviteSeen,true);
    assert.equal(loadPreferences(storage).sound,false);assert.equal(loadPreferences(storage).vibration,false);
});
const today=Date.parse('2026-11-23T08:00:00Z'),tomorrow=today+86400000;
test('historical reminders and visits do not reintroduce invitations on a later day',()=>{
    const p=profile(3),state={};recordWorldExperienceInvitation(state,today);recordWorldExperienceVisit(state,'world.pet');
    assert.deepEqual(pendingWorldExperiences(p,state),[]);
    for(const day of [today,tomorrow])for(const entry of ['map','first'])assert.equal(worldExperienceInvitationDue(p,state,entry,day),false);
});
test('daily invitations change day at the game calendar midnight in UTC+8',()=>{
    assert.equal(worldExperienceDay(Date.parse('2026-11-23T15:59:59.999Z')),'2026-11-23');
    assert.equal(worldExperienceDay(Date.parse('2026-11-23T16:00:00Z')),'2026-11-24');
});
test('reminder date and individual visits survive reload; malformed optional state preserves unrelated preferences',()=>{
    const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},state=defaultPreferences();
    recordWorldExperienceInvitation(state,today);recordWorldExperienceVisit(state,'world.ocean');
    savePreferences(storage,state);const restored=loadPreferences(storage);
    assert.equal(worldExperienceInvitationDue(profile(3),restored,'map',today),false);
    assert.deepEqual(pendingWorldExperiences(profile(3),restored),[]);
    data.set('guolianmeng.ui.preferences.v1',JSON.stringify({sound:false,worldExperienceInviteDay:123,worldExperienceVisits:['world.pet','world.fruit','world.pet',null]}));
    const malformed=loadPreferences(storage);assert.equal(malformed.sound,false);assert.equal(malformed.worldExperienceInviteDay,undefined);
    assert.deepEqual(malformed.worldExperienceVisits,['world.pet']);
});
