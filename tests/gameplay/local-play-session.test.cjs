// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test = require('node:test');
const assert = require('node:assert/strict');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');

function level(id = 'fruit.intro.001', options = {}) {
    return { id, worldId: 'world.fruit', chapterId: 'chapter.fruit.intro', defaultThemeId: 'fruit', seed: 24,
        board: { id, rows: 2, cols: 3, steps: 6, kinds: ['red'], inactiveCells: [], bridgeCells: [],
            bridgeThreshold: 99, objectives: [{ kind: 'red', count: 3 }] },
        rewards: { firstClearCoins: 100, replayCoins: 20, firstClearExperience: 30 }, starScores: [150, 300], ...options };
}
function storage() {
    const values = new Map();
    return { fail: false, writes: 0, getItem: key => values.get(key) ?? null,
        setItem(key, value) { if (this.fail) throw new Error('quota'); this.writes++; values.set(key, value); } };
}
const path = ['r0c0', 'r0c1', 'r0c2'];

test('WeChat empty missing keys support first play, atomic saves and legacy backups', () => {
    const values = new Map(), disk = {
        getItem: key => values.get(key) ?? '',
        setItem: (key, value) => values.set(key, value),
    };
    const app = new LocalPlaySession(disk, [level()]);
    assert.equal(app.canEnter('fruit.intro.001'), true);
    assert.equal(values.size, 0);
    app.start('fruit.intro.001');
    app.submit(path);
    assert.deepEqual(new LocalPlaySession(disk, [level()]).snapshot(), app.snapshot());
    const legacy = app.snapshot(); delete legacy.features;
    const raw = JSON.stringify(legacy);
    disk.setItem(LOCAL_PLAY_SAVE_KEY, raw);
    new LocalPlaySession(disk, [level()]);
    assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY + '.before-features'), raw);
    legacy.wallet.coins++;
    disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(legacy));
    new LocalPlaySession(disk, [level()]);
    assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY + '.before-features'), raw);
});

test('park themes stay bound to the level; rejected free skins do not mutate progression', () => {
    const disk=storage(),app=new LocalPlaySession(disk,[level()]);
    const context=app.start('fruit.intro.001');const before=app.snapshot(),raw=disk.getItem(LOCAL_PLAY_SAVE_KEY);
    assert.equal(context.worldId,'world.fruit');assert.equal(context.themeId,'fruit');
    assert.throws(()=>app.start('fruit.intro.001','ocean'),/乐园/);
    assert.throws(()=>app.switchTheme('pet'),/乐园/);
    assert.deepEqual(app.snapshot(),before);assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY),raw);
});

test('one winning operation commits board, coins, experience and first-clear record together', () => {
    const disk = storage();
    const app = new LocalPlaySession(disk, [level()]);
    app.start('fruit.intro.001');
    const before = disk.writes;
    assert.equal(app.submit(path).accepted, true);
    assert.equal(disk.writes, before + 1);
    const profile = app.snapshot();
    assert.deepEqual(profile.wallet, { coins: 120 });
    assert.deepEqual(profile.character, { experience: 30 });
    assert.deepEqual(profile.levels['fruit.intro.001'], { clears: 1, bestScore: 150, bestStars: 2, coinReward: {version:1,scores:[150,300],amounts:[100,120,140],paid:120} });
    assert.equal(app.settlement().firstClear, true);
    assert.equal(app.settlement().outcome, 'won');
    assert.equal(app.hint(), null);
    assert.equal(profile.activeRun.board.status, 'won');
});

test('repeated result reads, repeated input and reload never issue the same reward twice', () => {
    const disk = storage();
    const app = new LocalPlaySession(disk, [level()]);
    app.start('fruit.intro.001'); app.submit(path);
    const settled = app.snapshot();
    for (let index = 0; index < 4; index++) {
        assert.equal(app.settlement().coins, 120);
        assert.equal(app.submit(path).accepted, false);
    }
    const loaded = new LocalPlaySession(disk, [level()]);
    assert.deepEqual(loaded.snapshot(), settled);
    assert.equal(loaded.submit(path).accepted, false);
    assert.deepEqual(loaded.snapshot(), settled);
});

test('same-tier replays pay no coins and never repeat first-clear experience', () => {
    const app = new LocalPlaySession(storage(), [level()]);
    const first = app.start('fruit.intro.001'); app.submit(path);
    const second = app.start('fruit.intro.001'); app.submit(path);
    assert.notEqual(first.runId, second.runId);
    assert.equal(app.settlement().firstClear, false);
    assert.equal(app.settlement().coins, 0);
    assert.equal(app.snapshot().wallet.coins, 120);
    assert.equal(app.snapshot().character.experience, 30);
    assert.equal(app.snapshot().levels['fruit.intro.001'].clears, 2);
});

