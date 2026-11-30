const fs = require('node:fs'), path = require('node:path');

function validateWechatProjectConfig(file) {
    const config = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (config.compileType !== 'game') throw Error(`${file}: compileType must be game`);
    if (typeof config.libVersion !== 'string' || !/^(?:\d+\.\d+\.\d+|widelyUsed|latest|trial|development)$/.test(config.libVersion)) {
        throw Error(`${file}: libVersion must be a version string or a supported selector, such as widelyUsed; Cocos' legacy game value is invalid`);
    }
    return config;
}

function copyWechatProjectConfig(root, project) {
    const relative = 'build-templates/wechatgame/project.config.json';
    const { libVersion } = validateWechatProjectConfig(path.join(root, relative));
    const target = path.join(project, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    // Cocos merges this override; AppID and other platform settings still come from the build options.
    fs.writeFileSync(target, JSON.stringify({ libVersion }, null, 2) + '\n');
}

module.exports = { copyWechatProjectConfig, validateWechatProjectConfig };
