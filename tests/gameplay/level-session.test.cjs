const test = require('node:test');
const assert = require('node:assert/strict');
const { LevelSession, validateSnapshot } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { PROTOTYPE_LEVEL } = require('../../temp/gameplay-tests/gameplay/levels/PrototypeLevel.js');
const { cellId } = require('../../temp/gameplay-tests/gameplay/model/BoardState.js');
const { areAdjacent, getCell, gravitySegments, findConnection } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { SeededRandom } = require('../../temp/gameplay-tests/shared/random/SeededRandom.js');
const { THEME_CATALOG, THEME_IDS } = require('../../temp/gameplay-tests/themes/ThemeCatalog.js');

function level(overrides = {}) {
    return { id: 'test.board', rows: 4, cols: 4, steps: 18, kinds: ['red'], inactiveCells: [], bridgeCells: [],
        bridgeThreshold: 99, objectives: [{ kind: 'red', count: 999 }], ...overrides };
}

test('random state restores the exact next sequence including state zero', () => {
    const first = new SeededRandom(0);
    first.next(); first.next();
    const restored = new SeededRandom(first.getState());
    assert.deepEqual(Array.from({ length: 12 }, () => first.next()), Array.from({ length: 12 }, () => restored.next()));
    assert.throws(() => first.index(0));
});

test('eight-way adjacency allows diagonals beside a hole, but rejects missing endpoints and distant cells', () => {
    const definition = level({ rows: 2, cols: 2, inactiveCells: ['r0c1'] });
    const board = new LevelSession(definition, 1).snapshot();
    assert.equal(areAdjacent(board, 'r0c0', 'r1c1'), true);
    assert.equal(areAdjacent(board, 'r0c0', 'r0c1'), false);
    assert.equal(areAdjacent(board, 'r0c0', 'r1c0'), true);
    assert.equal(areAdjacent(board, 'r0c0', 'r0c0'), false);
    assert.equal(areAdjacent(board, 'r0c0', 'r0c-1'), false);
});

test('a diagonal from the opened bridge into the island accepts the reported corner case', () => {
    const game = new LevelSession({ ...PROTOTYPE_LEVEL, kinds: ['red'], objectives: [{ kind: 'red', count: 999 }] }, 4);
    game.submit(['r0c0', 'r0c1', 'r0c2']);
    game.submit(['r1c0', 'r1c1', 'r1c2']);
    const before = game.snapshot();
    assert.equal(getCell(before, 'r4c3').active, false);
    assert.equal(areAdjacent(before, 'r3c3', 'r4c4'), true);
    assert.equal(game.submit(['r3c2', 'r3c3', 'r4c4']).accepted, true);
    assert.equal(game.snapshot().steps, before.steps - 1);
});

test('invalid, short, repeated and disconnected paths do not spend a step or mutate randomness', () => {
    const game = new LevelSession(PROTOTYPE_LEVEL, 8);
    const before = game.snapshot();
    for (const path of [[], ['r0c0'], ['r0c0', 'r0c1'], ['r0c0', 'r0c1', 'r0c0'], ['r0c0', 'r0c2', 'r0c4']]) {
        assert.equal(game.submit(path).accepted, false);
        assert.deepEqual(game.snapshot(), before);
    }
});

test('a path containing the first cell is accepted and target counts never become negative', () => {
    const definition = level({ objectives: [{ kind: 'red', count: 1 }] });
    const game = new LevelSession(definition, 3);
    const result = game.submit(['r0c0', 'r0c1', 'r0c2']);
    assert.equal(result.accepted, true);
    assert.equal(game.snapshot().steps, definition.steps - 1);
    assert.equal(game.snapshot().objectives[0].remaining, 0);
    assert.equal(game.snapshot().score, 150);
});

test('gravity compacts each segment independently and never crosses a hole', () => {
    const definition = level({ rows: 5, cols: 3, inactiveCells: ['r2c0', 'r2c1', 'r2c2'] });
    const game = new LevelSession(definition, 1);
    const before = game.snapshot();
    assert.equal(gravitySegments(before).length, 6);
    const upper = ['r3c0', 'r3c1', 'r3c2', 'r4c0', 'r4c1', 'r4c2'].map(id => getCell(before, id).piece.id);
    game.submit(['r0c0', 'r0c1', 'r0c2']);
    const after = game.snapshot();
    for (let col = 0; col < 3; col++) {
        assert.equal(getCell(after, cellId(0, col)).piece.id, getCell(before, cellId(1, col)).piece.id);
        assert.equal(getCell(after, cellId(2, col)).piece, null);
    }
    assert.deepEqual(['r3c0', 'r3c1', 'r3c2', 'r4c0', 'r4c1', 'r4c2'].map(id => getCell(after, id).piece.id), upper);
});

test('a bridge activates exactly once, fills new segments and preserves existing objective progress', () => {
    const definition = { ...PROTOTYPE_LEVEL, kinds: ['red'], objectives: [{ kind: 'red', count: 999 }] };
    const game = new LevelSession(definition, 4);
    game.submit(['r0c0', 'r0c1', 'r0c2']);
    assert.equal(game.snapshot().bridge.energy, 3);
    const activation = game.submit(['r1c0', 'r1c1', 'r1c2']);
    assert.deepEqual(activation.activated, definition.bridgeCells);
    const board = game.snapshot();
    assert.equal(board.cells.filter(cell => cell.active).length, 33);
    assert.equal(board.objectives[0].remaining, 993);
    assert.ok(definition.bridgeCells.every(id => getCell(board, id).piece));
    assert.equal(getCell(board, 'r0c3').piece, null);
    const again = game.submit(game.hint());
    assert.deepEqual(again.activated, []);
    assert.equal(game.snapshot().bridge.energy, 6);
});

