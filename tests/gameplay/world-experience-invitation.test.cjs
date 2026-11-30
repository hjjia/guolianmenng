const test=require('node:test'),assert=require('node:assert/strict');
const root='../../temp/gameplay-tests/';
const {LocalPlaySession}=require(root+'gameplay/application/LocalPlaySession');
const {LOCAL_CAMPAIGN}=require(root+'gameplay/levels/LocalLevelCatalog');
const {availableWorldExperiences,pendingWorldExperiences,worldExperienceInvitationDue,recordWorldExperienceInvitation,recordWorldExperienceVisit,worldExperienceDay}=require(root+'gameplay/application/WorldExperience');
const {loadPreferences,savePreferences,defaultPreferences}=require(root+'ui/gameplay/controllers/AdventurePreferences');
function profile(clears){const p=new LocalPlaySession({getItem:()=>null,setItem(){}},LOCAL_CAMPAIGN).snapshot();for(let n=1;n<=clears;n++)p.levels['fruit.intro.'+String(n).padStart(3,'0')]={clears:1,bestScore:3000,bestStars:2};return p;}
test('invitation choices use the real first-clear and permanent-access rules without changing progress',()=>{
    assert.deepEqual(availableWorldExperiences(profile(2)),[]);
    const p=profile(3),before=structuredClone(p);assert.deepEqual(availableWorldExperiences(p),['world.pet','world.ocean']);assert.deepEqual(p,before);
    p.worldUnlocks={version:1,opened:['world.pet'],nextSequence:2};assert.deepEqual(availableWorldExperiences(p),['world.ocean']);
    p.worldUnlocks.opened.push('world.ocean');assert.deepEqual(availableWorldExperiences(p),[]);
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
test('first introduction and daily map reminders share one daily limit; cancellation never counts as a visit',()=>{
    const p=profile(3),state={};
    assert.equal(worldExperienceInvitationDue(profile(2),state,'first',today),false);
    assert.equal(worldExperienceInvitationDue(p,state,'first',today),true);
    recordWorldExperienceInvitation(state,today);
    assert.equal(state.worldExperienceInviteDay,'2026-11-23');
    assert.equal(worldExperienceInvitationDue(p,state,'first',today),false);
    assert.equal(worldExperienceInvitationDue(p,state,'map',today),false);
    assert.equal(worldExperienceInvitationDue(p,state,'map',today-86400000),false);
    assert.equal(worldExperienceInvitationDue(p,state,'first',tomorrow),false);
    assert.equal(worldExperienceInvitationDue(p,state,'map',tomorrow),true);
    assert.deepEqual(pendingWorldExperiences(p,state),['world.pet','world.ocean']);
});
test('a map invitation counts as the first introduction and later victories never introduce it again',()=>{
    const p=profile(3),state={};
    assert.equal(worldExperienceInvitationDue(p,state,'map',today),true);
    recordWorldExperienceInvitation(state,today);
    assert.equal(worldExperienceInvitationDue(p,state,'first',tomorrow),false);
});
test('only unvisited, permanently locked worlds are offered, without disabling manual repeat visits',()=>{
    const p=profile(3),state={};
    recordWorldExperienceVisit(state,'world.pet');recordWorldExperienceVisit(state,'world.pet');
    assert.deepEqual(state.worldExperienceVisits,['world.pet']);
    assert.deepEqual(pendingWorldExperiences(p,state),['world.ocean']);
    assert.deepEqual(availableWorldExperiences(p),['world.pet','world.ocean']);
    p.worldUnlocks={version:1,opened:['world.ocean'],nextSequence:2};
    assert.deepEqual(pendingWorldExperiences(p,state),[]);
    assert.equal(worldExperienceInvitationDue(p,state,'map',tomorrow),false);
});
test('visiting both worlds or permanently opening both stops reminders on every later day',()=>{
    const p=profile(3),state={worldExperienceVisits:['world.pet','world.ocean']};
    assert.equal(worldExperienceInvitationDue(p,state,'first',today),false);
    assert.equal(worldExperienceInvitationDue(p,state,'map',tomorrow),false);
    p.worldUnlocks={version:1,opened:['world.pet','world.ocean'],nextSequence:3};
    assert.equal(worldExperienceInvitationDue(p,{},'map',tomorrow),false);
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
    assert.deepEqual(pendingWorldExperiences(profile(3),restored),['world.pet']);
    data.set('guolianmeng.ui.preferences.v1',JSON.stringify({sound:false,worldExperienceInviteDay:123,worldExperienceVisits:['world.pet','world.fruit','world.pet',null]}));
    const malformed=loadPreferences(storage);assert.equal(malformed.sound,false);assert.equal(malformed.worldExperienceInviteDay,undefined);
    assert.deepEqual(malformed.worldExperienceVisits,['world.pet']);
});
