#!/usr/bin/env node
/** Selected review masters -> native sprite assets. Run once, outside builds. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { clean } = require('./lib/generated-sprite-alpha.cjs');
const { imageMeta } = require('./lib/map-feature-authoring.cjs');
const base = 'art-handoff/ui-detail-review-2026-12-01';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function main() {
    const manifest = base + '/art-manifest.json';
    if (fs.existsSync(manifest)) throw Error('本轮素材已导入，后续调整请另存版本。');
    let requests = JSON.parse(fs.readFileSync(base + '/requests.json'));
    if (fs.existsSync(base + '/button-refinement.json')) requests = [...requests.filter(r => r.key !== 'map-continue-button-v3'), JSON.parse(fs.readFileSync(base + '/button-refinement.json'))];
    const images = [];
    for (const r of requests) {
        const master = base + '/masters/' + r.key + '.png';
        if (!fs.existsSync(master)) fs.copyFileSync(r.path, master);
        const original = fs.readFileSync(master), source = await sharp(original).metadata();
        // Fog retains the complete soft alpha gradient; solid sprites discard detached speckles.
        const fog = r.key === 'locked-mist-v3';
        const pixels = fog ? await sharp(original).trim({ threshold: 1 }).png().toBuffer() : await clean(sharp(original));
        const bytes = await sharp(pixels).resize({ width: r.width, withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer();
        const info = await sharp(bytes).metadata(), destination = r.key.endsWith('entrance-v3') ? 'atlas-map-ui' : 'growth-ui';
        const file = 'assets/bundles/' + destination + '/unified/' + r.key + '.webp';
        if (fs.existsSync(file)) throw Error('拒绝覆盖已有图：' + file);
        fs.writeFileSync(file, bytes); imageMeta(file, info.width, info.height);
        const metadata = JSON.parse(fs.readFileSync(file + '.meta'));
        const sliced = ['garden-nameplate-v3', 'map-continue-card-v3', 'map-continue-button-v3', 'map-continue-button-v4', 'navigation-ribbon-v3'].includes(r.key);
        if (sliced) {
            const end = r.key.startsWith('map-continue-button-') ? Math.floor(info.height / 2) : r.key === 'garden-nameplate-v3' ? 80 : 100;
            Object.assign(metadata.subMetas.f9941.userData, { borderLeft: end, borderRight: end, borderTop: 8, borderBottom: 8 });
            fs.writeFileSync(file + '.meta', JSON.stringify(metadata, null, 2) + '\n');
        }
        images.push({ key: r.key, master, masterWidth: source.width, masterHeight: source.height, masterBytes: original.length, masterSha256: hash(original), file, width: info.width, height: info.height, bytes: bytes.length, sha256: hash(bytes), encoding: 'WebP', quality: 90, alphaQuality: 100, alphaThreshold: fog ? null : 40 });
    }
    fs.writeFileSync(manifest, JSON.stringify({ generator: 'built-in image_gen', prompts: 'requests.json', images }, null, 2) + '\n');
    console.log(JSON.stringify({ images: images.length, masterBytes: images.reduce((n, r) => n + r.masterBytes, 0), runtimeBytes: images.reduce((n, r) => n + r.bytes, 0) }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
