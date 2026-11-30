const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), vm = require('node:vm');
const { BUSINESS_FILE, auditNoSourceMaps } = require('./wechat-code-protection.cjs');

const OFFICIAL_MARKER = 'WXAG_OBF_PLUGIN_BY_';
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
function filesIn(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name);
        return entry.isDirectory() ? filesIn(file) : [file];
    });
}
function readCredentials(file, appid) {
    if (!fs.existsSync(file)) throw Error('缺少官方加固密钥；先运行 npm run gameplay:fortify:wechat -- --init-credentials');
    const content = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
    const sections = content.match(/^\[appid\]\s*\n([^\n]+)\s*\n\[private_key\]\s*\n([\s\S]+)$/);
    if (!sections || sections[1].trim() !== appid) throw Error('加固密钥配置的 AppID 与小游戏不一致');
    const key = crypto.createPrivateKey(sections[2].trim());
    if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 2048) throw Error('官方加固需要至少 2048 位的 RSA 密钥');
    return key;
}
function initCredentials(directory, appid) {
    if (!/^wx[0-9a-f]{16}$/.test(appid)) throw Error('请配置真实的微信小游戏 AppID');
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const secretConfigPath = path.join(directory, 'id_rsa.conf');
    if (!fs.existsSync(secretConfigPath)) {
        const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
        fs.writeFileSync(secretConfigPath, `[appid]\n${appid}\n[private_key]\n${privateKey.export({ type: 'pkcs1', format: 'pem' })}`, { mode: 0o600, flag: 'wx' });
    }
    const key = readCredentials(secretConfigPath, appid);
    const publicKeyFile = path.join(directory, 'public-key.pem');
    fs.writeFileSync(publicKeyFile, crypto.createPublicKey(key).export({ type: 'spki', format: 'pem' }));
    return { secretConfigPath, publicKeyFile };
}
function validateOfficialInput(directory) {
    auditNoSourceMaps(directory);
    const settings = JSON.parse(fs.readFileSync(path.join(directory, 'src/settings.json'), 'utf8'));
    if (settings.engine?.debug !== false) throw Error('官方加固需要正式构建');
    const config = JSON.parse(fs.readFileSync(path.join(directory, 'code.fortify.config.json'), 'utf8'));
    const tasks = config.obfuscation?.tasks;
    if (!tasks?.length || tasks.some(task => ![1, 2, 3].includes(task.level) || !Array.isArray(task.files) || task.files.length !== 1 || task.files[0] !== BUSINESS_FILE)
        || JSON.stringify(config.watermark?.files) !== JSON.stringify([BUSINESS_FILE]) || config.plugin_protect) {
        throw Error('当前官方加固流程只允许业务脚本的混淆和水印，请检查 code.fortify.config.json');
    }
    const source = fs.readFileSync(path.join(directory, BUSINESS_FILE), 'utf8');
    if (source.includes('guolianmeng code protection v1') || source.includes(OFFICIAL_MARKER)) throw Error('不能叠加混淆，请重新运行 npm run gameplay:build:wechat:official');
    return { source, file: BUSINESS_FILE };
}
function validateOfficialResult(code, sourceMap) {
    if (!code.includes(OFFICIAL_MARKER)) throw Error('未发现微信官方加固标记，拒绝生成交付包');
    new vm.Script(code, { filename: BUSINESS_FILE });
    const map = JSON.parse(sourceMap);
    if (map.version !== 3 || !Array.isArray(map.sources) || !map.sources.length || typeof map.mappings !== 'string') throw Error('微信官方加固源码映射格式无效');
}

