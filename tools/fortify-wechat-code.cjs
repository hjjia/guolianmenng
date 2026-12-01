#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const { BUSINESS_FILE, initCredentials, readCredentials, validateOfficialInput, fortifyWechatCode, verifyGrowthAssets } = require('./lib/wechat-official-protection.cjs');
const { createWechatArchive } = require('./lib/wechat-delivery-archive.cjs');
const root = path.resolve(__dirname, '..');
const { readGameEnvironment } = require('./lib/game-environment.cjs');
const buildEnvironment = readGameEnvironment(root, { args: process.argv.slice(2), platform: 'wechatgame', release: true }).variables;
const input = path.join(root, 'build/local-wechatgame-official-release/wechatgame');
const output = path.join(root, 'build/local-wechatgame-official-protected/wechatgame');
const credentialsDirectory = path.join(root, 'local/wechat-code-fortify-credentials');
const secretConfigPath = path.resolve(buildEnvironment.WECHAT_FORTIFY_SECRET_CONFIG || path.join(credentialsDirectory, 'id_rsa.conf'));
const reportPath = path.join(root, 'temp/wechat-official-protection-report.json');
const archivePath = path.join(path.dirname(output), '果连萌-微信小游戏-官方加固版.zip');
function deliver(report) {
    const appid = JSON.parse(fs.readFileSync(path.join(output, 'project.config.json'), 'utf8')).appid;
    if (report.file !== BUSINESS_FILE || report.appid !== appid || !/^[0-9a-f]{64}$/.test(report.afterSha256 || '')) throw Error('官方加固报告与当前交付包不匹配');
    const protectedReport = { ...report }; delete protectedReport.archive;
    // Keep the current protection receipt available for an offline archive retry if ZIP creation fails.
    fs.writeFileSync(reportPath, JSON.stringify(protectedReport, null, 2) + '\n');
    const archive = createWechatArchive(output, archivePath, report.afterSha256);
    fs.writeFileSync(reportPath, JSON.stringify({ ...protectedReport, archive }, null, 2) + '\n');
    console.log(`完整交付 ZIP 已更新并逐文件校验：${archive.path}（${archive.files} 个文件）`);
}

async function main() {
    if (process.argv.includes('--init-credentials')) {
        const appid = buildEnvironment.WECHAT_APP_ID || JSON.parse(fs.readFileSync(path.join(root, 'build-templates/wechatgame/project.config.json'), 'utf8')).appid;
        const { publicKeyFile } = initCredentials(credentialsDirectory, appid);
        console.log('专用 RSA 密钥已准备；已有私钥不会覆盖。公钥：' + publicKeyFile);
        console.log('请管理员在微信公众平台 → 开发支持 → 研发工具箱 → 密钥管理 添加该公钥。私钥不需要发送给任何人。');
        return;
    }
    if (process.argv.includes('--archive-only')) {
        if (!fs.existsSync(reportPath)) throw Error('缺少官方加固报告，请先运行 npm run gameplay:build:wechat:release');
        const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
        require('./audit-wechat-package.cjs').auditWechatPackage(output, { officialProtection: true, reportFile: false });
        await verifyGrowthAssets(fs.readFileSync(path.join(output, BUSINESS_FILE), 'utf8'));
        deliver(report); return;
    }
    if (!fs.existsSync(input)) throw Error('尚未生成官方加固输入包，请先运行 npm run gameplay:build:wechat:official');
    validateOfficialInput(input);
    const appid = JSON.parse(fs.readFileSync(path.join(input, 'project.config.json'), 'utf8')).appid;
    readCredentials(secretConfigPath, appid);
    if (process.argv.includes('--check')) {
        console.log('官方加固输入包及本地密钥检查通过；此检查不验证微信后台是否已经绑定公钥。');
        return;
    }
    fs.mkdirSync(path.join(root, 'temp'), { recursive: true });
    const results = fs.mkdtempSync(path.join(root, 'temp/wechat-fortify-download-'));
    console.log('正在调用微信官方加固服务；只提交业务 JS，结果下载和完整交付包分别保存。');
    const report = await fortifyWechatCode({ input, output, secretConfigPath, results });
    deliver(report);
    console.log(`微信官方加固完成：${output}\n主包 ${(report.mainBytes / 1048576).toFixed(2)} MiB，总包 ${(report.totalBytes / 1048576).toFixed(2)} MiB（不计官方排错 map）。`);
    console.log('上传前请在微信真机验证启动、关卡、广告和分享。');
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
