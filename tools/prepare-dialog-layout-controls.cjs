#!/usr/bin/env node
/** Export independent dialog controls from their retained full-resolution masters. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { clean } = require('./lib/generated-sprite-alpha.cjs');
const base = 'art-handoff/dialog-layout-review-2026-12-01';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function main() {
    const requests = JSON.parse(fs.readFileSync(base + '/requests.json'));
    const manifest = JSON.parse(fs.readFileSync(base + '/art-manifest.json'));
    const rejected = manifest.images.find(image => image.key === 'quantity-minus-v4');
    const candidate = base + '/candidates/quantity-minus-v4-bad-background.png';
    if (!fs.existsSync(candidate)) {
        fs.mkdirSync(base + '/candidates', { recursive: true });
        fs.copyFileSync(rejected.master, candidate);
        manifest.rejectedCandidates = [{ key: rejected.key, master: candidate, sha256: rejected.masterSha256, reason: 'Opaque exterior; replaced by a transparent edit of the approved plus control.' }];
    }
    for (const image of manifest.images) {
        const request = requests.find(item => item.key === (image.key === 'quantity-minus-v4' ? 'quantity-minus-v4-corrected' : image.key));
        if (!fs.existsSync(image.master) || image.request !== request.key) fs.copyFileSync(request.path, image.master);
        const original = fs.readFileSync(image.master), source = await sharp(original).metadata();
        const pixels = await clean(sharp(original));
        const bytes = await sharp(pixels).resize({ width: 192, withoutEnlargement: true }).webp({ quality: 92, alphaQuality: 100, effort: 6 }).toBuffer();
        const info = await sharp(bytes).metadata(), width = info.width, height = info.height;
        fs.writeFileSync(image.file, bytes);
        const metadata = JSON.parse(fs.readFileSync(image.file + '.meta'));
        Object.assign(metadata.subMetas.f9941.userData, {
            width, height, rawWidth: width, rawHeight: height,
            vertices: {
                rawPosition: [-width / 2, -height / 2, 0, width / 2, -height / 2, 0, -width / 2, height / 2, 0, width / 2, height / 2, 0],
                indexes: [0, 1, 2, 2, 1, 3], uv: [0, height, width, height, 0, 0, width, 0], nuv: [0, 0, 1, 0, 0, 1, 1, 1],
                minPos: [-width / 2, -height / 2, 0], maxPos: [width / 2, height / 2, 0],
            },
        });
        fs.writeFileSync(image.file + '.meta', JSON.stringify(metadata, null, 2) + '\n');
        Object.assign(image, { width, height, bytes: bytes.length, sha256: hash(bytes), masterWidth: source.width, masterHeight: source.height, masterBytes: original.length, masterSha256: hash(original), request: request.key });
    }
    fs.writeFileSync(base + '/art-manifest.json', JSON.stringify(manifest, null, 2) + '\n');
    console.log(JSON.stringify({ images: manifest.images.length, runtimeBytes: manifest.images.reduce((n, image) => n + image.bytes, 0) }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
