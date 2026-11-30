/** Qualify geometry-first forest content; never rewrite historical companion candidates. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { execFileSync } = require('node:child_process');
const compiled = '../temp/gameplay-tests/';
const { constructCompanionLevel, COMPANION_MARGINS, COMPANION_MAX_STEPS } = require(compiled + 'gameplay/levels/CompanionCandidates.js');
const { generateGardenLevel } = require(compiled + 'gameplay/levels/InfiniteGardenLevels.js');
const { LevelSession, validateSnapshot } = require(compiled + 'gameplay/LevelSession.js');
const { forestCandidates } = require('./lib/forest-planning-player.cjs');
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const base = generateGardenLevel('chapter.pet.intro', 200);
function play(candidate, policy) {
    const level = constructCompanionLevel(base, candidate), game = new LevelSession(level.board, candidate.seed), actions = [];
    while (game.snapshot().status === 'ready') {
        if (game.canFinishExploration()) { game.finishExploration(); actions.push(null); break; }
        const paths = forestCandidates(game.snapshot(), policy ? 3 : 1), move = paths[Math.min(policy, paths.length - 1)];
        if (!move || !game.submit(move).accepted) throw Error('Invalid forest qualification action.');
        actions.push(move);
        if (!validateSnapshot(game.snapshot(), level.board)) throw Error('Invalid forest qualification snapshot.');
    }
    return { won: game.snapshot().status === 'won', turns: game.snapshot().turn, actions };
}
function qualify(job) {
    const accepted = [], rejected = [];
    for (let attempt = 0; attempt < 240 && accepted.length < job.count; attempt++) {
        const { features, difficulty, colors, family } = job;
        const forestShape = (family + accepted.length) % 6;
        const seed = (20261124 ^ Math.imul(family + 1, 104729) ^ Math.imul(attempt + 1, 0x9e3779b1)
            ^ Math.imul(colors, 7919) ^ { normal: 1, hard: 2, trial: 3 }[difficulty]) >>> 0;
        const candidate = { id: `pet-${job.rescue ? 'rescue1' : job.rocks ? 'rock1' : 'layout1'}-${family}-${difficulty}-${colors}-${forestShape}-${attempt}`, world: 'pet',
            features, difficulty, colors, forestShape, seed, steps: 36,
            ...(job.rocks ? { forestRocks: true } : {}),
            ...(job.rescue ? { forestRescue: true } : {}),
            route: difficulty === 'normal' ? ['short', 'bend'][attempt % 2] : difficulty === 'hard' ? ['bend', 'long'][attempt % 2] : 'long',
            symmetry: attempt % 4, pressure: difficulty === 'normal' || !accepted.length ? 0 : 1,
            ...(!features.includes('gates') && features.length >= 2 && attempt % 3 === 2 ? { rescues: 2 } : {}) };
        const outcomes = [play(candidate, 0), play(candidate, 1)];
        const best = outcomes.filter(result => result.won).sort((a, b) => a.turns - b.turns)[0];
        const minimum = difficulty === 'hard' ? 7 : difficulty === 'trial' ? 9 : colors === 5 ? 3 : 5;
        if (!best || best.turns < minimum || best.turns + COMPANION_MARGINS[difficulty] > COMPANION_MAX_STEPS) {
            rejected.push({ attempt, turns: best?.turns }); continue;
        }
        candidate.steps = best.turns + COMPANION_MARGINS[difficulty];
        const level = constructCompanionLevel(base, candidate), game = new LevelSession(level.board, seed);
        for (const action of best.actions) {
            if (!(action ? game.submit(action) : game.finishExploration()).accepted || !validateSnapshot(game.snapshot(), level.board))
                throw Error('Forest budget replay failed: ' + candidate.id);
        }
        if (game.snapshot().status !== 'won') throw Error('Forest reference did not finish.');
        accepted.push({ candidate, reference: best, policies: outcomes.map(({ actions, ...result }) => result),
            definitionSha256: hash({ ...level.board, id: 'canonical' }) });
    }
    if (accepted.length !== job.count) throw Error('Missing qualified forest family: ' + JSON.stringify({ job, accepted: accepted.length, rejected: rejected.slice(-4) }));
    return { ...job, accepted, rejected };
}
if (!isMainThread) parentPort.postMessage(qualify(workerData));
else (async () => {
    const rescue = process.argv.includes('--rescue'), rocks = rescue || process.argv.includes('--rocks');
    const names = ['bridge', 'mushroom', 'gates', 'log', 'treasure'], jobs = [];
    for (let family = 0; family < 32; family++) {
        const features = names.filter((_, index) => family & (1 << index));
        if (features.length > 3) continue;
        if (features.length <= 1) jobs.push({ family, features, difficulty: 'normal', colors: 5, count: features.length ? 3 : 6, rocks, rescue });
        for (const difficulty of ['normal', 'hard', 'trial']) for (const colors of difficulty === 'normal' ? [6] : [6, 7])
            jobs.push({ family, features, difficulty, colors, count: 2, rocks, rescue });
    }
    const key = hash([rocks, rescue, fs.readFileSync(__filename, 'utf8'),
        fs.readFileSync('assets/scripts/gameplay/levels/forest/ForestRescueLevels.ts', 'utf8'),
        fs.readFileSync('assets/scripts/gameplay/mechanics/forest/ForestRescueVines.ts', 'utf8'),
        fs.readFileSync('assets/scripts/gameplay/mechanics/forest/ForestRescueRules.ts', 'utf8'),
        fs.readFileSync('tools/lib/forest-planning-player.cjs', 'utf8'),
        fs.readFileSync('assets/scripts/gameplay/levels/forest/ForestBoardGenerator.ts', 'utf8'),
        fs.readFileSync('assets/scripts/gameplay/levels/forest/ForestRockLevels.ts', 'utf8'),
        fs.readFileSync('assets/scripts/gameplay/LevelSession.ts', 'utf8'),
        fs.readFileSync('assets/scripts/gameplay/systems/BoardTopology.ts', 'utf8')]).slice(0, 12);
    const cache = 'temp/forest-layout-qualification-' + key;
    fs.mkdirSync(cache, { recursive: true });
    const rows = [], started = Date.now(); let cursor = 0;
    async function run() {
        while (cursor < jobs.length) {
            const job = jobs[cursor++], file = path.join(cache, `${job.family}-${job.difficulty}-${job.colors}.json`);
            let row;
            if (fs.existsSync(file)) row = JSON.parse(fs.readFileSync(file));
            else {
                row = await new Promise((resolve, reject) => {
                    const worker = new Worker(__filename, { workerData: job });
                    worker.on('message', resolve); worker.on('error', reject);
                    worker.on('exit', code => { if (code) reject(Error('Forest qualification worker failed.')); });
                });
                fs.writeFileSync(file, JSON.stringify(row));
            }
            rows.push(row);
            if (rows.length % 5 === 0 || rows.length === jobs.length) console.log(JSON.stringify({ complete: rows.length, total: jobs.length,
                accepted: rows.reduce((count, row) => count + row.accepted.length, 0), seconds: Math.round((Date.now() - started) / 1000) }));
        }
    }
    await Promise.all([run(), run(), run(), run()]);
    rows.sort((a, b) => a.family - b.family || a.difficulty.localeCompare(b.difficulty) || a.colors - b.colors);
    const candidates = rows.flatMap(row => row.accepted);
    const reportPath = `docs/game-renewal/inventory/forest-${rescue ? 'rescue' : rocks ? 'rock' : 'layout'}-candidates-${rescue ? '2026-11-25' : '2026-11-24'}.json`;
    let published;
    try { published = JSON.parse(execFileSync('git', ['show', 'HEAD:' + reportPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); }
    catch (error) { if (error.status !== 128) throw error; }
    if (published) for (const old of published.candidates) {
        const current = candidates.find(row => row.candidate.id === old.candidate.id);
        if (!current || JSON.stringify(current.candidate) !== JSON.stringify(old.candidate) || current.definitionSha256 !== old.definitionSha256)
            throw Error('Published forest candidate changed: ' + old.candidate.id);
    }
    const output = `assets/scripts/gameplay/levels/forest/Forest${rescue ? 'Rescue' : rocks ? 'Rock' : 'Layout'}CandidateData.ts`;
    fs.writeFileSync(output, "import type { CompanionCandidate } from '../CompanionCandidates';\n/** Qualified geometry-first forest candidates. Existing IDs are immutable. */\nexport const FOREST_" + (rescue ? 'RESCUE' : rocks ? 'ROCK' : 'LAYOUT') + "_CANDIDATES: readonly CompanionCandidate[] = [\n"
        + candidates.map(row => '    ' + JSON.stringify(row.candidate)).join(',\n') + '\n];\n');
    fs.writeFileSync(reportPath, JSON.stringify({ version: 1,
        futureRandomRead: false, hintUsed: false, humanWinRates: false, maxSteps: 24, candidates }, null, 2) + '\n');
    console.log(JSON.stringify({ status: 'qualified', candidates: candidates.length, shapes: [...new Set(candidates.map(row => row.candidate.forestShape))] }));
})().catch(error => { console.error(error); process.exitCode = 1; });
