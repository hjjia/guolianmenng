#!/usr/bin/env node
/** Compress current images. Existing WebP derivatives are never repeatedly lossy-encoded. */
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), manifest = path.join(root, 'docs/game-renewal/inventory/image-compression-applied.json');
if (!fs.existsSync(manifest)) execFileSync(process.execPath, ['tools/prepare-garden-journeys-v3.cjs'], { cwd: root, stdio: 'inherit' });
const compression = require('./lib/image-compression.cjs');
const previous = compression.state();
for (const e of previous.entries) if (!e.archived && (!fs.existsSync(path.join(root, e.target)) || compression.hash(fs.readFileSync(path.join(root, e.target))) !== e.outputSha256))
    throw Error('Protect changed derivative: ' + e.target + '; rebuild it from its source master first.');
const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(dir + '/' + e.name) : [dir + '/' + e.name]);
const files = walk('assets'), bitmapIds = new Set();
for (const p of files.filter(p => p.endsWith('.labelatlas.meta'))) {
    const id = JSON.parse(fs.readFileSync(path.join(root, p))).userData?.spriteFrameUuid;
    if (id) bitmapIds.add(id.split('@')[0]);
}
let changed = 0;
for (const p of files.filter(p => /\.(png|jpe?g)$/i.test(p))) {
    const meta = JSON.parse(fs.readFileSync(path.join(root, p + '.meta')));
    if (bitmapIds.has(meta.uuid)) continue;
    const lossless = p.endsWith('.png'), entry = compression.encode(p, p.replace(/\.(png|jpe?g)$/i, '.webp'), { lossless, quality: 90, role: lossless ? 'ui-lossless' : 'background' });
    if (entry) changed++;
}
compression.save();
const result = compression.state();
console.log(JSON.stringify({ changedThisRun: changed, totalCompressed: result.entries.length, before: result.before, after: result.after, savedBytes: result.savedBytes }, null, 2));
