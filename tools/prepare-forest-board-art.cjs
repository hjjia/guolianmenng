#!/usr/bin/env node
/** Back up forest masters/original UUID metadata and encode runtime-only images. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const directory = 'art-handoff/forest-road-nets-2026-11-24';
const file = directory + '/manifest.json';
const manifest = JSON.parse(fs.readFileSync(file));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
const previous = manifest.records.some(record => !record.prompt)
    ? JSON.parse(fs.readFileSync('output/forest-ui-background-review-v3-2026-11-24/generation.json')) : undefined;
function backup(file, backupRoot = directory + '/before') {
    if (!fs.existsSync(file)) return;
    const saved = backupRoot + '/' + file;
    fs.mkdirSync(path.dirname(saved), { recursive: true });
    if (!fs.existsSync(saved)) fs.copyFileSync(file, saved);
    return { path: saved, sha256: hash(fs.readFileSync(saved)) };
}
function imageMetadata(file, width, height) {
    const exists = fs.existsSync(file + '.meta');
    const meta = JSON.parse(fs.readFileSync(exists ? file + '.meta' : directory + '/before/assets/bundles/theme-pet/ui/forest_route_v2.webp.meta'));
    if (!exists) meta.uuid = crypto.randomUUID();
    const name = path.basename(file, '.webp');
    meta.imported = false; meta.files = []; meta.userData.redirect = meta.uuid + '@f9941';
    for (const [key, sub] of Object.entries(meta.subMetas)) {
        sub.uuid = meta.uuid + '@' + key; sub.displayName = name; sub.imported = false; sub.files = [];
        if (key === '6c48a') sub.userData.imageUuidOrDatabaseUri = meta.uuid;
        else {
            Object.assign(sub.userData, { trimType: 'custom', trimX: 0, trimY: 0, offsetX: 0, offsetY: 0,
                width, height, rawWidth: width, rawHeight: height, packable: false,
                imageUuidOrDatabaseUri: meta.uuid + '@6c48a', borderTop: 0, borderBottom: 0, borderLeft: 0, borderRight: 0 });
            sub.userData.vertices = {
                rawPosition: [-width/2,-height/2,0,width/2,-height/2,0,-width/2,height/2,0,width/2,height/2,0],
                indexes: [0,1,2,2,1,3], uv: [0,height,width,height,0,0,width,0],
                nuv: [0,0,1,0,0,1,1,1], minPos: [-width/2,-height/2,0], maxPos: [width/2,height/2,0],
            };
        }
    }
    write(file + '.meta', meta);
    return meta.uuid;
}
for (const record of manifest.records) {
    const source = fs.readFileSync(fs.existsSync(record.master) ? record.master : record.source);
    const sourceChanged = record.sourceSha256 !== hash(source);
    fs.mkdirSync(path.dirname(record.master), { recursive: true });
    if (!fs.existsSync(record.master)) fs.copyFileSync(record.source, record.master);
    record.sourceSha256 = hash(source); record.masterBytes = source.length;
    record.masterDimensions = [source.readUInt32BE(16), source.readUInt32BE(20)];
    if (!record.prompt) {
        const prior = previous.records.find(item => item.key === record.key);
        record.prompt = prior.prompt; record.refs = prior.refs;
    }
    const current = fs.existsSync(record.target) ? fs.readFileSync(record.target) : undefined;
    // Already encoded files and their subsequent editor metadata remain untouched.
    if (!sourceChanged && current && record.outputSha256 === hash(current)) continue;
    record.before = { image: backup(record.target, record.backupRoot), metadata: backup(record.target + '.meta', record.backupRoot) };
    execFileSync('cwebp', ['-quiet', '-m', '6', '-exact', '-q', String(record.quality), '-alpha_q', '100', '-sharp_yuv',
        '-resize', String(record.width), String(record.height), record.master, '-o', record.target]);
    record.uuid = imageMetadata(record.target, record.width, record.height);
    const output = fs.readFileSync(record.target);
    record.runtimeBytes = output.length; record.outputSha256 = hash(output);
}
const groundFile = 'assets/bundles/theme-pet/ui/forest_device_ground.webp.meta';
if (!manifest.boardGroundMetadata) {
    manifest.boardGroundMetadata = backup(groundFile);
    const meta = JSON.parse(fs.readFileSync(groundFile));
    Object.assign(meta.subMetas.f9941.userData, { borderTop: 28, borderBottom: 28, borderLeft: 28, borderRight: 28 });
    write(groundFile, meta);
}
write(file, manifest);
console.log(JSON.stringify({ assets: manifest.records.length,
    masterBytes: manifest.records.reduce((n, r) => n + r.masterBytes, 0),
    runtimeBytes: manifest.records.reduce((n, r) => n + r.runtimeBytes, 0), manifest: file }));
