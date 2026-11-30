const fs = require('node:fs'), path = require('node:path');
const { LocalPlaySession } = require('../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { CURRENT_FRUIT_RECIPE } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { GARDEN_PLAYTEST } = require('../temp/gameplay-tests/gameplay/levels/WorldCatalog.js');
const { fruitConnection } = require('./lib/fruit-autoplay-v9.cjs');
const { planFruitConnection } = require('./lib/fruit-planning-player.cjs');
const { evaluationIdentity } = require('./lib/fruit-evaluation-report.cjs');
const strategy = process.argv.find(argument => argument.startsWith('--strategy='))?.split('=')[1] || 'planning';
const allGardens = process.argv.includes('--all-gardens');
if (!['planning', 'goals', 'long'].includes(strategy)) throw Error('Unknown strategy');
GARDEN_PLAYTEST.samples = false; GARDEN_PLAYTEST.unlockAll = false;
const data = new Map(), directory = path.resolve('temp/gameplay-checks/fruit-current');
const disk = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
let now = Date.parse('2026-11-16T04:00:00Z'), simulations = 0;
const app = new LocalPlaySession(disk, LOCAL_CAMPAIGN, () => now, () => .5), initial = app.snapshot();
const report = { version: CURRENT_FRUIT_RECIPE, strategy, humanRates: false, freshArchive: true, formalUnlocks: true, boosters: false,
    identity: evaluationIdentity(), complete: false,
    ads: false, search: strategy === 'planning' ? { candidates: 12, samples: 4, depth: 3, branches: 3, readsRealRandomState: false } : { depth: 1 },
    initial: { clears: Object.keys(initial.levels).length, coins: initial.wallet.coins, stamina: app.staminaStatus().lives },
    recoveryWaits: 0, stages: [] };
fs.mkdirSync(directory, { recursive: true });
const output = path.join(directory, (allGardens ? 'fresh-all-gardens-' : 'fresh-start-') + strategy + '.json'), startedAt = Date.now();
function save() {
    const profile = app.snapshot();
    report.summary = { clears: report.stages.length, attempts: report.stages.reduce((total, stage) => total + stage.attempts.length, 0),
        firstAttemptWins: report.stages.filter(stage => stage.attempts[0].outcome === 'won').length,
        lives: app.staminaStatus().lives, coins: profile.wallet.coins, experience: profile.character.experience,
        simulations, elapsedSeconds: +((Date.now() - startedAt) / 1000).toFixed(2) };
    const normal = report.stages.flatMap(stage => stage.attempts.filter(attempt => attempt.outcome === 'won'
        && attempt.difficulty === 'normal' && !attempt.lesson && !attempt.practice));
    report.income = { ordinaryFirstClearCount: normal.length,
        meanCoins: normal.length ? normal.reduce((sum, attempt) => sum + attempt.settlement.coins, 0) / normal.length : null,
        ordinarySamples: normal.map(attempt => ({ coins: attempt.settlement.coins, connections: attempt.moves.length,
            stars: attempt.settlement.stars, score: attempt.settlement.score })) };
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    const headers = ['关卡', '棋子种类', '难度', '玩法', '初始步数', '尝试次数', '失败次数', '通关剩余步数', '结束体力', '教学类型'];
    const labels = { teaching: '教学', rest: '轻松', normal: '普通', hard: '困难', trial: '试炼' };
    const rows = report.stages.map(stage => {
        const last = stage.attempts.at(-1);
        return [stage.id, last.kinds, labels[last.difficulty], last.family, last.steps, stage.attempts.length,
            stage.attempts.length - 1, last.stepsLeft, last.livesAfter, last.lesson || ''];
    });
    fs.writeFileSync(output.replace('.json', '.csv'), '\uFEFF' + [headers, ...rows].map(row => row.join(',')).join('\n') + '\n');
}
function playLevel(tier, stage) {
    const id = `fruit.${tier}.${String(stage).padStart(3, '0')}`, attempts = [];
    if (!app.canEnter(id)) { report.blockedAt = id; save(); throw Error('Formal progression did not open ' + id); }
    while (!app.snapshot().levels[id]?.clears && attempts.length < 32) {
        app.finalizeLoss();
        if (!app.staminaStatus().lives) { now += 30 * 60 * 1000; report.recoveryWaits++; }
        const livesBefore = app.staminaStatus().lives; app.start(id);
        const level = app.level(id), opening = app.snapshot().activeRun, moves = [];
        while (app.snapshot().activeRun.board.status === 'ready') {
            const board = app.snapshot().activeRun.board;
            const planned = strategy === 'planning' ? planFruitConnection(board, level.board) : null;
            const connection = planned?.path || fruitConnection(board, strategy === 'long' ? 'long' : 'goals') || app.hint();
            if (!connection) throw Error('No legal connection: ' + id);
            if (planned) simulations += planned.simulations;
            const result = app.submit(connection);
            if (!result.accepted) throw Error(result.reason);
            const after = app.snapshot().activeRun.board;
            moves.push({ path: connection, turn: after.turn, stepsLeft: level.board.steps - moves.length - 1, score: after.score,
                remaining: after.objectives.map(goal => ({ kind: goal.kind, remaining: goal.remaining })),
                progress: {
                    crates: (board.crateObjective?.remaining || 0) - (after.crateObjective?.remaining || 0),
                    ice: (board.iceObjective?.remaining || 0) - (after.iceObjective?.remaining || 0),
                    plants: (after.mechanic?.plants || []).map(plant => ({id:plant.id,
                        fed:plant.progress-(board.mechanic?.plants.find(before=>before.id===plant.id)?.progress || 0)})),
                    bridge: after.bridge.energy - board.bridge.energy, bridgeOpened: !board.bridge.activated && after.bridge.activated,
                },
                simulations: planned?.simulations || 0 });
        }
        const finished = app.snapshot().activeRun; app.finalizeLoss();
        attempts.push({ outcome: finished.board.status, seed: opening.context.seed, recipeVersion: level.fruit.recipe.version,
            kinds: level.board.kinds.length, difficulty: level.fruit.difficulty, family: level.fruit.family,
            lesson: level.fruit.recipe.lesson, practice: level.fruit.recipe.practice,
            settlement: app.settlement(), steps: level.board.steps, stepsLeft: level.board.steps - moves.length,
            unfinished: {fruit:finished.board.objectives.filter(goal=>goal.remaining>0),
                crates:finished.board.crateObjective?.remaining || 0,ice:finished.board.iceObjective?.remaining || 0,
                plants:finished.board.mechanic?.plants.filter(plant=>!plant.mature).map(({id,progress,required})=>({id,progress,required})),
                bridge:finished.board.bridgeRequired&&!finished.board.bridge.activated},
            protected: !!opening.context.life?.protected, livesBefore, livesAfter: app.staminaStatus().lives, moves });
    }
    report.stages.push({ id, attempts });
    if (!app.snapshot().levels[id]?.clears) { report.blockedAt = id; save(); throw Error('Attempt limit exceeded: ' + id); }
    save();
    console.log(JSON.stringify({ strategy, id, attempts: attempts.length, kinds: attempts.at(-1).kinds,
        difficulty: attempts.at(-1).difficulty, stepsLeft: attempts.at(-1).stepsLeft, lives: app.staminaStatus().lives,
        elapsedSeconds: report.summary.elapsedSeconds }));
}
const cleared = { intro: 0, advanced: 0, master: 0 }, route = allGardens ? ['intro', 'advanced', 'master'] : ['intro', 'advanced'];
for (let index = 0; index < route.length; index++) {
    const tier = route[index];
    while (!app.canEnter(`fruit.${tier}.001`) && index > 0) {
        const previous = route[index - 1];
        if (cleared[previous] >= 600) throw Error('Garden unlock route exceeded 600 stages');
        playLevel(previous, ++cleared[previous]);
    }
    for (let stage = 1; stage <= (allGardens ? 60 : 30); stage++) { playLevel(tier, stage); cleared[tier] = stage; }
}
report.complete = true; save();
console.log(JSON.stringify({ output, summary: report.summary, recoveryWaits: report.recoveryWaits }));
