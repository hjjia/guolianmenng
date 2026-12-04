#!/usr/bin/env node
/** Build the production scenes in an isolated project; preserve source metadata. */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const platformArg = process.argv.find(v => v.startsWith('--platform='));
const platform = platformArg ? platformArg.slice('--platform='.length) : 'web-mobile';
if (!['web-mobile', 'wechatgame'].includes(platform)) throw new Error('Supported platforms: web-mobile, wechatgame');
const release = process.argv.includes('--release');
const { readGameEnvironment, applyGameEnvironment } = require('./lib/game-environment.cjs');
const gameEnvironment = readGameEnvironment(root, { args: process.argv.slice(2), platform, release });
const buildEnvironment = gameEnvironment.variables;
console.log(`环境：${gameEnvironment.mode}（${gameEnvironment.files.join(' → ')}）`);
const splitWechatScenes = platform === 'wechatgame' && release;
const { BUSINESS_FILE } = require('./lib/wechat-code-protection.cjs');
const officialProtection = process.argv.includes('--official-code-protection');
const unprotected = process.argv.includes('--unprotected');
if (officialProtection && (platform !== 'wechatgame' || !release)) throw Error('Official code protection requires a WeChat release build');
if (unprotected && (platform !== 'wechatgame' || !release || officialProtection)) throw Error('--unprotected requires a WeChat release build without official protection');
const buildName = (platform === 'web-mobile' ? 'local-gameplay' : 'local-wechatgame') + (officialProtection ? '-official' : unprotected ? '-unprotected' : '') + (release ? '-release' : '');
const version = require(path.join(root, 'package.json')).creator.version;
const editor = buildEnvironment.COCOS_CREATOR_BIN || `/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/MacOS/CocosCreator`;
if (!fs.existsSync(editor)) throw new Error('请将 COCOS_CREATOR_BIN 指向 Cocos Creator 可执行文件。');
const { checkEnvironment, hasImportErrors } = require('./lib/cocos-environment.cjs');
checkEnvironment(editor);
// Debug Web scenes and release subpackages use different paths/import maps.
// Keep their Creator caches isolated so changing platform cannot reuse stale scene/script dependencies.
const project = path.join(root, 'temp/gameplay-build-' + platform + (release ? '-release' : ''));
fs.mkdirSync(project, { recursive: true });
// Retire the former preview-only copy; route artwork now lives in its production bundle.
fs.rmSync(path.join(project, 'assets/atlas-preview'), { recursive: true, force: true });
fs.rmSync(path.join(project, 'assets/atlas-preview.meta'), { force: true });
for (const relative of ['assets/scripts/gameplay', 'assets/scripts/shared/random', 'assets/scripts/themes', 'assets/scripts/ui/gameplay', 'assets/bundles']) {
    const target = path.join(project, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.rmSync(target, { recursive: true, force: true });
    fs.cpSync(path.join(root, relative), target, { recursive: true });
    fs.copyFileSync(path.join(root, relative + '.meta'), target + '.meta');

}
require('./lib/copy-adventure-audio.cjs')(root, project);
if (platform === 'wechatgame' && release) {
    const candidates = require('./lib/wechat-candidate-packing.cjs').prepareWechatCandidates(project);
    fs.writeFileSync(path.join(root, 'temp/wechat-candidate-packing-report.json'), JSON.stringify(candidates, null, 2) + '\n');
    console.log(`微信关卡数据无损压紧：${candidates.files.length} 张表，源码减少 ${(candidates.savedSourceBytes / 1024).toFixed(1)} KiB`);
}
fs.rmSync(path.join(project, 'assets/scenes'), { recursive: true, force: true });
fs.mkdirSync(path.join(project, 'assets/scenes'), { recursive: true });
const { scenes, previewScenes, startScene, sceneSources = {} } = require('./config/gameplay-build.json');
const sceneNames = release ? scenes : [...scenes, ...previewScenes];
const adventureSceneDirectory = 'assets/bundles/adventure-scenes';
const gardenSceneBundles = splitWechatScenes ? require('./lib/wechat-garden-scenes.cjs').prepareWechatGardenScenes(project) : {};
const scenePaths = Object.fromEntries(sceneNames.map(name => [name,
    sceneSources[name] || (gardenSceneBundles[name] ? `assets/bundles/${gardenSceneBundles[name]}/${name}.scene`
        : `${splitWechatScenes && name !== startScene ? adventureSceneDirectory : 'assets/scenes'}/${name}.scene`),
]));
for (const [name, destination] of Object.entries(scenePaths)) {
    fs.mkdirSync(path.dirname(path.join(project, destination)), { recursive: true });
    for (const suffix of ['', '.meta']) {
        fs.copyFileSync(path.join(root, (sceneSources[name] || `assets/scenes/${name}.scene`) + suffix), path.join(project, destination + suffix));
    }
}
if (splitWechatScenes) {
    const metadata = JSON.parse(fs.readFileSync(path.join(root, 'assets/scenes.meta'), 'utf8'));
    metadata.uuid = 'bfac3eb7-890f-4272-9d6c-ad220d46acb8';
    metadata.userData = { isBundle: true, bundleName: 'adventure-scenes', priority: 4 };
    fs.writeFileSync(path.join(project, adventureSceneDirectory + '.meta'), JSON.stringify(metadata, null, 2));
}
const { excludeEditorAssets, prepareHubPortraits } = require('./lib/gameplay-editor-assets.cjs');
const excluded = excludeEditorAssets(project, release);
prepareHubPortraits(project);
console.log(`构建排除 ${excluded.files} 个旧版和编辑器资源（源文件 ${(excluded.bytes / 1048576).toFixed(2)} MiB）`);
fs.mkdirSync(path.join(project, 'settings/v2/packages'), { recursive: true });
for (const name of ['project', 'builder', 'information', 'engine']) {
    const relative = 'settings/v2/packages/' + name + '.json';
    if (fs.existsSync(path.join(root, relative))) fs.copyFileSync(path.join(root, relative), path.join(project, relative));
}
if (platform === 'wechatgame' && release) {
    const file = path.join(project, 'settings/v2/packages/builder.json'), settings = JSON.parse(fs.readFileSync(file, 'utf8'));
    const preset = 'wechat_local_subpackages';
    settings.bundleConfig ||= {}; settings.bundleConfig.custom ||= {};
    settings.bundleConfig.custom[preset] = { displayName: '微信资源分包', configs: {
        native: { preferredOptions: { compressionType: 'merge_dep', isRemote: false } },
        web: { preferredOptions: { compressionType: 'merge_dep', isRemote: false } },
        miniGame: { configMode: 'overwrite', overwriteSettings: { wechatgame: { compressionType: 'subpackage', isRemote: false } } },
    } };
    fs.writeFileSync(file, JSON.stringify(settings, null, 2));
    for (const item of fs.readdirSync(path.join(project, 'assets/bundles')).filter(name => name.endsWith('.meta'))) {
        const metadataFile = path.join(project, 'assets/bundles', item), metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8'));
        if (!metadata.userData?.isBundle || metadata.userData.bundleName === 'launch-ui') continue;
        metadata.userData.bundleConfigID = preset;
        fs.writeFileSync(metadataFile, JSON.stringify(metadata, null, 2));
    }
}
require('./lib/copy-boot-branding.cjs')(root, project);
if (platform === 'wechatgame') require('./lib/wechat-project-config.cjs').copyWechatProjectConfig(root, project);
fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ name: 'LocalGameplayPreview', version: '0.1.0', type: '3d',
    creator: { version }, uuid: '9b79351b-0f65-4eaa-9b7b-076bb69ee8b9' }, null, 2));
