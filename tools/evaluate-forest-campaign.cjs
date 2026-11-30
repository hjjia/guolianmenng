#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const { forestLevel } = require('../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { forestRouteMetrics, forestMoveBudget, FOREST_V9_MOVE_OFFSETS, FOREST_V9_FAMILY_ALLOWANCES } = require('../temp/gameplay-tests/gameplay/levels/forest/ForestCampaignV9.js');
const { FOREST_MECHANICS } = require('../temp/gameplay-tests/gameplay/levels/forest/ForestStagePlanner.js');
const { generateGardenLevel } = require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { planForestConnection } = require('./lib/forest-planning-player.cjs');
const TIERS = ['intro', 'advanced', 'master'], DIFFICULTIES = ['rest', 'normal', 'hard', 'trial'];
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const clamp = n => Math.max(12, Math.min(28, n));

function cases() {
    const result = [];
    for (const tier of TIERS) for (const difficulty of DIFFICULTIES) {
        const routes = difficulty === 'rest' ? ['short'] : difficulty === 'trial' ? ['long'] : difficulty === 'hard' ? ['bend', 'long'] : ['short', 'bend'];
        for (const route of routes) for (let mask = 1; mask < 31; mask++) {
            const mechanics = FOREST_MECHANICS.filter((_, i) => mask & (1 << i));
            if (difficulty === 'rest' ? mechanics.length !== 1 : difficulty === 'trial' ? mechanics.length < 2 : mechanics.length < 2 || mechanics.length > 3) continue;
            const ordinal = 101 + mask, base = generateGardenLevel('chapter.pet.' + tier, ordinal);
            const forestPlan = { difficulty, route, symmetry: mask % 4, pressure: [1, 4, 8][mask % 3], mechanics };
            const ref = { version: 9, ordinal, layout: mask % 12, featureReady: 15, bridgeReady: true, forestPlan };
            const level = forestLevel(base, ref);
            result.push({ tier, difficulty, route, mask, ref, id: level.id, steps: level.board.steps, metrics: forestRouteMetrics(level.board.mechanic), definition: level.board });
        }
    }
    return result;
}

function evaluate(row, mode, seeds) {
    const definition = mode === 'fit' ? { ...row.definition, steps: 40 } : row.definition;
    const outcomes = []; let simulations = 0;
    for (let index = 0; index < seeds; index++) {
        const seedIndex = (mode === 'fit' ? 1024 : 32768) + index;
        const seed = (0xF090 ^ Math.imul(seedIndex, 0x9E3779B1) ^ Math.imul(row.mask, 7919)) >>> 0;
        const session = new LevelSession(definition, seed);
        while (session.snapshot().status === 'ready') {
            if (session.canFinishExploration()) { session.finishExploration(); break; }
            const next = planForestConnection(session.snapshot(), definition);
            simulations += next.simulations;
            if (!next.path || !session.submit(next.path).accepted) throw Error('Invalid forest simulation move');
            if (!validateSnapshot(session.snapshot(), definition)) throw Error('Invalid forest simulation snapshot');
        }
        const board = session.snapshot();
        outcomes.push({ seedIndex, seed, won: board.status === 'won', turns: board.turn,
            rescued: board.mechanic.rescued.length, treasure: !!board.mechanic.deviceProgress?.treasureFound });
    }
    const { definition: omitted, ...input } = row;
    return { ...input, definitionSha256: hash(JSON.stringify(definition)), outcomes, simulations };
}

