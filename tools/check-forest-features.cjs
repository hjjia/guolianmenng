// Run npm run test:gameplay first to compile the current pure rules.
const fs = require('node:fs');
const { LevelSession } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { forestLevel } = require('../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { generateGardenLevel } = require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const out = 'temp/gameplay-checks/forest-devices/normal-balance.json', rows = [];
for (const tier of ['intro', 'advanced', 'master']) for (const layout of [0, 1, 2, 8, 9, 10]) {
    const l = forestLevel(generateGardenLevel('chapter.pet.' + tier, 40), { version: 4, ordinal: 40, layout, featureReady: 15, bridgeReady: true });
    let wins = 0, turns = 0;
    for (let seed = 1; seed <= 16; seed++) {
        const session = new LevelSession(l.board, (l.seed ^ Math.imul(seed, 7919)) >>> 0);
        while (session.snapshot().status === 'ready') { const path = session.hint(); if (!path || !session.submit(path).accepted) throw Error('Invalid forest hint'); }
        if (session.snapshot().status === 'won') { wins++; turns += session.snapshot().turn; }
    }
    rows.push({ tier, layout, steps: l.board.steps, wins, seeds: 16, winningMean: wins ? +(turns / wins).toFixed(1) : null });
}
fs.mkdirSync('temp/gameplay-checks/forest-devices', { recursive: true });
fs.writeFileSync(out, JSON.stringify({ strategy: 'bounded built-in hint; diagnostic only, not human completion rate', rows }, null, 2) + '\n');
console.log(JSON.stringify({ status: 'passed', runs: rows.length * 16, report: out }));
