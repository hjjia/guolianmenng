const test = require('node:test'), assert = require('node:assert/strict');
const { routeFlowPath, routeFlowPartKey, splitSharedRouteSpans } = require('../../temp/gameplay-tests/ui/gameplay/RouteFlowGeometry');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
const same = (a, b) => { close(a.x, b.x); close(a.y, b.y); };
function continuous(path) {
    let travelled = 0;
    for (const [index, part] of path.parts.entries()) {
        assert.ok(part.length > 0);
        close(part.distance, travelled);
        if (index) same(path.parts[index - 1].to, part.from);
        travelled += part.length;
    }
    close(path.length, travelled);
}
test('a route crosses every tile boundary without per-tile cuts or restarted distance', () => {
    const points = Array.from({ length: 7 }, (_, index) => ({ x: 0, y: index * 100 }));
    const before = JSON.stringify(points), path = routeFlowPath(points, points.slice(1).map(() => false), 49);
    assert.equal(path.parts.length, 1); close(path.length, 600);
    same(path.parts[0].from, points[0]); same(path.parts[0].to, points[6]);
    assert.equal(JSON.stringify(points), before); continuous(path);
});
test('left and right turns join the same analytical circular arc used by the native material', () => {
    for (const turn of [-1, 1]) {
        const path = routeFlowPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: turn * 100 }], [false, false], 49);
        continuous(path);
        const corner = path.parts.find(part => part.kind === 'corner');
        assert.equal(corner.turn, turn); close(corner.radius, 49);
        same(corner.from, { x: corner.center.x, y: corner.center.y - turn * corner.radius });
        same(corner.to, { x: corner.center.x + corner.radius, y: corner.center.y });
        close(corner.length, 49 * Math.PI / 2);
    }
});
test('tight zigzags clamp the editor radius and never overlap adjoining straight spans', () => {
    const path = routeFlowPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 100 }], [true, true, true], 500);
    continuous(path);
    for (const corner of path.parts.filter(part => part.kind === 'corner')) close(corner.radius, 50);
});
test('blocked boundaries retain their metadata and shared irrigation prefixes reuse identical geometry', () => {
    const path = routeFlowPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }], [false, true], 49);
    continuous(path); assert.deepEqual(path.parts.map(part => part.open), [false, true]);
    const a = routeFlowPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], [false, false], 49);
    const b = routeFlowPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: -100 }], [false, false], 49);
    assert.equal(routeFlowPartKey(a.parts[0]), routeFlowPartKey(b.parts[0]));
});
test('a rescue trail merging into the middle of another straight shares exact nonoverlapping spans', () => {
    const a = routeFlowPath([{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 0, y: 200 }, { x: 0, y: 300 }], [true, true, true], 49);
    const b = routeFlowPath([{ x: -100, y: 100 }, { x: 0, y: 100 }, { x: 0, y: 200 }, { x: 0, y: 300 }], [true, true, true], 49);
    const [first, second] = splitSharedRouteSpans([a, b]);
    continuous(first); continuous(second);
    const keys = new Set(first.parts.map(routeFlowPartKey));
    const shared = second.parts.filter(part => keys.has(routeFlowPartKey(part)));
    close(shared.reduce((sum, part) => sum + part.length, 0), 151);
});
