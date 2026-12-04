const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const startupDirectory = process.env.WECHAT_BOOT_EXPORT || path.join(__dirname, '../../build-templates/wechatgame');
const source = fs.readFileSync(path.join(startupDirectory, 'first-screen.js'), 'utf8');
const logoMeta = path.join(__dirname, '../../assets/bundles/launch-ui/art/logo-guolianmeng.webp.meta');
const { uuid: logoUuid } = JSON.parse(fs.readFileSync(logoMeta, 'utf8'));
const logoPath = process.env.WECHAT_BOOT_EXPORT && !fs.existsSync(path.join(startupDirectory, 'logo.png'))
    ? `assets/main/native/${logoUuid.slice(0, 2)}/${logoUuid}.png` : 'logo.png';
const expectedArtwork = [logoPath, 'background.png', 'slogan.png'].sort();

async function bootArtwork(missing = {}, stalledFrames = false) {
    const uploads = [], warnings = [];
    class Image {
        set src(url) {
            this.url = url;
            if (process.env.WECHAT_BOOT_EXPORT) assert.ok(fs.existsSync(path.join(startupDirectory, url)), url);
            if (missing[url] === 'pending') return;
            queueMicrotask(() => {
                if (missing[url] === 'error') this.onerror(Error(url));
                else {
                    this.width = 100;
                    this.height = 50;
                    this.onload();
                }
            });
        }
    }
    const gl = new Proxy({
        texImage2D(...args) {
            if (args.at(-1) instanceof Image) uploads.push(args.at(-1).url);
        },
    }, { get: (target, name) => target[name] || (() => ({})) });
    const canvas = { width: 390, height: 844, getContext: () => gl };
    const env = {
        canvas, window: { canvas }, Image, module: {},
        requestAnimationFrame: fn => stalledFrames ? 1 : setTimeout(fn, 1), cancelAnimationFrame: clearTimeout,
        setTimeout: (fn, delay) => setTimeout(fn, delay === 3000 || delay === 250 ? 10 : delay), clearTimeout,
        console: { warn: (...args) => warnings.push(args) },
    };
    vm.runInNewContext(source, env);
    const { start, present, end } = env.module.exports;
    await start('true', 'true', 'false');
    await present();
    await end();
    return { uploads: uploads.sort(), warnings };
}

test('WeChat boot uploads branding when available and continues without failing or stalled decoration', async () => {
    assert.deepEqual(await bootArtwork(), { uploads: expectedArtwork, warnings: [] });
    const result = await bootArtwork({ [logoPath]: 'pending', 'background.png': 'error' });
    assert.deepEqual(result.uploads, []);
    assert.equal(result.warnings.length, 1);
});

test('a suspended splash animation does not delay the engine handoff', async () => {
    assert.deepEqual(await bootArtwork({}, true), { uploads: expectedArtwork, warnings: [] });
});

