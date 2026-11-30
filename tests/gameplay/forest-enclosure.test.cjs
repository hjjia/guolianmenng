const test = require('node:test'), assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { forestRescuePreviewLevel, legacyForestRescuePreviewLevel, FOREST_RESCUE_PREVIEW_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/levels/forest/ForestRescuePreview.js');
const { forestVinesRemaining } = require('../../temp/gameplay-tests/gameplay/mechanics/forest/ForestRescueVines.js');
const { reachableTrailCells, forestRescueExitOpen, rescuePath } = require('../../temp/gameplay-tests/gameplay/mechanics/forest/ForestTrailGraph.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { FOREST_RESCUE_PREVIEW_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { openOtherGardenPlaytest } = require('../../temp/gameplay-tests/gameplay/application/OtherGardenPlaytest.js');
const level = n => forestRescuePreviewLevel('pet.intro.00' + n);
const create = n => new LevelSession(level(n).board, level(n).seed);
const vines = (s, id = 'friend') => forestVinesRemaining(s.snapshot().mechanic, id);
function redSession(s, definition = level(1).board) {
    const board = s.snapshot(); for (const cell of board.cells) if (cell.piece) cell.piece.kind = 'red';
    return new LevelSession(definition, 0, board);
}

test('opening the exit does not consume vines; an actual adjacent clear frees the friend to wait for the road', () => {
    const s = create(1), animal = s.snapshot().mechanic.animals[0];
    assert(s.hammer('r4c3').accepted);
    const b = s.snapshot();
    assert(forestRescueExitOpen(b, animal.id));
    assert.equal(vines(s), 1);
    assert.equal(b.cells.filter(cell => cell.obstacle?.kind === 'fence').length, 3);
    assert(!reachableTrailCells(b, b.mechanic).includes(animal.cell));
    assert.equal(rescuePath(b, animal.id), null);
    assert.deepEqual(b.mechanic.rescued, []); assert.equal(b.status, 'ready');
    assert(validateSnapshot(b, level(1).board));
    const cut = s.hammer('r4c3');
    assert.equal(vines(s), 0); assert.equal(s.snapshot().status, 'ready');
    assert(cut.mechanicProgress.some(p => p.id === 'vines.friend' && p.completed));
    const move = s.hammer('r2c3');
    assert.equal(s.snapshot().status, 'won');
    assert.deepEqual(move.mechanicProgress.filter(p => p.id === animal.id).map(p => p.completed), [true]);
    assert.deepEqual(rescuePath(s.snapshot(), animal.id), ['r5c3', 'r4c3', 'r3c3', 'r2c3', 'r1c3', 'r0c3']);
});

test('a fully opened road still cannot rescue the friend until its vines are cleared', () => {
    const s = create(1); s.hammer('r2c3');
    let b = s.snapshot();
    assert(!forestRescueExitOpen(b, 'friend'));
    assert.equal(rescuePath(b, 'friend'), null); assert.equal(b.status, 'ready');
    s.hammer('r4c3'); b = s.snapshot();
    assert.equal(b.status, 'ready'); assert.equal(vines(s), 1);
    assert(reachableTrailCells(b, b.mechanic).includes('r5c3')); assert.equal(rescuePath(b, 'friend'), null);
    s.hammer('r4c3'); b = s.snapshot();
    assert.equal(b.status, 'won'); assert(validateSnapshot(b, level(1).board));
    assert.equal(b.cells.filter(cell => cell.obstacle?.kind === 'fence').length, 3);
    assert(b.cells.some(cell => b.mechanic.trails.includes(cell.id) && cell.piece), 'ordinary pieces do not block rescue or get deleted by it');
});

test('breaking all four surrounding fences alone does not clear any vine layer', () => {
    const s = create(1);
    for (const cell of ['r6c3', 'r5c2', 'r5c4']) s.hammer(cell);
    assert(!forestRescueExitOpen(s.snapshot(), 'friend'));
    s.hammer('r4c3'); assert(forestRescueExitOpen(s.snapshot(), 'friend'));
    assert.equal(vines(s), 1);
    assert.equal(s.snapshot().status, 'ready');
});

test('either authored escape route can rescue a friend without clearing the other exit', () => {
    const l = level(1), alternative = ['r5c4', 'r5c5', 'r4c5', 'r3c5', 'r2c5', 'r1c5', 'r1c4', 'r1c3'];
    l.board.mechanic.trails = [...new Set([...l.board.mechanic.trails, ...alternative])];
    const s = new LevelSession(l.board, l.seed); s.hammer('r5c4');
    assert.equal(s.snapshot().status, 'ready'); assert.equal(vines(s), 1);
    s.hammer('r5c4');
    assert.equal(s.snapshot().status, 'won'); assert(forestRescueExitOpen(s.snapshot(), 'friend'));
    assert(s.snapshot().cells.find(cell => cell.id === 'r4c3').obstacle);
    assert(s.snapshot().cells.find(cell => cell.id === 'r2c3').obstacle);
    assert(rescuePath(s.snapshot(), 'friend').includes('r5c4'));
    assert(validateSnapshot(s.snapshot(), l.board));
});

test('two enclosed friends rescue independently by their own exits and a shared home route', () => {
    const s = create(3), [a, b] = s.snapshot().mechanic.animals;
    s.hammer('r1c3');
    s.hammer('r4c1');
    assert.deepEqual(s.snapshot().mechanic.rescued, []);
    s.hammer('r4c1');
    assert.deepEqual(s.snapshot().mechanic.rescued, [a.id]); assert.equal(s.snapshot().status, 'ready');
    assert(!forestRescueExitOpen(s.snapshot(), b.id));
    assert.equal(s.snapshot().cells.filter(cell => cell.obstacle?.kind === 'fence').length, 7);
    assert(validateSnapshot(s.snapshot(), level(3).board));
    s.hammer('r4c5');
    assert.equal(s.snapshot().status, 'ready'); s.hammer('r4c5');
    assert.deepEqual(s.snapshot().mechanic.rescued, [a.id, b.id]); assert.equal(s.snapshot().status, 'won');
});

test('enclosure definitions reject non-adjacent, repeated, empty and non-obstacle cells', () => {
    for (const anchors of [[], ['r6c3', 'r6c3'], ['r2c3'], ['r5c1']]) {
        const d = level(1).board; d.mechanic.animals[0].enclosure = anchors;
        assert.throws(() => new LevelSession(d, 1), /enclosure/);
    }
    const d = level(1).board, s = create(1), forged = s.snapshot();
    forged.mechanic.animals[0].enclosure.pop();
    assert.equal(validateSnapshot(forged, d), false);
    for (const hp of [0, 3, -1, 1.5]) { const bad = level(1).board; bad.mechanic.animals[0].vines = hp;
        assert.throws(() => new LevelSession(bad, 1), /vine/); }
    for (const invalid of [{}, {friend: -1}, {friend: 2}, {friend: 1, other: 1}]) {
        const state = create(1).snapshot(); state.mechanic.vines = invalid; assert.equal(validateSnapshot(state, d), false);
    }
});

test('real adjacent links damage vines, diagonal links and shuffles do not, and one action removes at most one layer', () => {
    const definition = level(1).board; definition.mechanic.animals[0].vines = 2;
    let s = new LevelSession(definition, 5); s.hammer('r4c3');
    s = redSession(s, definition); const diagonal = s.submit(['r4c4', 'r3c4', 'r3c5']);
    assert(diagonal.accepted); assert.equal(vines(s), 2);
    s.shuffle(); assert.equal(vines(s), 2);
    s = redSession(s, definition);
    const first = s.submit(['r4c3', 'r4c4', 'r5c4']);
    assert(first.accepted); assert.equal(vines(s), 1);
    assert.equal(first.mechanicProgress.filter(p => p.id === 'vines.friend').length, 1);
    const invalid = s.submit(['r4c3', 'r4c3', 'r4c4']); assert(!invalid.accepted); assert.equal(vines(s), 1);
    s = redSession(s, definition); s.submit(['r4c3', 'r4c4', 'r3c4']);
    assert.equal(vines(s), 0); assert(validateSnapshot(s.snapshot(), definition));
});

test('all three trial boards support legal no-booster completion and exact intermediate restoration', () => {
    for (let n = 1; n <= 3; n++) {
        const l = level(n), s = create(n), opening = s.snapshot();
        while (s.snapshot().status === 'ready') {
            const path = s.hint(); assert(path); assert(s.submit(path).accepted);
            assert(validateSnapshot(s.snapshot(), l.board));
            assert.deepEqual(new LevelSession(l.board, l.seed, s.snapshot()).snapshot(), s.snapshot());
        }
        assert.equal(s.snapshot().status, 'won');
        assert.deepEqual(create(n).snapshot(), opening);
        if (n === 2) assert(s.snapshot().bridge.activated);
    }
});

test('trial entry is isolated, resumes its snapshot and preserves fixed retry openings', () => {
    const values = { [LOCAL_PLAY_SAVE_KEY]: 'formal archive sentinel', 'guolianmeng.forest-rescue-preview.v1': 'previous trial archive sentinel' };
    const disk = { getItem: key => values[key] || null, setItem: (key, value) => { values[key] = value; } };
    assert(openOtherGardenPlaytest(disk, 'forest-rescue'));
    const app = new LocalPlaySession(disk, FOREST_RESCUE_PREVIEW_CAMPAIGN), opening = app.snapshot().activeRun.board;
    app.useBooster('hammer', 'r6c3'); const raw = values[FOREST_RESCUE_PREVIEW_SAVE_KEY];
    assert(openOtherGardenPlaytest(disk, 'forest-rescue'));
    assert.equal(values[FOREST_RESCUE_PREVIEW_SAVE_KEY], raw);
    assert.equal(values[LOCAL_PLAY_SAVE_KEY], 'formal archive sentinel');
    assert.equal(values['guolianmeng.forest-rescue-preview.v1'], 'previous trial archive sentinel');
    app.start('pet.intro.001'); assert.deepEqual(app.snapshot().activeRun.board, opening);
    assert(openOtherGardenPlaytest(disk, 'forest-rescue-2'));
    assert.equal(new LocalPlaySession(disk, FOREST_RESCUE_PREVIEW_CAMPAIGN).snapshot().activeRun.context.levelId, 'pet.intro.002');
});

test('a failed save rolls back exit damage, rescue and inventory as one transaction', () => {
    let raw = null, fail = false;
    const disk = { getItem: () => raw, setItem: (_key, value) => { if (fail) throw Error('quota'); raw = value; } };
    openOtherGardenPlaytest(disk, 'forest-rescue');
    const app = new LocalPlaySession(disk, FOREST_RESCUE_PREVIEW_CAMPAIGN), before = app.snapshot(), original = raw;
    fail = true; assert.throws(() => app.useBooster('hammer', 'r4c3'), /quota/);
    assert.deepEqual(app.snapshot(), before); assert.equal(raw, original);
    fail = false; app.useBooster('hammer', 'r4c3');
    assert(forestRescueExitOpen(app.snapshot().activeRun.board, 'friend'));
    assert.equal(app.snapshot().activeRun.board.mechanic.vines.friend, 1);
});

test('unfinished route-only trials gain independent vines without resetting moves, terrain, random state or inventory', () => {
    const values = {}, disk = {getItem: k => values[k] || null, setItem: (k,v) => {values[k] = v;}};
    const current = FOREST_RESCUE_PREVIEW_CAMPAIGN, legacy = {...current, migrateProfile: undefined,
        opening: [1,2,3].map(n => legacyForestRescuePreviewLevel('pet.intro.00' + n)), resolve: legacyForestRescuePreviewLevel};
    const old = new LocalPlaySession(disk, legacy); old.start('pet.intro.001');
    // A genuine legal move preserves its existing terrain and random stream through the upgrade.
    old.submit(old.hint()); const before = old.snapshot(), raw = values[current.saveKey];
    const app = new LocalPlaySession(disk, current), after = app.snapshot();
    assert.deepEqual(after.activeRun.board.cells, before.activeRun.board.cells);
    for (const field of ['turn','steps','score','randomState','nextPieceId']) assert.equal(after.activeRun.board[field], before.activeRun.board[field]);
    assert.deepEqual(after.inventory, before.inventory); assert.equal(after.activeRun.board.mechanic.vines.friend, 1);
    assert.deepEqual(after.initialBoard.board.cells, before.initialBoard.board.cells);
    assert.equal(after.initialBoard.board.mechanic.vines.friend, 1);
    assert.equal(values[current.saveKey], raw);
    app.useBooster('shuffle'); assert.equal(values[current.saveKey + '.before-independent-vines'], raw);
    assert.deepEqual(new LocalPlaySession(disk, current).snapshot(), app.snapshot());
});

test('completed route-only trials restore unchanged, while a replay starts with actual vines', () => {
    const values = {}, disk = {getItem: k => values[k] || null, setItem: (k,v) => {values[k] = v;}};
    const current = FOREST_RESCUE_PREVIEW_CAMPAIGN, legacy = {...current, migrateProfile: undefined,
        opening: [1,2,3].map(n => legacyForestRescuePreviewLevel('pet.intro.00' + n)), resolve: legacyForestRescuePreviewLevel};
    const old = new LocalPlaySession(disk, legacy); old.start('pet.intro.001');
    while (old.snapshot().activeRun.board.status === 'ready') old.submit(old.hint());
    const before = old.snapshot(); assert.equal(before.activeRun.board.status, 'won');
    const app = new LocalPlaySession(disk, current); assert.deepEqual(app.snapshot(), before);
    app.start('pet.intro.001'); assert.equal(app.snapshot().activeRun.board.mechanic.vines.friend, 1);
});

test('a failed vine-removal save preserves the layer, adjacent piece and inventory until a successful retry', () => {
    const values = {}; let fail = false;
    const disk = { getItem: key => values[key] || null, setItem: (key,value) => { if (fail) throw Error('quota'); values[key] = value; } };
    openOtherGardenPlaytest(disk, 'forest-rescue');
    const app = new LocalPlaySession(disk, FOREST_RESCUE_PREVIEW_CAMPAIGN);
    app.useBooster('hammer', 'r4c3');
    const before = app.snapshot(), raw = values[FOREST_RESCUE_PREVIEW_SAVE_KEY];
    fail = true; assert.throws(() => app.useBooster('hammer', 'r4c3'), /quota/);
    assert.deepEqual(app.snapshot(), before); assert.equal(values[FOREST_RESCUE_PREVIEW_SAVE_KEY], raw);
    assert.equal(app.snapshot().activeRun.board.mechanic.vines.friend, 1);
    fail = false; app.useBooster('hammer', 'r4c3');
    assert.equal(app.snapshot().activeRun.board.mechanic.vines.friend, 0);
    assert.deepEqual(new LocalPlaySession(disk, FOREST_RESCUE_PREVIEW_CAMPAIGN).snapshot(), app.snapshot());
});

test('re-entering a completed old trial starts the revised rules while keeping earned records and balances', () => {
    const values = {}, disk = {getItem: k => values[k] || null, setItem: (k,v) => {values[k] = v;}};
    const current = FOREST_RESCUE_PREVIEW_CAMPAIGN, legacy = {...current, migrateProfile: undefined,
        opening: [1,2,3].map(n => legacyForestRescuePreviewLevel('pet.intro.00' + n)), resolve: legacyForestRescuePreviewLevel};
    const old = new LocalPlaySession(disk, legacy); old.start('pet.intro.001');
    while (old.snapshot().activeRun.board.status === 'ready') old.submit(old.hint());
    const before = old.snapshot(); openOtherGardenPlaytest(disk, 'forest-rescue');
    const after = new LocalPlaySession(disk, current).snapshot();
    assert.equal(after.activeRun.board.status, 'ready'); assert.equal(after.activeRun.board.mechanic.vines.friend, 1);
    assert.deepEqual(after.levels, before.levels); assert.deepEqual(after.wallet, before.wallet);
    assert.deepEqual(after.character, before.character); assert.deepEqual(after.inventory, before.inventory);
});
