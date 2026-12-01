#!/usr/bin/env node
/** Export the approved UI's generated masters; never run as part of a game build. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { directory, imageMeta } = require('./lib/map-feature-authoring.cjs');
const base = 'art-handoff/unified-ui-implementation-2026-11-30';
const destination = 'assets/bundles/growth-ui/unified';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const chrome = [
    ['title', 8, 210, 378, 155, 384, 52], ['panel', 416, 106, 338, 362, 384, 38],
    ['primary', 781, 218, 348, 142, 384, 62], ['secondary', 1155, 217, 355, 144, 384, 60],
    ['navigation', 6, 681, 383, 158, 720, 40], ['selected', 417, 604, 330, 296, 192, 0],
    ['round', 810, 620, 277, 266, 128, 0], ['speech', 1140, 646, 390, 229, 256, 0],
];
const icons = ['shop', 'camp', 'backpack', 'world', 'workshop', 'tasks', 'services', 'orders', 'seed', 'coin', 'energy', 'lock', 'soil', 'fallow', 'water', 'garden-sign'];

const { clean } = require('./lib/generated-sprite-alpha.cjs');

(async () => {
    const manifest = base + '/art-manifest.json';
    if (fs.existsSync(manifest)) throw Error('运行资产已导出；保留 Creator 调整与 UUID。新版本请另存。');
    directory(destination);
    const masters = Object.fromEntries(await Promise.all(['chrome', 'icons'].map(async key => {
        const file = base + '/masters/' + key + '.png', bytes = fs.readFileSync(file), info = await sharp(bytes).metadata();
        return [key, { file, bytes: bytes.length, width: info.width, height: info.height, sha256: hash(bytes) }];
    })));
    const rows = [];
    async function exportSprite(key, master, rect, width, border) {
        const file = destination + '/' + key + '.webp';
        if (fs.existsSync(file)) throw Error('拒绝覆盖已有美术：' + file);
        const pixels = await clean(sharp(masters[master].file).extract(rect));
        const output = await sharp(pixels).resize({ width, withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer();
        const info = await sharp(output).metadata();
        fs.writeFileSync(file, output); imageMeta(file, info.width, info.height, border);
        rows.push({ key, master, rect, file, width: info.width, height: info.height, bytes: output.length, sha256: hash(output), encoding: 'WebP', quality: 90, alphaQuality: 100, alphaThreshold: 40, detachedComponentMinPixels: 60 });
    }
    for (const [key, left, top, width, height, outputWidth, border] of chrome)
        await exportSprite(key, 'chrome', { left, top, width, height }, outputWidth, border);
    const cell = masters.icons.width / 4;
    for (const [i, key] of icons.entries()) {
        const left = Math.round(i % 4 * cell), top = Math.round(Math.floor(i / 4) * cell);
        await exportSprite(key, 'icons', { left, top, width: Math.round((i % 4 + 1) * cell) - left, height: Math.round((Math.floor(i / 4) + 1) * cell) - top }, ['soil', 'fallow'].includes(key) ? 256 : 192, 0);
    }
    fs.writeFileSync(manifest, JSON.stringify({ generator: 'built-in image_gen', reference: 'art-handoff/unified-design-review-2026-11-30/28-main-pages-restored.png', masters, images: rows }, null, 2) + '\n');
    console.log(JSON.stringify({ sprites: rows.length, masterBytes: Object.values(masters).reduce((n, r) => n + r.bytes, 0), runtimeBytes: rows.reduce((n, r) => n + r.bytes, 0) }));
})().catch(error => { console.error(error); process.exitCode = 1; });
