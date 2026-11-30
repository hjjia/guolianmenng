const fs = require('node:fs');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { areAdjacent } = require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { sampleLevel } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { generateGardenLevel } = require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const { forestLevel } = require('../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { mechanicConnection } = require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const seeds = 32, results = [];
for (const id of ['pet.intro.001', 'pet.intro.002', 'pet.intro.003', 'pet.intro.010', 'pet.advanced.020', 'pet.master.050']) {
    const level = sampleLevel(id);
    for (const policy of ['mechanic', 'longest']) {
        let wins = 0, turns = 0, largestColor = 0;
        for (let seed = 1; seed <= seeds; seed++) {
            const session = new LevelSession(level.board, (level.seed ^ Math.imul(seed, 0x9E3779B1)) >>> 0), opening = session.snapshot();
            const pieces = opening.cells.filter(c => c.piece);
            largestColor += Math.max(...opening.kinds.map(k => pieces.filter(c => c.piece.kind === k).length)) / pieces.length;
            while (session.snapshot().status === 'ready') {
                const board = session.snapshot(), path = board.turn === 0 && board.mechanic.guide ? board.mechanic.guide : mechanicConnection(board, areAdjacent, policy) || session.hint();
                if (!session.submit(path).accepted || !validateSnapshot(session.snapshot(), level.board)) throw Error('Invalid diagnostic move');
            }
            const end = session.snapshot(); if (end.status === 'won') { wins++; turns += end.turn; }
        }
        results.push({ id, policy, seeds, wins, averageWinningMoves: wins ? +(turns / wins).toFixed(1) : null, averageLargestColorPercent: +(largestColor * 100 / seeds).toFixed(1) });
    }
}
const old = forestLevel(generateGardenLevel('chapter.pet.intro', 1), { version: 1, ordinal: 1 });
let turns = 0, targetShare = 0;
for (let seed = 1; seed <= seeds; seed++) {
    const session = new LevelSession(old.board, (old.seed ^ Math.imul(seed, 0x9E3779B1)) >>> 0), opening = session.snapshot().cells.filter(c => c.piece);
    targetShare += opening.filter(c => c.piece.kind === old.board.objectives[0].kind).length / opening.length;
    while (session.snapshot().status === 'ready') session.submit(mechanicConnection(session.snapshot(), areAdjacent) || session.hint());
    turns += session.snapshot().turn;
}
const report = { note: '同一有界候选搜索，分别只追求长连或优先清路；自动策略诊断，不是真人通关率。',
    previousOpening: { seeds, averageMoves: +(turns / seeds).toFixed(1), averageTargetColorPercent: +(targetShare * 100 / seeds).toFixed(1) }, results };
fs.mkdirSync('temp/gameplay-checks/rescue-v2', { recursive: true });
fs.writeFileSync('temp/gameplay-checks/rescue-v2/playability.json', JSON.stringify(report, null, 2));
console.log(report.previousOpening); console.table(results);
