const test = require('node:test'), assert = require('node:assert/strict');
const root = '../../temp/gameplay-tests/';
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require(root + 'gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require(root + 'gameplay/levels/LocalLevelCatalog.js');
const { GARDEN_WORLDS } = require(root + 'gameplay/levels/WorldCatalog.js');
const { atlasRegions } = require(root + 'ui/gameplay/AtlasMapModel.js');
const { mapDestination } = require(root + 'ui/gameplay/MapPageModel.js');
const { readParkProgress, parkAvailability } = require(root + 'ui/gameplay/ParkMapThemes.js');
const now = () => Date.parse('2026-11-22T08:00:00Z');
function fixture(balance = 50000) {
    const data = new Map(), storage = { fail: false, writes: 0, getItem: key => data.get(key) ?? null,
        setItem(key, value) { if (this.fail) throw Error('quota'); this.writes++; data.set(key, value); } };
    let app = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now), p = app.snapshot();
    p.wallet.coins = balance; storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
    app = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now);
    return { app, storage };
}
const write = (storage, p) => storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
const raw = storage => storage.getItem(LOCAL_PLAY_SAVE_KEY);

test('new profiles can start each garden at level one, and even historical key quotes cannot spend coins',()=>{
 for (const [world,theme,oldPrice] of [['world.pet','forest',8888],['world.ocean','ocean',18888]]) {
    const {storage,app}=fixture(oldPrice),before=raw(storage),status=app.worldUnlockStatus(world);
    assert.equal(status.open,true);assert.equal(status.coins,0);assert.equal(status.canPurchase,false);
    assert.equal(app.purchaseWorldUnlock(status.quote),false);
    assert.equal(app.purchaseWorldUnlock({...status.quote,coins:oldPrice}),false);
    assert.equal(app.canEnter(world.slice(6)+'.intro.001'),true);assert.equal(app.canEnter(world.slice(6)+'.intro.002'),false);
    assert.equal(parkAvailability(theme,readParkProgress(storage)).open,true);assert.equal(raw(storage),before);
 }
});

test('three independent main boards survive switching, map browsing and reload without additional starts',()=>{
    const {storage,app}=fixture(100);
    const frozen=new Map();
    for(const theme of ['fruit','pet','ocean']){
        const id=theme+'.intro.001';app.resumeOrStart(id);
        frozen.set(id,app.snapshot().activeRun);
    }
    const sequence=app.snapshot().nextRunSequence;
    for(const id of frozen.keys()){
        const map=LocalPlaySession.browse(storage,LOCAL_CAMPAIGN,now);
        assert.equal(map.resumeOrStart(id).runId,frozen.get(id).context.runId);
        const restored=new LocalPlaySession(storage,LOCAL_CAMPAIGN,now).snapshot();
        assert.deepEqual(restored.activeRun,frozen.get(id));assert.equal(restored.nextRunSequence,sequence);
    }
});
test('legacy XP, cleared gardens and recorded discoveries retain access without charging or writing on read', () => {
    for (const proof of ['xp', 'clears', 'discovery']) {
        const { app, storage } = fixture(0), p = app.snapshot();
        if (proof === 'xp') p.character.experience = 30 * 56 * 55;
        if (proof === 'clears') for (const prefix of ['pet', 'ocean']) p.levels[prefix + '.master.001'] = { clears: 1, bestScore: 3000, bestStars: 3 };
        if (proof === 'discovery') p.discoveries = { known: ['world.fruit', 'world.pet', 'chapter.ocean.intro'], pending: [] };
        write(storage, p); const bytes = raw(storage), writes = storage.writes;
        const restored = LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now);
        for (const [id, theme] of [['world.pet', 'forest'], ['world.ocean', 'ocean']]) {
            assert.equal(restored.worldUnlockStatus(id).open, true, proof);
            assert.equal(restored.purchaseWorldUnlock(restored.worldUnlockStatus(id).quote), false);
            assert.equal(parkAvailability(theme, readParkProgress(storage)).open, true);
        }
        assert.equal(restored.snapshot().wallet.coins, 0); assert.equal(raw(storage), bytes); assert.equal(storage.writes, writes);
    }
});

test('reset keeps all garden entrances available, without manufacturing historical key receipts',()=>{
 const {app}=fixture();app.resetProgress();
 for(const theme of ['fruit','pet','ocean'])assert.equal(app.canEnter(theme+'.intro.001'),true);
 assert.equal(app.snapshot().worldUnlocks,undefined);
});

test('invalid permanent access receipts preserve the original archive and report a core error', () => {
    for (const receipt of [{ version: 99, opened: [] }, { version: 1, opened: ['world.unknown'], nextSequence: 1 },
        { version: 1, opened: ['world.pet', 'world.pet'], nextSequence: 1 }, { version: 1, opened: ['world.pet'], nextSequence: 0 }]) {
        const { app, storage } = fixture(), p = app.snapshot(); p.worldUnlocks = receipt; write(storage, p); const bytes = raw(storage);
        assert.throws(() => LocalPlaySession.browse(storage, LOCAL_CAMPAIGN, now), /档案无效/); assert.equal(raw(storage), bytes);
    }
});