test('a failed run has a restorable loss result and never grants victory rewards or opens a prerequisite', () => {
    const first = level(); first.board.steps = 1; first.board.objectives[0].count = 99;
    const next = level('pet.intro.001', { worldId: 'world.pet', chapterId: 'chapter.pet.intro', prerequisiteLevelId: first.id });
    const disk = storage(); const app = new LocalPlaySession(disk, [first, next]);
    app.start(first.id); app.submit(path);
    assert.equal(app.settlement().outcome, 'lost');
    assert.equal(app.settlement().coins, 0);
    assert.equal(app.settlement().experience, 0);
    assert.equal(app.canEnter(next.id), false);
    assert.deepEqual(new LocalPlaySession(disk, [first, next]).snapshot(), app.snapshot());
});

test('finishing the required level opens the next chapter/world without making theme switches progression', () => {
    const first = level();
    const next = level('pet.intro.001', { worldId: 'world.pet', chapterId: 'chapter.pet.intro', defaultThemeId: 'pet', prerequisiteLevelId: first.id });
    const app = new LocalPlaySession(storage(), [first, next]);
    assert.equal(app.canEnter(next.id), false);
    assert.throws(() => app.start(next.id));
    assert.throws(()=>app.start(first.id,'pet'));
    app.start(first.id);
    assert.equal(app.canEnter(next.id), false);
    app.submit(path);
    assert.equal(app.canEnter(next.id), true);
    assert.equal(app.start(next.id).worldId, 'world.pet');
    assert.equal(app.snapshot().wallet.coins, 120);
});

test('failed storage writes roll back both gameplay and economy, and retry grants exactly once', () => {
    const disk = storage(); const app = new LocalPlaySession(disk, [level()]);
    app.start('fruit.intro.001');
    const before = app.snapshot();
    const saved = disk.getItem(LOCAL_PLAY_SAVE_KEY);
    disk.fail = true;
    assert.throws(() => app.submit(path), /quota/);
    assert.deepEqual(app.snapshot(), before);
    assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY), saved);
    disk.fail = false;
    app.submit(path);
    assert.equal(app.snapshot().wallet.coins, 120);
    assert.equal(app.snapshot().levels['fruit.intro.001'].clears, 1);
});

test('failed starts and theme saves do not change the attempt sequence, board or appearance', () => {
    const disk = storage(); const app = new LocalPlaySession(disk, [level()]);
    disk.fail = true;
    assert.throws(() => app.start('fruit.intro.001'));
    assert.equal(app.snapshot().nextRunSequence, 1);
    disk.fail = false; app.start('fruit.intro.001');
    const before = app.snapshot(); disk.fail = true;
    assert.throws(() => app.switchTheme('ocean'));
    assert.deepEqual(app.snapshot(), before);
});

test('invalid gestures do not write the archive or change wallet and board', () => {
    const disk = storage(); const app = new LocalPlaySession(disk, [level()]);
    app.start('fruit.intro.001'); const before = app.snapshot(), writes = disk.writes;
    for (const invalid of [[], ['r0c0'], ['r0c0', 'r0c0', 'r0c1']]) assert.equal(app.submit(invalid).accepted, false);
    assert.deepEqual(app.snapshot(), before); assert.equal(disk.writes, writes);
});

test('a restarted application resumes the exact random stream and operation result', () => {
    const definition = level(); definition.board.objectives[0].count = 99;
    const disk = storage(); const first = new LocalPlaySession(disk, [definition]);
    first.start(definition.id); first.submit(path);
    const fork = storage(); fork.setItem(LOCAL_PLAY_SAVE_KEY, disk.getItem(LOCAL_PLAY_SAVE_KEY));
    const loaded = new LocalPlaySession(fork, [definition]);
    assert.deepEqual(first.submit(path), loaded.submit(path));
    assert.deepEqual(first.snapshot(), loaded.snapshot());
});

test('catalog reward and seed edits cannot silently change rewards for a run already in progress', () => {
    const disk = storage(), original = level();
    const first = new LocalPlaySession(disk, [original]); first.start(original.id);
    const edited = level(); edited.seed = 45; edited.rewards.firstClearCoins = 999; edited.starScores = [500, 1000];
    const resumed = new LocalPlaySession(disk, [edited]); resumed.submit(path);
    assert.equal(resumed.snapshot().wallet.coins, 120);
    assert.equal(resumed.settlement().stars, 2);
});

test('corrupt archives are reported without overwriting their recoverable bytes', () => {
    for (const broken of ['{', '{}', JSON.stringify({ ...new LocalPlaySession(storage(), [level()]).snapshot(), wallet: { coins: -1 } })]) {
        const disk = storage(); disk.setItem(LOCAL_PLAY_SAVE_KEY, broken); const before = disk.writes;
        assert.throws(() => new LocalPlaySession(disk, [level()]));
        assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY), broken); assert.equal(disk.writes, before);
    }
});

