const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { readFont, checksum, normalizeWechatFont, prepareWechatFonts, auditWechatFonts } = require('../../tools/lib/wechat-font-compatibility.cjs');
const fontFile = path.join(__dirname, '../../assets/bundles/gameplay-ui/fonts/title.ttf');

/** A deliberately incompatible fixture independent of the current game's chosen font family. */
function fontWithSpacedFamily() {
    const bytes = Buffer.from(fs.readFileSync(fontFile));
    let offset;
    for (let i = 0; i < bytes.readUInt16BE(4); i++) {
        const at = 12 + i * 16;
        if (bytes.toString('ascii', at, at + 4) === 'name') offset = bytes.readUInt32BE(at + 8);
    }
    assert.notEqual(offset, undefined);
    const storage = offset + bytes.readUInt16BE(offset + 4);
    for (let i = 0; i < bytes.readUInt16BE(offset + 2); i++) {
        const at = offset + 6 + i * 12, platform = bytes.readUInt16BE(at), id = bytes.readUInt16BE(at + 6);
        if ([1, 4, 6].includes(id)) bytes[storage + bytes.readUInt16BE(at + 10) + (platform === 1 ? 0 : 1)] = 0x20;
    }
    return bytes;
}

test('WeChat font metadata is space-free and consistent while preserving glyphs, metrics, license and valid sfnt checksums', () => {
    const source = fs.readFileSync(fontFile), original = readFont(source), result = normalizeWechatFont(source), converted = readFont(result.bytes);
    assert.equal(checksum(result.bytes), 0xb1b0afba);
    for (const id of [1, 3, 4, 6]) assert.equal(converted.names.find(n => n.id === id).text, result.family);
    assert.match(result.family, /^[A-Za-z][A-Za-z0-9_-]+$/);
    for (const table of original.tables) if (!['name', 'head', 'DSIG'].includes(table.tag)) assert.deepEqual(converted.table(table.tag), table.bytes, table.tag);
    const oldHead = Buffer.from(original.table('head')), newHead = Buffer.from(converted.table('head'));
    oldHead.writeUInt32BE(0, 8); newHead.writeUInt32BE(0, 8); assert.deepEqual(newHead, oldHead);
    for (const id of [0, 2, 5]) assert.equal(converted.names.find(n => n.id === id).text, original.names.find(n => n.id === id).text);
    assert.deepEqual(normalizeWechatFont(result.bytes).bytes, result.bytes);
    assert.deepEqual(fs.readFileSync(fontFile), source, 'source font must not be rewritten');
});

test('package auditing catches unadapted fonts, and an invalid second font cannot partially rewrite an export', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'guolianmeng-fonts-'));
    try {
        const target = path.join(folder, 'a.ttf'), bad = path.join(folder, 'z.ttf'), source = fontWithSpacedFamily();
        fs.writeFileSync(target, source);
        assert.throws(() => auditWechatFonts(folder), /incompatible font names/);
        fs.writeFileSync(bad, Buffer.from('not a font'));
        assert.throws(() => prepareWechatFonts(folder), /TrueType/);
        assert.deepEqual(fs.readFileSync(target), source);
        fs.unlinkSync(bad); const [entry] = prepareWechatFonts(folder);
        assert.equal(entry.file, 'a.ttf'); assert.equal(auditWechatFonts(folder)[0].family, entry.family);
        const once = fs.readFileSync(target); prepareWechatFonts(folder); assert.deepEqual(fs.readFileSync(target), once);
    } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
