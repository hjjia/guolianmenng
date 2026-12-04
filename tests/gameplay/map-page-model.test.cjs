// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test = require('node:test');
const assert = require('node:assert/strict');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, LOCAL_LEVELS } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { mapDestination, gardenGateHint, returningGarden } = require('../../temp/gameplay-tests/ui/gameplay/MapPageModel.js');
const fresh = () => { const values = new Map(); return new LocalPlaySession({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }, LOCAL_CAMPAIGN); };
const clear = (profile, theme, tier) => {
    for (let i = 1; i <= 12; i++) profile.levels[`${theme}.${tier}.${String(i).padStart(3, '0')}`] = { clears: 1, bestScore: 1000, bestStars: 2 };
};

test('continue retains the last played garden while newly opened worlds remain optional', () => {
    const profile = fresh().snapshot();
    assert.deepEqual(mapDestination(profile), { theme: 'fruit', worldId: 'world.fruit', gardenId: 'chapter.fruit.intro' });
    clear(profile, 'fruit', 'intro');
    assert.deepEqual(mapDestination(profile), { theme: 'fruit', worldId: 'world.fruit', gardenId: 'chapter.fruit.intro' });
    assert.equal(mapDestination(profile, 'world.fruit').gardenId, 'chapter.fruit.intro');
    profile.character.experience=30*26*25; clear(profile, 'pet', 'intro');
    assert.equal(mapDestination(profile).worldId, 'world.pet');
    assert.equal(mapDestination(profile, 'world.pet').gardenId, 'chapter.pet.intro');
    assert.equal(mapDestination(fresh().snapshot(), 'world.pet').worldId, 'world.pet');
    assert.throws(() => mapDestination(profile, 'missing'));
});

test('recommendation retains an unfinished run without starting or changing any gameplay or currency state', () => {
    const app = fresh(); app.start('fruit.intro.001');
    const profile = app.snapshot(); clear(profile, 'fruit', 'intro');
    const before = structuredClone(profile);
    assert.equal(mapDestination(profile).worldId, 'world.fruit');
    assert.equal(mapDestination(profile).gardenId, 'chapter.fruit.intro');
    assert.deepEqual(profile, before);
});

test('open world hints confirm access in both languages', () => {
    const profile = fresh().snapshot();
    assert.equal(gardenGateHint('chapter.fruit.advanced', profile, 'zh'), '已开放');
    assert.equal(gardenGateHint('chapter.pet.intro', profile, 'zh'), '已开放');
    assert.equal(gardenGateHint('chapter.ocean.intro', profile, 'zh'), '已开放');
    clear(profile, 'fruit', 'intro');
    assert.equal(gardenGateHint('chapter.pet.advanced', profile, 'zh'), '已开放');
    assert.match(gardenGateHint('chapter.pet.advanced', profile, 'en'), /^Open$/);
});

test('launch restores legacy district, main battle or clear history without overwriting a new garden choice', () => {
    const {defaultPreferences} = require('../../temp/gameplay-tests/ui/gameplay/controllers/AdventurePreferences.js');
    const prefs = defaultPreferences(), profile = fresh().snapshot();
    assert.equal(returningGarden(prefs), 'chapter.fruit.intro');
    clear(profile, 'ocean', 'intro');
    assert.equal(returningGarden(prefs, profile), 'chapter.ocean.intro');
    profile.pendingBattle = {context:{ chapterId:'chapter.pet.intro', levelId:'pet.intro.001' }, board:{status:'ready'}};
    assert.equal(returningGarden(prefs, profile), 'chapter.pet.intro');
    assert.equal(returningGarden({...prefs, mapWorldId:'world.ocean'}, profile), 'chapter.ocean.intro');
    assert.equal(returningGarden({...prefs, mapDistrictId:'chapter.fruit.advanced'}, profile), 'chapter.fruit.intro');
    profile.pendingMainBattle = profile.pendingBattle;
    profile.pendingBattle = {context:{ chapterId:'chapter.fruit.intro', side:{mode:'daily'} }, board:{status:'ready'}};
    assert.equal(returningGarden(prefs, profile), 'chapter.pet.intro');
});
