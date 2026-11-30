const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
function walk(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name);
        return entry.isDirectory() ? walk(file) : file.endsWith('.js') ? [file] : [];
    });
}
function evaluationIdentity() {
    const compiled = path.join(root, 'temp/gameplay-tests');
    const rules = ['gameplay/LevelSession.js', 'gameplay/model', 'gameplay/systems', 'gameplay/mechanics/fruit', 'gameplay/levels', 'shared/random', 'themes/FruitAppearances.js']
        .flatMap(name => { const file = path.join(compiled, name); return fs.statSync(file).isDirectory() ? walk(file) : [file]; })
        .filter(file => !file.endsWith('/FruitCampaignV9.js')).sort();
    const policies = ['fruit-autoplay-v9.cjs', 'fruit-planning-player.cjs', 'fruit-mcts-player.cjs'].map(name => path.join(__dirname, name)).filter(file => fs.existsSync(file));
    const harness = ['tools/lib/fruit-evaluation-case.cjs', 'tools/evaluate-fruit-campaign.cjs'].map(name => path.join(root, name));
    return { recipeVersion: 10, rulesSha256: digest(rules.map(file => path.relative(compiled, file) + ':' + digest(fs.readFileSync(file))).join('\n')),
        evaluatorSha256: digest(policies.map(file => path.basename(file) + ':' + digest(fs.readFileSync(file))).join('\n')),
        harnessSha256: digest(harness.map(file => path.basename(file) + ':' + digest(fs.readFileSync(file))).join('\n')) };
}
function wilson(wins, total) {
    if (!total) return null;
    const z = 1.959963984540054, p = wins / total, denominator = 1 + z * z / total;
    const center = (p + z * z / (2 * total)) / denominator;
    const half = z * Math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / denominator;
    return [Math.max(0, center - half), Math.min(1, center + half)];
}
module.exports = { evaluationIdentity, wilson };