if (!isMainThread) {
    try { for (const row of workerData.rows) parentPort.postMessage(evaluate(row, workerData.mode, workerData.seeds)); }
    catch (error) { throw error; }
} else (async () => {
    const mode = process.argv.includes('--fit') ? 'fit' : 'holdout';
    const seeds = Number(process.argv.find(arg => arg.startsWith('--seeds='))?.split('=')[1] || (mode === 'fit' ? 12 : 24));
    if (!Number.isInteger(seeds) || seeds < 1 || seeds > 256) throw Error('Invalid seed count');
    // Fit absolute offsets from the untuned recipe even when rerun after deployment.
    // These overrides live only in this diagnostic process and are restored before workers start.
    const savedOffsets = Object.fromEntries(Object.entries(FOREST_V9_MOVE_OFFSETS).map(([key, value]) => [key, [...value]]));
    const savedAllowances = Object.fromEntries(Object.entries(FOREST_V9_FAMILY_ALLOWANCES).map(([key, value]) => [key, [...value]]));
    let matrix;
    try {
        if (mode === 'fit') for (const values of [...Object.values(FOREST_V9_MOVE_OFFSETS), ...Object.values(FOREST_V9_FAMILY_ALLOWANCES)]) values.fill(0);
        matrix = cases();
    } finally {
        for (const [key, values] of Object.entries(savedOffsets)) FOREST_V9_MOVE_OFFSETS[key].splice(0, 3, ...values);
        for (const [key, values] of Object.entries(savedAllowances)) FOREST_V9_FAMILY_ALLOWANCES[key].splice(0, 3, ...values);
    }
    const rows = [], started = Date.now(), workers = 4;
    await Promise.all(Array.from({ length: workers }, (_, index) => new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: { rows: matrix.filter((_, i) => i % workers === index), mode, seeds } });
        worker.on('message', row => rows.push(row)); worker.on('error', reject);
        worker.on('exit', code => code === 0 ? resolve() : reject(Error('Forest worker exited ' + code)));
    })));
    rows.sort((a, b) => matrix.findIndex(row => row.id === a.id && row.difficulty === a.difficulty && row.route === a.route) - matrix.findIndex(row => row.id === b.id && row.difficulty === b.difficulty && row.route === b.route));
    const targets = { rest: [.95, .92, .90], normal: [.80, .72, .64], hard: [.65, .57, .50], trial: [.50, .45, .40] };
    const offsets = {}, allowances = {}, summary = [];
    const minimumRates = { rest: .80, normal: .50, hard: .35, trial: .30 };
    const familyKey = row => `${row.difficulty}/${row.route}/${row.ref.forestPlan.mechanics.join('-')}`;
    for (const difficulty of DIFFICULTIES) {
        offsets[difficulty] = [];
        for (const [rank, tier] of TIERS.entries()) {
            const group = rows.filter(row => row.tier === tier && row.difficulty === difficulty);
            const runs = group.reduce((sum, row) => sum + row.outcomes.length, 0);
            if (mode === 'fit') {
                const candidates = Array.from({ length: 25 }, (_, i) => i - 12).map(offset => {
                    const bonuses = {};
                    const wins = group.reduce((sum, row) => {
                        const turns = row.outcomes.filter(o => o.won).map(o => o.turns).sort((a, b) => a - b);
                        const required = turns[Math.ceil(row.outcomes.length * minimumRates[difficulty]) - 1] || 28;
                        const budget = forestMoveBudget(row.steps, row.ref.forestPlan, rank, offset, 0), bonus = Math.max(0, required - budget);
                        bonuses[familyKey(row)] = bonus;
                        return sum + row.outcomes.filter(o => o.won && o.turns <= clamp(budget + bonus)).length;
                    }, 0);
                    return { offset, rate: wins / runs, bonuses };
                }).sort((a, b) => Math.abs(a.rate - targets[difficulty][rank]) - Math.abs(b.rate - targets[difficulty][rank]) || Math.abs(a.offset) - Math.abs(b.offset));
                offsets[difficulty].push(candidates[0].offset);
                for (const [key, bonus] of Object.entries(candidates[0].bonuses)) if (bonus) {
                    allowances[key] ||= [0, 0, 0]; allowances[key][rank] = bonus;
                }
            }
            const wins = group.reduce((sum, row) => sum + row.outcomes.filter(o => o.won).length, 0);
            summary.push({ tier, difficulty, cases: group.length, runs, wins, rate: +(wins / runs).toFixed(4), target: targets[difficulty][rank] });
        }
    }
    const sources = ['assets/scripts/gameplay/levels/forest/ForestCampaignV9.ts', 'assets/scripts/gameplay/levels/forest/ForestStagePlanner.ts',
        'assets/scripts/gameplay/levels/CampaignRhythm.ts', 'tools/lib/forest-planning-player.cjs', 'tools/evaluate-forest-campaign.cjs'];
    const report = { version: 1, mode, note: 'Independent bounded legal-path planner, 5 candidates × 2 sampled future states. No hints, boosters, ads or actual future RNG. Synthetic matrix rates are not human completion rates.',
        seedRange: [mode === 'fit' ? 1024 : 32768, (mode === 'fit' ? 1024 : 32768) + seeds - 1],
        fitBudget: mode === 'fit' ? 40 : undefined, fittingWithCalibrationDisabled: mode === 'fit',
        moveOffsets: mode === 'fit' ? Object.fromEntries(DIFFICULTIES.map(key => [key, [0, 0, 0]])) : FOREST_V9_MOVE_OFFSETS,
        familyAllowances: mode === 'fit' ? {} : FOREST_V9_FAMILY_ALLOWANCES,
        proposedOffsets: mode === 'fit' ? offsets : undefined, proposedAllowances: mode === 'fit' ? allowances : undefined, minimumFitRates: minimumRates,
        sources: Object.fromEntries(sources.map(file => [file, hash(fs.readFileSync(file))])), summary, rows, elapsedSeconds: +((Date.now() - started) / 1000).toFixed(1) };
    const output = 'docs/game-renewal/inventory/forest-v9-' + mode + '.json';
    fs.writeFileSync(output, JSON.stringify(report) + '\n');
    console.log(JSON.stringify({ output, cases: rows.length, runs: rows.length * seeds, elapsedSeconds: report.elapsedSeconds, proposedOffsets: report.proposedOffsets, summary }, null, 2));
    if (mode === 'holdout' && rows.some(row => !row.outcomes.some(o => o.won))) {
        console.error('At least one forest case had zero wins; inspect and retune before delivery.'); process.exitCode = 1;
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
