const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { parseEnv, readGameEnvironment, launchConfiguration, applyGameEnvironment } = require('../../tools/lib/game-environment.cjs');

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guolianmeng-env-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (file, contents) => { const target = path.join(root, file); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, contents); };
    write('.env', 'WECHAT_APP_ID=wx_local\n');
    write('.env.development', 'GAMEAPI_ENV=development\nGAMEAPI_ENABLED=false\nGAMEAPI_DEVELOPMENT_BASE_URL=http://127.0.0.1:8080\nGAMEAPI_GAME_CODE=guolianmeng\nGAMEAPI_DEVELOPMENT_IDENTITY=developer\n');
    write('.env.production', 'GAMEAPI_ENV=production\nGAMEAPI_ENABLED=true\nGAMEAPI_BASE_URL=https://api.example.test\nGAMEAPI_GAME_ID=game_local\nGAMEAPI_APPLICATION_ID=app_local\n');
    const launch = { title: '编辑器标题', platformNotice: ['作者公告'], showAccountEntry: false, showPolicyLinks: true,
        developmentAccount: { enabled: true, baseUrl: 'http://localhost:9999', identity: 'stale' }, custom: { author: true } };
    write('assets/bundles/launch-ui/configs/launch.json', JSON.stringify(launch));
    write('assets/bundles/gameplay-ui/configs/advertising.json', JSON.stringify({ wechat: { rewarded: { stamina: 'authored-unit', continue: '' } } }));
    return { root, write, launch, read: options => readGameEnvironment(root, { environment: {}, ...options }) };
}

test('env values are literal, support quotes and comments, and reject malformed lines', () => {
    const parsed = parseEnv('\uFEFF# comment\r\nexport API="https://example.test/#literal" # note\r\nEMPTY=\r\nTEXT= plain # note\nLITERAL=\'$(whoami) ${HOME}\'\n', '.env');
    assert.deepEqual({ ...parsed }, { API: 'https://example.test/#literal', EMPTY: '', TEXT: 'plain', LITERAL: '$(whoami) ${HOME}' });
    for (const line of ['bad line', 'URL="unclosed', 'URL="value" garbage']) assert.throws(() => parseEnv(line, '.env.local'), /\.env.local:1/);
});

test('mode files override common files; process variables have final priority without mutation', t => {
    const f = fixture(t);
    f.write('.env.local', 'GAMEAPI_BASE_URL=https://common-local.test\n');
    f.write('.env.production.local', 'GAMEAPI_BASE_URL=https://production-local.test\n');
    const local = f.read({ args: ['--mode', 'production'] });
    assert.equal(local.account.baseUrl, 'https://production-local.test');
    assert.deepEqual(local.files, ['.env', '.env.local', '.env.production', '.env.production.local']);
    const inherited = { GAMEAPI_BASE_URL: 'https://ci.test' };
    assert.equal(f.read({ args: ['--mode=production'], environment: inherited }).account.baseUrl, 'https://ci.test');
    assert.deepEqual(inherited, { GAMEAPI_BASE_URL: 'https://ci.test' });
    for (const args of [['--mode'], ['--mode=../production'], ['--mode='], ['--mode=test', '--mode=production']]) assert.throws(() => f.read({ args }), /--mode/);
});

test('Web preview defaults to development, mini-game and release default to production', t => {
    const f = fixture(t);
    const preview = f.read();
    assert.equal(preview.mode, 'development'); assert.equal(preview.developmentAccount.enabled, true);
    assert.equal(preview.developmentAccount.identity, 'developer');
    for (const options of [{ platform: 'wechatgame' }, { release: true }]) {
        const production = f.read(options);
        assert.equal(production.mode, 'production'); assert.equal(production.account.enabled, true);
        assert.equal(production.developmentAccount.enabled, false);
        assert.equal(JSON.stringify(production.developmentAccount).includes('127.0.0.1'), false);
    }
    assert.throws(() => f.read({ args: ['--mode=development'], platform: 'wechatgame' }), /仅支持/);
    assert.throws(() => f.read({ args: ['--mode=development'], release: true }), /仅支持/);
});

test('local overrides select a different developer identity without editing the launch asset', t => {
    const f = fixture(t);
    f.write('.env.development.local', 'GAMEAPI_DEVELOPMENT_IDENTITY=developer_2\nGAMEAPI_DEVELOPMENT_BASE_URL=http://localhost:8181\n');
    const config = f.read();
    assert.equal(config.developmentAccount.identity, 'developer_2');
    assert.equal(config.developmentAccount.baseUrl, 'http://localhost:8181');
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.root, 'assets/bundles/launch-ui/configs/launch.json'))).developmentAccount.identity, 'stale');
});

test('production fails early for missing IDs, invalid addresses, and unsupported values', t => {
    const f = fixture(t), production = { mode: 'production', platform: 'wechatgame', release: true };
    for (const [environment, message] of [
        [{ GAMEAPI_GAME_ID: '' }, /GAMEAPI_GAME_ID/],
        [{ GAMEAPI_APPLICATION_ID: 'wx_not_an_application' }, /GAMEAPI_APPLICATION_ID/],
        [{ GAMEAPI_BASE_URL: 'http://127.0.0.1:8080' }, /HTTPS/],
        [{ GAMEAPI_BASE_URL: 'https://user:password@api.test' }, /HTTPS/],
        [{ GAMEAPI_BASE_URL: 'https://api.test?target=local' }, /HTTPS/],
        [{ GAMEAPI_ENV: 'prod' }, /GAMEAPI_ENV/],
        [{ GAMEAPI_ENABLED: '1' }, /GAMEAPI_ENABLED/],
    ]) assert.throws(() => f.read({ ...production, environment }), message);
    const offline = f.read({ ...production, environment: { GAMEAPI_ENABLED: 'false' } });
    assert.equal(offline.account.enabled, false); assert.equal(offline.account.baseUrl, '');
});

