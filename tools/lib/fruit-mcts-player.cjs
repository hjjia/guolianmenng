const { LevelSession } = require('../../temp/gameplay-tests/gameplay/LevelSession.js');
const { fruitPlanningCandidates, fruitPlanningValue } = require('./fruit-planning-player.cjs');

function visibleKey(board) {
    const { randomState, ...visible } = board;
    return JSON.stringify(visible);
}
function mctsFruitConnection(board, definition, options = {}) {
    const iterations = options.iterations ?? 64, depth = options.depth ?? 5, exploration = options.exploration ?? .45;
    const rootLimit = options.candidates ?? 12, branches = options.branches ?? 3;
    if (!Number.isInteger(iterations) || iterations < rootLimit || !Number.isInteger(depth) || depth < 1 || depth > 12) throw Error('Invalid MCTS budget');
    const nodes = new Map(); let simulations = 0;
    const nodeFor = (state, limit) => {
        const key = visibleKey(state);
        if (!nodes.has(key)) nodes.set(key, { visits: 0, actions: fruitPlanningCandidates(state, limit).map(path => ({ path, visits: 0, total: 0 })) });
        return nodes.get(key);
    };
    const transition = (state, path, seed) => {
        const game = new LevelSession(definition, 0, { ...state, randomState: seed >>> 0 });
        if (!game.submit(path).accepted) throw Error('Invalid MCTS action');
        simulations++; return game.snapshot();
    };
    const root = nodeFor(board, rootLimit), initial = fruitPlanningValue(board, definition);
    for (const action of root.actions) {
        const after = transition(board, action.path, 0x6A09E667);
        if (after.status === 'won') return { path: action.path, simulations, candidates: root.actions.length, iterations: 0, depth, value: 1 };
    }
    for (let iteration = 0; iteration < iterations; iteration++) {
        let state = board; const trail = [];
        for (let step = 0; step < depth && state.status === 'ready'; step++) {
            const node = step === 0 ? root : nodeFor(state, branches);
            if (!node.actions.length) break;
            let action = node.actions.find(item => !item.visits);
            if (!action) action = node.actions.reduce((best, item) => {
                const ucb = candidate => candidate.total / candidate.visits
                    + exploration * Math.sqrt(Math.log(node.visits + 1) / candidate.visits);
                return ucb(item) > ucb(best) ? item : best;
            });
            // Sample a separate future on each traversal; never inspect the actual game's hidden refill state.
            const seed = (0xBB67AE85 ^ Math.imul(board.turn + 1, 7919) ^ Math.imul(iteration + 1, 0x9E3779B1) ^ Math.imul(step + 1, 104729)) >>> 0;
            state = transition(state, action.path, seed); trail.push({ node, action });
        }
        const gain = (fruitPlanningValue(state, definition) - initial) / 1000;
        const reward = state.status === 'won' ? 1 : state.status === 'lost' ? -.5 + Math.min(.4, gain)
            : Math.max(-.45, Math.min(.7, gain));
        for (const { node, action } of trail) { node.visits++; action.visits++; action.total += reward; }
    }
    const chosen = root.actions.reduce((best, action) => action.total / Math.max(1, action.visits) > best.total / Math.max(1, best.visits) ? action : best, root.actions[0]);
    return { path: chosen?.path || null, simulations, candidates: root.actions.length, iterations, depth,
        value: chosen ? chosen.total / Math.max(1, chosen.visits) : null,
        rootVisits: root.actions.map(action => ({ path: action.path, visits: action.visits, mean: action.total / Math.max(1, action.visits) })) };
}
module.exports = { mctsFruitConnection };