async function verifyGrowthAssetResult(code) {
    let createAssetsModule, dependencies, createBundleModule, bundleDependencies;
    vm.runInNewContext(code, { System: { register(name, deps, declare) {
        if (name === 'chunks:///_virtual/GrowthAssets.ts') { createAssetsModule = declare; dependencies = deps; }
        if (name === 'chunks:///_virtual/AssetBundleLoader.ts') { createBundleModule = declare; bundleDependencies = deps; }
    } } }, { timeout: 5000, contextCodeGeneration: { strings: false, wasm: false } });
    if (!createAssetsModule) throw Error('官方加固包缺少营地与商店素材模块');

    const frame = { addRef() { return this; } };
    const font = { addRef() { return this; } };
    const ttffont = class {};
    const draws = [];
    const imports = {
        cc: {
            cclegacy: { _RF: { push() {}, pop() {} } },
            Director: { EVENT_AFTER_DRAW: 'after-draw' },
            director: { once: (_event, callback) => draws.push(callback) },
            TTFFont: ttffont,
            assetManager: { getBundle: () => ({ deps: [], load: (_path, type, done) => done(null, type === ttffont ? font : frame) }) },
        },
        './rollupPluginModLoBabelHelpers.js': {
            asyncToGenerator(generator) {
                return async function (...args) {
                    const steps = generator.apply(this, args);
                    let step = steps.next();
                    while (!step.done) step = steps.next(await step.value);
                    return step.value;
                };
            },
        },
    };
    if (createBundleModule) {
        const exports = {};
        const module = createBundleModule((key, value) => (typeof key === 'string' ? exports[key] = value : Object.assign(exports, key)));
        module.setters.forEach((set, index) => set(imports[bundleDependencies[index]] || {}));
        module.execute();
        imports['./AssetBundleLoader.ts'] = exports;
    }
    const exports = {};
    const module = createAssetsModule((key, value) => (typeof key === 'string' ? exports[key] = value : Object.assign(exports, key)));
    module.setters.forEach((set, index) => set(imports[dependencies[index]] || {}));
    module.execute();
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('微信官方加固后的素材加载测试超时')), 5000);
    });
    const ids = ['CU-01', 'IC-08'];
    const load = async () => {
        const assets = await exports.loadGrowthArt(ids);
        if (assets?.font !== font || ids.some(id => assets?.frames?.get?.(id) !== frame)) {
            throw Error('微信官方加固后的素材加载结果无效，商店、营地与背包无法显示');
        }
        if (!exports.preloadGrowthArt) return;
        exports.preloadGrowthArt(['XF-07'], () => true);
        let displayed = false;
        exports.queueGrowthThumbnail({ id: 'XF-08', active: () => true, show: image => { displayed = image === frame; } });
        if (assets.frames.has('XF-07') || displayed) throw Error('微信预载在首帧绘制之前启动');
        draws.shift()?.();
        await new Promise(setImmediate);
        if (!displayed || assets.frames.has('XF-07')) throw Error('微信当前标签的图片没有优先显示');
        draws.shift()?.();
        await new Promise(setImmediate);
        if (assets.frames.get('XF-07') !== frame) throw Error('微信后台预载的头像没有进入缓存');
    };
    await Promise.race([load(), timeout])
        .finally(() => clearTimeout(timer));
}

