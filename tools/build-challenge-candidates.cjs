/** Offline qualification: fixed boards, independent visible-state policies, reproducible winning traces. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const { spawnSync } = require('node:child_process');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { generateGardenLevel } = require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { expandChallengeCandidate } = require('../temp/gameplay-tests/gameplay/levels/ChallengeCandidates.js');
const { FRUIT_FAMILIES_V10 } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { fruitConnection } = require('./lib/fruit-autoplay-v9.cjs');
const { planFruitConnection } = require('./lib/fruit-planning-player.cjs');
const { planForestConnection, forestCandidates } = require('./lib/forest-planning-player.cjs');
const { mechanicConnection } = require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const { areAdjacent } = require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const output = path.resolve('temp/challenge-candidates');
const FRUIT_BITS = { crate: 1, bridge: 2, plant: 4, ice: 32 };
const FOREST = ['bridge', 'mushroom', 'gates', 'log', 'treasure'];
const OCEAN = ['reef', 'shell', 'tide', 'bubble', 'coral'];
function published(file) {
    const result = spawnSync('git', ['show', 'HEAD:' + file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return result.status === 0 ? result.stdout : undefined;
}
function families(world) {
    if (world === 'fruit') return [...FRUIT_FAMILIES_V10];
    const names = world === 'pet' ? FOREST : OCEAN, result = [];
    for (let mask = 1; mask < 32; mask++) {
        const items = names.filter((_, i) => mask & (1 << i));
        if (items.length > 3 || world === 'ocean' && items.includes('bubble') && items.includes('coral')) continue;
        result.push(items.join('-'));
    }
    if (world === 'pet') result.push('');
    return result;
}
function spec(job, attempt) {
    const { world, family, difficulty, familyIndex } = job;
    const high = difficulty !== 'normal', route = world === 'pet' ? difficulty === 'trial' ? 'long' : high ? ['bend', 'long'][attempt % 2] : ['short', 'bend'][attempt % 2]
        : family.includes('bubble') ? 'long' : family.includes('coral') ? high && attempt % 2 ? 'dual' : 'bend'
        : difficulty === 'trial' ? ['long', 'dual'][attempt % 2] : ['bend', 'long', 'dual'][attempt % 3];
    const seed = (Number(job.contentVersion || '20261119') ^ Math.imul(familyIndex + 1, 104729) ^ Math.imul(attempt + 1, 0x9e3779b1)
        ^ { fruit: 0xf011, pet: 0xf100, ocean: 0x0ce9 }[world] ^ { normal: 1, hard: 2, trial: 3 }[difficulty]) >>> 0;
    let learned = world === 'fruit' ? family.split('-').reduce((m, p) => m | (FRUIT_BITS[p] || 0), 0)
        : world === 'pet' ? family.split('-').filter(Boolean).reduce((m, p) => m | (1 << FOREST.indexOf(p)), 0) : 0;
    if (world === 'fruit' && attempt % 3 === 2) learned |= (family.includes('crate') ? 16 : 0) | (family.includes('ice') ? 64 : 0) | (family.includes('plant') ? 8 : 0);
    if (job.focus) learned |= { dual: 8, reinforced: 16, 'double-ice': 64 }[job.focus];
    let shape = (attempt * 7 + familyIndex * 5 + { normal: 0, hard: 3, trial: 6 }[difficulty]) % 18;
    if (job.colors) shape = shape - shape % 3 + 2;
    return { id: `${world}-${job.contentVersion || '20261119'}-${family}-${difficulty}-${attempt}${job.colors ? '-7' : ''}${job.focus ? '-' + job.focus : ''}`, world, difficulty, seed,
        shape, ...(job.colors ? { colors: 7 } : {}),
        ...(job.focus ? { focus: job.focus } : {}),
        family, ...(world !== 'fruit' ? { route } : {}), symmetry: (attempt + familyIndex) % 4,
        ...(world === 'pet' && !family.includes('gates') && attempt % 3 === 2 ? { rescues: 2 } : {}),
        pressure: world === 'fruit' ? attempt % 3 : [1, 4, 8][attempt % 3], learned, steps: 48 };
}
function play(candidate, policy, trace = false) {
    const base = generateGardenLevel(`chapter.${candidate.world}.intro`, 200);
    const level = expandChallengeCandidate(base, candidate), game = new LevelSession(level.board, level.seed), actions = [];
    while (game.snapshot().status === 'ready') {
        if (game.canFinishExploration()) { game.finishExploration(); actions.push(null); break; }
        const board = game.snapshot();
        const move = candidate.world === 'fruit' ? policy === 2 ? planFruitConnection(board, level.board, { candidates: 4, samples: 2, depth: 2, branches: 2 }).path : fruitConnection(board, policy === 0 ? 'goals' : 'long')
            : candidate.world === 'pet' ? policy === 0 ? planForestConnection(board, level.board, { candidates: 4, samples: 2 }).path : forestCandidates(board, 1)[0]
            : mechanicConnection(board, areAdjacent, policy === 0 ? 'mechanic' : 'longest');
        if (!move || !game.submit(move).accepted) throw Error('Invalid qualification action: ' + candidate.id);
        actions.push(move);
        if (!validateSnapshot(game.snapshot(), level.board)) throw Error('Invalid qualification snapshot: ' + candidate.id);
    }
    const b = game.snapshot();
    return { won: b.status === 'won', turns: b.turn, ...(trace ? { actions } : {}) };
}
function qualify(job) {
    const accepted = [], rejected = [], coverage = new Set();
    const coverAllGoals = job.world === 'fruit' && job.family === 'collect' && !job.colors;
    for (let attempt = 0; attempt < job.attempts && (accepted.length < job.count || coverAllGoals && coverage.size < 6); attempt++) {
        const candidate = spec(job, attempt), outcomes = [play(candidate, 0, true), play(candidate, 1, true)];
        const minimum = { normal: 6, hard: 8, trial: 11 }[job.difficulty];
        const max = { fruit: 28, pet: 28, ocean: 36 }[job.world];
        const first = Math.min(...outcomes.filter(o => o.won).map(o => o.turns));
        if (job.world === 'fruit' && first >= minimum && first + { normal: 3, hard: 2, trial: 1 }[job.difficulty] <= max) outcomes.push(play(candidate, 2, true));
        const wins = outcomes.filter(r => r.won).sort((a, b) => a.turns - b.turns);
        const turns = wins[0]?.turns;
        if (turns === undefined || turns < minimum || turns + { normal: 3, hard: 2, trial: 1 }[job.difficulty] > max) {
            rejected.push({ id: candidate.id, turns: turns ?? null, reason: turns === undefined ? 'no-reference-win' : turns < minimum ? 'too-short' : 'too-long' }); continue;
        }
        candidate.steps = turns + { normal: 3, hard: 2, trial: 1 }[job.difficulty];
        // Replay a winning trace under the exact shipping budget, not the 48-move diagnostic board.
        const level = expandChallengeCandidate(generateGardenLevel(`chapter.${job.world}.intro`, 200), candidate);
        const check = new LevelSession(level.board, candidate.seed);
        for (const action of wins[0].actions) {
            const result = action ? check.submit(action) : check.finishExploration();
            if (!result.accepted || !validateSnapshot(check.snapshot(), level.board)) throw Error('Reference replay failed: ' + candidate.id);
        }
        if (check.snapshot().status !== 'won') throw Error('Shipping budget is not supported by reference: ' + candidate.id);
        const definition = { ...level.board, id: 'canonical' };
        for (const goal of level.board.objectives) if (goal.kind !== 'blue') coverage.add(goal.kind);
        accepted.push({ candidate, reference: wins[0], policies: outcomes.map(({ actions, ...r }) => r), definitionSha256: hash(JSON.stringify(definition)) });
    }
    if (coverAllGoals && coverage.size < 6) throw Error('Collection candidates do not cover every discoverable slot: ' + job.difficulty);
    return { ...job, accepted, rejected };
}
if (!isMainThread) {
    try { parentPort.postMessage(qualify(workerData)); } catch (error) { throw error; }
} else (async () => {
    const arg = (name, fallback) => process.argv.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? fallback;
    const world = arg('world', 'fruit'), count = Number(arg('count', '2')), attempts = Number(arg('attempts', '18'));
    const contentVersion = arg('content-version', '20261119');
    if (!['fruit', 'pet', 'ocean'].includes(world) || !Number.isInteger(count) || count < 1 || !Number.isInteger(attempts) || attempts < count) throw Error('Invalid candidate build options');
    if (!/^\d{8}$/.test(contentVersion)) throw Error('Content version must be an eight-digit date.');
    fs.mkdirSync(output, { recursive: true });
    const jobs = families(world).flatMap((family, familyIndex) => ['normal', 'hard', 'trial'].map(difficulty => ({ world, family, familyIndex, difficulty, count: world === 'fruit' && family === 'collect' ? Math.max(6, count) : count, attempts })));
    if (world !== 'pet') for (const [familyIndex, family] of families(world).entries()) {
        if (world === 'fruit' ? family.includes('plant') : family.includes('bubble') || family.includes('coral')) continue;
        for (const difficulty of ['hard', 'trial']) jobs.push({ world, family, familyIndex, difficulty, count: 1, attempts, colors: 7 });
    }
    if (world === 'fruit') for (const [family, focus] of [['plant', 'dual'], ['crate', 'reinforced'], ['ice', 'double-ice']])
        jobs.push({ world, family, familyIndex: families(world).indexOf(family), difficulty: 'normal', count, attempts, focus });
    for (const job of jobs) job.contentVersion = contentVersion;
    let cursor = 0, completed = 0; const rows = [], started = Date.now();
    const run = async () => { while (cursor < jobs.length) {
        const job = jobs[cursor++];
        const row = await new Promise((resolve, reject) => { const worker = new Worker(__filename, { workerData: job });
            worker.on('message', resolve); worker.on('error', reject); worker.on('exit', code => { if (code) reject(Error('Qualification worker failed: ' + code)); }); });
        rows.push(row); completed++;
        fs.writeFileSync(path.join(output, world + '.partial.json'), JSON.stringify({ complete: completed === jobs.length, rows }));
        if (completed % 3 === 0 || completed === jobs.length) console.log(JSON.stringify({ world, completed, total: jobs.length,
            accepted: rows.reduce((s, r) => s + r.accepted.length, 0), seconds: Math.round((Date.now() - started) / 1000) }));
    }};
    await Promise.all([run(), run(), run(), run()]);
    rows.sort((a, b) => a.familyIndex - b.familyIndex || a.difficulty.localeCompare(b.difficulty));
    const report = { contentVersion, humanRates: false, futureRandomRead: false, hintUsed: false,
        note: 'Reference traces establish reproducible wins, not optimality or human completion rates. Policies vary decisions, never retry RNG.', rows };
    fs.writeFileSync(path.join(output, world + '.json'), JSON.stringify(report, null, 2) + '\n');
    let candidates = ['fruit', 'pet', 'ocean'].flatMap(w => {
        const file = path.join(output, w + '.json'); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)).rows.flatMap(r => r.accepted.map(a => a.candidate)) : [];
    });
    const dataFile = 'assets/scripts/gameplay/levels/ChallengeCandidateData.ts', pinned = published(dataFile);
    if (pinned) {
        const saved = JSON.parse(pinned.slice(pinned.indexOf('=') + 1).trim().replace(/;$/, ''));
        const next = new Map(saved.map(c => [c.id, c]));
        for (const c of candidates) {
            if (next.has(c.id) && JSON.stringify(next.get(c.id)) !== JSON.stringify(c)) throw Error('Published candidate inputs cannot change: ' + c.id + '. Use a new content version.');
            next.set(c.id, c);
        }
        candidates = Array.from(next.values());
    }
    const source = "import type { ChallengeCandidate } from './ChallengeCandidates';\n/** Offline qualified; published IDs and canonical inputs are immutable. */\nexport const CHALLENGE_CANDIDATES: readonly ChallengeCandidate[] = [\n" + candidates.map(c => '    ' + JSON.stringify(c)).join(',\n') + '\n];\n';
    const allReports = ['fruit', 'pet', 'ocean'].map(w => path.join(output, w + '.json'));
    let archiveSource;
    if (allReports.every(file => fs.existsSync(file))) {
        const archive = { contentVersion, humanRates: false,
            candidates: allReports.flatMap(file => JSON.parse(fs.readFileSync(file)).rows.flatMap(r => r.accepted)) };
        const savedArchive = published('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json');
        if (savedArchive) {
            const entries = new Map(JSON.parse(savedArchive).candidates.map(row => [row.candidate.id, row]));
            for (const row of archive.candidates) {
                if (entries.has(row.candidate.id) && entries.get(row.candidate.id).definitionSha256 !== row.definitionSha256)
                    throw Error('Published candidate definition cannot change: ' + row.candidate.id);
                entries.set(row.candidate.id, row);
            }
            archive.candidates = Array.from(entries.values());
        }
        archiveSource = JSON.stringify(archive) + '\n';
    }
    // Complete all published-content guards before changing either shipping artifact.
    fs.writeFileSync(dataFile, source);
    if (archiveSource) fs.writeFileSync('docs/game-renewal/inventory/challenge-candidates-2026-11-19.json', archiveSource);
    console.log(JSON.stringify({ world, candidates: candidates.filter(c => c.world === world).length,
        missingFamilies: rows.filter(r => !r.accepted.length).map(r => r.family + '/' + r.difficulty + (r.colors ? '/7' : '/6')) }));
})().catch(error => { console.error(error); process.exitCode = 1; });