async function runStartup({ failures = 0, stalledProject = false, stalledScene = false, stalledDraw = false } = {}) {
    const calls = [], modals = [], output = [], listeners = new Set();
    let launchPath = 'db://assets/scenes/Launch.scene', prepare, initialize, scene, requests = 0, packageRequests = 0;
    let preloads = [{ bundle: 'resources' }, { bundle: 'main' }];
    const nativeFiles = {
        loadSubpackage() {
            packageRequests++;
        },
    };
    const launch = { scene: { getComponentInChildren: name => name === 'LaunchScreen' ? { ready: true } : null } };
    const engine = {
        settings: {
            querySettings: (_category, name) => name === 'preloadBundles' ? preloads : launchPath,
            overrideSettings: (_category, name, value) => {
                if (name === 'preloadBundles') preloads = value;
                else { launchPath = value; calls.push('override'); }
            },
        },
        game: {
            onPreProjectInitDelegate: { add: callback => { prepare = callback; } },
            onPostProjectInitDelegate: { add: callback => { initialize = callback; } },
        },
        assetManager: { bundles: [{
            getSceneInfo: name => name === launchPath,
            loadScene: (_name, callback) => {
                requests++;
                calls.push('decode');
                if (!stalledScene) callback(requests <= failures ? new Error('Missing asset') : null, launch);
            },
        }] },
        Director: { EVENT_AFTER_DRAW: 'after-draw' },
        director: {
            on: (_name, callback) => listeners.add(callback),
            off: (_name, callback) => listeners.delete(callback),
            getScene: () => scene,
            runSceneImmediate: asset => {
                scene = asset.scene;
                calls.push('activate');
                if (!stalledDraw) queueMicrotask(() => listeners.forEach(listener => listener()));
            },
        },
    };
    class Application {
        init() { calls.push('init'); }
        async start() {
            calls.push('project');
            if (stalledProject) await new Promise(() => {});
            await prepare();
            for (const { bundle } of preloads) {
                calls.push('bundle:' + bundle);
                if (bundle === 'main') continue; // Cocos resolves this bundle from assets/main.
                await new Promise((resolve, reject) => nativeFiles.loadSubpackage(bundle, undefined,
                    error => error ? reject(error) : resolve()));
            }
            await initialize();
            assert.equal(launchPath, '', 'Cocos must not load the same launch scene on its first tick');
            calls.push('run');
        }
    }
    const startup = fs.readFileSync(path.join(startupDirectory, 'boot.js'), 'utf8');
    const sandbox = {
        module: {},
        console: { info: (...args) => output.push(args), warn: (...args) => output.push(args), error: (...args) => output.push(args) },
        setTimeout: (callback, milliseconds) => setTimeout(callback, Math.max(1, milliseconds / 1000)),
        clearTimeout,
    };
    vm.runInNewContext(startup, sandbox);
    const completed = await sandbox.module.exports.bootWechat({
        firstScreen: {
            end: () => calls.push('end-splash'),
            present: () => calls.push('paint-splash'),
            setProgress: progress => assert.ok(progress < 1, 'splash must not claim the first frame is ready'),
        },
        startSplash: () => calls.push('start-splash'),
        loadApplication: () => ({ Application }),
        loadEngine: () => engine,
        installAdapter: () => calls.push('adapter'),
        platform: { showModal: modal => modals.push(modal) },
        nativeFiles,
    });
    assert.equal(listeners.size, 0);
    return { completed, calls, modals, requests, packageRequests, output };
}

test('WeChat decodes the launch scene before starting the engine loop and reports the first drawn frame', async () => {
    const result = await runStartup();
    assert.equal(result.completed, true);
    assert.equal(result.requests, 1);
    assert.deepEqual(result.calls, ['start-splash', 'adapter', 'init', 'paint-splash', 'end-splash', 'project', 'bundle:main', 'decode', 'override', 'run', 'activate']);
    assert.equal(result.modals.length, 0);
    assert.ok(result.output.some(entry => entry.join(' ').includes('首页已显示')));
    const recovered = await runStartup({ failures: 1 });
    assert.equal(recovered.completed, true);
    assert.equal(recovered.requests, 2);
});

test('the packaged home frame does not request the main or music subpackage', async () => {
    const result = await runStartup();
    assert.equal(result.completed, true);
    assert.equal(result.packageRequests, 0);
    assert.equal(result.modals.length, 0);
});

test('missing package, scene and first-frame callbacks surface the correct WeChat startup code', async () => {
    for (const [options, code] of [
        [{ stalledProject: true }, 'W03-local'],
        [{ stalledScene: true }, 'W04'],
        [{ stalledDraw: true }, 'W05'],
    ]) {
        const result = await runStartup(options);
        assert.equal(result.completed, false);
        assert.equal(result.modals.length, 1);
        assert.match(result.modals[0].content, new RegExp(code + '[。]'));
    }
});
