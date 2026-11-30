const test = require('node:test'), assert = require('node:assert/strict');
const { describe, beforeEach, afterEach } = require('node:test');
const { GARDEN_PLAYTEST, GARDEN_WORLDS, gardenLevelId } = require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { atlasRegions } = require('../../temp/gameplay-tests/ui/gameplay/AtlasMapModel.js');
const { gardenMapModel, gardenMapItem } = require('../../temp/gameplay-tests/ui/gameplay/GardenMapModel.js');
const { mapDestination } = require('../../temp/gameplay-tests/ui/gameplay/MapPageModel.js');
const { parkAvailability } = require('../../temp/gameplay-tests/ui/gameplay/ParkMapThemes.js');
const gardens = GARDEN_WORLDS.flatMap(w => w.districts);
function fixture() {
    const data = new Map(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
    return { storage, app: new LocalPlaySession(storage, LOCAL_CAMPAIGN) };
}
test('normal progression is the default across entry, world and garden maps without changing the archive', () => {
    assert.equal(GARDEN_PLAYTEST.unlockAll, false);
    const { storage, app } = fixture(), profile = app.snapshot(), raw = storage.getItem(LOCAL_PLAY_SAVE_KEY);
    assert.equal(app.canEnter('fruit.intro.001'), true);
    for (const id of ['fruit.intro.002', 'pet.intro.001', 'ocean.intro.050']) {
        assert.equal(app.canEnter(id), false);
        assert.throws(() => app.start(id), /尚未开放/);
    }
    assert.deepEqual(atlasRegions(profile).map(r => r.revealed), [true, false, false]);
    assert.deepEqual(parkAvailability('fruit', profile).gardens, [true, true, true]);
    assert.equal(parkAvailability('forest', profile).open, false);
    assert.equal(parkAvailability('ocean', profile).open, false);
    assert.throws(() => mapDestination(profile, 'world.pet'), /尚未开放/);
    assert.throws(() => gardenMapModel('chapter.pet.advanced', profile, id => app.canEnter(id)), /尚未开放/);
    const model = gardenMapModel('chapter.fruit.intro', profile, id => app.canEnter(id));
    assert.equal(model.maxPreview, 21);
    assert.equal(gardenMapItem(model, 1).state, 'current');
    assert.equal(gardenMapItem(model, 2).state, 'locked');
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), raw);
});

describe('explicit playtest bypass', () => {
beforeEach(() => { GARDEN_PLAYTEST.unlockAll = true; });
afterEach(() => { GARDEN_PLAYTEST.unlockAll = false; });

test('enabling playtest keeps the twenty-position browsing horizon for all garden identities and no archive changes', () => {
    assert.equal(GARDEN_PLAYTEST.unlockAll, true);
    const { storage, app } = fixture(), profile = app.snapshot(), raw = storage.getItem(LOCAL_PLAY_SAVE_KEY);
    assert.ok(atlasRegions(profile).every(r => r.revealed && r.gardens.every(g => g.open)));
    for (const theme of ['fruit', 'forest', 'ocean']) {
        const state = parkAvailability(theme, profile);
        assert.equal(state.open, true); assert.ok(state.gardens.every(Boolean));
    }
    for (const world of GARDEN_WORLDS) assert.equal(mapDestination(profile, world.id).worldId, world.id);
    for (const garden of gardens) {
        const model = gardenMapModel(garden.id, profile, id => app.canEnter(id));
        assert.equal(model.currentNumber, 1); assert.equal(model.maxPreview, 21); assert.equal(model.levels.length, 21);
        assert.equal(model.continueId, gardenLevelId(garden.id, 1));
        for (let number = 1; number <= 21; number++) {
            assert.equal(app.canEnter(gardenLevelId(garden.id, number)), true);
            const item = gardenMapItem(model, number);
            assert.equal(item.state, number === 1 ? 'current' : 'unlocked'); assert.equal(item.stars, 0);
        }
        assert.equal(gardenMapItem(model, 22), undefined);
    }
    assert.deepEqual(profile.levels, {}); assert.deepEqual(profile.discoveries.pending, []);
    assert.equal(Object.hasOwn(profile, 'unlockedGardenIds'), false); assert.equal(Object.hasOwn(profile, 'progressionVersion'), false);
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), raw);
});
test('sample permissions do not paint future forest and ocean levels as unlocked or alter real progress',()=>{
    const previous=GARDEN_PLAYTEST.samples,unlock=GARDEN_PLAYTEST.unlockAll;GARDEN_PLAYTEST.samples=true;GARDEN_PLAYTEST.unlockAll=false;
    try{const {app}=fixture(),p=app.snapshot();p.character.experience=200000;
        for(const garden of ['chapter.pet.intro','chapter.ocean.advanced']){
            const model=gardenMapModel(garden,p,()=>true);
            assert.equal(gardenMapItem(model,1).state,'current');assert.equal(gardenMapItem(model,2).state,'locked');
            assert.equal(model.unlockAll,false);assert.equal(model.maxPreview,21);
        }
    }finally{GARDEN_PLAYTEST.samples=previous;GARDEN_PLAYTEST.unlockAll=unlock;}
});
test('a skipped test level starts and resumes exactly, and disabling the bypass restores real gates', () => {
    const { storage, app } = fixture(), original = app.snapshot();
    app.start('ocean.intro.050'); app.submit(app.hint());
    const playing = app.snapshot(), restored = new LocalPlaySession(storage, LOCAL_CAMPAIGN);
    assert.deepEqual(restored.snapshot(), playing);
    const model = gardenMapModel('chapter.ocean.intro', playing, id => restored.canEnter(id));
    assert.equal(model.continueId, 'ocean.intro.050'); assert.equal(model.currentNumber, 1);
    assert.deepEqual(playing.wallet, original.wallet); assert.deepEqual(playing.levels, {});
    assert.deepEqual(playing.character, original.character);
    const raw = storage.getItem(LOCAL_PLAY_SAVE_KEY);
    GARDEN_PLAYTEST.unlockAll = false;
    try {
        assert.equal(restored.canEnter('ocean.intro.050'), false);
        assert.equal(restored.canEnter('fruit.intro.002'), false);
        assert.equal(restored.canEnter('fruit.intro.001'), true);
        assert.throws(() => gardenMapModel('chapter.ocean.master', restored.snapshot(), id => restored.canEnter(id)), /尚未开放/);
        const normal = gardenMapModel('chapter.fruit.intro', restored.snapshot(), id => restored.canEnter(id));
        assert.equal(normal.maxPreview, 21); assert.equal(gardenMapItem(normal, 2).state, 'locked');
        assert.deepEqual(atlasRegions(restored.snapshot()).map(r => r.revealed), [true, false, false]);
        assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), raw);
    } finally { GARDEN_PLAYTEST.unlockAll = true; }
});
test('playtest preserves real stars and progress beyond fifty rather than truncating an existing garden', () => {
    const { storage, app } = fixture(), profile = app.snapshot();
    for (let number = 1; number <= 75; number++) profile.levels[gardenLevelId('chapter.fruit.intro', number)] = { clears: 1, bestScore: 2000, bestStars: 2 };
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    const before = storage.getItem(LOCAL_PLAY_SAVE_KEY), model = gardenMapModel('chapter.fruit.intro', app.snapshot(), id => app.canEnter(id));
    assert.equal(model.currentNumber, 76); assert.equal(model.maxPreview, 96);
    assert.equal(gardenMapItem(model, 1).state, 'passed'); assert.equal(gardenMapItem(model, 1).stars, 2);
    assert.equal(gardenMapItem(model, 96).state, 'unlocked');
    assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), before);
});
});