test('completing objectives on the final step wins and a resolved game rejects further input', () => {
    const definition = level({ rows: 1, cols: 3, steps: 1, objectives: [{ kind: 'red', count: 3 }] });
    const game = new LevelSession(definition, 1);
    assert.equal(game.submit(['r0c0', 'r0c1', 'r0c2']).accepted, true);
    const finished = game.snapshot();
    assert.equal(finished.steps, 0);
    assert.equal(finished.status, 'won');
    assert.equal(game.submit(['r0c0', 'r0c1', 'r0c2']).accepted, false);
    assert.deepEqual(game.snapshot(), finished);
});

test('running out of steps loses only after a complete stable refill', () => {
    const definition = level({ steps: 1 });
    const game = new LevelSession(definition, 6);
    game.submit(game.hint());
    const board = game.snapshot();
    assert.equal(board.status, 'lost');
    assert.ok(board.cells.every(cell => !cell.active || cell.piece));
    assert.equal(validateSnapshot(board, definition), true);
});

test('saved games resume with identical future hints, random refills and bridge activation', () => {
    const first = new LevelSession(PROTOTYPE_LEVEL, 7);
    first.submit(first.hint());
    const resumed = new LevelSession(PROTOTYPE_LEVEL, 999, first.snapshot());
    for (let turn = 0; turn < 8 && first.snapshot().status === 'ready'; turn++) {
        const path = first.hint();
        assert.deepEqual(resumed.hint(), path);
        assert.deepEqual(first.submit(path), resumed.submit(path));
        assert.deepEqual(first.snapshot(), resumed.snapshot());
    }
});

test('invalid saves reject duplicate IDs, holes, old rules, bad counts and altered dimensions', () => {
    const game = new LevelSession(PROTOTYPE_LEVEL, 1);
    assert.equal(validateSnapshot(game.snapshot(), PROTOTYPE_LEVEL), true);
    const mutations = [
        board => board.rulesVersion = 'old',
        board => board.cols++,
        board => board.cells[1].id = board.cells[0].id,
        board => board.cells[1].piece.id = board.cells[0].piece.id,
        board => getCell(board, 'r0c3').active = true,
        board => board.objectives[0].remaining = -1,
        board => board.bridge.energy = -1,
        board => board.randomState = NaN,
        board => board.nextPieceId = 1,
    ];
    for (const mutate of mutations) {
        const saved = game.snapshot(); mutate(saved);
        assert.equal(validateSnapshot(saved, PROTOTYPE_LEVEL), false);
        assert.throws(() => new LevelSession(PROTOTYPE_LEVEL, 1, saved));
    }
});

test('snapshots are isolated copies and preview shuffle preserves counters and topology', () => {
    const game = new LevelSession(PROTOTYPE_LEVEL, 18);
    const before = game.snapshot();
    const external = game.snapshot(); external.cells[0].piece.kind = 'invalid';
    assert.deepEqual(game.snapshot(), before);
    game.shuffle();
    const after = game.snapshot();
    assert.equal(after.steps, before.steps);
    assert.equal(after.turn, before.turn);
    assert.deepEqual(after.objectives, before.objectives);
    assert.deepEqual(after.bridge, before.bridge);
    assert.deepEqual(after.cells.map(cell => [cell.id, cell.active]), before.cells.map(cell => [cell.id, cell.active]));
    assert.ok(game.hint());
});

test('200 seeded sessions settle every move without empty active cells or duplicate piece instances', () => {
    for (let seed = 0; seed < 200; seed++) {
        const game = new LevelSession(PROTOTYPE_LEVEL, seed);
        while (game.snapshot().status === 'ready') {
            const path = game.hint(); assert.ok(path);
            assert.equal(game.submit(path).accepted, true);
            const board = game.snapshot();
            assert.equal(validateSnapshot(board, PROTOTYPE_LEVEL), true, `seed=${seed},turn=${board.turn}`);
            const pieces = board.cells.filter(cell => cell.active).map(cell => cell.piece);
            assert.ok(pieces.every(Boolean));
            assert.equal(new Set(pieces.map(piece => piece.id)).size, pieces.length);
        }
    }
});

test('themes use semantic asset paths with identical matching categories and no product identity', () => {
    for (const id of THEME_IDS) {
        const theme = THEME_CATALOG[id];
        assert.deepEqual(Object.keys(theme.appearances).sort(), [...PROTOTYPE_LEVEL.kinds].sort());
        assert.ok(Object.values(theme.appearances).every(item => !item.path.includes('cake')));
        assert.equal(theme.appId, undefined);
        assert.equal(theme.gameId, undefined);
    }
});

test('content validation rejects mismatched targets, duplicate kinds and unreachable board geometry', () => {
    assert.throws(() => new LevelSession(level({ objectives: [{ kind: 'blue', count: 3 }] }), 1));
    assert.throws(() => new LevelSession(level({ kinds: ['red', 'red'] }), 1));
    assert.throws(() => new LevelSession(level({ bridgeCells: ['r0c0'] }), 1));
    assert.throws(() => new LevelSession(level({ rows: 1, cols: 2 }), 1));
});