const wechatProfileFile = path.join(root, 'profiles/v2/packages/wechatgame.json');
const wechatProfile = fs.existsSync(wechatProfileFile) ? JSON.parse(fs.readFileSync(wechatProfileFile, 'utf8')) : {};
const wechatAppId = buildEnvironment.WECHAT_APP_ID || wechatProfile.builder?.options?.wechatgame?.appid || 'touristappid';
applyGameEnvironment(project, gameEnvironment);
const config = path.join(root, 'temp/' + buildName + '-build-config.json');
fs.writeFileSync(config, JSON.stringify({ name: 'LocalGameplay', platform, debug: !release, sourceMaps: false,
    buildPath: path.join(root, 'build', buildName), outputName: platform,
    startScene: JSON.parse(fs.readFileSync(path.join(project, scenePaths[startScene] + '.meta'), 'utf8')).uuid,
    scenes: Object.values(scenePaths).map(relative => ({ url: 'db://' + relative,
        uuid: JSON.parse(fs.readFileSync(path.join(project, relative + '.meta'), 'utf8')).uuid })),
    md5Cache: false, startSceneAssetBundle: false, mainBundleIsRemote: false, mainBundleCompressionType: splitWechatScenes ? 'subpackage' : 'merge_dep', packages: platform === 'web-mobile' ? { 'web-mobile': { orientation: 'portrait' } } : { wechatgame: { orientation: 'portrait', appid: wechatAppId } },
}, null, 2));
const log = path.join(root, 'temp/' + buildName + '-cocos-build.log');
const outputDirectory = path.join(root, 'build', buildName, platform);
const privateConfigFile = path.join(outputDirectory, 'project.private.config.json');
const privateConfig = platform === 'wechatgame' && fs.existsSync(privateConfigFile) ? fs.readFileSync(privateConfigFile) : null;
// Keep the watched project root and the user's DevTools preferences across builds.
fs.mkdirSync(outputDirectory, { recursive: true });
for (const name of fs.readdirSync(outputDirectory)) {
    if (platform === 'wechatgame' && name === 'project.private.config.json') continue;
    fs.rmSync(path.join(outputDirectory, name), { recursive: true, force: true });
}
const environment = { ...buildEnvironment }; delete environment.ELECTRON_RUN_AS_NODE;
let result, buildLog;
for (let attempt = 0; attempt < 2; attempt++) {
    const descriptor = fs.openSync(log, 'w');
    result = spawnSync(editor, ['--project', project, '--build', 'configPath=' + config], { cwd: root, env: environment, stdio: ['ignore', descriptor, descriptor] });
    fs.closeSync(descriptor);
    buildLog = fs.readFileSync(log, 'utf8');
    // A cold Creator project can discover custom scripts after its first asset pass.
    // Keep that pass for diagnosis, then rebuild once with the completed import map.
    // The final pass still has to satisfy every script and exported-resource check.
    const coldScripts = /Failed to resolve .* from pack:|Script "[^"]+" attached to "[^"]+" is missing or invalid/.test(buildLog);
    if (attempt === 0 && !result.error && coldScripts && /build success in/.test(buildLog)) {
        fs.copyFileSync(log, log.replace(/\.log$/, '-cold-import.log'));
        console.log('Creator 脚本首次导入未就绪，保留诊断后重建一次。');
        for (const name of fs.readdirSync(outputDirectory)) {
            if (platform === 'wechatgame' && name === 'project.private.config.json') continue;
            fs.rmSync(path.join(outputDirectory, name), { recursive: true, force: true });
        }
        continue;
    }
    break;
}
// Creator also cleans root files internally; restore preferences if it removed them.
if (privateConfig && !fs.existsSync(privateConfigFile)) fs.writeFileSync(privateConfigFile, privateConfig);
if (result.error || ![0, 36].includes(result.status) || !/build success in/.test(buildLog) || hasImportErrors(buildLog)
    || /run build task .* failed!|\[build-script\]Error|excute-taskbuild-script failed/.test(buildLog)) {
    console.error('构建未完成，请查看：' + log); process.exit(1);
}
// Creator 3.8 can report success with an invalid pack table for a zero-priority bundle.
// Check the exported metadata too: the engine cannot initialize a pack with missing asset entries.
const campBundleFile = ['subpackages', 'assets'].map(folder => path.join(outputDirectory, folder, 'camp-scenes/config.json'))
    .find(file => fs.existsSync(file));
