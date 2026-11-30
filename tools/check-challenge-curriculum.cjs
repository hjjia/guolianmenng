const fs = require('node:fs');
const { LocalPlaySession, LOCAL_PLAY_SAVE_KEY } = require('../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { completeFruitLesson } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitCampaign.js');
const { completeOtherGardenLesson } = require('../temp/gameplay-tests/gameplay/levels/OtherGardenCampaign.js');
const { LevelSession, validateSnapshot } = require('../temp/gameplay-tests/gameplay/LevelSession.js');
const { areAdjacent } = require('../temp/gameplay-tests/gameplay/systems/BoardTopology.js');
const { fruitConnection } = require('./lib/fruit-autoplay-v9.cjs');
const { planFruitConnection } = require('./lib/fruit-planning-player.cjs');
const { planForestConnection, forestCandidates } = require('./lib/forest-planning-player.cjs');
const { mechanicConnection } = require('../tests/gameplay/helpers/garden-mechanics-autoplay.cjs');
const rows = [], source = { ...LOCAL_CAMPAIGN, playtest: true, stamina: false, gardenAccess: () => true };
for (const world of ['fruit', 'pet', 'ocean']) {
    const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
    const app = new LocalPlaySession(storage, source);
    for (let n = 1; n <= (world === 'fruit' ? 175 : 40); n++) {
        const id = `${world}.intro.${String(n).padStart(3, '0')}`, preview = app.previewLevel(id), profile = app.snapshot();
        source.prepare(profile, preview); const level = source.resolve(id, profile);
        const ref = world === 'fruit' ? profile.fruitCampaign.recipes[id] : profile.otherGardens.recipes[id];
        if (!ref.candidate) {
            const outcomes = [];
            for (let policy = 0; policy < (world === 'fruit' ? 3 : 2); policy++) {
                const game = new LevelSession(level.board, level.seed), actions = [];
                while (game.snapshot().status === 'ready') {
                    if (game.canFinishExploration()) { game.finishExploration(); actions.push(null); break; }
                    const b = game.snapshot(), move = world === 'fruit' || !b.mechanic ? policy === 2
                        ? planFruitConnection(b, level.board, { candidates: 4, samples: 2, depth: 2, branches: 2 }).path : fruitConnection(b, policy ? 'long' : 'goals')
                        : world === 'pet' ? policy ? forestCandidates(b, 1)[0] : planForestConnection(b, level.board).path
                        : mechanicConnection(b, areAdjacent, policy ? 'longest' : 'mechanic');
                    if (!move || !game.submit(move).accepted || !validateSnapshot(game.snapshot(), level.board)) throw Error('Invalid curriculum simulation: ' + id);
                    actions.push(move);
                }
                const b = game.snapshot(); outcomes.push({ policy, won: b.status === 'won', turns: b.turn, actions });
            }
            rows.push({ id, lesson: ref.lesson, practice: ref.practice || ref.forestPlan?.practice, seed: level.seed, steps: level.board.steps, outcomes });
        }
        completeFruitLesson(profile, level); completeOtherGardenLesson(profile, level);
        profile.levels[id] = { clears: 1, bestScore: 3000, bestStars: 2 };
        storage.setItem(LOCAL_PLAY_SAVE_KEY, JSON.stringify(profile));
    }
}
const missing = rows.filter(r => !r.outcomes.some(o => o.won));
const report = { humanRates: false, note: 'Teaching and protected opening boards, actual campaign preparation and fixed main-level seeds; independent visible-state policies.', rows };
fs.writeFileSync('docs/game-renewal/inventory/challenge-curriculum-2026-11-19.json', JSON.stringify(report) + '\n');
console.log(JSON.stringify({ cases: rows.length, withoutReferenceWin: missing.map(({ outcomes, ...r }) => r), worlds: ['fruit', 'pet', 'ocean'].map(world => ({ world, cases: rows.filter(r => r.id.startsWith(world + '.')).length })) }, null, 2));
if (missing.length) process.exitCode = 1;
