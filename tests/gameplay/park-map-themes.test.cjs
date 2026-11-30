// Exercise earned progression with the default playtest bypass disabled.
require('../../temp/gameplay-tests/gameplay/levels/WorldCatalog.js').GARDEN_PLAYTEST.unlockAll = false;
const test = require('node:test');
const assert = require('node:assert/strict');
const { readParkProgress, parkAvailability } = require('../../temp/gameplay-tests/ui/gameplay/ParkMapThemes.js');
const { LOCAL_PLAY_SAVE_KEY } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');

test('park visibility and hints follow explorer XP independently of clear counts', () => {
    assert.deepEqual(readParkProgress({ getItem: () => '' }), { levels: {} });
    const progress = readParkProgress({ getItem: () => null });
    assert.deepEqual(parkAvailability('fruit', progress).gardens, [true, true, true]);
    assert.equal(parkAvailability('forest', progress).open, false);
    assert.equal(parkAvailability('forest', progress).hint, '8888金币解锁，或探险10级免费开放');
    assert.equal(parkAvailability('ocean', progress).hint, '18888金币解锁，或探险18级免费开放');
    for(const [level, fruit, forest, ocean] of [[6,[true,true,true],[false,false,false],[false,false,false]],
        [10,[true,true,true],[true,true,true],[false,false,false]], [17,[true,true,true],[true,true,true],[false,false,false]],
        [18,[true,true,true],[true,true,true],[true,true,true]],
        [56,[true,true,true],[true,true,true],[true,true,true]], [76,[true,true,true],[true,true,true],[true,true,true]]]){
        progress.character={experience:30*level*(level-1)};
        assert.deepEqual(parkAvailability('fruit',progress).gardens,fruit);
        assert.deepEqual(parkAvailability('forest',progress).gardens,forest);
        assert.deepEqual(parkAvailability('ocean',progress).gardens,ocean);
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
