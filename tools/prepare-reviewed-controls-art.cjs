#!/usr/bin/env node
/** Export review-fix masters once; never part of runtime or the normal build. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { imageMeta } = require('./lib/map-feature-authoring.cjs');
const { clean } = require('./lib/generated-sprite-alpha.cjs');
const base = 'art-handoff/ui-controls-review-fix-2026-12-01';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function main() {
    if (fs.existsSync(base + '/art-manifest.json')) throw Error('已导出，请保留原生编辑；后续美术修订另存版本。');
    const requests = JSON.parse(fs.readFileSync(base + '/requests.json'));
    const images = [];
    for (const request of requests) {
        const master = base + '/masters/' + request.key + '.png';
        if (!fs.existsSync(master)) fs.copyFileSync(request.path, master);
        const original = fs.readFileSync(master), source = await sharp(original).metadata();
        const pixels = await clean(sharp(original));
        const width = request.key === 'header-title-v2' ? 600 : request.key === 'map-continue-card-v2' ? 1024 : request.key === 'world-fox-marker-v2' ? 220 : request.key === 'settings-gear-v2' ? 96 : 320;
        const bytes = await sharp(pixels).resize({ width, withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer();
        const info = await sharp(bytes).metadata(), file = 'assets/bundles/growth-ui/unified/' + request.key + '.webp';
        if (fs.existsSync(file)) throw Error('拒绝覆盖已有导入图：' + file);
        fs.writeFileSync(file, bytes);
        const border = request.key === 'header-title-v2' ? 90 : request.key === 'header-pill-v2' ? Math.floor(info.height / 2) - 1 : request.key === 'map-continue-card-v2' ? 30 : 0;
        imageMeta(file, info.width, info.height, Math.min(border, Math.floor(info.height / 2) - 1));
        if (request.key === 'header-title-v2' || request.key === 'map-continue-card-v2') {
            const metadata = JSON.parse(fs.readFileSync(file + '.meta'));
            Object.assign(metadata.subMetas.f9941.userData, { borderLeft: request.key === 'header-title-v2' ? 90 : 110, borderRight: request.key === 'header-title-v2' ? 90 : 110, borderTop: 12, borderBottom: 12 });
            fs.writeFileSync(file + '.meta', JSON.stringify(metadata, null, 2) + '\n');
        }
        images.push({ key: request.key, master, masterWidth: source.width, masterHeight: source.height, masterBytes: original.length, masterSha256: hash(original), file, width: info.width, height: info.height, bytes: bytes.length, sha256: hash(bytes), encoding: 'WebP', quality: 90, alphaQuality: 100, alphaThreshold: 40, detachedComponentMinPixels: 60 });
    }
    fs.writeFileSync(base + '/art-manifest.json', JSON.stringify({ generator: 'built-in image_gen', prompts: 'requests.json', images }, null, 2) + '\n');
    console.log(JSON.stringify({ images: images.length, masterBytes: images.reduce((n, r) => n + r.masterBytes, 0), runtimeBytes: images.reduce((n, r) => n + r.bytes, 0) }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
