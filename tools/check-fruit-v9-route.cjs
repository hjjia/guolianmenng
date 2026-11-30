const fs = require('node:fs');
const { LocalPlaySession } = require('../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { fruitConnection } = require('./lib/fruit-autoplay-v9.cjs');

const routes = [
    { name: 'intro-60', segments: [['intro', 60]] },
    { name: 'intro-30-advanced-30', segments: [['intro', 30], ['advanced', 30]] },
];
const reports = [];
for (const route of routes) {
    const data = new Map(); let now = Date.parse('2026-11-16T04:00:00Z'), recoveryWaits = 0;
    const app = new LocalPlaySession({ getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }, LOCAL_CAMPAIGN, () => now);
    const stages = [];
    for (const [tier, count] of route.segments) for (let stage = 1; stage <= count; stage++) {
        const id = `fruit.${tier}.${String(stage).padStart(3, '0')}`;
        let attempts = 0;
        while (!app.snapshot().levels[id]?.clears && attempts < 24) {
            app.finalizeLoss();
            if (!app.staminaStatus().lives) { now += 30 * 60 * 1000; recoveryWaits++; }
            app.start(id); attempts++;
            while (app.snapshot().activeRun.board.status === 'ready') {
                const board = app.snapshot().activeRun.board;
                app.submit(fruitConnection(board) || app.hint());
            }
        }
        if (!app.snapshot().levels[id]?.clears) throw new Error(`No completion in ${attempts} bounded attempts: ${route.name}/${id}`);
        const level = app.level(id);
        const row = { id, attempts, difficulty: level.fruit.difficulty, family: level.fruit.family,
            kinds: level.board.kinds.length, steps: level.board.steps, lesson: level.fruit.recipe.lesson,
            feeding: level.board.mechanic?.feeding };
        stages.push(row);
    }
    const report = { route: route.name, humanRates: false, boosters: false, rewardedContinuation: false,
        attempts: stages.reduce((sum, row) => sum + row.attempts, 0), recoveryWaits, stages };
    reports.push(report); console.log(JSON.stringify({ route: route.name, attempts: report.attempts, recoveryWaits }));
}
fs.mkdirSync('temp/gameplay-checks/fruit-v9', { recursive: true });
fs.writeFileSync('temp/gameplay-checks/fruit-v9/routes.json', JSON.stringify(reports, null, 2) + '\n');