test('developer login rejects remote servers, URL decorations, and invalid accounts', t => {
    const f = fixture(t);
    for (const baseUrl of ['http://192.168.1.2:8080', 'http://localhost:8080/path', 'https://api.test', 'http://localhost:8080?x=1'])
        assert.throws(() => f.read({ environment: { GAMEAPI_DEVELOPMENT_BASE_URL: baseUrl } }));
    assert.throws(() => f.read({ environment: { GAMEAPI_DEVELOPMENT_IDENTITY: 'Developer space' } }), /GAMEAPI_DEVELOPMENT_IDENTITY/);
});

test('injecting an isolated build clears stale login data and retains authored content', t => {
    const f = fixture(t), config = f.read({ mode: 'production' });
    const injected = launchConfiguration(f.launch, config);
    assert.deepEqual(injected.custom, f.launch.custom); assert.deepEqual(injected.platformNotice, f.launch.platformNotice);
    assert.equal(injected.title, f.launch.title); assert.equal(injected.showPolicyLinks, true);
    assert.equal(injected.showAccountEntry, true); assert.equal(injected.developmentAccount.enabled, false);
    assert.equal(f.launch.developmentAccount.identity, 'stale');
    applyGameEnvironment(f.root, config);
    const production = fs.readFileSync(path.join(f.root, 'assets/bundles/launch-ui/configs/launch.json'), 'utf8');
    assert.equal(production.includes('localhost'), false); assert.equal(production.includes('stale'), false);
    assert.equal(JSON.parse(production).account.baseUrl, 'https://api.example.test');
    applyGameEnvironment(f.root, f.read());
    const preview = JSON.parse(fs.readFileSync(path.join(f.root, 'assets/bundles/launch-ui/configs/launch.json')));
    assert.equal(preview.developmentAccount.enabled, true); assert.equal(preview.account.enabled, false); assert.equal(preview.account.baseUrl, '');
    assert.deepEqual(preview.custom, f.launch.custom);
});

test('Creator build hooks snapshot the selected env and inject native settings without modifying source assets', t => {
    const f = fixture(t), hooks = require('../../extensions/game-environment/hooks.js');
    const previous = global.Editor; global.Editor = { Project: { path: f.root } }; t.after(() => { global.Editor = previous; });
    const options = { taskId: 'env-test', platform: 'wechatgame', debug: false, packages: {} };
    const source = fs.readFileSync(path.join(f.root, 'assets/bundles/launch-ui/configs/launch.json'), 'utf8');
    const result = { dest: f.root, paths: { settings: path.join(f.root, 'settings.json') }, settings: { engine: { debug: false } } };
    hooks.onBeforeBuild(options);
    f.write('.env.production.local', 'GAMEAPI_BASE_URL=https://changed-during-build.test\n');
    hooks.onBeforeCompressSettings(options, result);
    assert.equal(result.settings.gameEnvironment.configuration.account.baseUrl, 'https://api.example.test');
    assert.equal(result.settings.gameEnvironment.configuration.developmentAccount.enabled, false);
    assert.equal(result.settings.engine.debug, false);
    f.write('settings.json', JSON.stringify(result.settings)); f.write('project.config.json', '{"appid":"stale","libVersion":"widelyUsed"}');
    hooks.onAfterBuild(options, result);
    assert.equal(JSON.parse(fs.readFileSync(path.join(f.root, 'project.config.json'))).appid, 'wx_local');
    assert.equal(fs.readFileSync(path.join(f.root, 'assets/bundles/launch-ui/configs/launch.json'), 'utf8'), source);
});

test('Creator preview extension watches local env changes and releases its watcher on unload', async t => {
    const f = fixture(t), extension = require('../../extensions/game-environment/main.js');
    const previous = global.Editor; global.Editor = { Project: { path: f.root } };
    t.after(() => { extension.unload(); global.Editor = previous; });
    extension.load();
    f.write('.env.development.local', 'GAMEAPI_DEVELOPMENT_IDENTITY=preview_author\n');
    const launchPath = path.join(f.root, 'assets/bundles/launch-ui/configs/launch.json');
    const deadline = Date.now() + 5000;
    while (JSON.parse(fs.readFileSync(launchPath)).developmentAccount.identity !== 'preview_author') {
        assert.ok(Date.now() < deadline, 'env changes should reach Creator without a manual sync');
        await new Promise(resolve => setTimeout(resolve, 50));
    }
    extension.unload();
    f.write('.env.development.local', 'GAMEAPI_DEVELOPMENT_IDENTITY=after_unload\n');
    await new Promise(resolve => setTimeout(resolve, 900));
    assert.equal(JSON.parse(fs.readFileSync(launchPath)).developmentAccount.identity, 'preview_author');
});
