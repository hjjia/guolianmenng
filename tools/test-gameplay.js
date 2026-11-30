#!/usr/bin/env node
// Compile with the editor's TypeScript when available; this project needs no test framework install.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const version = require(path.join(root, 'package.json')).creator.version;
const candidates = [
    process.env.COCOS_TYPESCRIPT_PATH,
    path.join(root, 'node_modules/typescript/bin/tsc'),
    `/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript/bin/tsc`,
    path.join(os.homedir(), `Cocos/Creator/${version}/resources/app.asar.unpacked/node_modules/typescript/bin/tsc`),
].filter(Boolean);
const compiler = candidates.find(file => fs.existsSync(file));
if (!compiler) {
    console.error('找不到 TypeScript。请将 COCOS_TYPESCRIPT_PATH 指向 Cocos 内置 typescript/bin/tsc，或安装项目 TypeScript。');
    process.exit(1);
}
const typecheckOnly = process.argv.includes('--typecheck');
const compileOnly = process.argv.includes('--compile-only');
const compile = spawnSync(process.execPath, [compiler, '-p', typecheckOnly ? 'tests/tsconfig.cocos.json' : 'tests/tsconfig.gameplay.json'], { cwd: root, stdio: 'inherit' });
if (compile.error || compile.status !== 0) process.exit(compile.status || 1);
if (typecheckOnly) {
    console.log('游戏规则与 Cocos 组件类型检查通过。');
    process.exit(0);
}
if (compileOnly) { console.log('游戏规则编译通过。'); process.exit(0); }
const files = fs.readdirSync(path.join(root, 'tests/gameplay')).filter(file => file.endsWith('.test.cjs')).sort();
const test = spawnSync(process.execPath, ['--test', ...files.map(file => `tests/gameplay/${file}`)], { cwd: root, stdio: 'inherit' });
process.exit(test.status || (test.error ? 1 : 0));
