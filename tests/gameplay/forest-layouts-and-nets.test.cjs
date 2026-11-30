const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto');
const compiled = '../../temp/gameplay-tests/';
const { LevelSession, validateSnapshot } = require(compiled + 'gameplay/LevelSession.js');
const { gravitySegments, areAdjacent } = require(compiled + 'gameplay/systems/BoardTopology.js');
const { constructCompanionLevel, companionCandidate } = require(compiled + 'gameplay/levels/CompanionCandidates.js');
const { generateGardenLevel } = require(compiled + 'gameplay/levels/InfiniteGardenLevels.js');
const { forestBoardGeometry } = require(compiled + 'gameplay/levels/forest/ForestBoardGenerator.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require(compiled + 'gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, localLevel } = require(compiled + 'gameplay/levels/LocalLevelCatalog.js');
function definition(pinned = true) {
    const fixture = new Set(['r0c1', 'r4c1']);
    return { id: 'forest.net.test', rulesVersion: 'local-v7', rows: 5, cols: 3, steps: 15,
        kinds: ['red', 'yellow', 'green'], inactiveCells: [], bridgeCells: [], bridgeThreshold: 6,
        objectives: [], covers: [{ kind: 'bramble', cell: 'r2c1', hp: 2 }], ...(pinned ? { pinNets: true } : {}),
        openingPieces: Array.from({ length: 15 }, (_, i) => 'r' + Math.floor(i / 3) + 'c' + i % 3).filter(id => !fixture.has(id)).map(cell => ({ cell, kind: 'red' })),
        mechanic: { kind: 'forest-rescue', clearTrails: true, camp: 'r0c1', trails: ['r0c1', 'r1c1', 'r2c1', 'r3c1', 'r4c1'], animals: [{ id: 'fox', cell: 'r4c1', appearance: 'red' }] } };
}
const cell = (game, id) => game.snapshot().cells.find(cell => cell.id === id);
test('new nets pin gravity and shuffle without blocking matching; lower clears cannot pull their animal down', () => {
    const d = definition(), game = new LevelSession(d, 81), before = game.snapshot(), net = cell(game, 'r2c1').piece, above = cell(game, 'r3c1').piece;
    assert.ok(areAdjacent(before, 'r2c0', 'r2c1'));
    assert.ok(gravitySegments(before).every(segment => !segment.some(cell => cell.id === 'r2c1')));
    assert.ok(game.submit(['r1c0', 'r1c1', 'r1c2']).accepted);
    assert.deepEqual(cell(game, 'r2c1').piece, net); assert.deepEqual(cell(game, 'r3c1').piece, above);
    game.shuffle(); assert.deepEqual(cell(game, 'r2c1').piece, net);
    assert.ok(validateSnapshot(game.snapshot(), d));
});
test('clearing a two-layer net replenishes in place; clearing its last layer joins the column and releases gravity', () => {
    const d = definition(), game = new LevelSession(d, 81), above = cell(game, 'r3c1').piece.id;
    const first = game.submit(['r2c0', 'r2c1', 'r2c2']);
    assert.ok(first.accepted); assert.equal(cell(game, 'r2c1').cover.hp, 1);
    assert.equal(cell(game, 'r3c1').piece.id, above);
    assert.ok(first.moves.every(move => move.to !== 'r2c1' && move.from !== 'r2c1'));
    assert.ok(cell(game, 'r2c1').piece); assert.ok(validateSnapshot(game.snapshot(), d));
    const restored = new LevelSession(d, 0, game.snapshot()); assert.deepEqual(restored.snapshot(), game.snapshot());
    const last = restored.hammer('r2c1'); assert.ok(last.accepted);
    assert.equal(cell(restored, 'r2c1').cover, undefined); assert.equal(cell(restored, 'r2c1').piece.id, above);
    assert.ok(last.moves.some(move => move.pieceId === above && move.from === 'r3c1' && move.to === 'r2c1'));
    assert.ok(validateSnapshot(restored.snapshot(), d));
});
test('historical forest definitions retain falling brambles and reject a mismatched new policy on restore', () => {
    const d = definition(false), game = new LevelSession(d, 81), id = cell(game, 'r2c1').piece.id;
    assert.ok(game.submit(['r1c0', 'r1c1', 'r1c2']).accepted);
    assert.equal(cell(game, 'r1c1').piece.id, id);
    assert.ok(validateSnapshot(game.snapshot(), d));
    assert.equal(validateSnapshot({ ...game.snapshot(), pinNets: true }, d), false);
});
test('a saved V11 companion game keeps its recipe, definition and in-progress board after newer recipes are installed', () => {
    const data = new Map(), disk = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true };
    const profile = new LocalPlaySession(disk, source).snapshot(), id = 'pet.intro.001';
    source.prepare(profile, localLevel(id, profile));
    const old = require(compiled + 'gameplay/levels/CompanionCandidateData.js').COMPANION_CANDIDATES.find(c => c.world === 'pet' && c.colors === 5 && !c.features.length);
    profile.otherGardens.recipes[id].version = 11;
    profile.otherGardens.recipes[id].companion.candidate = old.id;
    disk.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    const app = new LocalPlaySession(disk, source); app.start(id); app.submit(app.hint());
    const saved = app.snapshot(), bytes = disk.getItem(LOCAL_PLAY_SAVE_KEY);
    const restored = new LocalPlaySession(disk, source);
    assert.deepEqual(restored.snapshot(), saved); assert.equal(disk.getItem(LOCAL_PLAY_SAVE_KEY), bytes);
    assert.equal(restored.level(id).board.pinNets, undefined); assert.equal(saved.otherGardens.recipes[id].version, 11);
    restored.start(id); assert.deepEqual(restored.snapshot().otherGardens.recipes[id], saved.otherGardens.recipes[id]);
});
test('every new geometry-first candidate replays a natural win, preserves shape and restores at every turn', () => {
    const rows = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-layout-candidates-2026-11-24.json')).candidates;
    assert.ok(rows.length >= 200);
    const shapes = new Set(), sizes = new Set(), features = new Set();
    for (const row of rows) {
        const c = row.candidate; assert.deepEqual(companionCandidate(c.id), c); assert.ok(c.steps <= 24);
        const g = forestBoardGeometry(c.forestShape); shapes.add(c.forestShape); sizes.add(g.rows + 'x' + g.cols); c.features.forEach(f => features.add(f));
        const level = constructCompanionLevel(generateGardenLevel('chapter.pet.intro', 200), c);
        assert.equal(level.board.pinNets, true); assert.equal(level.board.rows, g.rows); assert.equal(level.board.cols, g.cols);
        assert.equal(crypto.createHash('sha256').update(JSON.stringify({ ...level.board, id: 'canonical' })).digest('hex'), row.definitionSha256);
        const map = id => { let [r, col] = id.slice(1).split('c').map(Number); if (c.symmetry & 1) col = g.cols - 1 - col; if (c.symmetry & 2) r = g.rows - 1 - r; return `r${r}c${col}`; };
        assert.ok(g.inactive.map(map).every(id => level.board.inactiveCells.includes(id)));
        assert.ok(level.board.mechanic.trails.every(id => !g.inactive.map(map).includes(id)));
        for (const colorSeed of [undefined, 271828]) {
            const d = constructCompanionLevel(generateGardenLevel('chapter.pet.intro', 200), c, undefined, colorSeed).board;
            const game = new LevelSession(d, c.seed);
            for (const action of row.reference.actions) {
                assert.ok((action ? game.submit(action) : game.finishExploration()).accepted, c.id);
                assert.ok(validateSnapshot(game.snapshot(), d), c.id);
            }
            assert.equal(game.snapshot().status, 'won', c.id);
        }
    }
    assert.equal(shapes.size, 6); assert.equal(sizes.size, 6); assert.equal(features.size, 5);
});
