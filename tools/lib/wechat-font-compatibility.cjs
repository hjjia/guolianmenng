const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const NAME_IDS = new Set([1, 3, 4, 6, 16, 18, 21, 25]);
function readFont(bytes) {
    if (bytes.length < 12 || bytes.readUInt32BE(0) !== 0x00010000) throw Error('Expected a TrueType sfnt font');
    const count = bytes.readUInt16BE(4), tables = [];
    if (12 + count * 16 > bytes.length) throw Error('Truncated font directory');
    for (let i = 0; i < count; i++) {
        const entry = 12 + i * 16, tag = bytes.toString('ascii', entry, entry + 4);
        const offset = bytes.readUInt32BE(entry + 8), length = bytes.readUInt32BE(entry + 12);
        if (offset + length > bytes.length || tables.some(t => t.tag === tag)) throw Error('Invalid font table: ' + tag);
        tables.push({ tag, bytes: Buffer.from(bytes.subarray(offset, offset + length)) });
    }
    const table = tag => { const value = tables.find(t => t.tag === tag); if (!value) throw Error('Missing font table: ' + tag); return value.bytes; };
    const name = table('name');
    if (name.length < 6 || name.readUInt16BE(0) !== 0) throw Error('Unsupported TrueType name table');
    const names = [], nameCount = name.readUInt16BE(2), storage = name.readUInt16BE(4);
    if (storage < 6 + nameCount * 12 || storage > name.length) throw Error('Invalid font name records');
    for (let i = 0; i < nameCount; i++) {
        const at = 6 + i * 12, platform = name.readUInt16BE(at), id = name.readUInt16BE(at + 6);
        const length = name.readUInt16BE(at + 8), offset = storage + name.readUInt16BE(at + 10);
        if (offset + length > name.length) throw Error('Truncated font name');
        const value = Buffer.from(name.subarray(offset, offset + length));
        const unicode = platform === 0 || platform === 3;
        if (unicode && length % 2) throw Error('Invalid Unicode font name');
        names.push({ record: Buffer.from(name.subarray(at, at + 12)), platform, id, bytes: value,
            text: unicode ? Buffer.from(value).swap16().toString('utf16le') : value.toString('latin1') });
    }
    return { tables, names, table };
}

function checksum(bytes) {
    let sum = 0;
    for (let at = 0; at < bytes.length; at += 4) {
        let word = 0;
        for (let i = 0; i < 4; i++) word = (word * 256 + (bytes[at + i] || 0)) >>> 0;
        sum = (sum + word) >>> 0;
    }
    return sum;
}

/** Only naming metadata and the mandated sfnt checksums change; glyphs and metrics stay byte-identical. */
function normalizeWechatFont(bytes) {
    const font = readFont(bytes), hash = crypto.createHash('sha256');
    for (const table of font.tables.filter(t => !['name', 'head', 'DSIG'].includes(t.tag))) hash.update(table.tag).update(table.bytes);
    const family = 'GLM' + hash.digest('hex').slice(0, 12);
    const critical = font.names.filter(n => NAME_IDS.has(n.id));
    if (![1, 4, 6].every(id => critical.some(n => n.id === id))) throw Error('Missing font family, full name or PostScript name');
    if (critical.every(n => n.text === family)) return { bytes, family, changed: false };
    const records = [], strings = [], header = Buffer.alloc(6);
    header.writeUInt16BE(font.names.length, 2); header.writeUInt16BE(6 + font.names.length * 12, 4);
    let stringOffset = 0;
    for (const name of font.names) {
        let value = name.bytes;
        if (NAME_IDS.has(name.id)) {
            if (![0, 1, 3].includes(name.platform)) throw Error('Unsupported font name encoding');
            value = name.platform === 1 ? Buffer.from(family, 'ascii') : Buffer.from(family, 'utf16le').swap16();
        }
        const record = Buffer.from(name.record);
        record.writeUInt16BE(value.length, 8); record.writeUInt16BE(stringOffset, 10);
        records.push(record); strings.push(value); stringOffset += value.length;
    }
    const renamed = Buffer.concat([header, ...records, ...strings]);
    const tables = font.tables.filter(t => t.tag !== 'DSIG').map(t => ({ tag: t.tag, bytes: t.tag === 'name' ? renamed : Buffer.from(t.bytes) }));
    const head = tables.find(t => t.tag === 'head');
    if (!head || head.bytes.length < 12) throw Error('Invalid head table');
    head.bytes.writeUInt32BE(0, 8);
    const count = tables.length, directory = Buffer.alloc(12 + count * 16);
    directory.writeUInt32BE(0x00010000, 0); directory.writeUInt16BE(count, 4);
    const power = Math.floor(Math.log2(count));
    directory.writeUInt16BE(2 ** power * 16, 6); directory.writeUInt16BE(power, 8);
    directory.writeUInt16BE(count * 16 - 2 ** power * 16, 10);
    const chunks = [directory]; let offset = directory.length, headOffset = 0;
    tables.forEach((table, i) => {
        const at = 12 + i * 16;
        directory.write(table.tag, at, 4, 'ascii'); directory.writeUInt32BE(checksum(table.bytes), at + 4);
        directory.writeUInt32BE(offset, at + 8); directory.writeUInt32BE(table.bytes.length, at + 12);
        if (table.tag === 'head') headOffset = offset;
        chunks.push(table.bytes, Buffer.alloc((4 - table.bytes.length % 4) % 4));
        offset += table.bytes.length + (4 - table.bytes.length % 4) % 4;
    });
    const result = Buffer.concat(chunks);
    result.writeUInt32BE((0xb1b0afba - checksum(result)) >>> 0, headOffset + 8);
    return { bytes: result, family, changed: true };
}

function fontFiles(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name);
        return entry.isDirectory() ? fontFiles(file) : entry.name.endsWith('.ttf') ? [file] : [];
    });
}
function auditWechatFonts(directory) {
    const fonts = fontFiles(directory);
    if (!fonts.length) throw Error('WeChat export is missing its packaged TrueType font');
    return fonts.map(file => {
        const bytes = fs.readFileSync(file), font = readFont(bytes), names = font.names.filter(n => [1, 4, 6, 16, 21].includes(n.id));
        if (![1, 4, 6].every(id => names.some(n => n.id === id)) || names.some(n => !/^[A-Za-z][A-Za-z0-9_-]*$/.test(n.text) || n.text !== names[0].text))
            throw Error('WeChat-incompatible font names: ' + file);
        if (checksum(bytes) !== 0xb1b0afba) throw Error('Invalid TrueType checksum: ' + file);
        return { file: path.relative(directory, file), family: names[0].text };
    });
}
function prepareWechatFonts(directory) {
    // Validate every font before writing any export, including when a future asset has an unsupported format.
    const changes = fontFiles(directory).map(file => ({ file, ...normalizeWechatFont(fs.readFileSync(file)) }));
    if (!changes.length) throw Error('WeChat export is missing its packaged TrueType font');
    for (const change of changes) if (change.changed) fs.writeFileSync(change.file, change.bytes);
    return auditWechatFonts(directory);
}

module.exports = { readFont, checksum, normalizeWechatFont, prepareWechatFonts, auditWechatFonts };
