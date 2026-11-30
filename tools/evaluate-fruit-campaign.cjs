#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const { evaluateCase } = require('./lib/fruit-evaluation-case.cjs');
const { evaluationIdentity } = require('./lib/fruit-evaluation-report.cjs');
const { FRUIT_FAMILIES_V10 } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { FRUIT_V10_NORMAL_MOVES, FRUIT_V10_ASSIST } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaignV10.js');

if (!isMainThread) {
    parentPort.on('message', job => {
        try { parentPort.postMessage({ index: job.index, row: evaluateCase(job) }); }
        catch (error) { parentPort.postMessage({ index: job.index, error: error.stack }); }
    });
} else {
    const arg = (name, fallback) => process.argv.find(value => value.startsWith('--' + name + '='))?.slice(name.length + 3) ?? fallback;
    const seeds = Number(arg('seeds', '32')), offset = Number(arg('offset', '0'));
    const strategy = arg('strategy', 'goals'), scope = arg('scope', 'full'), calibrate = process.argv.includes('--calibrate');
    const search = strategy === 'mcts' ? { iterations: Number(arg('iterations', '64')), depth: Number(arg('depth', '5')), candidates: 12, branches: 3 } : undefined;
    const jobs = Number(arg('jobs', String(Math.min(6, os.availableParallelism()))));
    if (!Number.isInteger(seeds) || seeds < 1 || seeds > 512 || !Number.isSafeInteger(offset) || offset < 0
        || !Number.isInteger(jobs) || jobs < 1 || jobs > 8 || !['goals', 'long', 'planning', 'mcts'].includes(strategy)
        || !['full', 'normal', 'representative', 'diagnostic'].includes(scope)
        || search && (!Number.isInteger(search.iterations) || search.iterations < 12 || search.iterations > 512
            || !Number.isInteger(search.depth) || search.depth < 1 || search.depth > 12)) throw Error('Invalid evaluation arguments');
    const tasks = [], tiers = ['intro', 'advanced', 'master'];
    const representatives = [
        ['collect', 'rest'], ['collect', 'normal'], ['crate', 'normal'], ['bridge', 'normal'], ['plant', 'normal'],
        ['ice', 'normal'], ['crate-bridge', 'normal'], ['crate-plant', 'hard'], ['ice-plant', 'normal'], ['ice-crate', 'hard'],
    ];
    const triples = FRUIT_FAMILIES_V10.filter(family => family.split('-').length === 3);
    for (let tierIndex = 0; tierIndex < tiers.length; tierIndex++) {
        const cases = scope === 'diagnostic' ? [['crate-plant', 'hard'], ['ice-plant', 'trial'], ['crate-bridge-plant', 'trial'], ['ice-crate-plant', 'trial']]
            : scope === 'representative' ? [...representatives,
            [triples[tierIndex % triples.length], 'normal'], [triples[(tierIndex + 2) % triples.length], 'trial']]
            : FRUIT_FAMILIES_V10.flatMap(family => (scope === 'normal' ? ['normal'] : ['rest', 'normal', 'hard', 'trial'])
                .filter(difficulty => difficulty !== 'rest' || family.split('-').length < 3).map(difficulty => [family, difficulty]));
        for (const [family, difficulty] of cases) tasks.push({ index: tasks.length, tier: tiers[tierIndex], family, difficulty,
            seeds, offset, strategy, calibrate, search });
    }
    const destination = path.resolve(arg('output', `temp/gameplay-checks/fruit-current/${calibrate ? 'training' : 'validation'}-${scope}-${strategy}-${offset}.json`));
    const rows = new Array(tasks.length), workers = [], started = Date.now(), identity = evaluationIdentity();
    fs.mkdirSync(path.dirname(destination), { recursive: true }); let cursor = 0, completed = 0, failed = false;
    const persist = complete => fs.writeFileSync(destination, JSON.stringify({ version: 10, humanRates: false, complete,
        identity, seedCount: seeds, offset, strategy, scope, calibrate, search: strategy === 'planning' ? { candidates: 12, samples: 4, depth: 3, branches: 3 } : search,
        parameters: { normalMoves: FRUIT_V10_NORMAL_MOVES, difficultyMoves: require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaignV10.js').FRUIT_V10_DIFFICULTY_MOVES, assist: FRUIT_V10_ASSIST },
        cases: rows.filter(Boolean), totalCases: tasks.length, seconds: +((Date.now() - started) / 1000).toFixed(2) }, null, 2) + '\n');
    const stop = () => { for (const worker of workers) void worker.terminate(); };
    persist(false);
    for (let index = 0; index < Math.min(jobs, tasks.length); index++) {
        const worker = new Worker(__filename); workers.push(worker);
        worker.on('message', result => {
            if (failed) return;
            if (result.error) { failed = true; persist(false); stop(); console.error(result.error); process.exitCode = 1; return; }
            rows[result.index] = result.row; completed++;
            if (completed % 6 === 0 || completed === tasks.length) {
                persist(completed === tasks.length);
                console.log(JSON.stringify({ strategy, completed, total: tasks.length, seconds: +((Date.now() - started) / 1000).toFixed(1) }));
            }
            if (completed === tasks.length) stop(); else if (cursor < tasks.length) worker.postMessage(tasks[cursor++]);
        });
        worker.on('error', error => { failed = true; persist(false); stop(); console.error(error); process.exitCode = 1; });
        worker.postMessage(tasks[cursor++]);
    }
}
