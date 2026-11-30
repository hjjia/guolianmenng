const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { protectWechatCode, registrations } = require('../../tools/lib/wechat-code-protection.cjs');

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'glm-code-protection-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, 'src')); fs.mkdirSync(path.join(root, 'assets/main'), { recursive: true });
    fs.writeFileSync(path.join(root, 'src/settings.json'), JSON.stringify({ engine: { debug: false } }));
    fs.writeFileSync(path.join(root, 'game.json'), JSON.stringify({ subpackages: [] }));
    const file = path.join(root, 'assets/main/index.js');
    const source = `System.register('chunks:///_virtual/Sharing.ts', ['cc'], function (_export) {
        let cc; return {setters: [function (m) {cc = m;}], execute: function () {
            class Sharing { constructor() {this.sceneName = 'GardenMap';} }
            _export('Sharing', Sharing);
            wx.onShareAppMessage(function () {return {title: '水果连成串，快乐一箩筐', imageUrl: 'share/friend.jpg'};});
            _export('query', function (id) {return cc.lookup(id) + '：继续冒险';});
        }};
    });`;
    fs.writeFileSync(file, source);
    return { root, file, source };
}
test('protected Cocos modules execute with native APIs and serialized property names, without eval or Function', t => {
    const { root, file, source } = fixture(t), result = protectWechatCode(root), code = fs.readFileSync(file, 'utf8');
    assert.notEqual(code, source); assert.equal(result.modules, 1);
    assert.deepEqual(registrations(code), registrations(source));
    function run(text) {
        const exported = {}, calls = [];
        const sandbox = { wx: { onShareAppMessage(fn) { calls.push(fn()); } }, System: { register(name, deps, declare) {
            const m = declare((key, value) => exported[key] = value);
            m.setters[0]({ lookup: id => '关卡' + id }); m.execute();
        } } };
        vm.runInNewContext(text, sandbox, { timeout: 3000, contextCodeGeneration: { strings: false, wasm: false } });
        return JSON.parse(JSON.stringify({ calls, query: exported.query(7), component: new exported.Sharing() }));
    }
    assert.deepEqual(run(code), run(source));
    const once = fs.readFileSync(file); assert.throws(() => protectWechatCode(root), /Already protected/);
    assert.deepEqual(fs.readFileSync(file), once);
});
test('debug builds, source maps and reports placed in the upload folder fail before rewriting business code', t => {
    const { root, file, source } = fixture(t), settings = path.join(root, 'src/settings.json');
    fs.writeFileSync(settings, JSON.stringify({ engine: { debug: true } }));
    assert.throws(() => protectWechatCode(root), /release build/);
    fs.writeFileSync(settings, JSON.stringify({ engine: { debug: false } }));
    fs.writeFileSync(file + '.map', '{}'); assert.throws(() => protectWechatCode(root), /source material/);
    fs.unlinkSync(file + '.map'); fs.writeFileSync(file, source + '\n//# sourceMappingURL=data:application/json;base64,e30=');
    assert.throws(() => protectWechatCode(root), /source map reference/);
    fs.writeFileSync(file, source);
    assert.throws(() => protectWechatCode(root, { reportFile: path.join(root, 'report.json') }), /outside/);
    assert.equal(fs.readFileSync(file, 'utf8'), source);
});
