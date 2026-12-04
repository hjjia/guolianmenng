const test = require('node:test');
const assert = require('node:assert/strict');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession');
const { canAppendLink, findConnection, idleConnection } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY, swapGloveUnlocked } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession');

const definition = { id: 'fruit.intro.004', rulesVersion: 'local-v7', rows: 3, cols: 3, steps: 8,
    kinds: ['red', 'purple'], inactiveCells: [], bridgeCells: [], bridgeThreshold: 99,
    objectives: [{ kind: 'red', count: 30 }], freezeIce: true };
const path = ['r0c0','r0c1','r0c2'];
function board() {
    const state = new LevelSession(definition, 43).snapshot();
    state.cells.forEach(cell => cell.piece.kind = cell.id === path[2] ? 'purple' : 'red');
    return state;
}
test('every special links as its own kind at the start, middle and end', () => {
    for (const effect of ['cross', 'horizontal', 'vertical', 'burst']) {
        for (const pos of [0, 1, 2]) {
            const state = board();
            const pieces = state.cells.slice(0, 3).map(cell => cell.piece);
            pieces.forEach(piece => piece.kind = 'red');
            pieces[pos].effect = effect;
            const same = new LevelSession(definition, 43, state).submit(path);
            assert.ok(same.accepted);
            assert.deepEqual(same.triggered, [{ cell: path[pos], effect }]);
            pieces[pos].kind = 'purple';
            const mixed = new LevelSession(definition, 43, state);
            assert.equal(mixed.submit(path).accepted, false);
            assert.deepEqual(mixed.snapshot(), state);
        }
    }
    const state = board();
    state.cells[1].piece.effect = 'cross';
    assert.equal(canAppendLink(state, path.slice(0, 2), path[2]), false);
    for (const effects of [[null, 'cross', null], ['horizontal', 'cross', null], ['horizontal', 'cross', 'burst']]) {
        effects.forEach((effect, i) => { if (effect) state.cells[i].piece.effect = effect; });
        const game = new LevelSession(definition, 43, state);
        assert.equal(game.submit(path).accepted, false);
        assert.deepEqual(game.snapshot(), state);
    }
    state.cells[2].piece.kind = 'red';
    assert.equal(new LevelSession(definition, 43, state).submit(path).triggered.length, 3);
});

test('a matching cross triggers a different-kind special in its blast once', () => {
    const state = board();
    state.cells[2].piece.kind = 'red';
    state.cells[1].piece.effect = 'cross';
    const target = state.cells.find(cell => cell.id === 'r1c1');
    target.piece.kind = 'purple'; target.piece.effect = 'burst';
    const game = new LevelSession(definition, 43, state), move = game.submit(path);
    assert.ok(move.accepted);
    assert.deepEqual(move.triggered, [{cell: path[1], effect: 'cross'}, {cell: target.id, effect: 'burst'}]);
    assert.equal(new Set(move.cleared).size, move.cleared.length);
    assert.equal(game.snapshot().objectives[0].remaining,
        30 - move.cleared.filter(id => state.cells.find(cell => cell.id === id).piece.kind === 'red').length);
});

function gloveFixture() {
    const level = {...definition, rows: 1, cols: 4};
    const state = new LevelSession(level, 43).snapshot();
    state.cells.forEach((cell, index) => cell.piece.kind = index === 3 ? 'purple' : 'red');
    state.cells[3].piece.effect = 'cross';
    return {level, state};
}
test('a glove cannot leave a board whose only triples mix kinds, and hints never suggest them', () => {
    const {level, state} = gloveFixture();
    const game = new LevelSession(level, 43, state);
    assert.equal(game.swapPieces('r0c2', 'r0c3').accepted, false);
    assert.deepEqual(game.snapshot(), state);
    [state.cells[2].piece, state.cells[3].piece] = [state.cells[3].piece, state.cells[2].piece];
    assert.equal(findConnection(state), null);
    assert.equal(idleConnection(state), null);
});

