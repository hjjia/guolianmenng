const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), vm = require('node:vm');
const { transformSync } = require('@swc/core');
const { CANDIDATE_FILES, packCandidateSource, prepareWechatCandidates } = require('../../tools/lib/wechat-candidate-packing.cjs');
const { RUNTIME_FILE, candidateRuntimeSource } = require('../../tools/lib/wechat-candidate-runtime.cjs');

const decoder = {};
vm.runInNewContext(transformSync(candidateRuntimeSource(), { jsc: { parser: { syntax: 'typescript' }, target: 'es5' }, module: { type: 'commonjs' } }).code, { exports: decoder, module: { exports: decoder } });

function execute(source, name) {
    const code = transformSync(source, { jsc: { parser: { syntax: 'typescript' }, target: 'es5' }, module: { type: 'commonjs' } }).code;
    const exports = {}; vm.runInNewContext(code, { exports, module: { exports }, require: id => {
        assert.ok(id.endsWith('WechatCandidateInflater')); return decoder;
    } }); return exports[name];
}
test('every published candidate survives packing and ES5 compilation with identical order, optional fields and inputs', () => {
    let saved = 0, entries = 0;
    for (const file of CANDIDATE_FILES) {
        const source = fs.readFileSync(file, 'utf8'), packed = packCandidateSource(source);
        const name = /export const (\w+)/.exec(source)[1];
        assert.equal(JSON.stringify(execute(packed.content, name)), JSON.stringify(packed.candidates), file);
        assert.equal(fs.readFileSync(file, 'utf8'), source);
        saved += Buffer.byteLength(source) - Buffer.byteLength(packed.content); entries += packed.candidates.length;
    }
    assert.equal(entries, 1992); assert(saved > 250 * 1024);
});
test('only the build copy changes, and malformed later tables reject the entire packing plan before any write', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'glm-wechat-candidates-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    for (const file of CANDIDATE_FILES) { fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});fs.copyFileSync(file,path.join(dir,file)); }
    const first = fs.readFileSync(path.join(dir,CANDIDATE_FILES[0]),'utf8'),last = path.join(dir,CANDIDATE_FILES.at(-1));
    fs.writeFileSync(last,'invalid');assert.throws(()=>prepareWechatCandidates(dir),/candidate export/);
    assert.equal(fs.readFileSync(path.join(dir,CANDIDATE_FILES[0]),'utf8'),first);
    assert.equal(fs.existsSync(path.join(dir,RUNTIME_FILE)),false);
    fs.copyFileSync(CANDIDATE_FILES.at(-1),last);
    const report = prepareWechatCandidates(dir);assert(report.lossless);assert.equal(report.files.length,5);
    assert(report.files.every(file=>file.beforeBytes>file.afterBytes&&file.beforeSha256!==file.afterSha256));
    assert.equal(fs.readFileSync(CANDIDATE_FILES[0],'utf8'),first);
});
test('packed candidates decode in an ES5 host without Buffer, atob or TextDecoder and retain Unicode values', () => {
    const source='export const C: readonly Candidate[] = [{"id":"花田-1","seed":1,"values":["月露花",0,true]}];';
    const packed=packCandidateSource(source);
    assert.equal(JSON.stringify(execute(packed.content,'C')),JSON.stringify(packed.candidates));
});
test('packing rejects values that could be mistaken for dictionary references', () => {
    assert.throws(()=>packCandidateSource('export const C: readonly Candidate[] = [{"id":"a","seed":-1}];'),/Unsupported/);
});
