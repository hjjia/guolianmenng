const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');

/** Check SDK helper executables before touching an existing preview build. */
function checkEnvironment(editor) {
    if (!fs.existsSync(editor)) throw Error('找不到 Cocos Creator：' + editor);
    const result = { editor, platform: process.platform, architecture: process.arch, intelHelpers: [] };
    if (process.platform !== 'darwin' || process.arch !== 'arm64') return result;
    const resources = path.resolve(path.dirname(editor), '../Resources');
    for (const relative of ['tools/cmft/cmftRelease64',
        'app.asar.unpacked/node_modules/@editor/fbx-gltf-conv/bin/darwin/FBX-glTF-conv',
        'app.asar.unpacked/node_modules/@cocos/fbx-gltf-conv/bin/darwin/FBX-glTF-conv']) {
        const file = path.join(resources, relative); if (!fs.existsSync(file)) continue;
        const info = spawnSync('/usr/bin/file', ['-b', file], { encoding: 'utf8' });
        if (/x86_64/.test(info.stdout) && !/arm64/.test(info.stdout)) result.intelHelpers.push(file);
    }
    if (result.intelHelpers.length) {
        const translated = spawnSync('/usr/bin/arch', ['-x86_64', '/usr/bin/true'], { encoding: 'utf8' });
        if (translated.status !== 0) throw Error('Creator 的 HDR／FBX 导入工具包含 Intel 版本，但当前系统无法运行 Intel 程序。请先安装 Apple Rosetta：softwareupdate --install-rosetta；按安装器提示确认 Apple 许可。');
    }
    return result;
}
function hasImportErrors(log) {
    return /\[Assets\].*(?:Importer exec failed|Failed to import|Bad CPU type in executable|Unknown system error -86)/.test(log)
        || /Failed to resolve __unresolved_\d+ from pack:\/\/\/chunks\//.test(log)
        || /Script "[^"]+" attached to "[^"]+" is missing or invalid/.test(log);
}
module.exports = { checkEnvironment, hasImportErrors };
