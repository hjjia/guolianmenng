const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { createWechatArchive, verifyWechatArchive } = require('../../tools/lib/wechat-delivery-archive.cjs');
const digest = data => crypto.createHash('sha256').update(data).digest('hex');
function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wechat-archive-test-')), directory = path.join(root, 'wechatgame');
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const business = path.join(directory, 'assets/main/index.js');
    fs.mkdirSync(path.dirname(business), { recursive: true });fs.writeFileSync(business, 'old protected code');
    fs.writeFileSync(path.join(directory, '中文素材.txt'), '素材');
    return { directory, business, archive: path.join(root, 'delivery.zip') };
}
test('rebuilding the delivery ZIP replaces old code, removes obsolete files and preserves Unicode assets', t => {
    const { directory, business, archive } = fixture(t), obsolete = path.join(directory, 'obsolete.txt');
    fs.writeFileSync(obsolete, 'old');const old = createWechatArchive(directory, archive, digest(fs.readFileSync(business)));
    fs.unlinkSync(obsolete);fs.writeFileSync(business, 'new protected code');fs.writeFileSync(path.join(directory, 'new.txt'), 'new');
    const current = createWechatArchive(directory, archive, digest(fs.readFileSync(business)));
    assert.notEqual(current.sha256, old.sha256);assert.equal(current.files, 3);
    assert.equal(current.businessSha256, digest('new protected code'));
    assert.deepEqual(verifyWechatArchive(directory, archive, current.businessSha256), current);
    fs.writeFileSync(path.join(directory, 'new.txt'), 'changed');
    assert.throws(() => verifyWechatArchive(directory, archive), /不一致/);
});
test('a mismatched official code hash cannot replace an existing verified ZIP', t => {
    const { directory, business, archive } = fixture(t);
    createWechatArchive(directory, archive, digest(fs.readFileSync(business)));
    const before = fs.readFileSync(archive);fs.writeFileSync(business, 'different protected code');
    assert.throws(() => createWechatArchive(directory, archive, digest('wrong code')), /官方加固报告不一致/);
    assert.deepEqual(fs.readFileSync(archive), before);
});