test('invalid result records, mismatched run identity and cycles are rejected', () => {
    const disk = storage(); const app = new LocalPlaySession(disk, [level()]);
    app.start('fruit.intro.001'); app.submit(path);
    for (const mutate of [profile => profile.activeRun.context.worldId = 'world.ocean',
        profile => profile.activeRun.settlement.coins++, profile => profile.activeRun.settlement = null,
        profile => profile.activeRun.context.runId = 'local.99']) {
        const profile = app.snapshot(); mutate(profile);
        const altered = storage(); altered.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
        assert.throws(() => new LocalPlaySession(altered, [level()]));
    }
    assert.throws(() => new LocalPlaySession(storage(), [level('one', { prerequisiteLevelId: 'two' }), level('two', { prerequisiteLevelId: 'one' })]));
    assert.throws(() => new LocalPlaySession(storage(), [level('fruit.intro.001', {
        rewards: { firstClearCoins: 100, replayCoins: 20, misspelledExperience: 30 },
    })]));
});

test('public snapshots and supplied catalog objects cannot mutate a live session', () => {
    const definition = level(); const app = new LocalPlaySession(storage(), [definition]);
    definition.rewards.firstClearCoins = 2000;
    const context = app.start(definition.id); context.rewards.firstClearCoins = 5000;
    const snapshot = app.snapshot(); snapshot.wallet.coins = 999; snapshot.activeRun.board.steps = 0;
    app.submit(path);
    assert.equal(app.snapshot().wallet.coins, 120);
});

test('coin tiers pay only improvements, roll back on failure and remain capped after 100 lower-score replays', () => {
    const disk=storage(),app=new LocalPlaySession(disk,[level()]);
    app.start('fruit.intro.001');app.submit(path);assert.equal(app.settlement().coins,120);
    app.start('fruit.intro.001');const before=app.snapshot();disk.fail=true;
    const high=['r0c0','r0c1','r0c2','r1c2','r1c1','r1c0'];
    assert.throws(()=>app.submit(high),/quota/);assert.deepEqual(app.snapshot(),before);disk.fail=false;
    app.submit(high);assert.equal(app.settlement().coins,20);assert.equal(app.snapshot().wallet.coins,140);
    for(let i=0;i<100;i++){app.start('fruit.intro.001');app.submit(path);assert.equal(app.settlement().coins,0);}
    assert.equal(app.snapshot().wallet.coins,140);assert.equal(app.snapshot().character.experience,30);
    assert.deepEqual(new LocalPlaySession(disk,[level()]).snapshot(),app.snapshot());
});

test('old cleared levels establish their prior coin tier without back payment or resetting saved assets', () => {
    const disk=storage(),app=new LocalPlaySession(disk,[level()]),p=app.snapshot();
    p.levels['fruit.intro.001']={clears:50,bestScore:150,bestStars:2};p.wallet.coins=999;p.materials={fruitDew:200,harvestBadge:2};
    p.workshop={version:1,sequence:4,ownedAvatars:['orchard-guardian-girl']};disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));
    app.start('fruit.intro.001');assert.equal(app.snapshot().wallet.coins,999);app.submit(path);assert.equal(app.settlement().coins,0);
    app.start('fruit.intro.001');app.submit(['r0c0','r0c1','r0c2','r1c2','r1c1','r1c0']);assert.equal(app.settlement().coins,20);
    assert.equal(app.snapshot().wallet.coins,1019);assert.deepEqual(app.snapshot().materials,p.materials);assert.deepEqual(app.snapshot().workshop,p.workshop);
});

test('legacy coin receipts remain readable and an already-started legacy replay finishes once before adopting the cap', () => {
    const disk=storage(),app=new LocalPlaySession(disk,[level()]);app.start('fruit.intro.001');app.submit(path);
    const settled=app.snapshot();delete settled.activeRun.context.coinScore;delete settled.levels['fruit.intro.001'].coinReward;
    settled.activeRun.settlement.coins=100;settled.wallet.coins=100;disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(settled));
    assert.equal(new LocalPlaySession(disk,[level()]).settlement().coins,100);
    app.start('fruit.intro.001');const ready=app.snapshot();delete ready.activeRun.context.coinScore;delete ready.levels['fruit.intro.001'].coinReward;
    disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(ready));app.submit(path);assert.equal(app.settlement().coins,20);
    app.start('fruit.intro.001');app.submit(path);assert.equal(app.settlement().coins,0);assert.equal(app.snapshot().wallet.coins,120);
    assert.deepEqual(new LocalPlaySession(disk,[level()]).snapshot(),app.snapshot());
});

test('changed star thresholds cannot turn an old best score into a fresh coin claim on migration',()=>{
    const disk=storage(),definition=level(),p=new LocalPlaySession(disk,[definition]).snapshot();
    p.wallet.coins=999;p.levels[definition.id]={clears:2,bestScore:150,bestStars:2};
    disk.setItem(LOCAL_PLAY_SAVE_KEY,JSON.stringify(p));definition.starScores=[100,125];
    const app=new LocalPlaySession(disk,[definition]);app.start(definition.id);app.submit(path);
    assert.equal(app.settlement().stars,3);assert.equal(app.settlement().coins,0);assert.equal(app.snapshot().wallet.coins,999);
    assert.deepEqual(new LocalPlaySession(disk,[definition]).snapshot(),app.snapshot());
});
