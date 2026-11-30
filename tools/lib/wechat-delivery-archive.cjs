const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');
const { BUSINESS_FILE } = require('./wechat-official-protection.cjs');
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const ARCHIVE_WRITER = `
import pathlib, sys, zipfile
root = pathlib.Path(sys.argv[1])
with zipfile.ZipFile(sys.argv[2], 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    for file in [root, *sorted(root.rglob('*'))]:
        archive.write(file, file.relative_to(root.parent).as_posix())
`;
function filesIn(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name);
        if (entry.isSymbolicLink()) throw Error('交付包不能包含符号链接：' + file);
        return entry.isDirectory() ? filesIn(file) : [file];
    });
}
function verifyWechatArchive(directory, archive, expectedBusinessSha256) {
    directory = path.resolve(directory);
    const parent = path.dirname(directory), prefix = path.basename(directory) + '/';
    const expected = new Map(filesIn(directory).map(file => [path.relative(parent, file).split(path.sep).join('/'), fs.readFileSync(file)]));
    const data = fs.readFileSync(archive); let end = data.length - 22;
    while (end >= Math.max(0, data.length - 65557) && data.readUInt32LE(end) !== 0x06054b50) end--;
    if (end < Math.max(0, data.length - 65557)) throw Error('ZIP 目录无效');
    const count = data.readUInt16LE(end + 10); let offset = data.readUInt32LE(end + 16);
    if (count === 0xffff || offset === 0xffffffff) throw Error('小游戏交付包不支持 ZIP64');
    const seen = new Set(); let businessSha256;
    for (let index = 0; index < count; index++) {
        if (data.readUInt32LE(offset) !== 0x02014b50) throw Error('ZIP 文件记录无效');
        const flags = data.readUInt16LE(offset + 8), method = data.readUInt16LE(offset + 10);
        const size = data.readUInt32LE(offset + 20), originalSize = data.readUInt32LE(offset + 24);
        const nameLength = data.readUInt16LE(offset + 28), extraLength = data.readUInt16LE(offset + 30), commentLength = data.readUInt16LE(offset + 32);
        const local = data.readUInt32LE(offset + 42), name = data.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
        offset += 46 + nameLength + extraLength + commentLength;
        if (!name.startsWith(prefix) || name.split('/').some(part => part === '..')) throw Error('ZIP 路径无效：' + name);
        if (name.endsWith('/')) continue;
        const source = expected.get(name);
        if (!source || seen.has(name) || flags & 1 || ![0, 8].includes(method) || originalSize !== source.length
            || data.readUInt32LE(local) !== 0x04034b50) throw Error('ZIP 文件与当前目录不一致：' + name);
        const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
        const packed = data.subarray(start, start + size), contents = method === 8 ? zlib.inflateRawSync(packed, { maxOutputLength: Math.max(1, source.length) }) : packed;
        if (contents.length !== source.length || sha256(contents) !== sha256(source)) throw Error('ZIP 内容与当前目录不一致：' + name);
        if (name === prefix + BUSINESS_FILE) businessSha256 = sha256(contents);
        seen.add(name);
    }
    if (seen.size !== expected.size) throw Error('ZIP 缺失当前交付目录中的文件');
    if (!businessSha256 || expectedBusinessSha256 && businessSha256 !== expectedBusinessSha256) throw Error('ZIP 业务代码与官方加固报告不一致');
    return { path: path.resolve(archive), files: seen.size, bytes: data.length, sha256: sha256(data), businessSha256 };
}
function createWechatArchive(directory, archive, expectedBusinessSha256) {
    directory = path.resolve(directory); archive = path.resolve(archive);
    if (archive.startsWith(directory + path.sep)) throw Error('ZIP 必须保存在小游戏目录之外');
    filesIn(directory);
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    const temporary = fs.mkdtempSync(path.join(path.dirname(archive), '.wechat-archive-'));
    try {
        const candidate = path.join(temporary, 'delivery.zip');
        // Python's standard ZIP writer marks Unicode paths explicitly; older macOS zip tools do not.
        const result = spawnSync('python3', ['-c', ARCHIVE_WRITER, directory, candidate], { encoding: 'utf8' });
        if (result.error || result.status !== 0) throw Error('ZIP 生成失败（需要 Python 3）：' + (result.error?.message || result.stderr));
        const verified = verifyWechatArchive(directory, candidate, expectedBusinessSha256);
        fs.renameSync(candidate, archive);
        return { ...verified, path: archive };
    } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}
module.exports = { createWechatArchive, verifyWechatArchive };
