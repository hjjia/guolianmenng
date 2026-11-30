/** Bounded legal-path search for diagnostics; understands rescue routes and pearl gravity. */
function mechanicConnection(board, adjacent, policy = 'mechanic') {
    if (board.mechanic?.kind === 'forest-rescue' && (board.mechanic.devices || board.bridge.energyMode === 'target-pieces') && policy !== 'longest') return require('../../../temp/gameplay-tests/gameplay/mechanics/forest/ForestRescueHints.js').forestRescueHint(board);
    const cells = board.cells.filter(c => c.active && c.piece), byId = new Map(board.cells.map(c => [c.id, c]));
    const edges = new Map(cells.map(c => [c.id, cells.filter(n => n.piece.kind === c.piece.kind && adjacent(board, c.id, n.id)).map(n => n.id)]));
    const cargo = board.cells.filter(c => c.cargo), pendingRescue = board.mechanic?.kind === 'forest-rescue'
        && board.mechanic.rescued.length < board.mechanic.animals.length;
    const routeWeights = new Map();
    if (board.mechanic?.kind === 'ocean-delivery' && board.mechanic.routes) for (const p of cargo) {
        const route = board.mechanic.routes.find(r => r.pearl === p.cargo).cells;
        route.slice(route.indexOf(p.id) + 1).forEach((id, offset) => routeWeights.set(id, Math.max(routeWeights.get(id) || 0, 50 / (offset + 1))));
    }
    let budget = 4000, best = null, bestScore = -Infinity;
    function score(path) {
        const queue = [...path], seen = new Set();
        for (let i = 0; i < queue.length; i++) {
            const c = byId.get(queue[i]); if (!c?.piece || seen.has(c.id)) continue; seen.add(c.id);
            const e = c.piece.effect; if (!e) continue;
            for (const n of cells) { const r = Math.abs(n.row - c.row), col = Math.abs(n.col - c.col);
                if (e === 'horizontal' ? r === 0 : e === 'vertical' ? col === 0 : e === 'cross' ? r === 0 || col === 0 : r + col <= 2) queue.push(n.id); }
        }
        const cleared = Array.from(seen).map(id => byId.get(id));
        let value = cleared.length * .7 + (path.length >= 6 ? 6 : 0);
        if (policy === 'longest') return value;
        if (board.mechanic?.kind === 'ocean-delivery') for (const coral of board.mechanic.corals || []) {
            if (board.mechanic.coralProgress[coral.id] >= coral.opens.length) continue;
            const anchor = byId.get(coral.cell);
            if (cleared.some(c => c.piece.kind === coral.nutrient && Math.abs(c.row-anchor.row)+Math.abs(c.col-anchor.col) === 1)) value += 85;
            if (cleared.some(c => c.piece.kind === coral.nutrient)) value += path.length;
        }
        for (const goal of board.objectives) value += Math.min(goal.remaining, cleared.filter(c => c.piece.kind === goal.kind).length) * 2;
        for (const fence of board.cells.filter(c => c.obstacle)) if (cleared.some(c => Math.abs(c.row - fence.row) + Math.abs(c.col - fence.col) === 1))
            value += routeWeights.size ? (routeWeights.get(fence.id) || 0) + (board.crateObjective ? 12 : 2) : pendingRescue ? 25 : cargo.some(p => p.col === fence.col && p.row > fence.row) ? 30 : 2;
        if (routeWeights.size) {
            for (const c of cleared) value += routeWeights.get(c.id) || 0;
            if (cleared.length >= 4 && board.mechanic.bubbles?.some(b => board.mechanic.charges[b.id] < b.required)) value += 60;
        }
        else for (const p of cargo) for (const c of cleared) if (c.col === p.col && c.row < p.row) {
            const blocked = board.cells.some(n => n.col === p.col && n.row > c.row && n.row < p.row && (!n.active || n.obstacle));
            value += blocked ? 1 : 17;
        }
        for (const c of cleared) if (c.cover) value += c.cover.hp === 1 ? 14 : 9;
        return value;
    }
    function walk(path) {
        if (--budget < 0) return;
        if (path.length >= 3) { const value = score(path); if (value > bestScore) { bestScore = value; best = [...path]; } }
        if (path.length >= 10) return;
        for (const id of edges.get(path[path.length - 1])) if (!path.includes(id)) walk([...path, id]);
    }
    for (const c of cells) walk([c.id]);
    return best;
}
module.exports = { mechanicConnection };
