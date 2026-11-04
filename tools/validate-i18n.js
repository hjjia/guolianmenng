#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const projectRoot = path.resolve(__dirname, '..');
const languageDirectory = path.join(projectRoot, 'assets/resources/i18n');

function readLanguage(language) {
    const sourcePath = path.join(languageDirectory, `${language}.ts`);
    let source = fs.readFileSync(sourcePath, 'utf8');
    source = source.slice(source.indexOf('export const languages ='))
        .replace('export const languages =', 'const languages =');
    source = source.slice(0, source.indexOf('\n\nif (!win.languages)'));

    const context = {
        gameBrand: {
            locales: {
                zh: { displayName: '果连萌', shareTitle: '果连萌', pieceName: '水果' },
                en: { displayName: 'Fruit Crash', shareTitle: 'Fruit Crash', pieceName: 'fruit' },
            },
            pieceName: '水果',
        },
    };
    return vm.runInNewContext(`${source}\nlanguages`, context, { filename: sourcePath });
}

function flatten(value, prefix = '', output = new Map()) {
    for (const [key, child] of Object.entries(value)) {
        const fullKey = prefix ? `${prefix}.${key}` : key;
        if (child && typeof child === 'object') flatten(child, fullKey, output);
        else output.set(fullKey, String(child));
    }
    return output;
}

const zh = flatten(readLanguage('zh'));
const en = flatten(readLanguage('en'));
const errors = [];

for (const key of zh.keys()) {
    if (!en.has(key)) errors.push(`英文缺少键：${key}`);
}
for (const key of en.keys()) {
    if (!zh.has(key)) errors.push(`中文缺少键：${key}`);
}
for (const [key, value] of en) {
    if (/[\u3400-\u9fff]/.test(value)) errors.push(`英文值仍含中文：${key} = ${value}`);
}

function walk(directory, output = []) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.name === 'node_modules') continue;
        const filePath = path.join(directory, entry.name);
        if (entry.isDirectory()) walk(filePath, output);
        else if (entry.name.endsWith('.ts')) output.push(filePath);
    }
    return output;
}

const literalPattern = /i18n\.t\(\s*['"]([^'"]+)['"]/g;
for (const filePath of walk(path.join(projectRoot, 'assets/scripts'))) {
    const source = fs.readFileSync(filePath, 'utf8');
    let match;
    while ((match = literalPattern.exec(source))) {
        const key = match[1];
        if (key.endsWith('.')) continue;
        if (!zh.has(key) || !en.has(key)) {
            errors.push(`代码使用了未定义的键：${path.relative(projectRoot, filePath)} -> ${key}`);
        }
    }
}

function walkSceneFiles(directory, output = []) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const filePath = path.join(directory, entry.name);
        if (entry.isDirectory()) walkSceneFiles(filePath, output);
        else if (/\.(prefab|scene)$/.test(entry.name)) output.push(filePath);
    }
    return output;
}

for (const filePath of walkSceneFiles(path.join(projectRoot, 'assets'))) {
    let document;
    try {
        document = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
        continue;
    }
    for (const component of document) {
        if (!component || !Array.isArray(component.spriteList)) continue;
        const items = component.spriteList
            .map((reference) => document[reference.__id__])
            .filter((item) => item?.__type__ === 'LocalizedSpriteItem');
        if (!items.length) continue;
        for (const language of ['zh', 'en']) {
            const item = items.find((candidate) => candidate.language === language);
            if (!item?.spriteFrame?.__uuid__) {
                errors.push(`本地化图片缺少 ${language} 资源：${path.relative(projectRoot, filePath)}`);
            }
        }
    }
}

if (errors.length) {
    console.error(`多语言校验失败（${errors.length} 项）：`);
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
}

console.log(`多语言校验通过：中英文各 ${zh.size} 个文案键，未发现漏翻或英文值残留中文。`);
