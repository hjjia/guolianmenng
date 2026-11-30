#!/usr/bin/env node
/** Export small runtime images from preserved generated masters; never resize an encoded derivative. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { directory, imageMeta } = require('./lib/map-feature-authoring.cjs');
const sourceDirectory = 'art-handoff/camp-spirit-home-2026-11-25';
const targetDirectory = 'assets/bundles/growth-ui/camp-home';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
directory(targetDirectory);
const foxMaster = sourceDirectory + '/spirit-fox.png';
if (!fs.existsSync(foxMaster)) fs.copyFileSync('docs/game-renewal/designs/camp-growth-v3/spirit-fox.png', foxMaster);
const rows = [];
for (const [id, width, quality] of [
    ['camp-clearing', 720, 91], ['spirit-fox', 480, 93],
    ['camp-grass-nest', 600, 91], ['camp-leaf-shelter', 600, 91], ['camp-wood-home', 600, 91],
]) {
    const source = sourceDirectory + '/' + id + '.png', target = targetDirectory + '/' + id + '.webp';
    const master = fs.readFileSync(source), previous = fs.existsSync(target) ? fs.readFileSync(target) : null;
    if (previous) for (const file of [target, target + '.meta']) {
        const backup = sourceDirectory + '/before/' + file;
        fs.mkdirSync(path.dirname(backup), { recursive: true });
        if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
    }
    execFileSync('cwebp', ['-quiet', '-m', '6', '-exact', '-q', String(quality), '-alpha_q', '100',
        '-sharp_yuv', '-resize', String(width), '0', source, '-o', target]);
    const bytes = fs.readFileSync(target), header = execFileSync('dwebp', ['-quiet', target, '-pam', '-o', '-'],
        { maxBuffer: 8 * 1024 * 1024 }).subarray(0, 256).toString();
    const height = Number(header.match(/HEIGHT (\d+)/)[1]);
    imageMeta(target, width, height);
    if (id !== 'camp-clearing') {
        const alpha = execFileSync('ffmpeg', ['-v', 'error', '-i', source, '-vf', 'alphaextract', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'], { maxBuffer: 16 * 1024 * 1024 });
        if (!alpha.some(value => value === 0) || !alpha.some(value => value >= 250)) throw Error('Missing usable transparency: ' + source);
    }
    rows.push({ id, source, target, masterWidth: master.readUInt32BE(16), masterHeight: master.readUInt32BE(20),
        masterBytes: master.length, masterSha256: hash(master), width, height, bytes: bytes.length,
        sha256: hash(bytes), encoding: 'WebP lossy color / lossless alpha', quality,
        uuid: JSON.parse(fs.readFileSync(target + '.meta')).uuid });
}
const record = { generator: 'built-in image_gen', sourceDirectory, images: rows,
    masterBytes: rows.reduce((sum, row) => sum + row.masterBytes, 0), runtimeBytes: rows.reduce((sum, row) => sum + row.bytes, 0) };
fs.writeFileSync(sourceDirectory + '/manifest.json', JSON.stringify(record, null, 2) + '\n');
fs.mkdirSync('docs/game-renewal/inventory', { recursive: true });
fs.writeFileSync('docs/game-renewal/inventory/camp-home-art-2026-11-25.json', JSON.stringify(record, null, 2) + '\n');
console.log(JSON.stringify({ masterBytes: record.masterBytes, runtimeBytes: record.runtimeBytes, images: rows.length }));