test('an interrupted legacy glove game with only mixed links resumes with a same-kind move', () => {
    const {level, state} = gloveFixture();
    const levels = [{id: level.id, chapterId: 'chapter.fruit.intro', worldId: 'world.fruit', defaultThemeId: 'fruit',
        seed: 43, board: level, rewards: {firstClearCoins: 50, replayCoins: 10, firstClearExperience: 10}, starScores: [300, 800]}];
    const data = new Map();
    const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const game = new LocalPlaySession(storage, levels);
    game.start(level.id);
    const archive = game.snapshot(), run = archive.activeRun;
    [state.cells[2].piece, state.cells[3].piece] = [state.cells[3].piece, state.cells[2].piece];
    run.board = state; run.hintSequence = 1; run.boardRevision = 1; archive.inventory.hint = 0;
    const saved = JSON.stringify(archive);
    for (const browse of [false, true]) {
        storage.setItem(LOCAL_PLAY_SAVE_KEY, saved);
        const app = browse ? LocalPlaySession.browse(storage, levels) : new LocalPlaySession(storage, levels);
        if (browse) app.restoreBattle();
        const resumed = app.snapshot();
        assert.ok(findConnection(resumed.activeRun.board));
        assert.deepEqual({...resumed.activeRun, board: state}, run);
        assert.deepEqual(resumed.inventory, archive.inventory);
        assert.equal(resumed.activeRun.board.score, state.score);
        assert.equal(resumed.activeRun.board.steps, state.steps);
        assert.deepEqual(resumed.activeRun.board.objectives, state.objectives);
        assert.deepEqual(resumed.activeRun.board.cells.map(c => c.piece).sort((a,b) => a.id - b.id),
            state.cells.map(c => c.piece).sort((a,b) => a.id - b.id));
        assert.deepEqual(new LocalPlaySession(storage, levels).snapshot(), resumed);
    }
});
test('idle suggestions vary and stay legal without changing board, progress or refill RNG', () => {
    const state = board(); state.cells[0].piece.effect = 'cross'; const before = structuredClone(state);
    const one = idleConnection(state, [], () => 0);
    const two = idleConnection(state, [], () => .999);
    assert.notDeepEqual(one.slice().sort(), two.slice().sort());
    for (const route of [one,two]) {
        assert.equal(route.length, 3); assert.ok(new LevelSession(definition, 43, state).submit(route).accepted);
    }
    assert.deepEqual(state, before); state.status = 'lost'; assert.equal(idleConnection(state, []), null);
});
test('a glove moves identities and their specials; fixtures, ice, pinned nets, identical and distant pieces cost nothing', () => {
    const state = board(); state.cells[1].piece.effect = 'cross';
    const session = new LevelSession(definition, 1, state);
    const move = session.swapPieces(path[0],path[1]); assert.ok(move.accepted); assert.equal(move.score, 0);
    const expected = structuredClone(state);
    [expected.cells[0].piece, expected.cells[1].piece] = [expected.cells[1].piece, expected.cells[0].piece];
    assert.deepEqual(session.snapshot(), expected); assert.deepEqual(move.cleared, []);
    for (const rule of ['ice','bramble','fixture','cargo','obstacle','same','distant']) {
        const game = new LevelSession(definition, 1, state), at = game.state.cells[0];
        if (rule === 'ice' || rule === 'bramble') { game.state.pinNets = true; at.cover = {kind:rule,hp:1}; }
        if (rule === 'fixture' || rule === 'cargo') at[rule] = 'device';
        if (rule === 'obstacle') at.obstacle = {kind:'crate',hp:1};
        if (rule === 'same') delete game.state.cells[1].piece.effect;
        const before = game.snapshot();
        assert.equal(game.swapPieces(path[0],rule === 'distant' ? path[2] : path[1]).accepted, false, rule);
        assert.deepEqual(game.snapshot(), before);
    }
});
test('legacy tool quantities map one-to-one and one successful swap is atomic and replay-safe', () => {
    const levels = [1,2,3,4].map(n => {
        const id = 'fruit.intro.00'+n;
        return {id,chapterId:'chapter.fruit.intro',worldId:'world.fruit',defaultThemeId:'fruit',seed:43,
            board:{...definition,id}, rewards:{firstClearCoins:50,replayCoins:10,firstClearExperience:10},starScores:[300,800]};
    });
    const data = new Map(), storage = {getItem:k=>data.get(k)??null,setItem(k,v){if(this.fail) throw Error('quota'); data.set(k,v);}};
    const app = new LocalPlaySession(storage,levels); app.start(definition.id);
    const fresh = app.snapshot(); assert.equal(fresh.inventory.hint,1); assert.equal(swapGloveUnlocked(fresh),false);
    const token = {runId:fresh.activeRun.context.runId,boardRevision:0,sequence:0};
    assert.equal(app.swapPieces(...path.slice(0,2),token).accepted,false);
    fresh.inventory.hint = 7;
    for(const level of levels.slice(0,3))fresh.levels[level.id]={clears:1,bestScore:400,bestStars:2};
    fresh.activeRun.board = board(); storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(fresh));
    const reopened = new LocalPlaySession(storage,levels), old = reopened.snapshot();
    assert.equal(old.inventory.hint,7); assert.ok(swapGloveUnlocked(old));
    storage.fail=true; assert.throws(()=>reopened.swapPieces(path[1],path[2],token),/quota/);
    storage.fail=false; assert.deepEqual(reopened.snapshot(),old);
    assert.ok(reopened.swapPieces(path[1],path[2],token).accepted);
    const after = reopened.snapshot(); assert.equal(after.inventory.hint,6);
    assert.equal(after.activeRun.boardRevision,1);assert.equal(after.activeRun.hintSequence,1);
    assert.equal(reopened.swapPieces(path[1],path[2],token).accepted,false);
    assert.deepEqual(new LocalPlaySession(storage,levels).snapshot(),after);
});
