const test = require('node:test'), assert = require('node:assert/strict');
const { openLocalGardens, GARDEN_PREVIEW_BACKUP_KEY, GARDEN_MATERIAL_PREVIEW_BACKUP_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalGardenPreview.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { GARDEN_WORLDS, GARDEN_PLAYTEST } = require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
const { gardenMapModel } = require('../../temp/gameplay-tests/ui/gameplay/GardenMapModel.js');
function disk() { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; }

test('local garden access keeps the current run, wallet, levels and real locked future nodes', () => {
    GARDEN_PLAYTEST.unlockAll = false; GARDEN_PLAYTEST.samples = false;
    const storage = disk(), app = new LocalPlaySession(storage, LOCAL_CAMPAIGN); app.start('fruit.intro.001');
    const before = app.snapshot(); before.wallet.coins = 321; before.inventory.hammer = 7;
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(before)); const raw = storage.getItem(LOCAL_PLAY_SAVE_KEY);
    const result = openLocalGardens(storage, 'http://127.0.0.1:8879/?unlockGardens=1&previewGarden=chapter.ocean.intro&gardenTest=ocean&keep=yes');
    assert.equal(result.openGardens, 3); assert.equal(result.gardenId, 'chapter.ocean.intro');
    assert.equal(result.href, 'http://127.0.0.1:8879/?keep=yes');
    assert.equal(storage.getItem(GARDEN_PREVIEW_BACKUP_KEY), raw);
    const restored = new LocalPlaySession(storage, LOCAL_CAMPAIGN), after = restored.snapshot();
    assert.deepEqual({ ...after, character: before.character, worldUnlocks: before.worldUnlocks }, { ...before, worldUnlocks: before.worldUnlocks });
    assert.deepEqual(after.worldUnlocks.opened, ['world.pet', 'world.ocean']);
    for (const garden of GARDEN_WORLDS.map(w => w.districts[0])) {
        assert.equal(restored.canEnter(garden.levelIds[0]), true);
        const model = gardenMapModel(garden.id, after, id => restored.canEnter(id));
        assert.equal(model.levels[0].state, 'current'); assert.equal(model.levels[1].state, 'locked');
    }
    openLocalGardens(storage, 'http://localhost:8879/?unlockGardens=1');
    assert.deepEqual(new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot(), after);
    assert.equal(storage.getItem(GARDEN_PREVIEW_BACKUP_KEY), raw);
});

test('normal URLs and remote pages cannot change a profile; receipts stay local', () => {
    const storage = disk(); storage.setItem(LOCAL_PLAY_SAVE_KEY, 'keep');
    for (const url of ['http://localhost:8879/', 'http://localhost:8879/?unlockGardens=0', 'https://example.com/?unlockGardens=1']) {
        assert.equal(openLocalGardens(storage, url), null); assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), 'keep');
    }
    const fresh = disk();
    assert.equal(openLocalGardens(fresh, 'http://localhost:8879/?unlockGardens=1&unlockReport=https://example.com/garden-preview-receipt').report, undefined);
});

test('collection fixture opens three main gardens and all material gates without changing existing ownership, balances or running boards', () => {
    const storage = disk(), app = new LocalPlaySession(storage, LOCAL_CAMPAIGN); app.start('fruit.intro.001');
    const before = app.snapshot(); before.wallet.coins = 321; before.materials = { fruitDew: 17, gardenFruitDew: 3, pinecone: 4 };
    before.workshop = { version: 1, sequence: 3, ownedAvatars: ['orchard-guardian-boy'] };
    before.levels['fruit.advanced.001'] = { clears: 1, bestScore: 2500, bestStars: 2 };
    storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(before)); const raw = storage.getItem(LOCAL_PLAY_SAVE_KEY);
    const result = openLocalGardens(storage, 'http://127.0.0.1:8767/?unlockGardens=1&collectMaterials=1&keep=yes');
    assert.equal(result.openGardens, 3); assert.equal(result.materialsUnlocked, true);
    assert.deepEqual(Object.values(result.materialClears), [20, 20, 20]); assert.equal(result.href, 'http://127.0.0.1:8767/?keep=yes');
    assert.equal(storage.getItem(GARDEN_MATERIAL_PREVIEW_BACKUP_KEY), raw);
    const restored = new LocalPlaySession(storage, LOCAL_CAMPAIGN), after = restored.snapshot();
    assert.deepEqual({ ...after, character: before.character, levels: before.levels, worldUnlocks: before.worldUnlocks }, { ...before, worldUnlocks: before.worldUnlocks });
    assert.deepEqual(after.worldUnlocks.opened, ['world.pet', 'world.ocean']);
    for (const [id, record] of Object.entries(before.levels)) assert.deepEqual(after.levels[id], record);
    assert.equal(after.levels['fruit.intro.001'], undefined);
    for (const world of GARDEN_WORLDS) assert.equal(restored.growthStatus(world.id).unlocked, true);
    openLocalGardens(storage, 'http://127.0.0.1:8767/?unlockGardens=1&collectMaterials=1');
    assert.deepEqual(new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot(), after);
    assert.equal(storage.getItem(GARDEN_MATERIAL_PREVIEW_BACKUP_KEY), raw);
});

test('each newly opened garden run freezes its correct regional material as unlocked without granting materials in advance', () => {
    for (const world of GARDEN_WORLDS) for (const garden of world.districts.slice(0,1)) {
        const storage = disk(); openLocalGardens(storage, 'http://localhost:8767/?unlockGardens=1&collectMaterials=1');
        const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN);
        const id = garden.id.replace('chapter.', '') + (garden.tier === 'intro' ? '.021' : '.001');
        assert.equal(app.canEnter(id), true); app.start(id); const run = app.snapshot().activeRun;
        assert.equal(run.context.growthRun.unlocked, true); assert.equal(run.context.growthRun.regional, true);
        assert.equal(run.context.chapterId, garden.id); assert.ok(Object.values(app.snapshot().materials || {}).every(amount => amount === 0));
        assert.deepEqual(new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot().activeRun, run);
    }
});
