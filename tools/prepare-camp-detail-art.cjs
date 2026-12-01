#!/usr/bin/env node
/** Export selected full-resolution camp illustrations; native Prefabs own their placement. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { directory, imageMeta } = require('./lib/map-feature-authoring.cjs');
const { clean } = require('./lib/generated-sprite-alpha.cjs');
const base = 'art-handoff/camp-detail-review-2026-12-01', folder = 'assets/bundles/growth-ui/camp-detail-review';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function main() {
    if (fs.existsSync(base + '/art-manifest.json')) throw Error('已导出；后续修订请另存版本，保留原图与编辑器配置。');
    directory(folder); fs.mkdirSync(base + '/masters', { recursive: true });
    const requests = JSON.parse(fs.readFileSync(base + '/requests.json')), images = [];
    for (const request of requests) {
        const master = base + '/masters/' + request.key + '.png';
        if (!fs.existsSync(master)) fs.copyFileSync(request.path, master);
        const original = fs.readFileSync(master), source = await sharp(original).metadata();
        const pixels = request.transparent ? await clean(sharp(original)) : original;
        const quality = request.transparent ? 92 : 88;
        const bytes = await sharp(pixels).resize({ width: request.width, withoutEnlargement: true }).webp({ quality, alphaQuality: 100, effort: 6 }).toBuffer();
        const info = await sharp(bytes).metadata(), file = folder + '/' + request.key + '.webp';
        if (fs.existsSync(file)) throw Error('拒绝覆盖已有资源：' + file);
        fs.writeFileSync(file, bytes); imageMeta(file, info.width, info.height);
        if (request.key === 'camp-wish-card-v4') {
            const metadata = JSON.parse(fs.readFileSync(file + '.meta'));
            Object.assign(metadata.subMetas.f9941.userData, { borderLeft: 100, borderRight: 210, borderTop: 36, borderBottom: 36 });
            fs.writeFileSync(file + '.meta', JSON.stringify(metadata, null, 2) + '\n');
        }
        images.push({ key: request.key, file, master, width: info.width, height: info.height, bytes: bytes.length, sha256: hash(bytes), masterWidth: source.width, masterHeight: source.height, masterBytes: original.length, masterSha256: hash(original), encoding: 'WebP', quality, alphaQuality: 100, uniformScale: true });
    }
    fs.writeFileSync(base + '/art-manifest.json', JSON.stringify({ generator: 'built-in image_gen', reference: '28-main-pages-restored.png', prompts: 'requests.json', images }, null, 2) + '\n');
    console.log(JSON.stringify({ images: images.length, runtimeBytes: images.reduce((sum, row) => sum + row.bytes, 0), masterBytes: images.reduce((sum, row) => sum + row.masterBytes, 0) }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
