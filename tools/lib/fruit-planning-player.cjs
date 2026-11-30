const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { specialLinkIndices } = require('../../temp/gameplay-tests/gameplay/systems/SpecialPieces.js');
const { fruitConnection } = require('./fruit-autoplay-v9.cjs');

function candidates(board, limit = 12) {
    const ranked = [], selected = [], seen = new Set();
    for (const strategy of ['goals', 'long']) {
        const rows = [];
        fruitConnection(board, strategy, { expansions: 320, maxLength: 32,
            candidate: (path, score) => rows.push({ path: [...path], score }) });
        rows.sort((first, second) => second.score - first.score);
        ranked.push(rows);
    }
    for (let rank = 0; rank < Math.max(...ranked.map(rows => rows.length)) && selected.length < limit; rank++) {
        for (const rows of ranked) {
            const row = rows[rank]; if (!row) continue;
            const key = [...row.path].sort().join(',') + '/' + specialLinkIndices(row.path.length).map(index => row.path[index]).join(',');
            if (seen.has(key)) continue; seen.add(key);
            const cells = new Set(row.path);
            if (selected.some(previous => {
                const shared = previous.filter(cell => cells.has(cell)).length;
                return shared / (previous.length + cells.size - shared) > .85;
            })) continue;
            selected.push(row.path); if (selected.length === limit) break;
        }
    }
    return selected;
}

function value(board, definition) {
    const goals = board.objectives.reduce((total, goal) => total + goal.remaining / goal.required, 0);
    const obstacleTotal = definition.obstacles?.reduce((total, obstacle) => total + obstacle.hp, 0) || 0;
    const coverTotal = definition.covers?.reduce((total, cover) => total + cover.hp, 0) || 0;
    const obstacles = board.cells.reduce((total, cell) => total + (cell.obstacle?.hp || 0), 0);
    const covers = board.cells.reduce((total, cell) => total + (cell.cover?.hp || 0), 0);
    const plants = board.mechanic?.kind === 'fruit-growth'
        ? board.mechanic.plants.reduce((total, plant) => total + 1 - plant.progress / plant.required, 0) : 0;
    const bridge = board.bridgeRequired && !board.bridge.activated ? 1 - board.bridge.energy / board.bridge.threshold : 0;
    const remaining = goals + (definition.clearCrates && obstacleTotal ? obstacles / obstacleTotal : 0)
        + (coverTotal ? covers / coverTotal * (definition.freezeIce && !definition.clearIce ? .12 : 1) : 0) + plants + bridge;
    const specials = board.cells.filter(cell => cell.piece?.effect).length;
    const score = -remaining * 150 + board.steps * 3 + specials * 9;
    return board.status === 'won' ? 10000 + board.steps * 15 : board.status === 'lost' ? score - 2000 : score;
}

function planFruitConnection(board, definition, options = {}) {
    const samples = options.samples ?? 4, depth = options.depth ?? 3;
    const roots = candidates(board, options.candidates ?? 12);
    let best = null, bestValue = -Infinity, simulations = 0;
    const transition = (state, path, randomState) => {
        const sample = { ...state, randomState };
        const game = new LevelSession(definition, 0, sample), result = game.submit(path); simulations++;
        if (!result.accepted) throw new Error('Planning generated an invalid path: ' + result.reason);
        return game.snapshot();
    };
    for (const root of roots) {
        let total = 0;
        for (let sample = 0; sample < samples; sample++) {
            const planningSeed = (0x6A09E667 ^ Math.imul(board.turn + 1, 7919) ^ Math.imul(sample + 1, 0x9E3779B1)) >>> 0;
            let state = transition(board, root, planningSeed);
            for (let step = 1; step < depth && state.status === 'ready'; step++) {
                const next = candidates(state, options.branches ?? 3);
                let chosen = null, chosenValue = -Infinity;
                for (const path of next) {
                    const after = transition(state, path, state.randomState), score = value(after, definition);
                    if (score > chosenValue) { chosenValue = score; chosen = after; }
                }
                if (!chosen) break; state = chosen;
            }
            total += value(state, definition);
        }
        if (total / samples > bestValue) { bestValue = total / samples; best = root; }
    }
    return { path: best, simulations, candidates: roots.length, samples, depth, value: bestValue };
}

module.exports = { planFruitConnection, fruitPlanningCandidates: candidates, fruitPlanningValue: value };
