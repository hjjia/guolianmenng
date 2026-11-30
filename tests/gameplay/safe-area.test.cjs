const { test } = require('node:test'), assert = require('node:assert/strict');
const { screenInsets } = require('../../temp/gameplay-tests/ui/gameplay/SafeAreaGeometry.js');

test('safe area converts the WeChat capsule from window pixels without applying device pixel ratio twice', () => {
    const size = { width: 720, height: 844 * 720 / 390 };
    const safe = { x: 0, y: 34 * 720 / 390, width: 720, height: 763 * 720 / 390 };
    const insets = screenInsets(size, safe, { width: 390, height: 844 }, { bottom: 76, height: 32 });
    assert.equal(insets.top, 78 * 720 / 390);
    assert.equal(insets.bottom, safe.y);
    assert.equal(insets.left, 0); assert.equal(insets.right, 0);
});

test('capsule clearance never reduces a larger notch inset, and unavailable capsule data falls back to the safe area', () => {
    const size = { width: 720, height: 1280 }, safe = { x: 24, y: 50, width: 680, height: 1070 };
    const expected = { top: 160, bottom: 50, left: 24, right: 16 };
    assert.deepEqual(screenInsets(size, safe, { width: 360, height: 640 }, { bottom: 60, height: 32 }), expected);
    for (const capsule of [undefined, { bottom: 0, height: 0 }, { bottom: 900, height: 32 }])
        assert.deepEqual(screenInsets(size, safe, { width: 360, height: 640 }, capsule), expected);
    assert.deepEqual(screenInsets(size, { x: 0, y: 0, ...size }), { top: 0, bottom: 0, left: 0, right: 0 });
});
