const fs = require('node:fs'), path = require('node:path');
/** Sync startup templates. The builder still generates game.json and its subpackage declarations. */
module.exports = function copyBootBranding(root, project) {
    const settings = JSON.parse(fs.readFileSync(path.join(root, 'settings/v2/packages/builder.json'), 'utf8'));
    const configured = settings['splash-setting']?.url;
    const logo = configured?.startsWith('project://settings/') ? configured.slice('project://'.length) : 'settings/launch-cloud-logo.png';
    fs.mkdirSync(path.dirname(path.join(project, logo)), { recursive: true });
    fs.copyFileSync(path.join(root, logo), path.join(project, logo));
    for (const name of ['game.ejs', 'boot.js', 'first-screen.js', 'slogan.png']) {
        const relative = 'build-templates/wechatgame/' + name;
        fs.mkdirSync(path.dirname(path.join(project, relative)), { recursive: true });
        fs.copyFileSync(path.join(root, relative), path.join(project, relative));
    }
};
