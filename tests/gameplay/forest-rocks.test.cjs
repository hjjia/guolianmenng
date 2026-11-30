const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto');
const root = '../../temp/gameplay-tests/';
const { LevelSession, validateSnapshot } = require(root + 'gameplay/LevelSession.js');
const { getCell, areAdjacent, gravitySegments } = require(root + 'gameplay/systems/BoardTopology.js');
const { forestTrailOpen } = require(root + 'gameplay/mechanics/forest/ForestTrailGraph.js');
const { forestPlacements } = require(root + 'gameplay/mechanics/forest/ForestDevices.js');
const { constructCompanionLevel, companionCandidate } = require(root + 'gameplay/levels/CompanionCandidates.js');
const { generateGardenLevel } = require(root + 'gameplay/levels/InfiniteGardenLevels.js');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require(root + 'gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN, localLevel } = require(root + 'gameplay/levels/LocalLevelCatalog.js');
const source = { ...LOCAL_CAMPAIGN, stamina: false, gardenAccess: () => true };
function fixture() {
    return { id: 'pet.rock.test', rulesVersion: 'local-v7', rows: 5, cols: 5, steps: 20, kinds: ['red'],
        inactiveCells: [], bridgeCells: [], bridgeThreshold: 99, objectives: [], pinNets: true,
        obstacles: [{ cell: 'r2c2', kind: 'rock', hp: 2 }],
        mechanic: { kind: 'forest-rescue', clearTrails: true, camp: 'r0c2',
            trails: ['r0c2', 'r1c2', 'r2c2', 'r3c2', 'r4c2'], animals: [{ id: 'fox', cell: 'r4c2', appearance: 'red' }] } };
}
test('forest rocks occupy cells, block input/gravity/rescue, and survive shuffling', () => {
    const d = fixture(), game = new LevelSession(d, 1), before = game.snapshot(), rock = getCell(before, 'r2c2');
    assert.equal(rock.piece, null); assert.equal(forestTrailOpen(before.mechanic, rock), false);
    assert.equal(areAdjacent(before, 'r1c1', rock.id), false);
    assert.ok(gravitySegments(before).every(segment => !segment.some(cell => cell.id === rock.id)));
    assert.equal(game.submit(['r1c1', rock.id, 'r3c3']).accepted, false);
    assert.deepEqual(game.snapshot(), before); game.shuffle(); assert.deepEqual(getCell(game.snapshot(), rock.id), rock);
    assert.ok(validateSnapshot(game.snapshot(), d));
});
test('multiple adjacent clears hit a rock once; its final layer restores gravity and rescue', () => {
    const d = fixture(), game = new LevelSession(d, 1);
    const first = game.submit(['r1c1', 'r1c2', 'r1c3', 'r2c3']);
    assert.deepEqual(first.damagedObstacles, [{ cell: 'r2c2', before: 2, remaining: 1 }]);
    assert.equal(getCell(game.snapshot(), 'r2c2').piece, null);
    const upper = getCell(game.snapshot(), 'r3c2').piece.id;
    const restored = new LevelSession(d, 0, game.snapshot()), last = restored.hammer('r2c2'), board = restored.snapshot();
    assert.deepEqual(last.damagedObstacles, [{ cell: 'r2c2', before: 1, remaining: 0 }]);
    assert.equal(getCell(board, 'r2c2').obstacle, undefined); assert.equal(getCell(board, 'r2c2').piece.id, upper);
    assert.ok(last.moves.some(move => move.pieceId === upper && move.to === 'r2c2'));
    assert.equal(forestTrailOpen(board.mechanic, getCell(board, 'r2c2')), true);
    assert.equal(board.status, 'won'); assert.ok(validateSnapshot(board, d));
});
test('diagonal clears miss rocks; line, cross, burst effects and a hammer can damage them', () => {
    const d = fixture(), game = new LevelSession(d, 1);
    assert.equal(game.submit(['r0c0', 'r1c0', 'r1c1']).damagedObstacles, undefined);
    for (const [effect, id] of [['horizontal', 'r2c0'], ['vertical', 'r1c2'], ['cross', 'r1c2'], ['burst', 'r1c2']]) {
        const board = new LevelSession(d, 1).snapshot(); getCell(board, id).piece.effect = effect;
        const run = new LevelSession(d, 0, board), hit = run.hammer(id);
        assert.deepEqual(hit.damagedObstacles, [{ cell: 'r2c2', before: 2, remaining: 1 }], effect);
        assert.equal(run.snapshot().steps, d.steps); assert.ok(validateSnapshot(run.snapshot(), d));
    }
});
test('rock configuration and restore reject foreign gardens, impossible layers and animals inside rocks', () => {
    const d = fixture(), board = new LevelSession(d, 1).snapshot();
    for (const mutate of [b => getCell(b, 'r2c2').piece = { id: 1, kind: 'red' }, b => getCell(b, 'r2c2').obstacle.hp = 3,
        b => getCell(b, 'r2c2').obstacle.kind = 'fence']) {
        const bad = JSON.parse(JSON.stringify(board)); mutate(bad); assert.equal(validateSnapshot(bad, d), false);
    }
    for (const change of [{ rulesVersion: 'local-v6' }, { mechanic: undefined, objectives: [{ kind: 'red', count: 3 }] },
        { obstacles: [{ kind: 'rock', cell: 'r2c2', hp: 3 }] }, { openingPieces: [{ cell: 'r2c2', kind: 'red' }] }])
        assert.throws(() => new LevelSession({ ...d, ...change }, 1));
});
test('saved V12 layouts keep their exact definition, live board and retry after rocks are added', () => {
    const data = new Map(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
    const p = new LocalPlaySession(storage, source).snapshot(), id = 'pet.intro.001'; source.prepare(p, localLevel(id, p));
    const old = require(root + 'gameplay/levels/forest/ForestLayoutCandidateData.js').FOREST_LAYOUT_CANDIDATES.find(c => c.colors === 5 && !c.features.length);
    p.otherGardens.recipes[id].version = 12; p.otherGardens.recipes[id].companion.candidate = old.id;
    data.set(LOCAL_PLAY_SAVE_KEY, JSON.stringify(p));
    const app = new LocalPlaySession(storage, source); app.start(id); app.submit(app.hint());
    const saved = app.snapshot(), bytes = storage.getItem(LOCAL_PLAY_SAVE_KEY), restored = new LocalPlaySession(storage, source);
    assert.deepEqual(restored.snapshot(), saved); assert.equal(storage.getItem(LOCAL_PLAY_SAVE_KEY), bytes);
    assert.ok(restored.level(id).board.obstacles.every(o => o.kind !== 'rock'));
    restored.start(id); assert.deepEqual(restored.snapshot().otherGardens.recipes[id], saved.otherGardens.recipes[id]);
});
test('every occupying-rock candidate preserves device footprints and replays within its saved budget', () => {
    const rows = JSON.parse(fs.readFileSync('docs/game-renewal/inventory/forest-rock-candidates-2026-11-24.json')).candidates;
    const shapes = new Set(), features = new Set(), hp = new Set(); assert.equal(rows.length, 281);
    for (const row of rows) {
        const c = row.candidate; assert.deepEqual(companionCandidate(c.id), c); assert.equal(c.forestRocks, true);
        shapes.add(c.forestShape); c.features.forEach(feature => features.add(feature));
        const base = generateGardenLevel('chapter.pet.intro', 200), d = constructCompanionLevel(base, c).board, m = d.mechanic, v = m.devices;
        const protectedCells = new Set([...d.inactiveCells, ...d.bridgeCells, ...forestPlacements(m).map(p => p.cell),
            ...(v?.mushroom ? [v.mushroom.landing] : []), ...(v?.gates ? [v.gates.button] : []),
            ...(v?.log ? [...v.log.supports, ...v.log.bridge, ...v.log.vacatedCells] : [])]);
        const rocks = d.obstacles.filter(o => o.kind === 'rock'); assert.ok(rocks.length >= 1); assert.ok(d.covers.length >= 1);
        assert.ok(rocks.every(o => m.trails.includes(o.cell) && !protectedCells.has(o.cell) && !d.covers.some(cover => cover.cell === o.cell)));
        rocks.forEach(rock => hp.add(rock.hp));
        assert.equal(crypto.createHash('sha256').update(JSON.stringify({ ...d, id: 'canonical' })).digest('hex'), row.definitionSha256);
        for (const colorSeed of [undefined, 314159]) {
            const definition = constructCompanionLevel(base, c, undefined, colorSeed).board, game = new LevelSession(definition, c.seed);
            for (const action of row.reference.actions) {
                assert.ok((action ? game.submit(action) : game.finishExploration()).accepted, c.id);
                assert.ok(validateSnapshot(game.snapshot(), definition), c.id);
                assert.deepEqual(new LevelSession(definition, 0, game.snapshot()).snapshot(), game.snapshot());
            }
            assert.equal(game.snapshot().status, 'won', c.id); assert.ok(game.snapshot().turn <= c.steps && c.steps <= 24);
        }
    }
    assert.equal(shapes.size, 6); assert.equal(features.size, 5); assert.deepEqual([...hp].sort(), [1, 2]);
});
