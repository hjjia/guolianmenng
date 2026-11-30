const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { BUSINESS_FILE, initCredentials, readCredentials, validateOfficialInput, auditOfficialSourceMaps, fortifyWechatCode } = require('../../tools/lib/wechat-official-protection.cjs');
const { auditNoSourceMaps } = require('../../tools/lib/wechat-code-protection.cjs');
const { normalizeWechatFont } = require('../../tools/lib/wechat-font-compatibility.cjs');
const { auditWechatPackage } = require('../../tools/audit-wechat-package.cjs');

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'glm-official-protection-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const input = path.join(root, 'input'), output = path.join(root, 'output'), results = path.join(root, 'results');
    for (const name of ['src', path.dirname(BUSINESS_FILE), 'subpackages/theme-fruit']) fs.mkdirSync(path.join(input, name), { recursive: true });
    const appid = 'wx1234567890abcdef';
    fs.writeFileSync(path.join(input, 'src/settings.json'), JSON.stringify({ engine: { debug: false } }));
    fs.writeFileSync(path.join(input, 'project.config.json'), JSON.stringify({ appid, compileType: 'game', libVersion: 'widelyUsed' }));
    fs.writeFileSync(path.join(input, 'game.json'), JSON.stringify({ subpackages: [
        { name: 'theme-fruit', root: 'subpackages/theme-fruit/' },
    ] }));
    fs.copyFileSync(path.join(__dirname, '../../build-templates/wechatgame/code.fortify.config.json'), path.join(input, 'code.fortify.config.json'));
    fs.writeFileSync(path.join(input, BUSINESS_FILE), `System.register('chunks:///_virtual/GrowthAssets.ts', ['cc'], function (publish) {
        let cc;
        return { setters: [engine => { cc = engine; }], execute() {
            publish('loadGrowthArt', async ids => {
                const bundle = cc.assetManager.getBundle('growth-ui');
                const load = (name, type) => new Promise(resolve => bundle.load(name, type, (_error, item) => resolve(item)));
                const font = await load('fonts/title', cc.TTFFont);
                const frames = new Map();
                for (const id of ids) frames.set(id, await load(id));
                return { font, frames };
            });
        } };
    });`);
    const font = fs.readFileSync(path.join(__dirname, '../../assets/bundles/gameplay-ui/fonts/title.ttf'));
    fs.writeFileSync(path.join(input, 'title.ttf'), normalizeWechatFont(font).bytes);
    const { secretConfigPath, publicKeyFile } = initCredentials(path.join(root, 'credentials'), appid);
    const source = fs.readFileSync(path.join(input, BUSINESS_FILE), 'utf8');
    const code = '/* WXAG_OBF_PLUGIN_BY_test */\n' + source + '\n//# sourceMappingURL=index.js.map\n';
    const map = JSON.stringify({ version: 3, sources: ['index.js'], names: [], mappings: 'AAAA', sourcesContent: [source] });
    return { root, input, output, results, secretConfigPath, publicKeyFile, appid, source, code, map, reportFile: false };
}
test('official credentials match their public key, stay private, and are reused without rotation', t => {
    const f = fixture(t), before = fs.readFileSync(f.secretConfigPath);
    initCredentials(path.dirname(f.secretConfigPath), f.appid);
    assert.deepEqual(fs.readFileSync(f.secretConfigPath), before);
    const signature = crypto.sign('sha256', Buffer.from('fortify-test'), readCredentials(f.secretConfigPath, f.appid));
    assert.equal(crypto.verify('sha256', Buffer.from('fortify-test'), fs.readFileSync(f.publicKeyFile), signature), true);
    if (process.platform !== 'win32') assert.equal(fs.statSync(f.secretConfigPath).mode & 0o777, 0o600);
    assert.throws(() => readCredentials(f.secretConfigPath, 'wx0000000000000000'), /AppID/);
});
test('official inputs reject existing obfuscation, debug builds and source maps', t => {
    const f = fixture(t), file = path.join(f.input, BUSINESS_FILE);
    assert.equal(validateOfficialInput(f.input).source, f.source);
    for (const marker of ['guolianmeng code protection v1', 'WXAG_OBF_PLUGIN_BY_test']) {
        fs.writeFileSync(file, `/* ${marker} */\n` + f.source);
        assert.throws(() => validateOfficialInput(f.input), /叠加混淆/);
    }
    fs.writeFileSync(file, f.source);
    fs.writeFileSync(file + '.map', '{}');
    assert.throws(() => validateOfficialInput(f.input), /source material/);
    fs.unlinkSync(file + '.map');
    fs.writeFileSync(path.join(f.input, 'src/settings.json'), JSON.stringify({ engine: { debug: true } }));
    assert.throws(() => validateOfficialInput(f.input), /正式构建/);
});
test('only official paired maps are permitted, and they are exempt from package-size calculations', t => {
    const f = fixture(t);
    const beforeBytes = auditWechatPackage(f.input, { reportFile: false }).totalBytes;
    fs.writeFileSync(path.join(f.input, BUSINESS_FILE), f.code);
    fs.writeFileSync(path.join(f.input, BUSINESS_FILE + '.map'), f.map);
    assert.throws(() => auditNoSourceMaps(f.input), /source material|source map reference/);
    const audit = auditWechatPackage(f.input, { officialProtection: true, reportFile: false });
    assert.equal(audit.officialSourceMapsExcluded, 1);
    assert.equal(audit.totalBytes, beforeBytes + Buffer.byteLength(f.code) - Buffer.byteLength(f.source));
    for (const name of ['stray.js.map', 'stray.MAP', 'game.js.bak', 'id_rsa.conf', 'original.ts']) {
        const file = path.join(f.input, name); fs.writeFileSync(file, 'sensitive');
        assert.throws(() => auditOfficialSourceMaps(f.input), /不允许/); fs.unlinkSync(file);
    }
    fs.writeFileSync(path.join(f.input, BUSINESS_FILE), f.code.replace('index.js.map', 'data:application/json;base64,e30='));
    assert.throws(() => auditOfficialSourceMaps(f.input), /非配对/);
});
test('an export below 4 MiB still fails when it consumes the space reserved for DevTools compilation', t => {
    const f = fixture(t), initial = auditWechatPackage(f.input, { reportFile: false });
    const padding = path.join(f.input, 'padding.bin');
    fs.writeFileSync(padding, Buffer.alloc(4 * 1024 * 1024 - 128 * 1024 - initial.mainBytes));
    assert.throws(() => auditWechatPackage(f.input, { reportFile: false }), /reserved for DevTools/);
    fs.truncateSync(padding, 4 * 1024 * 1024 - 256 * 1024 - initial.mainBytes);
    const accepted = auditWechatPackage(f.input, { reportFile: false });
    assert(accepted.withinLimits); assert.equal(accepted.mainCompileReserveBytes, 256 * 1024);
    assert.equal(accepted.mainBytes + accepted.mainCompileReserveBytes, accepted.limits.main);
});
test('official CLI failures leave existing deliverables intact; successful downloads assemble a complete audited package', async t => {
    const f = fixture(t);
    await assert.rejects(fortifyWechatCode({ ...f, output: f.input, protect: async () => true }), /相互独立/);
    await assert.rejects(fortifyWechatCode({ ...f, secretConfigPath: path.join(f.input, 'id_rsa.conf'), protect: async () => true }), /私钥必须/);
    fs.mkdirSync(f.output); fs.writeFileSync(path.join(f.output, 'previous.txt'), 'previous deliverable');
    await assert.rejects(fortifyWechatCode({ ...f, protect: async () => false }), /未完成加固/);
    assert.equal(fs.readFileSync(path.join(f.output, 'previous.txt'), 'utf8'), 'previous deliverable');
    const protect = async (input, results, options) => {
        assert.equal(input, f.input); assert.equal(options.secretConfigPath, f.secretConfigPath);
        assert.notEqual(input, results);
        fs.mkdirSync(path.join(results, path.dirname(BUSINESS_FILE)), { recursive: true });
        fs.writeFileSync(path.join(results, BUSINESS_FILE), f.code);
        fs.writeFileSync(path.join(results, BUSINESS_FILE + '.map'), f.map);
        return true;
    };
    await assert.rejects(fortifyWechatCode({ ...f, protect: async (...args) => {
        await protect(...args);
        fs.writeFileSync(path.join(f.results, BUSINESS_FILE), f.code.replace('return { font, frames };',
            'return (function* () { return { font, frames }; })();'));
        return true;
    } }), /素材加载结果无效/);
    assert.equal(fs.readFileSync(path.join(f.output, 'previous.txt'), 'utf8'), 'previous deliverable');
    const validResults = path.join(f.root, 'valid-download');
    const report = await fortifyWechatCode({ ...f, results: validResults, protect });
    assert.equal(report.output, f.output);
    assert.equal(fs.readFileSync(path.join(f.input, BUSINESS_FILE), 'utf8'), f.source);
    assert.equal(fs.readFileSync(path.join(f.output, BUSINESS_FILE), 'utf8'), f.code);
    assert.equal(fs.existsSync(path.join(f.output, BUSINESS_FILE + '.bak')), false);
    assert.equal(fs.existsSync(path.join(f.output, 'title.ttf')), true);
    assert.equal(fs.existsSync(path.join(f.output, 'previous.txt')), false);
    assert.equal(auditOfficialSourceMaps(f.output).size, 1);
});
