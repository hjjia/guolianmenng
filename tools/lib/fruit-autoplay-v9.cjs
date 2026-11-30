const { planSpecialClear } = require('../../temp/gameplay-tests/gameplay/systems/SpecialPieces.js');
const { areAdjacent } = require('../../temp/gameplay-tests/gameplay/systems/BoardTopology.js');

function fruitConnection(board, strategy = 'goals', options = {}) {
    const cells = board.cells.filter(cell => cell.active && cell.piece);
    const byId = new Map(cells.map(cell => [cell.id, cell]));
    const edges = new Map(cells.map(cell => [cell.id, cells.filter(other => other !== cell
        && other.piece.kind === cell.piece.kind && areAdjacent(board, cell.id, other.id)).map(other => other.id)]));
    const plants = board.mechanic?.kind === 'fruit-growth' ? board.mechanic.plants.filter(plant => !plant.mature) : [];
    const obstacles = board.cells.filter(cell => cell.obstacle);
    let best = null, bestScore = -Infinity;
    const seen = new Set();
    const score = path => {
        const key = [...path].sort().join(',');
        if (seen.has(key)) return;
        seen.add(key);
        const resolved = path.some(id => byId.get(id).piece.effect) ? planSpecialClear(board, path, []) : null;
        const cleared = (resolved?.cleared || path).map(id => byId.get(id));
        let progress = 0;
        for (const goal of board.objectives) progress += Math.min(goal.remaining, cleared.filter(cell => cell.piece.kind === goal.kind).length) * 2;
        for (const plant of plants) {
            const anchor = board.cells.find(cell => cell.id === plant.cell);
            const hits = cleared.filter(cell => cell.piece.kind === plant.nutrient
                && Math.abs(cell.row - anchor.row) + Math.abs(cell.col - anchor.col) === 1).length;
            const gain = board.mechanic.feeding === 'per-move' ? Math.min(1, hits) : hits;
            progress += Math.min(plant.required - plant.progress, gain) * 15 + (plant.progress + gain >= plant.required ? 12 : 0);
        }
        for (const obstacle of obstacles) if (resolved?.obstacleHits.includes(obstacle.id)
            || cleared.some(cell => Math.abs(cell.row - obstacle.row) + Math.abs(cell.col - obstacle.col) === 1))
            progress += (obstacle.obstacle.hp === 1 ? 10 : 7) * (board.freezeIce && !board.crateObjective ? .2 : 1);
        for (const cell of cleared) if (cell.cover) progress += cell.cover.hp === 1 ? 10 : 7;
        if (board.freezeIce) for (const ice of board.cells.filter(c => c.cover?.kind === 'ice'))
            if (resolved?.coverHits.includes(ice.id) || cleared.some(c => Math.abs(c.row - ice.row) + Math.abs(c.col - ice.col) === 1))
                progress += board.iceObjective ? 10 : 1.5;
        if (board.bridgeRequired && !board.bridge.activated) progress += Math.min(board.bridge.threshold - board.bridge.energy,
            path.length >= 10 ? 3 : path.length >= 6 ? 2 : 1) * 7;
        const special = path.length >= 6 ? 4 + Math.floor((path.length - 6) / 4) * 3 : 0;
        const value = strategy === 'long' ? path.length * 2 + cleared.length * .4 + special + progress * .2
            : path.length * .45 + cleared.length * .3 + special + progress;
        options.candidate?.(path, value);
        if (value > bestScore) { bestScore = value; best = [...path]; }
    };
    for (const start of cells) {
        let budget = options.expansions ?? 80;
        const walk = path => {
            if (--budget < 0) return;
            if (path.length >= 3) score(path);
            if (path.length >= (options.maxLength ?? 24)) return;
            for (const next of edges.get(path[path.length - 1])) if (!path.includes(next)) walk([...path, next]);
        };
        walk([start.id]);
    }
    return best;
}

module.exports = { fruitConnection };
