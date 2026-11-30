const fs = require('node:fs');
const { FRUIT_FAMILIES_V10 } = require('../temp/gameplay-tests/gameplay/levels/fruit/FruitStagePlanner.js');
const { evaluationIdentity } = require('./lib/fruit-evaluation-report.cjs');
const directory = 'temp/gameplay-checks/fruit-current', identity = evaluationIdentity();
const reports = ['goals', 'long', 'planning'].map(strategy => JSON.parse(fs.readFileSync(`${directory}/training-full-${strategy}-0.json`)));
for (const report of reports) {
    if (!report.complete || !report.calibrate || report.seedCount < 32 || report.offset !== 0
        || report.scope !== 'full' || report.identity.rulesSha256 !== identity.rulesSha256
        || report.identity.evaluatorSha256 !== identity.evaluatorSha256
        || JSON.stringify(report.parameters) !== JSON.stringify(reports[0].parameters)) throw Error('Incomplete or stale training report');
}
const tiers = ['intro', 'advanced', 'master'], difficulties = ['rest', 'normal', 'hard', 'trial'];
const targets = { intro: [.94, .8, .65, .5], advanced: [.9, .7, .55, .4], master: [.85, .6, .45, .3] };
const matrices = Object.fromEntries(difficulties.map(difficulty => [difficulty, {}])), details = [];
for (const family of FRUIT_FAMILIES_V10) {
    for (const difficulty of difficulties) {
      if (difficulty === 'rest' && family.split('-').length === 3) continue;
      matrices[difficulty][family] = [];
      for (const tier of tiers) {
        let chosen = null;
        const rows = reports.map(report => report.cases.find(row => row.tier === tier && row.family === family && row.difficulty === difficulty));
        if (rows.some(row => !row || row.runs < 32)) throw Error(`Missing ${tier}/${difficulty}/${family}`);
        for (let base = 8; base <= 26; base++) {
            const rates = rows.map(row => row.moves.filter(moves => moves !== null && moves <= base).length / row.runs);
            const error = (Math.max(...rates) - targets[tier][difficulties.indexOf(difficulty)]) ** 2;
            if (!chosen || error < chosen.error) chosen = { base, error, rates };
        }
        matrices[difficulty][family].push(chosen.base); details.push({ family, tier, difficulty, ...chosen });
      }
    }
}
const result = { humanRates: false, trainingIdentity: identity, targets, matrices, details };
fs.writeFileSync(`${directory}/fitted-moves.json`, JSON.stringify(result, null, 2) + '\n');
if (process.argv.includes('--apply')) {
    const file = 'assets/scripts/gameplay/levels/fruit/FruitCampaignV10.ts', source = fs.readFileSync(file, 'utf8');
    const matrix = (values, indent = '    ') => '{\n' + Object.entries(values).map(([family, moves]) => `${indent}'${family}': [${moves.join(', ')}],`).join('\n') + '\n' + indent.slice(4) + '}';
    const normal = `export const FRUIT_V10_NORMAL_MOVES: Record<FruitFamily, readonly number[]> = ${matrix(matrices.normal)};`;
    const others = Object.fromEntries(['rest', 'hard', 'trial'].map(difficulty => [difficulty, matrices[difficulty]]));
    const pressure = 'export const FRUIT_V10_DIFFICULTY_MOVES: Partial<Record<FruitDifficulty, Partial<Record<FruitFamily, readonly number[]>>>> = {\n'
        + Object.entries(others).map(([difficulty, values]) => `    ${difficulty}: ${matrix(values, '        ')},`).join('\n') + '\n};';
    const pattern = /\/\/ BEGIN CALIBRATED MOVES[\s\S]*?\/\/ END CALIBRATED MOVES/;
    if (!pattern.test(source)) throw Error('Calibration markers missing');
    fs.writeFileSync(`${directory}/before-fit.ts`, source);
    fs.writeFileSync(file, source.replace(pattern, '// BEGIN CALIBRATED MOVES\n' + normal + '\n' + pressure + '\n// END CALIBRATED MOVES'));
}
console.log(JSON.stringify({ targets, normal: matrices.normal, boundaryCases: details.filter(row => row.base === 26) }, null, 2));
