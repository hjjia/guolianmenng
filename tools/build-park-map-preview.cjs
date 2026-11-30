#!/usr/bin/env node
/** Build the authored maps and battle in an isolated project; never rewrite source scenes or metadata. */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const version = require(path.join(root, 'package.json')).creator.version;
const editor = process.env.COCOS_CREATOR_BIN || `/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/MacOS/CocosCreator`;
if (!fs.existsSync(editor)) throw new Error('请将 COCOS_CREATOR_BIN 指向 Cocos Creator 可执行文件。');
const { checkEnvironment, hasImportErrors } = require('./lib/cocos-environment.cjs');
checkEnvironment(editor);
const project = path.join(root, 'temp/park-map-preview-project');
fs.mkdirSync(project, { recursive: true });
for (const relative of ['assets/scripts/gameplay', 'assets/scripts/shared/random', 'assets/scripts/themes', 'assets/scripts/ui/gameplay', 'assets/bundles']) {
    const target = path.join(project, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.rmSync(target, { recursive: true, force: true });
    fs.cpSync(path.join(root, relative), target, { recursive: true });
    fs.copyFileSync(path.join(root, relative + '.meta'), target + '.meta');

}
require('./lib/copy-adventure-audio.cjs')(root, project);
fs.rmSync(path.join(project, 'assets/scenes'), { recursive: true, force: true });
fs.mkdirSync(path.join(project, 'assets/scenes'), { recursive: true });
const {scenes:sceneNames,sceneSources={}}=require('./config/gameplay-build.json');
for(const name of sceneNames){
    const scene=JSON.parse(fs.readFileSync(path.join(root,sceneSources[name]||'assets/scenes/'+name+'.scene'),'utf8'));
    const skybox=scene.find(o=>o.__type__==='cc.SkyboxInfo');
    if(skybox?._enabled)throw new Error(name+' 是2D页面，需要在场景文件中关闭天空盒，不能等到onLoad再关闭。');
    const skyCamera=scene.find(o=>o.__type__==='cc.Camera'&&(o._clearFlags&8));
    if(skyCamera)throw new Error(name+' 已关闭天空盒，请将 '+scene[skyCamera.node.__id__]._name+' 的 Clear Flags 改为 SOLID_COLOR。');
}
for(const name of sceneNames)for(const ext of ['', '.meta']){const relative=(sceneSources[name]||'assets/scenes/'+name+'.scene')+ext;fs.copyFileSync(path.join(root,relative),path.join(project,relative));}
fs.mkdirSync(path.join(project, 'settings/v2/packages'), { recursive: true });
for(const name of ['project','builder','information']){
    const relative='settings/v2/packages/'+name+'.json';
    if(fs.existsSync(path.join(root,relative)))fs.copyFileSync(path.join(root,relative),path.join(project,relative));
}
require('./lib/copy-boot-branding.cjs')(root,project);
fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ name: 'LocalGameplayPreview', version: '0.1.0', type: '3d',
    creator: { version }, uuid: '9b79351b-0f65-4eaa-9b7b-076bb69ee8b9' }, null, 2));
const config = path.join(root, 'temp/park-map-preview-config.json');
fs.writeFileSync(config, JSON.stringify({ name: 'LocalGameplay', platform: 'web-mobile', debug: true,
    buildPath: path.join(root, 'build/park-map-preview'), outputName: 'web-mobile',
    startScene: JSON.parse(fs.readFileSync(path.join(root, 'assets/scenes/AtlasMapV4.scene.meta'), 'utf8')).uuid, scenes: sceneNames.map(name=>{const source=sceneSources[name]||'assets/scenes/'+name+'.scene';return {url:'db://'+source,uuid:JSON.parse(fs.readFileSync(path.join(root,source+'.meta'),'utf8')).uuid};}),
    md5Cache: false, mainBundleIsRemote: false, mainBundleCompressionType: 'merge_dep', packages: { 'web-mobile': { orientation: 'portrait' } },
}, null, 2));
const log = path.join(root, 'temp/park-map-preview-build.log');
const descriptor = fs.openSync(log, 'w');
fs.rmSync(path.join(root,'build/park-map-preview/web-mobile'),{recursive:true,force:true});
const environment = { ...process.env }; delete environment.ELECTRON_RUN_AS_NODE;
const result = spawnSync(editor, ['--project', project, '--build', 'configPath=' + config], { cwd: root, env: environment, stdio: ['ignore', descriptor, descriptor] });
fs.closeSync(descriptor);
const buildLog = fs.readFileSync(log, 'utf8');
if (result.error || ![0, 36].includes(result.status) || !/build success in/.test(buildLog) || hasImportErrors(buildLog)
    || /run build task .* failed!|\[build-script\]Error|excute-taskbuild-script failed/.test(buildLog)) {
    console.error('构建未完成，请查看：' + log); process.exit(1);
}
console.log('Cocos Web 构建通过：' + path.join(root, 'build/park-map-preview/web-mobile'));
