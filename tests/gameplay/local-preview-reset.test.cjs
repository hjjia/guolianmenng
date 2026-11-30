const test = require('node:test'), assert = require('node:assert/strict');
const { resetLocalPreview } = require('../../temp/gameplay-tests/gameplay/application/LocalPreviewReset.js');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { CURRENT_FRUIT_RECIPE } = require('../../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');

function storage(entries) {
    const data = new Map(entries);
    return { get length() { return data.size; }, key: index => [...data.keys()][index] ?? null,
        getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

test('preview reset removes only this game data and consumes its reset and fixture parameters', () => {
    const disk = storage([['guolianmeng.local.play.v1', 'old'], ['guolianmeng.playtest.v1', 'fixture'],
        ['guolianmeng.ui.preferences.v1', 'old'], ['guolianmeng.atlas.visit.v1', 'old'],
        ['guolianmeng.local.play.v1.before-features', 'old'], ['cocos.preferences', 'keep'], ['another.game', 'keep']]);
    const reset = resetLocalPreview(disk, 'http://localhost:7456/?resetLocal=1&resetTicket=test&orchardTest=seven&gardenTest=forest&debug=true');
    assert.equal(reset.removed, 5); assert.equal(reset.ticket, 'test');
    assert.equal(reset.href, 'http://localhost:7456/?debug=true');
    assert.equal(disk.getItem('another.game'), 'keep'); assert.equal(disk.getItem('cocos.preferences'), 'keep');
    const app = new LocalPlaySession(disk, LOCAL_CAMPAIGN);
    assert.deepEqual(app.snapshot().levels, {}); assert.equal(app.snapshot().wallet.coins, 0);
    app.start('fruit.intro.001'); const saved = app.snapshot();
    assert.equal(resetLocalPreview(disk, reset.href), null);
    assert.deepEqual(new LocalPlaySession(disk, LOCAL_CAMPAIGN).snapshot(), saved);
    assert.equal(saved.fruitCampaign.recipes['fruit.intro.001'].version, CURRENT_FRUIT_RECIPE);
});

test('normal and other debug URLs never clear local progress', () => {
    for (const query of ['', '?orchardTest=seven', '?resetLocal=0']) {
        const disk = storage([['guolianmeng.local.play.v1', 'keep']]);
        assert.equal(resetLocalPreview(disk, 'http://localhost:7456/' + query), null);
        assert.equal(disk.getItem('guolianmeng.local.play.v1'), 'keep');
    }
});

test('reset receipts can only target a local diagnostic server', () => {
    for (const target of ['https://example.com/reset-receipt', 'http://127.0.0.1:8768/other', 'invalid']) {
        const result = resetLocalPreview(storage([]), 'http://localhost:7456/?resetLocal=1&resetReport=' + encodeURIComponent(target));
        assert.equal(result.report, undefined); assert.equal(result.href, 'http://localhost:7456/');
    }
    const target = 'http://127.0.0.1:8768/reset-receipt';
    assert.equal(resetLocalPreview(storage([]), 'http://localhost:7456/?resetLocal=1&resetReport=' + encodeURIComponent(target)).report, target);
});
