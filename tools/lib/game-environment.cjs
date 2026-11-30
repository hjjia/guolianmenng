const fs = require('fs'), path = require('path');

// Literal KEY=value files, shared by Node tools and Creator's older Node runtime.
// Deliberately do not execute shell commands or expand variables.
function parseEnv(source, filename) {
    const variables = Object.create(null);
    for (const [index, raw] of source.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
        const invalid = () => new Error(`${filename}:${index + 1}: 请使用 KEY=value，带空格的值可加引号（不支持跨行值）`);
        if (!match) throw invalid();
        let value = match[2];
        if (value.startsWith('"') || value.startsWith("'")) {
            const quoted = /^("(?:[^"\\]|\\.)*"|'[^']*')\s*(?:#.*)?$/.exec(value);
            if (!quoted) throw invalid();
            value = quoted[1].slice(1, -1);
            if (quoted[1][0] === '"') value = value.replace(/\\([nrt"\\])/g, (_, char) => ({ n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\' })[char]);
        } else value = value.split('#')[0].trim();
        variables[match[1]] = value;
    }
    return variables;
}

function selectedMode(args, fallback) {
    const flags = args.filter(value => value === '--mode' || value.startsWith('--mode='));
    if (flags.length > 1) throw Error('--mode 只能指定一次');
    const flag = flags[0];
    const mode = flag === '--mode' ? args[args.indexOf(flag) + 1] : flag ? flag.slice(7) : fallback;
    if (!mode || !/^[a-z][a-z0-9_-]*$/.test(mode)) throw Error('--mode 需要环境名称，例如 development、test、production');
    return mode;
}

function apiURL(value, name, allowLocal = false) {
    let url;
    try { url = new URL(value); } catch { throw Error(`${name} 必须是有效的 API 地址`); }
    const local = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.pathname === '/';
    if ((url.protocol !== 'https:' && !(allowLocal && local)) || url.username || url.password || url.search || url.hash)
        throw Error(`${name} 必须使用 HTTPS；只有本地开发的回环地址允许 HTTP，且不能带账号、查询参数或片段`);
    return url.href.replace(/\/+$/, '');
}

function booleanValue(value, name) {
    if (!['true', 'false'].includes(value)) throw Error(`${name} 只能为 true 或 false`);
    return value === 'true';
}

function readGameEnvironment(root, { args = [], mode, platform = 'web-mobile', release = false, environment = process.env } = {}) {
    mode = selectedMode(args, mode || environment.GAMEPLAY_MODE || (release || platform !== 'web-mobile' ? 'production' : 'development'));
    const variables = Object.create(null), files = [];
    for (const name of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
        const file = path.join(root, name);
        if (!fs.existsSync(file)) continue;
        Object.assign(variables, parseEnv(fs.readFileSync(file, 'utf8'), name)); files.push(name);
    }
    if (!files.length) throw Error(`找不到 .env 配置，请先创建 .env.${mode}`);
    Object.assign(variables, environment);
    const apiEnvironment = variables.GAMEAPI_ENV || mode;
    if (!['development', 'test', 'production'].includes(apiEnvironment)) throw Error('GAMEAPI_ENV 需要为 development、test 或 production');
    const account = { enabled: false, baseUrl: '', gameId: '', applicationId: '', environment: apiEnvironment };
    const developmentAccount = { enabled: false, environment: 'development', baseUrl: '', gameCode: '', identity: '' };
    const accountNames = ['GAMEAPI_BASE_URL', 'GAMEAPI_GAME_ID', 'GAMEAPI_APPLICATION_ID'];
    const enabled = variables.GAMEAPI_ENABLED === undefined ? accountNames.some(name => !!variables[name]) : booleanValue(variables.GAMEAPI_ENABLED, 'GAMEAPI_ENABLED');
    if (enabled) {
        const missing = accountNames.filter(name => !variables[name]);
        if (missing.length) throw Error(`环境 ${mode} 缺少配置：${missing.join('、')}`);
        const allowLocal = !release && platform === 'web-mobile' && apiEnvironment === 'development';
        account.baseUrl = apiURL(variables.GAMEAPI_BASE_URL, 'GAMEAPI_BASE_URL', allowLocal);
        if (!/^game_[A-Za-z0-9_-]+$/.test(variables.GAMEAPI_GAME_ID)) throw Error('GAMEAPI_GAME_ID 必须是后台生成的 game_ 标识');
        if (!/^app_[A-Za-z0-9_-]+$/.test(variables.GAMEAPI_APPLICATION_ID)) throw Error('GAMEAPI_APPLICATION_ID 必须是后台生成的 app_ 标识，不是微信 AppID');
        Object.assign(account, { enabled: true, gameId: variables.GAMEAPI_GAME_ID, applicationId: variables.GAMEAPI_APPLICATION_ID });
    } else if (release && variables.GAMEAPI_ENABLED !== 'false') {
        throw Error(`环境 ${mode} 尚未配置正式账号服务；本机离线包需显式设置 GAMEAPI_ENABLED=false`);
    }
    if (variables.GAMEAPI_DEVELOPMENT_BASE_URL) {
        if (release || platform !== 'web-mobile' || mode !== 'development' || apiEnvironment !== 'development')
            throw Error('GAMEAPI_DEVELOPMENT_BASE_URL 仅支持 development 环境的本地 Web 预览');
        const baseUrl = apiURL(variables.GAMEAPI_DEVELOPMENT_BASE_URL, 'GAMEAPI_DEVELOPMENT_BASE_URL', true);
        if (!baseUrl.startsWith('http:')) throw Error('开发者登录只支持回环 HTTP 地址');
        if (!/^[a-z][a-z0-9_-]{2,63}$/.test(variables.GAMEAPI_GAME_CODE || '')) throw Error('GAMEAPI_GAME_CODE 必须为后台中的游戏编码');
        if (!/^[a-z0-9_-]{1,48}$/.test(variables.GAMEAPI_DEVELOPMENT_IDENTITY || '')) throw Error('GAMEAPI_DEVELOPMENT_IDENTITY 需要 1～48 位小写字母、数字、下划线或短横线');
        Object.assign(developmentAccount, { enabled: true, baseUrl, gameCode: variables.GAMEAPI_GAME_CODE, identity: variables.GAMEAPI_DEVELOPMENT_IDENTITY });
    }
    return { mode, files, variables, account, developmentAccount };
}

function launchConfiguration(source, environment) {
    return { ...source, account: { ...environment.account }, developmentAccount: { ...environment.developmentAccount },
        showAccountEntry: environment.account.enabled };
}

function advertisingConfiguration(source, environment) {
    const config = JSON.parse(JSON.stringify(source));
    for (const [placement, variable] of Object.entries({ stamina: 'WECHAT_STAMINA_AD_UNIT_ID', continue: 'WECHAT_CONTINUE_AD_UNIT_ID' }))
        if (environment.variables[variable]) config.wechat.rewarded[placement] = environment.variables[variable];
    return config;
}

function writeJSON(file, value) {
    const text = JSON.stringify(value, null, 2) + '\n';
    if (fs.readFileSync(file, 'utf8') !== text) fs.writeFileSync(file, text);
}

function applyGameEnvironment(project, environment) {
    for (const [relative, transform] of [
        ['assets/bundles/launch-ui/configs/launch.json', launchConfiguration],
        ['assets/bundles/gameplay-ui/configs/advertising.json', advertisingConfiguration],
    ]) {
        const file = path.join(project, relative);
        writeJSON(file, transform(JSON.parse(fs.readFileSync(file, 'utf8')), environment));
    }
}

function syncPreviewEnvironment(root) {
    const environment = readGameEnvironment(root, { mode: 'development' });
    const file = path.join(root, 'assets/bundles/launch-ui/configs/launch.json');
    writeJSON(file, launchConfiguration(JSON.parse(fs.readFileSync(file, 'utf8')), environment));
    return environment;
}

module.exports = { parseEnv, selectedMode, readGameEnvironment, launchConfiguration, advertisingConfiguration, applyGameEnvironment, syncPreviewEnvironment };
