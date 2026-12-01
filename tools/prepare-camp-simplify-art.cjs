#!/usr/bin/env node
/** Export selected masters once, retaining originals outside the runtime bundle. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { clean } = require('./lib/generated-sprite-alpha.cjs');
const { directory, imageMeta } = require('./lib/map-feature-authoring.cjs');
const base = 'art-handoff/camp-simplify-review-2026-12-01', folder = 'assets/bundles/growth-ui/camp-simplify-review';
const hash = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
async function main() {
    if (fs.existsSync(base + '/art-manifest.json')) throw Error('已导出；修订另存版本。');
    directory(folder); fs.mkdirSync(base + '/masters', { recursive: true });
    const requests = JSON.parse(fs.readFileSync(base + '/requests.json')), images = [];
    for (const request of requests) {
        const master = base + '/masters/' + request.key + '.png';
        if (!fs.existsSync(master)) fs.copyFileSync(request.path, master);
        const original = fs.readFileSync(master), source = await sharp(original).metadata();
        const pixels = request.transparent ? await clean(sharp(original)) : original, quality = request.transparent ? 92 : 88;
        const bytes = await sharp(pixels).resize({ width: request.width, withoutEnlargement: true }).webp({ quality, alphaQuality: 100, effort: 6 }).toBuffer();
        const info = await sharp(bytes).metadata(), file = folder + '/' + request.key + '.webp';
        if (fs.existsSync(file)) throw Error('保留已有资源：' + file);
        fs.writeFileSync(file, bytes); imageMeta(file, info.width, info.height);
        if (['camp-wish-paper-v5', 'camp-progress-track-v5'].includes(request.key)) {
            const metadata = JSON.parse(fs.readFileSync(file + '.meta')), edge = request.key === 'camp-progress-track-v5' ? Math.floor(info.height / 2) : 80;
            Object.assign(metadata.subMetas.f9941.userData, { borderLeft: edge, borderRight: request.key === 'camp-wish-paper-v5' ? 110 : edge, borderTop: request.key === 'camp-wish-paper-v5' ? 24 : 0, borderBottom: request.key === 'camp-wish-paper-v5' ? 24 : 0 });
            fs.writeFileSync(file + '.meta', JSON.stringify(metadata, null, 2) + '\n');
        }
        images.push({ key: request.key, file, master, width: info.width, height: info.height, bytes: bytes.length, sha256: hash(bytes), masterWidth: source.width, masterHeight: source.height, masterBytes: original.length, masterSha256: hash(original), encoding: 'WebP', quality, alphaQuality: 100, uniformScale: true });
    }
    fs.writeFileSync(base + '/art-manifest.json', JSON.stringify({ generator: 'built-in image_gen', reference: '28-main-pages-restored.png', prompts: 'requests.json', images }, null, 2) + '\n');
    console.log(JSON.stringify({ images: images.length, runtimeBytes: images.reduce((n, r) => n + r.bytes, 0), masterBytes: images.reduce((n, r) => n + r.masterBytes, 0) }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
