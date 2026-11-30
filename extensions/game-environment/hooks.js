const fs = require('fs'), path = require('path');
const { readGameEnvironment, launchConfiguration } = require('../../tools/lib/game-environment.cjs');
const environments = new Map();
const key = options => options.taskId || options.buildPath;
exports.throwError = true;

exports.onBeforeBuild = function (options) {
    const mode = options.packages?.['game-environment']?.mode;
    const environment = readGameEnvironment(Editor.Project.path, {
        mode: mode && mode !== 'auto' ? mode : undefined, platform: options.platform, release: !options.debug,
    });
    environments.set(key(options), environment);
    console.log(`[game-environment] ${environment.mode}（${environment.files.join(' → ')}）`);
};

exports.onBeforeCompressSettings = function (options, result) {
    const environment = environments.get(key(options));
    if (!environment) throw Error('构建缺少已校验的 .env 配置，请重新构建');
    // Use the engine's native settings channel; leave packed assets and their content hashes intact.
    result.settings.gameEnvironment = { mode: environment.mode, configuration: launchConfiguration({}, environment) };
};

exports.onAfterBuild = function (options, result) {
    const environment = environments.get(key(options));
    if (!environment) throw Error('构建缺少已校验的 .env 配置，请重新构建');
    try {
        const settings = JSON.parse(fs.readFileSync(result.paths.settings, 'utf8'));
        if (settings.gameEnvironment?.mode !== environment.mode) throw Error('导出产物缺少 .env 环境配置，请检查 Creator 构建日志');
        if (options.platform === 'wechatgame' && environment.variables.WECHAT_APP_ID) {
            const file = path.join(result.dest, 'project.config.json');
            const config = JSON.parse(fs.readFileSync(file, 'utf8'));
            config.appid = environment.variables.WECHAT_APP_ID;
            fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
        }
    } finally { environments.delete(key(options)); }
};

exports.onError = function (options) { environments.delete(key(options)); };