if (!campBundleFile) throw Error('构建缺少营地内页场景资源组');
const campBundle = JSON.parse(fs.readFileSync(campBundleFile, 'utf8'));
const startupBundleFile = ['subpackages', 'assets'].map(folder => path.join(outputDirectory, folder, 'main/config.json'))
    .find(file => fs.existsSync(file));
if (!startupBundleFile) throw Error('构建缺少启动场景资源组');
const startupBundle = JSON.parse(fs.readFileSync(startupBundleFile, 'utf8'));
const configurationUuid = JSON.parse(fs.readFileSync(path.join(root, 'assets/bundles/launch-ui/configs/launch.json.meta'), 'utf8')).uuid;
const digits = configurationUuid.replace(/-/g, ''), alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
let compactConfigurationUuid = digits.slice(0, 2);
for (let index = 2; index < digits.length; index += 3) {
    const value = parseInt(digits.slice(index, index + 3), 16);
    compactConfigurationUuid += alphabet[value >> 6] + alphabet[value & 63];
}
if (!startupBundle.uuids.includes(configurationUuid) && !startupBundle.uuids.includes(compactConfigurationUuid))
    throw Error('启动资源包缺少登录配置，禁止交付会卡在启动页的构建');
function checkScenePackIndices(bundle) {
    const uuids = new Set(bundle.uuids);
    for (const [pack, members] of Object.entries(bundle.packs)) {
        for (const id of members) {
            const present = uuids.has(id) || !bundle.debug && /^\d+$/.test(String(id)) && Number(id) < bundle.uuids.length;
            if (!present) throw Error(`场景资源包 ${bundle.name}/${pack} 缺少资源索引：${id}`);
        }
    }
}
checkScenePackIndices(campBundle);
if (platform === 'wechatgame') {
    const directory = path.join(root, 'build', buildName, platform);
    if (splitWechatScenes) {
        const readBundle = name => JSON.parse(fs.readFileSync(path.join(directory, 'subpackages', name, 'config.json'), 'utf8'));
        const startup = readBundle('main');
        const adventure = readBundle('adventure-scenes');
        for (const [scene, name] of Object.entries(gardenSceneBundles)) {
            const garden = readBundle(name);
            checkScenePackIndices(garden);
            if (!Object.hasOwn(garden.scenes, 'db://' + scenePaths[scene]) || startup.deps.includes(name))
                throw Error('园区地图分包配置错误：' + name);
        }
        if (Object.keys(startup.scenes).length !== 1 || !Object.hasOwn(startup.scenes, 'db://' + scenePaths[startScene])
            || startup.deps.some(name => ['adventure-scenes', 'garden-map-ui', 'theme-fruit'].includes(name))
            || Object.values(scenePaths).filter(relative => relative.startsWith(adventureSceneDirectory + '/'))
                .some(relative => !Object.hasOwn(adventure.scenes, 'db://' + relative))) {
            throw Error('微信启动分包未能与后续场景分离');
        }
        const portraits = readBundle('growth-portraits');
        const campScenes = readBundle('camp-scenes');
        if ([startup, adventure].some(bundle => bundle.deps.includes('camp-scenes'))
            || Object.values(sceneSources).some(source => !Object.hasOwn(campScenes.scenes, 'db://' + source))) {
            throw Error('营地内页场景必须独立于启动和营地首页分包');
        }
        if (portraits.redirect.length || [startup, adventure, readBundle('growth-ui')].some(bundle => bundle.deps.includes('growth-portraits'))) {
            throw Error('高清头像必须通过独立分包按需加载');
        }
        // Keep Cocos' asset metadata from the subpackage export, but load its first bundle locally.
        const localStartup = path.join(directory, path.dirname(BUSINESS_FILE));
        fs.renameSync(path.join(directory, 'subpackages/main'), localStartup);
        fs.renameSync(path.join(localStartup, 'game.js'), path.join(directory, BUSINESS_FILE));
        const gameFile = path.join(directory, 'game.json');
        const game = JSON.parse(fs.readFileSync(gameFile, 'utf8'));
        game.subpackages = (game.subpackages ?? game.subPackages).filter(bundle => bundle.name !== 'main');
        delete game.subPackages;
        fs.writeFileSync(gameFile, JSON.stringify(game));
        const settingsFile = path.join(directory, 'src/settings.json');
        const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
        settings.assets.subpackages = settings.assets.subpackages.filter(name => name !== 'main');
        if (settings.splashScreen?.totalTime === 0) {
            // The WeChat template already paints the branded splash. Cocos disables its second one.
            delete settings.splashScreen.base64src;
            delete settings.splashScreen.bgBase64;
        }
        fs.writeFileSync(settingsFile, JSON.stringify(settings));
    }
    // The template includes archived posters. Current share cards use WeChat-hosted images.
    fs.rmSync(path.join(directory, 'share'), { recursive: true, force: true });
    require('./lib/wechat-project-config.cjs').validateWechatProjectConfig(path.join(directory, 'project.config.json'));
    const bundledEncoder = path.resolve(path.dirname(editor), '../Resources/tools/libwebp_darwin/bin/cwebp');
    const images = require('./lib/wechat-image-compatibility.cjs').prepareWechatImages(directory,
        fs.existsSync(bundledEncoder) ? bundledEncoder : 'cwebp');
    console.log(`微信图片兼容处理通过：${images.adaptedImages} 张；无损压缩 ${images.compressedImages} 张 PNG，节省 ${(images.savedBytes / 1024).toFixed(1)} KiB`);
    if (splitWechatScenes) {
        // Both screens display the same artwork. The native splash can read the launch texture before Cocos starts.
        const { uuid } = JSON.parse(fs.readFileSync(path.join(root, 'assets/bundles/launch-ui/art/logo-guolianmeng.webp.meta'), 'utf8'));
        const logo = `assets/main/native/${uuid.slice(0, 2)}/${uuid}.png`;
        if (!fs.statSync(path.join(directory, logo)).size) throw Error('微信开屏缺少主包标志图');
        const splash = path.join(directory, 'first-screen.js');
        const source = fs.readFileSync(splash, 'utf8');
        const logoCall = /\bloadImage\((['"])logo\.png\1\)/g;
        if (source.match(logoCall)?.length !== 1) throw Error('微信开屏模板缺少唯一的标志图入口');
        fs.writeFileSync(splash, source.replace(logoCall, 'loadImage(' + JSON.stringify(logo) + ')'));
        fs.rmSync(path.join(directory, 'logo.png'), { force: true });
    }
    const backgrounds = require('./lib/wechat-background-compression.cjs').prepareWechatBackgrounds(directory, root, {
        encoder: fs.existsSync(bundledEncoder) ? bundledEncoder : 'cwebp',
        decoder: fs.existsSync(path.join(path.dirname(bundledEncoder), 'dwebp')) ? path.join(path.dirname(bundledEncoder), 'dwebp') : 'dwebp',
    });
    fs.mkdirSync(path.join(root, 'temp'), { recursive: true });
    fs.writeFileSync(path.join(root, 'temp/wechat-background-compression-report.json'), JSON.stringify(backgrounds, null, 2) + '\n');
    console.log(`微信背景编码优化：${backgrounds.images} 张，节省 ${(backgrounds.savedBytes / 1048576).toFixed(2)} MiB；原尺寸及透明通道保留`);
    const fonts = require('./lib/wechat-font-compatibility.cjs').prepareWechatFonts(directory);
    const dialogLicenses = splitWechatScenes ? 'subpackages/dialog-ui/licenses' : 'licenses';
    for (const [source, folder, name] of [
        ['assets/bundles/gameplay-ui/fonts/OFL-MaShanZheng.txt', 'licenses', 'OFL-MaShanZheng.txt'],
        ['assets/bundles/dialog-ui/profile/OFL-numerals.txt', dialogLicenses, 'OFL-numerals-profile.txt'],
        ['assets/bundles/dialog-ui/win/OFL-numerals.txt', dialogLicenses, 'OFL-numerals-win.txt'],
        ['tools/vendor/fflate/LICENSE', 'licenses', 'fflate-MIT.txt'],
    ]) {
        fs.mkdirSync(path.join(directory, folder), { recursive: true });
        fs.copyFileSync(path.join(root, source), path.join(directory, folder, name));
    }
    console.log(`微信字体兼容处理通过：${fonts.length} 个，字形与度量保留`);
    if (release) {
        const startup = require('./lib/wechat-startup-minify.cjs').prepareWechatStartup(directory);
        fs.writeFileSync(path.join(root, 'temp/wechat-startup-minify-report.json'), JSON.stringify(startup, null, 2) + '\n');
        console.log(`微信启动脚本格式压缩：${startup.files.length} 个，节省 ${(startup.savedBytes / 1024).toFixed(1)} KiB`);
    }
}
console.log('Cocos '+platform+' 构建通过：' + path.join(root, 'build', buildName, platform));
if (platform === 'wechatgame' && release) {
    if (officialProtection) {
        fs.copyFileSync(path.join(root, 'build-templates/wechatgame/code.fortify.config.json'), path.join(outputDirectory, 'code.fortify.config.json'));
        // WeChat caches protection by input hash. Changing protection options must also change that hash.
        const configHash = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(outputDirectory, 'code.fortify.config.json'))).digest('hex').slice(0, 12);
        fs.appendFileSync(path.join(outputDirectory, BUSINESS_FILE), `\n/* Official protection configuration: ${configHash} */\n`);
        console.log('微信官方加固输入包已生成（此目录尚未完成官方加固）。');
    } else if (!unprotected) {
        const protection = require('./lib/wechat-code-protection.cjs').protectWechatCode(outputDirectory, {
            reportFile: path.join(root, 'temp/wechat-code-protection-report.json'),
        });
        console.log(`微信业务代码加固通过：${protection.modules} 个模块，${(protection.beforeBytes / 1024).toFixed(0)} → ${(protection.afterBytes / 1024).toFixed(0)} KiB`);
    } else {
        console.log('微信未加固测试包：保留普通压缩与本地资源分包，不执行代码加固。');
    }
    const report = require('./audit-wechat-package.cjs').auditWechatPackage(path.join(root, 'build', buildName, platform));
    console.log(`微信包体检查通过：主包 ${(report.mainBytes / 1048576).toFixed(2)} MiB，总包 ${(report.totalBytes / 1048576).toFixed(2)} MiB，${report.subpackages.length} 个分包`);
}
