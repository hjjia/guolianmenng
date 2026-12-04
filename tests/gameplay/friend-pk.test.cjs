const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateJSON, replayPk } = require('../../temp/gameplay-tests/gameplay/application/FriendPkRules');
const { FriendPkJournal } = require('../../temp/gameplay-tests/gameplay/application/FriendPkJournal');
const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog');

function memory() {
    const data = new Map();
    return { getItem: (key) => data.get(key) || null, setItem: (key, value) => data.set(key, value) };
}
const evaluate = (input) => JSON.parse(evaluateJSON(JSON.stringify(input)));
const opening = (id, profile = { levels: {} }) => evaluate({ mode: 'opening', level: id, profile });
function finish(journal) {
    while (journal.game.snapshot().status === 'ready') {
        journal.move(
            journal.game.canFinishExploration() ? { kind: 'explore' } : { kind: 'link', cells: journal.game.hint() }
        );
    }
}
for (const garden of ['fruit', 'pet', 'ocean'])
    test('friend PK replays ' + garden + ' goals and score without changing a main save', () => {
        const storage = memory(),
            app = new LocalPlaySession(storage, LOCAL_CAMPAIGN);
        const id = garden + '.intro.001';
        app.start(id);
        const prior = app.snapshot(),
            spec = opening(id, prior);
        assert.deepEqual(new LevelSession(spec.definition, spec.seed).snapshot(), prior.activeRun.board);
        const journal = new FriendPkJournal(storage, 'host', id, spec);
        finish(journal);
        const server = evaluate({ mode: 'finish', opening: spec, moves: journal.moves });
        const restored = new FriendPkJournal(storage, 'host', id, spec);
        assert.deepEqual(restored.game.snapshot(), journal.game.snapshot());
        restored.game.finishVictory();
        assert.equal(server.score, restored.game.snapshot().score);
        assert.equal(server.steps, restored.game.snapshot().turn);
        assert.equal(server.extra, 0);
        assert.deepEqual(app.snapshot(), prior);
        assert.deepEqual(new FriendPkJournal(storage, 'guest', id, spec).moves, []);
    });
test('receipt survives a lost response and storage failure before applying a paid move', () => {
    const storage = memory(),
        spec = opening('fruit.intro.001');
    const open = () => new FriendPkJournal(storage, 'player', 'match', spec);
    let j = open();
    const first = j.game.snapshot(),
        target = first.cells.find((c) => c.piece).id;
    assert.throws(() => j.begin('use', 'hammer', { kind: 'hammer', cells: ['missing'] }));
    assert.equal(j.pending, undefined);
    j.begin('use', 'hammer', { kind: 'hammer', cells: [target] });
    j = open();
    assert.equal(j.pending.action.sequence, 1);
    assert.deepEqual(j.game.snapshot(), first);
    const set = storage.setItem;
    storage.setItem = () => {
        throw Error('storage full');
    };
    assert.throws(() => j.complete(), /storage full/);
    assert.ok(j.pending);
    storage.setItem = set;
    j = open();
    j.complete();
    j = open();
    assert.equal(j.moves.length, 1);
    assert.equal(j.pending, undefined);
    j.begin('buy', 'hammer');
    j.complete();
    assert.equal(j.moves.length, 1);
    j.begin('use', 'shuffle', { kind: 'shuffle' });
    j.reject();
    assert.equal(j.moves.length, 1);
    finish(j);
    const report = evaluate({ mode: 'finish', opening: spec, moves: j.moves });
    assert.deepEqual(report.tools, { hammer: 1, hint: 0, shuffle: 0 });
});
test('earned extra steps are distinct from turns and second continuations are refused', () => {
    const spec = opening('fruit.intro.001'),
        j = new FriendPkJournal(memory(), 'p', 'm', spec);
    assert.throws(() => j.begin('extra', 'steps', { kind: 'extra' }));
    finish(j);
    assert.equal(j.game.snapshot().status, 'lost');
    j.begin('extra', 'steps', { kind: 'extra' });
    j.complete();
    finish(j);
    assert.throws(() => j.begin('extra', 'steps', { kind: 'extra' }));
    const report = evaluate({ mode: 'finish', opening: spec, moves: j.moves });
    assert.equal(report.extra, 3);
    assert.equal(report.extraUsed, report.steps - spec.definition.steps);
    assert.ok(report.extraUsed > 0 && report.extraUsed <= 3);
    assert.throws(() => evaluate({ mode: 'finish', opening: spec, moves: [] }));
    assert.throws(() => replayPk(spec, [{ kind: 'link', cells: ['r0c0', 'r0c0', 'r0c0'] }]));
});
