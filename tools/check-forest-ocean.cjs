const fs = require('node:fs');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { areAdjacent } = require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { sampleLevel } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { mechanicConnection } = require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const results = [];
for (const world of ['pet', 'ocean']) for (const tier of ['intro', 'advanced', 'master']) for (const stage of [1, 2, 3, 10, 20, 50]) {
    const level = sampleLevel(`${world}.${tier}.${String(stage).padStart(3, '0')}`), result = { id: level.id, wins: 0, losses: 0, seeds: 12, stepsLeft: 0, goalFailures: 0 };
    for (let seed = 1; seed <= result.seeds; seed++) {
        const session = new LevelSession(level.board, (level.seed ^ Math.imul(seed, 0x9E3779B1)) >>> 0);
        while (session.snapshot().status === 'ready') {
            const path = mechanicConnection(session.snapshot(), areAdjacent) || session.hint();
            if (!path || !session.submit(path).accepted) throw Error('Diagnostic player failed: ' + level.id);
            if (!validateSnapshot(session.snapshot(), level.board)) throw Error('Invalid snapshot: ' + level.id);
        }
        const board = session.snapshot();
        if (board.status === 'won') { result.wins++; result.stepsLeft += board.steps; }
        else { result.losses++; const m = board.mechanic; result.goalFailures += Number(m.kind === 'forest-rescue' ? m.rescued.length < m.animals.length : m.delivered.length < m.pearls.length); }
    }
    result.stepsLeft = result.wins ? +(result.stepsLeft / result.wins).toFixed(1) : 0;
    results.push(result);
}
fs.mkdirSync('temp/gameplay-checks/forest-ocean', { recursive: true });
fs.writeFileSync('temp/gameplay-checks/forest-ocean/balance.json', JSON.stringify({ note: '合法路径、有界启发式、无道具。结果用于筛查，不能当作真人通关率。', results }, null, 2));
console.table(results);
if (results.some(r => Number(r.id.split('.').pop()) <= 3 && !r.wins)) process.exitCode = 1;
