#!/usr/bin/env node
const path = require('path');
const { readGameEnvironment, syncPreviewEnvironment } = require('./lib/game-environment.cjs');
const root = path.resolve(__dirname, '..'), args = process.argv.slice(2);
try {
    const environment = args.includes('--sync-preview') ? syncPreviewEnvironment(root) : readGameEnvironment(root, { args });
    console.log(JSON.stringify({ mode: environment.mode, files: environment.files, account: environment.account,
        developmentAccount: environment.developmentAccount, wechatAppId: environment.variables.WECHAT_APP_ID || null }, null, 2));
    if (args.includes('--sync-preview')) console.log('Creator 预览配置已同步；环境配置请修改 .env 文件。');
} catch (error) { console.error(error.message); process.exitCode = 1; }
