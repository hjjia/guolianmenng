#!/usr/bin/env node
const fs = require('node:fs'), crypto = require('node:crypto');
const { LocalPlaySession } = require('../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { planForestConnection } = require('./lib/forest-planning-player.cjs');
const { planFruitConnection } = require('./lib/fruit-planning-player.cjs');
const storage = { raw: null, getItem() { return this.raw; }, setItem(key, value) { this.raw = value; } };
const source = { ...LOCAL_CAMPAIGN, gardenAccess: () => true, stamina: false };
let app = new LocalPlaySession(storage, source), profile = app.snapshot();
// This simulation isolates forest progression; world access and stamina are outside this calibration.
profile.character.experience = 20000000; storage.raw = JSON.stringify(profile); app = new LocalPlaySession(storage, source);
const rows = [], started = Date.now();
for (const [tier, count] of [['intro', 60], ['advanced', 40], ['master', 30]]) for (let stage = 1; stage <= count; stage++) {
    const id = `pet.${tier}.${String(stage).padStart(3, '0')}`; let attempts = 0, won = false;
    while (!won && attempts < 80) {
        app.start(id); const level = app.level(id); attempts++;
        const before = app.snapshot(), recipe = before.otherGardens.recipes[id];
        while (app.snapshot().activeRun.board.status === 'ready') {
            const run = app.snapshot().activeRun;
            if (app.canFinishExploration()) { app.finishExploration(); break; }
            const move = run.board.mechanic ? planForestConnection(run.board, level.board) : planFruitConnection(run.board, level.board);
            if (!move.path || !app.submit(move.path).accepted) throw Error('Illegal forest route simulation move');
        }
        const after = app.snapshot(); won = after.activeRun.board.status === 'won';
        if (JSON.stringify(before.inventory) !== JSON.stringify(after.inventory)) throw Error('A booster was consumed in forest simulation');
        if (JSON.stringify(new LocalPlaySession(storage, source).snapshot()) !== JSON.stringify(after)) throw Error('Forest restore diverged');
        rows.push({ id, ordinal: recipe.ordinal, version: recipe.version, lesson: recipe.lesson, plan: recipe.forestPlan,
            attempt: attempts, seed: after.activeRun.context.seed, won, moves: after.activeRun.board.turn,
            budget: level.board.steps, rescued: after.activeRun.board.mechanic?.rescued.length,
            reward: after.activeRun.settlement.forestEmblem || 0 });
    }
    if (!won) throw Error('Forest route did not clear within 80 attempts: ' + id);
}
const summary = ['intro', 'advanced', 'master'].map(tier => {
    const cases = rows.filter(row => row.id.split('.')[1] === tier), wins = cases.filter(row => row.won);
    return { tier, clears: wins.length, attempts: cases.length, firstTryWins: wins.filter(row => row.attempt === 1).length,
        mostAttempts: Math.max(...cases.map(row => row.attempt)) };
});
const report = { version: 1, note: 'Actual LocalPlaySession progression and saved recipes, independent planner, no boosters or ads. World access and stamina bypassed to isolate route difficulty; not human play or an economy forecast.',
    plannerSha256: crypto.createHash('sha256').update(fs.readFileSync('tools/lib/forest-planning-player.cjs')).digest('hex'),
    summary, rows, elapsedSeconds: +((Date.now() - started) / 1000).toFixed(1) };
fs.writeFileSync('docs/game-renewal/inventory/forest-v9-route.json', JSON.stringify(report) + '\n');
console.log(JSON.stringify({ summary, attempts: rows.length, elapsedSeconds: report.elapsedSeconds }, null, 2));
