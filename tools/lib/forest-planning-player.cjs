const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { reachableAnimals } = require('../../temp/gameplay-tests/gameplay/mechanics/forest/ForestTrailGraph.js');

/** Independent bounded player: does not call the game's hint or inspect its future random state. */
function forestCandidates(board, limit = 6) {
    const s = board.mechanic, v = s.devices, p = s.deviceProgress, cells = board.cells.filter(c => c.piece);
    const byId = new Map(board.cells.map(c => [c.id, c]));
    const edges = new Map(cells.map(c => [c.id, cells.filter(n => n.piece.kind === c.piece.kind && areAdjacent(board, c.id, n.id)).map(n => n.id)]));
    const unblocked = { ...board, cells: board.cells.map(c => ({ ...c, cover: undefined, obstacle: undefined })) };
    const routingState = s.vines ? {...s,vines:Object.fromEntries(Object.keys(s.vines).map(id=>[id,0]))} : s;
    const currentReach = reachableAnimals(unblocked, routingState);
    const switchNeeded = v?.gates && !currentReach.some(id => !s.rescued.includes(id));
    const weights = new Map(cells.map(c => [c.id, 1 + (c.cover?.kind === 'bramble' ? 18 : 0)
        + board.cells.filter(n => n.obstacle && (!s.vines || s.trails.includes(n.id)) && Math.abs(n.row - c.row) + Math.abs(n.col - c.col) === 1).length * 16
        + s.animals.filter(animal => s.vines?.[animal.id] > 0 && Math.abs(c.row-byId.get(animal.cell).row)+Math.abs(c.col-byId.get(animal.cell).col)===1).length * 40
        + (v?.mushroom && p.charge < v.mushroom.required && Math.abs(c.row - byId.get(v.mushroom.cell).row) + Math.abs(c.col - byId.get(v.mushroom.cell).col) === 1 ? 24 : 0)
        + (v?.log && !p.logFallen && v.log.supports.includes(c.id) && !p.supports.includes(c.id) ? 28 : 0)
        + (v?.gates && c.id === v.gates.button ? switchNeeded ? 45 : -60 : 0)
        + (v?.treasure && !p.treasureFound && Math.abs(c.row - byId.get(v.treasure.cell).row) + Math.abs(c.col - byId.get(v.treasure.cell).col) === 1 ? s.rescued.length === s.animals.length ? 12 : 1 : 0)]));
    const rows = [], seen = new Set(); let budget = 2400;
    function visit(path, weight) {
        if (--budget < 0) return;
        if (path.length >= 3) {
            const key = [...path].sort().join(',') + '/' + path[0];
            if (!seen.has(key)) { seen.add(key); rows.push({ path: [...path], value: weight + (path.length >= 6 ? 8 : 0) }); }
        }
        if (path.length >= 10) return;
        for (const id of edges.get(path[path.length - 1])) if (!path.includes(id)) visit([...path, id], weight + weights.get(id));
    }
    // Start near useful cells so the finite search budget does not privilege one corner.
    for (const c of [...cells].sort((a, b) => weights.get(b.id) - weights.get(a.id))) visit([c.id], weights.get(c.id));
    rows.sort((a, b) => b.value - a.value);
    const selected = [];
    for (const row of rows) {
        if (selected.some(path => path.filter(id => row.path.includes(id)).length / (path.length + row.path.length - path.filter(id => row.path.includes(id)).length) > .85)) continue;
        selected.push(row.path); if (selected.length === limit) break;
    }
    return selected;
}

function forestValue(board, definition) {
    const s = board.mechanic, p = s.deviceProgress, v = s.devices;
    const relevant = c => !s.vines || s.trails.includes(c.cell || c.id);
    const totalCover = definition.covers.reduce((sum, c) => sum + c.hp, 0), totalFence = definition.obstacles.filter(relevant).reduce((sum, c) => sum + c.hp, 0);
    const cover = board.cells.reduce((sum, c) => sum + (c.cover?.hp || 0), 0), fence = board.cells.filter(relevant).reduce((sum, c) => sum + (c.obstacle?.hp || 0), 0);
    let value = s.rescued.length * 220 + (totalCover - cover) * 22 + (totalFence - fence) * 24;
    value += s.animals.reduce((sum,a)=>sum+((a.vines||0)-(s.vines?.[a.id]||0))*80,0);
    if (v?.mushroom) value += p.charge * 32;
    if (v?.log) value += p.supports.length * 30 + Number(p.logFallen) * 30;
    if (board.bridgeRequired) value += Math.min(1, board.bridge.energy / board.bridge.threshold) * 70;
    if (v?.treasure) value += Number(p.treasureFound) * 4;
    if (v?.gates) {
        const routingState = s.vines ? {...s,vines:Object.fromEntries(Object.keys(s.vines).map(id=>[id,0]))} : s;
        const available = reachableAnimals({ ...board, cells: board.cells.map(c => ({ ...c, cover: undefined, obstacle: undefined })) }, routingState);
        value += available.filter(id => !s.rescued.includes(id)).length * 6;
    }
    value += board.cells.filter(c => c.piece?.effect).length * 5;
    return board.status === 'won' ? 10000 + board.steps * 5 : board.status === 'lost' ? value - 2000 : value;
}

function planForestConnection(board, definition, options = {}) {
    const paths = forestCandidates(board, options.candidates ?? 5), samples = options.samples ?? 2;
    let best = null, bestValue = -Infinity, simulations = 0;
    for (const path of paths) {
        let value = 0;
        for (let sample = 0; sample < samples; sample++) {
            const randomState = (0xF09 ^ Math.imul(board.turn + 1, 7919) ^ Math.imul(sample + 1, 104729)) >>> 0;
            const run = new LevelSession(definition, 0, { ...board, randomState });
            const result = run.submit(path); simulations++;
            if (!result.accepted) throw Error('Independent forest planner produced an illegal path: ' + result.reason);
            value += forestValue(run.snapshot(), definition);
        }
        if (value / samples > bestValue) { bestValue = value / samples; best = path; }
    }
    return { path: best, simulations, value: bestValue };
}
module.exports = { planForestConnection, forestCandidates, forestValue };
