const test = require('node:test'), assert = require('node:assert/strict');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { oceanRouteCells, oceanOpeningGuide } = require('../../temp/gameplay-tests/gameplay/mechanics/ocean/OceanDeliveryGuide.js');
function session(stage = 1) {
    const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
    const app = new LocalPlaySession(storage, LOCAL_CAMPAIGN), profile = app.snapshot(); profile.character.experience = 200000;
    for (let n = 1; n < stage; n++) profile.levels['ocean.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 3 };
    profile.otherGardens={version:1,recipes:{['ocean.intro.'+String(stage).padStart(3,'0')]:{version:9,ordinal:stage,layout:0}}};
    storage.setItem('guolianmeng.local.play.v1', JSON.stringify(profile)); return new LocalPlaySession(storage, LOCAL_CAMPAIGN);
}
test('the pinned legacy opening demonstration remains a legal move that lowers the pearl', () => {
    const app = session(); app.start('ocean.intro.001'); const before = app.snapshot().activeRun.board;
    const guide = oceanOpeningGuide(before), cargo = before.cells.find(c => c.cargo); assert.ok(guide);
    assert.equal(app.submit(guide).accepted, true); const after = app.snapshot().activeRun.board;
    assert.ok(after.cells.find(c => c.cargo === cargo.cargo).row < cargo.row);
    assert.equal(after.turn, 1); assert.equal(oceanOpeningGuide(after), null);
    assert.deepEqual(oceanRouteCells(after), oceanRouteCells(before), 'the channel bed remains stable while the pearl falls');
});
test('pinned legacy straight waterways join pearl columns to bottom exits, including closed tide cells', () => {
    const app = session(3); app.start('ocean.intro.003'); const board = app.snapshot().activeRun.board;
    const routes = oceanRouteCells(board), state = board.mechanic;
    assert.equal(new Set(routes).size, routes.length);
    for (const pearl of state.pearls) {
        const [row,col] = pearl.cell.slice(1).split('c').map(Number);
        assert.ok(routes.includes('r0c' + col));
        for (let n = 0; n <= row; n++) assert.ok(routes.includes(`r${n}c${col}`));
    }
    for (const id of routes) assert.ok(state.pearls.some(p => p.cell.split('c')[1] === id.split('c')[1]));
    for (const tide of state.tides) for (const id of tide.cells) assert.ok(routes.includes(id));
});