async function verifyGrowthAssets(code) {
    await verifyGrowthAssetResult(code);
    // DevTools can lower the official output to ES5 a second time. Check that code too.
    const { code: lowered } = require('@swc/core').transformSync(code, { jsc: { target: 'es5' }, minify: false });
    try {
        await verifyGrowthAssetResult(lowered);
    } catch (error) {
        throw Error('官方加固代码经过 SWC 编译后无法加载商店、营地与背包素材', { cause: error });
    }
}
// Only the paired map from the official service is allowed. Ordinary release audits remain strict.
function auditOfficialSourceMaps(directory) {
    const code = fs.readFileSync(path.join(directory, BUSINESS_FILE), 'utf8');
    const mapPath = path.join(directory, BUSINESS_FILE + '.map');
    validateOfficialResult(code, fs.readFileSync(mapPath, 'utf8'));
    for (const file of filesIn(directory)) {
        if (/\.(?:ts|tsx|bak|conf|pem|key)$/i.test(file) || (/\.map$/i.test(file) && file !== mapPath)) {
            throw Error('官方加固包包含不允许的源码、备份或密钥文件：' + path.relative(directory, file));
        }
        if (!file.endsWith('.js')) continue;
        const text = fs.readFileSync(file, 'utf8');
        const references = [...text.matchAll(/sourceMappingURL\s*=\s*([^\s*]+)/g)];
        if (references.some(match => file !== path.join(directory, BUSINESS_FILE) || match[1].replace(/^\.\//, '') !== path.basename(mapPath))) {
            throw Error('官方加固包包含非配对的源码映射引用：' + path.relative(directory, file));
        }
    }
    return new Set([mapPath]);
}
async function fortifyWechatCode({ input, output, secretConfigPath, results, reportFile, protect = require('minigame-code-fortify-cli').protect }) {
    input = path.resolve(input); output = path.resolve(output); results = path.resolve(results);
    if ([input, output, results].some((directory, i, all) => all.some((other, j) => i !== j && (directory === other || directory.startsWith(other + path.sep))))) {
        throw Error('输入包、输出包和官方下载目录必须相互独立');
    }
    for (const directory of [input, output, results]) {
        if (path.resolve(secretConfigPath).startsWith(directory + path.sep)) throw Error('加固私钥必须保存在小游戏包和下载目录之外');
    }
    const { source } = validateOfficialInput(input);
    const appid = JSON.parse(fs.readFileSync(path.join(input, 'project.config.json'), 'utf8')).appid;
    readCredentials(secretConfigPath, appid);
    if (fs.existsSync(results) && fs.readdirSync(results).length) throw Error('官方下载目录必须为空，防止复用过期结果');
    fs.mkdirSync(results, { recursive: true });
    const success = await protect(input, results, {
        secretConfigPath, protectConfigPath: path.join(input, 'code.fortify.config.json'), networkOptions: { timeout_minute: 30 },
    });
    if (success !== true) throw Error('微信官方服务未完成加固；未生成新的交付包，请检查公钥绑定和 CLI 错误信息');
    const code = fs.readFileSync(path.join(results, BUSINESS_FILE), 'utf8');
    const sourceMap = fs.readFileSync(path.join(results, BUSINESS_FILE + '.map'), 'utf8');
    validateOfficialResult(code, sourceMap);
    if (sha256(code) === sha256(source)) throw Error('官方服务返回了未处理的代码');
    await verifyGrowthAssets(code);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    const staging = fs.mkdtempSync(path.join(path.dirname(output), '.official-staging-'));
    try {
        fs.cpSync(input, staging, { recursive: true });
        fs.writeFileSync(path.join(staging, BUSINESS_FILE), code);
        fs.writeFileSync(path.join(staging, BUSINESS_FILE + '.map'), sourceMap);
        // CLI downloads into an empty folder first, so it cannot leave unprotected .bak files in the upload package.
        require('../audit-wechat-package.cjs').auditWechatPackage(staging, { officialProtection: true, reportFile: false });
        fs.rmSync(output, { recursive: true, force: true });
        fs.renameSync(staging, output);
        const audit = require('../audit-wechat-package.cjs').auditWechatPackage(output, { officialProtection: true, reportFile });
        return { tool: 'minigame-code-fortify-cli', toolVersion: require('minigame-code-fortify-cli/package.json').version,
            appid, file: BUSINESS_FILE, output, beforeSha256: sha256(source), afterSha256: sha256(code),
            beforeBytes: Buffer.byteLength(source), afterBytes: Buffer.byteLength(code), mainBytes: audit.mainBytes, totalBytes: audit.totalBytes,
            sourceMap: 'Paired official map; WeChat documents that it is not distributed to clients', requiresDeviceTesting: true };
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
}
module.exports = { BUSINESS_FILE, initCredentials, readCredentials, validateOfficialInput, validateOfficialResult, auditOfficialSourceMaps, fortifyWechatCode, verifyGrowthAssets };
