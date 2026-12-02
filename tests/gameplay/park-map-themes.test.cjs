// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test = require('node:test');
const assert = require('node:assert/strict');
const { readParkProgress, parkAvailability } = require('../../temp/gameplay-tests/ui/gameplay/ParkMapThemes.js');
const { LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');

test('all parks are open from zero XP and show an open entrance', () => {
    for (const experience of [0, 540, 9180]) {
        for (const theme of ['fruit', 'forest', 'ocean']) {
            const park = parkAvailability(theme, { levels:{}, character:{experience} });
            assert.equal(park.open,true);assert.equal(park.hint,'已开放');
            assert.deepEqual(park.gardens,[true,true,true]);
        }
    }
});

test('map progress reads only the existing archive and rejects bad data without writing a replacement', () => {
    const reads = [];
    const storage = { getItem: key => { reads.push(key); return JSON.stringify({ schemaVersion: 1,
        levels: { 'fruit.intro.001': { clears: 2, bestScore: 100 }, 'custom.future.001': { clears: 1 } } }); },
        setItem: () => assert.fail('map must not write saves') };
    assert.deepEqual(readParkProgress(storage), { levels:{'fruit.intro.001':{clears:2}},character:{experience:0} });
    assert.deepEqual(reads, [LOCAL_PLAY_SAVE_KEY]);
    for (const raw of ['{bad', 'null', JSON.stringify({schemaVersion:1,levels:{},character:{experience:-1}}), '{"schemaVersion":2,"levels":{}}', '{"schemaVersion":1,"levels":[]}',
        '{"schemaVersion":1,"levels":{"fruit.intro.001":{"clears":-1}}}']) {
        assert.throws(() => readParkProgress({ getItem: () => raw }));
    }
    assert.throws(() => readParkProgress({ getItem: () => { throw Error('storage denied'); } }));
});
