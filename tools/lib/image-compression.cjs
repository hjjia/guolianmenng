/** Encode production derivatives while preserving Cocos identities and local originals. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawnSync, execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const recordPath = 'docs/game-renewal/inventory/image-compression-applied.json';
const backupRoot = 'art-handoff/image-compression-2026-11-12';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(dir + '/' + e.name) : [dir + '/' + e.name]);
let report;
function state() {
    if (!report) {
        if (fs.existsSync(path.join(root, recordPath))) report = JSON.parse(fs.readFileSync(path.join(root, recordPath)));
        else {
            const files = walk('assets').filter(p => !p.endsWith('.meta') && !p.endsWith('.DS_Store'));
            const images = files.filter(p => /\.(png|jpe?g|webp)$/i.test(p));
            const bytes = list => list.reduce((n, p) => n + fs.statSync(path.join(root, p)).size, 0);
            report = { date: '2026-11-12', baseline: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
                before: { assets: { files: files.length, bytes: bytes(files) }, images: { files: images.length, bytes: bytes(images) } },
                policy: { gardenQuality: 85, jpegQuality: 90, png: 'lossless, exact RGBA and ICC preserved', minimumSavingBytes: 1024, minimumSavingRatio: .1, resize: false }, entries: [] };
        }
    }
    return report;
}
function backup(relative) {
    const bytes = fs.readFileSync(path.join(root, relative)), sha256 = hash(bytes);
    let destination = backupRoot + '/' + relative;
    if (fs.existsSync(path.join(root, destination)) && hash(fs.readFileSync(path.join(root, destination))) !== sha256) destination += '.' + sha256.slice(0, 10);
    fs.mkdirSync(path.dirname(path.join(root, destination)), { recursive: true });
    if (!fs.existsSync(path.join(root, destination))) fs.writeFileSync(path.join(root, destination), bytes);
    return { path: destination, bytes: bytes.length, sha256 };
}
function save() {
    const r = state(); r.entries.sort((a, b) => a.target.localeCompare(b.target));
    const files = walk('assets').filter(p => !p.endsWith('.meta') && !p.endsWith('.DS_Store'));
    const images = files.filter(p => /\.(png|jpe?g|webp)$/i.test(p));
    const bytes = list => list.reduce((n, p) => n + fs.statSync(path.join(root, p)).size, 0);
    r.after = { assets: { files: files.length, bytes: bytes(files) }, images: { files: images.length, bytes: bytes(images) } };
    r.savedBytes = r.before.assets.bytes - r.after.assets.bytes;
    fs.mkdirSync(path.dirname(path.join(root, recordPath)), { recursive: true });
    fs.writeFileSync(path.join(root, recordPath), JSON.stringify(r, null, 2) + '\n');
    fs.mkdirSync(path.join(root, backupRoot), { recursive: true });
    fs.writeFileSync(path.join(root, backupRoot, 'manifest.json'), JSON.stringify({ baseline: r.baseline,
        files: r.entries.flatMap(e => [e.backup.image, e.backup.metadata]) }, null, 2) + '\n');
}
function encode(source, target, { input = path.join(root, source), lossless = false, quality = 90, role = 'image', origin } = {}) {
    const r = state(), sourceFile = path.join(root, source), targetFile = path.join(root, target);
    const original = fs.readFileSync(sourceFile), metadata = fs.readFileSync(sourceFile + '.meta');
    const meta = JSON.parse(metadata), frame = meta.subMetas.f9941?.userData;
    // The small particle texture without a SpriteFrame keeps its original importer contract.
    if (!frame) return null;
    const staging = path.join(root, 'temp/image-compression-staging', hash(Buffer.from(target)) + '.webp');
    fs.mkdirSync(path.dirname(staging), { recursive: true });
    const args = ['-quiet', '-m', '6', '-exact', '-metadata', 'icc', ...(lossless ? ['-lossless', '-q', '100'] : ['-q', String(quality), '-alpha_q', '100', '-sharp_yuv']), input, '-o', staging];
    const result = spawnSync('cwebp', args, { encoding: 'utf8' });
    if (result.status !== 0) throw Error(result.error?.message || result.stderr || 'cwebp failed');
    const output = fs.readFileSync(staging), existing = r.entries.find(e => e.target === target);
    if (existing && hash(original) === existing.outputSha256 && hash(output) === existing.outputSha256) return existing;
    if (!origin && (original.length - output.length < r.policy.minimumSavingBytes || 1 - output.length / original.length < r.policy.minimumSavingRatio)) return null;
    if (source !== target && fs.existsSync(targetFile)) throw Error('Protect existing asset: ' + target);
    const entry = { source, target, role, codec: lossless ? 'webp-lossless' : 'webp-lossy', ...(lossless ? {} : { quality }),
        width: frame.rawWidth, height: frame.rawHeight, uuid: meta.uuid, beforeBytes: original.length, afterBytes: output.length,
        inputSha256: hash(original), outputSha256: hash(output), metadataSha256: hash(metadata),
        ...(origin ? { master: origin, masterSha256: hash(fs.readFileSync(input)) } : {}),
        backup: { image: backup(source), metadata: backup(source + '.meta') } };
    fs.copyFileSync(staging, targetFile);
    if (source !== target) {
        meta.files = meta.files.map(ext => ext === path.extname(source) ? '.webp' : ext).sort();
        fs.writeFileSync(targetFile + '.meta', JSON.stringify(meta, null, 2) + '\n');
        fs.unlinkSync(sourceFile); fs.unlinkSync(sourceFile + '.meta');
    }
    r.entries = [...r.entries.filter(e => e.target !== target), entry];
    save(); return entry;
}
module.exports = { root, recordPath, backupRoot, state, save, encode, hash };
