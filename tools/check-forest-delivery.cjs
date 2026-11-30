#!/usr/bin/env node
const assert = require('node:assert/strict'), fs = require('node:fs'), crypto = require('node:crypto');
const { forestLevel } = require('../temp/gameplay-tests/gameplay/levels/forest/ForestCampaign.js');
const { FOREST_V9_MOVE_OFFSETS, FOREST_V9_FAMILY_ALLOWANCES } = require('../temp/gameplay-tests/gameplay/levels/forest/ForestCampaignV9.js');
const { generateGardenLevel } = require('../temp/gameplay-tests/gameplay/levels/InfiniteGardenLevels.js');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const fitFile = 'docs/game-renewal/inventory/forest-v9-fit.json', holdoutFile = 'docs/game-renewal/inventory/forest-v9-holdout.json';
const fit = read(fitFile), holdout = read(holdoutFile);
assert.deepEqual(FOREST_V9_MOVE_OFFSETS, fit.proposedOffsets);
assert.deepEqual(FOREST_V9_FAMILY_ALLOWANCES, fit.proposedAllowances);
for (const [file, hash] of Object.entries(holdout.sources)) assert.equal(sha(fs.readFileSync(file)), hash, 'Changed evaluated source: ' + file);
assert.equal(fit.sources['tools/lib/forest-planning-player.cjs'], sha(fs.readFileSync('tools/lib/forest-planning-player.cjs')));
let checked = 0;
for (const report of [fit, holdout]) for (const row of report.rows) {
    const stage = Number(row.id.split('.')[2]), base = generateGardenLevel('chapter.pet.' + row.tier, stage);
    const current = forestLevel(base, row.ref).board;
    const definition = report.mode === 'fit' ? { ...current, steps: 40 } : current;
    assert.equal(sha(JSON.stringify(definition)), row.definitionSha256, 'Changed forest case: ' + row.id + '/' + row.difficulty + '/' + row.route);
    if (report.mode === 'holdout') assert.ok(row.outcomes.some(o => o.won), 'Zero-completion holdout case');
    checked++;
}
assert.ok(fit.seedRange[1] < holdout.seedRange[0]);
const protection = read('temp/wechat-official-protection-report.json');
const business = 'build/local-wechatgame-official-protected/wechatgame/' + protection.file;
assert.equal(sha(fs.readFileSync(business)), protection.afterSha256);
assert.equal(sha(fs.readFileSync('build/local-wechatgame-official-release/wechatgame/' + protection.file)), protection.beforeSha256);
const forestBrowserFile = 'temp/gameplay-checks/forest-v9/browser/official-report.json';
const fruitBrowserFile = 'temp/gameplay-checks/fruit-current/model-parity-official.json';
const forestBrowser = read(forestBrowserFile), fruitBrowser = read(fruitBrowserFile);
assert.ok(forestBrowser.passed && forestBrowser.protected && fruitBrowser.passed && fruitBrowser.protected);
assert.equal(forestBrowser.parityCases, 183); assert.equal(fruitBrowser.cases, 368);
const artifacts = [fitFile, holdoutFile, 'docs/game-renewal/inventory/forest-v9-route.json', forestBrowserFile, fruitBrowserFile];
const report = { passed: true, checkedDefinitions: checked, holdoutCases: holdout.rows.length,
    holdoutRuns: holdout.rows.reduce((total, row) => total + row.outcomes.length, 0),
    sourceFingerprints: holdout.sources, artifactFingerprints: Object.fromEntries(artifacts.map(file => [file, sha(fs.readFileSync(file))])),
    officialBusinessSha256: protection.afterSha256, archiveSha256: protection.archive.sha256,
    mainMiB: +(protection.mainBytes / 1024 / 1024).toFixed(2), totalMiB: +(protection.totalBytes / 1024 / 1024).toFixed(2),
    forestParityCases: forestBrowser.parityCases, fruitParityCases: fruitBrowser.cases, deviceTestingPending: true };
fs.writeFileSync('docs/game-renewal/inventory/forest-v9-validation.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: true, checkedDefinitions: checked, holdoutRuns: report.holdoutRuns, officialBusinessSha256: report.officialBusinessSha256 }));
