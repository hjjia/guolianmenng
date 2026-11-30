#!/usr/bin/env node
/** Export eight alpha-preserving runtime frames from the backed-up campfire sheet. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const folder = 'art-handoff/forest-camp-fire-2026-11-25';
const file = folder + '/manifest.json';
const manifest = JSON.parse(fs.readFileSync(file));
const targetFolder = 'assets/bundles/theme-pet/board/fire';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
fs.mkdirSync(targetFolder, { recursive: true });
if (!fs.existsSync(targetFolder + '.meta')) write(targetFolder + '.meta', {
    ver: '1.2.0', importer: 'directory', imported: false, uuid: crypto.randomUUID(), files: [], subMetas: {}, userData: {},
});
const master = fs.readFileSync(manifest.master), masterSha = hash(master);
const originalMeta = JSON.parse(fs.readFileSync('assets/bundles/theme-pet/ui/forest_rock_one.webp.meta'));
const records = [];
for (let i = 0; i < 8; i++) {
    const target = targetFolder + '/camp_flame_' + i + '.webp', previous = manifest.frames?.find(r => r.index === i);
    if (previous?.masterSha256 === masterSha && fs.existsSync(target) && hash(fs.readFileSync(target)) === previous.sha256) {
        records.push(previous); continue;
    }
    const frame = execFileSync('ffmpeg', ['-v', 'error', '-i', manifest.master, '-vf',
        `scale=512:512:flags=lanczos,crop=128:256:${i % 4 * 128}:${Math.floor(i / 4) * 256}`,
        '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', 'pipe:1'], { maxBuffer: 4 * 1024 * 1024 });
    if (fs.existsSync(target)) for (const source of [target, target + '.meta']) {
        const backup = folder + '/before/' + source; fs.mkdirSync(path.dirname(backup), { recursive: true });
        if (!fs.existsSync(backup)) fs.copyFileSync(source, backup);
    }
    execFileSync('cwebp', ['-quiet', '-m', '6', '-exact', '-q', String(manifest.quality), '-alpha_q', '100', '-sharp_yuv', '-o', target, '--', '-'], { input: frame });
    if (!fs.existsSync(target + '.meta')) {
        const meta = structuredClone(originalMeta), uuid = crypto.randomUUID();
        meta.uuid = uuid; meta.imported = false; meta.files = []; meta.userData.redirect = uuid + '@f9941';
        for (const [key, sub] of Object.entries(meta.subMetas)) {
            sub.uuid = uuid + '@' + key; sub.displayName = 'camp_flame_' + i; sub.imported = false; sub.files = [];
            sub.userData.imageUuidOrDatabaseUri = key === '6c48a' ? uuid : uuid + '@6c48a';
            if (key === 'f9941') Object.assign(sub.userData, { trimType: 'custom', trimX: 0, trimY: 0, offsetX: 0, offsetY: 0,
                width: 128, height: 256, rawWidth: 128, rawHeight: 256, packable: false,
                vertices: { rawPosition: [-64,-128,0,64,-128,0,-64,128,0,64,128,0], indexes: [0,1,2,2,1,3],
                    uv: [0,256,128,256,0,0,128,0], nuv: [0,0,1,0,0,1,1,1], minPos: [-64,-128,0], maxPos: [64,128,0] } });
        }
        write(target + '.meta', meta);
    }
    const bytes = fs.readFileSync(target);
    records.push({ index: i, target, width: 128, height: 256, bytes: bytes.length, sha256: hash(bytes), masterSha256: masterSha,
        uuid: JSON.parse(fs.readFileSync(target + '.meta')).uuid });
}
manifest.masterBytes = master.length; manifest.masterSha256 = masterSha;
manifest.masterDimensions = [master.readUInt32BE(16), master.readUInt32BE(20)];
manifest.frames = records; manifest.runtimeBytes = records.reduce((n, r) => n + r.bytes, 0);
write(file, manifest);
console.log(JSON.stringify({ frames: records.length, masterBytes: master.length, runtimeBytes: manifest.runtimeBytes }));
