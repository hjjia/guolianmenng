#!/usr/bin/env node
/** Sample authoring policies with assumed first clears. Never read or modify player saves. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const compiled = path.join(root, 'temp/gameplay-tests');
const load = name => require(path.join(compiled, name));
const { LocalPlaySession } = load('gameplay/application/LocalPlaySession');
const { LOCAL_CAMPAIGN, localLevel } = load('gameplay/levels/LocalLevelCatalog');
const { gardenRouteLevelId } = load('ui/gameplay/GardenMapModel');
const { gardenDistrict, gardenWorld, journeyExperience, earnedGardenAccess } = load('gameplay/levels/WorldCatalog');
const { completeFruitLesson, knowsFruit } = load('gameplay/levels/fruit/FruitCampaign');
const { completeOtherGardenLesson } = load('gameplay/levels/OtherGardenCampaign');
const { CHALLENGE_CANDIDATES } = load('gameplay/levels/ChallengeCandidateData');
const { CURRENT_COMPANION_CANDIDATES: COMPANION_CANDIDATES } = load('gameplay/levels/CompanionCandidates');
const { companionCandidate, companionFeatureBit } = load('gameplay/levels/CompanionCandidates');
const { regionalDrop } = load('gameplay/application/RegionalDrops');
const { FRUIT_IRRIGATION_CANDIDATES } = load('gameplay/levels/fruit/FruitIrrigationCandidateData');
const range = values => [Math.min(...values), Math.max(...values)];
const countBy = (rows, key) => rows.reduce((counts, row) => {
    const value = row[key]; counts[value] = (counts[value] || 0) + 1; return counts;
}, {});

function auditRoute(theme) {
    const storage = { getItem: () => null, setItem: () => {} };
    const profile = new LocalPlaySession(storage, LOCAL_CAMPAIGN).snapshot();
    const garden = 'chapter.' + theme + '.intro', entryLevel = gardenDistrict(garden).unlockLevel;
    profile.character.experience = 30 * entryLevel * (entryLevel - 1);
    const rows = [];
    for (let number = 1; number <= 500; number++) {
        const id = gardenRouteLevelId(garden, number);
        LOCAL_CAMPAIGN.prepare(profile, localLevel(id, profile));
        const level = localLevel(id, profile), board = level.board, mechanic = board.mechanic;
        const ref = profile.fruitCampaign?.recipes[id] || profile.otherGardens?.recipes[id];
        const plan = ref?.plan || ref?.forestPlan || ref?.oceanPlan;
        const companion = ref?.companion, qualified = companion && companionCandidate(companion.candidate);
        const row = {
            number, id, mode: mechanic?.kind || (level.forestLesson === 'bridge' ? 'forest-bridge-teaching' : 'fruit-collect'),
            difficulty: level.companion?.difficulty || level.brookDifficulty || level.fruit?.difficulty || plan?.difficulty || (ref?.lesson ? 'teaching' : 'opening'),
            colors: board.kinds.length, steps: board.steps, objectives: board.objectives.length,
            lesson: companion?.lesson || ref?.lesson, practice: companion?.practice || ref?.practice || ref?.forestPlan?.practice,
            candidate: companion?.candidate || ref?.candidate || ref?.irrigation, family: qualified?.features.join('-') ?? plan?.family,
            pressure: qualified?.pressure ?? plan?.pressure, recipeVersion: ref?.version,
            material: regionalDrop(level.worldId,number).id,
            trees: mechanic?.trees?.length, animals: mechanic?.animals?.length, pearls: mechanic?.pearls?.length,
            corals: mechanic?.corals?.length, crates: (board.obstacles || []).length,
            ice: (board.covers || []).filter(item => !item.kind || item.kind === 'ice').length,
            rocks: mechanic?.rocks?.length || 0, experienceBeforeEntry: profile.character.experience,
            explorerLevel: journeyExperience(profile.character.experience).level,
            requiredLevel: gardenWorld(level.worldId).unlockLevel,
            earnedEntry: earnedGardenAccess(gardenDistrict(level.chapterId), profile),
        };
        if (mechanic?.kind === 'brook-irrigation') {
            row.unlearned = [];
            const knows = name => knowsFruit(profile.fruitCampaign?.learned || 0, name);
            if (board.obstacles?.length && !knows('crate')) row.unlearned.push('crate');
            if (board.obstacles?.some(item => item.hp === 2) && !knows('reinforced')) row.unlearned.push('reinforced');
            if (board.covers?.length && !knows('ice')) row.unlearned.push('ice');
            if (board.covers?.some(item => item.hp === 2) && !knows('double-ice')) row.unlearned.push('double-ice');
        }
        if (companion) {
            const allowed = companion.known | (companion.lesson ? companionFeatureBit(theme, companion.lesson) : 0);
            row.unlearned = qualified.features.filter(f => !(allowed & companionFeatureBit(theme, f)));
        }
        rows.push(row);
        // Advance only the authoring context, assuming the level was cleared. No board is played or rewarded.
        completeFruitLesson(profile, level); completeOtherGardenLesson(profile, level);
        profile.levels[id] = { clears: 1, bestScore: 15000, bestStars: 3 };
        profile.character.experience += level.rewards.firstClearExperience;
    }
    return { theme, entryLevel, rows, summary: {
        boundaries: rows.filter(row => [21, 41].includes(row.number)),
        lessons: rows.filter(row => row.lesson).map(({ number, lesson }) => ({ number, lesson })),
        unlearnedRules: rows.filter(row => row.unlearned?.length).map(({ number, unlearned }) => ({ number, unlearned })),
        difficulty: countBy(rows, 'difficulty'), colors: countBy(rows, 'colors'), steps: range(rows.map(row => row.steps)),
        first70Modes: countBy(rows.slice(0, 70), 'mode'),
        segments: [[1,20],[21,40],[41,70]].map(([from, to]) => ({ from, to,
            difficulty: countBy(rows.slice(from - 1, to), 'difficulty') })),
    } };
}

const routes = ['fruit', 'pet', 'ocean'].map(auditRoute);
const legacyPool = Object.fromEntries(['fruit', 'pet', 'ocean'].map(theme => {
    const rows = CHALLENGE_CANDIDATES.filter(candidate => candidate.world === theme);
    return [theme, { total: rows.length, difficulty: countBy(rows, 'difficulty'), steps: range(rows.map(row => row.steps)) }];
}));
const pool = {...legacyPool,...Object.fromEntries(['pet','ocean'].map(world=>{const rows=COMPANION_CANDIDATES.filter(c=>c.world===world);
    return [world,{total:rows.length,difficulty:countBy(rows,'difficulty'),steps:range(rows.map(c=>c.steps))}];}))};
const brookLevels = Array.from({ length: 180 }, (_, i) => localLevel('fruit.advanced.' + String(i + 1).padStart(3, '0')));
const brookSample = Object.fromEntries(['teaching', 'normal', 'hard', 'trial'].map(difficulty => {
    const rows = brookLevels.filter(level => level.brookDifficulty === difficulty);
    return [difficulty, { sampledUniqueSeeds: new Set(rows.map(level => level.seed)).size,
        steps: range(rows.map(level => level.board.steps)), colors: [...new Set(rows.map(level => level.board.kinds.length))].sort() }];
}));
const sourceFiles = ['assets/scripts/ui/gameplay/GardenMapModel.ts', 'assets/scripts/ui/gameplay/SceneNavigation.ts',
    'assets/scripts/gameplay/levels/WorldRoutes.ts', 'assets/scripts/gameplay/application/RegionalDrops.ts',
    'assets/scripts/gameplay/levels/fruit/FruitIrrigationCampaign.ts', 'assets/scripts/gameplay/levels/fruit/FruitIrrigationCandidateData.ts',
    'assets/scripts/gameplay/levels/WorldCatalog.ts', 'assets/scripts/gameplay/levels/LocalLevelCatalog.ts',
    'assets/scripts/gameplay/levels/GardenLevelRecipes.ts', 'assets/scripts/gameplay/levels/OtherGardenCampaign.ts',
    'assets/scripts/gameplay/levels/fruit/BrookCampaign.ts', 'assets/scripts/gameplay/levels/fruit/FruitCampaign.ts',
    'assets/scripts/gameplay/levels/ChallengeCandidateData.ts', 'assets/scripts/gameplay/application/GrowthEconomy.ts'];
sourceFiles.push('assets/scripts/gameplay/levels/CompanionCampaign.ts','assets/scripts/gameplay/levels/CompanionCandidates.ts','assets/scripts/gameplay/levels/CompanionCandidateData.ts');
const report = { date: '2026-11-22', sourceBaseCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    scope: 'In-memory authoring audit with assumed first clears; not autoplay or player win-rate simulation. XP gates are recorded but deliberately not enforced to inspect later sections. No actual player saves are read or changed.',
    sourceSha256: Object.fromEntries(sourceFiles.map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')])),
    pool, legacyPool, irrigationPool: {total:FRUIT_IRRIGATION_CANDIDATES.length, difficulty:countBy(FRUIT_IRRIGATION_CANDIDATES,'difficulty'),
        steps:range(FRUIT_IRRIGATION_CANDIDATES.map(row=>row.steps))}, legacyBrookSample:brookSample, routes };
const output = path.join(root, 'docs/game-renewal/inventory/garden-route-logic-2026-11-22.json');
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ report: path.relative(root, output), pool, brookSample, routes: routes.map(({ theme, summary }) => ({ theme, ...summary })) }, null, 2));
