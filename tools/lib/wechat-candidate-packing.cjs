const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { deflateRawSync } = require('node:zlib');
const { RUNTIME_FILE, candidateRuntimeSource } = require('./wechat-candidate-runtime.cjs');

const CANDIDATE_FILES = [
    'CompanionCandidateData.ts', 'ChallengeCandidateData.ts',
    'forest/ForestLayoutCandidateData.ts', 'forest/ForestRockCandidateData.ts', 'forest/ForestRescueCandidateData.ts',
].map(file => 'assets/scripts/gameplay/levels/' + file);
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');

/** Column formats retain absent fields, property order and the original candidate sequence. */
function packCandidateSource(source, file = CANDIDATE_FILES[0]) {
    const assignment = /export const (\w+)\s*:\s*readonly\s+(\w+)\s*\[\]\s*=\s*/.exec(source);
    if (!assignment) throw Error('Missing literal qualified candidate export.');
    const candidates = JSON.parse(source.slice(assignment.index + assignment[0].length).trim().replace(/;$/, ''));
    if (!Array.isArray(candidates) || !candidates.length) throw Error('Empty qualified candidate table.');
    const groups = [], formats = [], strings = [], rows = [], textIndex = new Map();
    const encodeText = value => {
        if (!textIndex.has(value)) { textIndex.set(value, strings.length); strings.push(value); }
        return -textIndex.get(value) - 1;
    };
    const encode = value => {
        if (typeof value === 'string') return encodeText(value);
        if (Array.isArray(value)) return value.map(encode);
        if ((typeof value === 'number' && Number.isFinite(value) && value >= 0) || typeof value === 'boolean' || value === null) return value;
        throw Error('Unsupported qualified candidate value.');
    };
    for (const candidate of candidates) {
        if (!candidate || typeof candidate.id !== 'string') throw Error('Qualified candidate has no stable ID.');
        const fields = Object.keys(candidate), signature = JSON.stringify(fields);
        let group = groups.find(item => item.signature === signature);
        if (!group) { group = { signature, fields, candidates: [] }; groups.push(group); }
        group.candidates.push(candidate);
    }
    for (const group of groups) {
        const first = group.candidates[0];
        const defaults = group.fields.map((key,index) => key !== 'id'
            && group.candidates.every(candidate => JSON.stringify(candidate[key]) === JSON.stringify(first[key]))
            ? [index,encode(first[key])] : undefined).filter(Boolean);
        formats.push([group.fields, defaults]);
    }
    for (const candidate of candidates) {
        const fields = Object.keys(candidate), format = groups.findIndex(group => group.signature === JSON.stringify(fields));
        const constants = new Set(formats[format][1].map(pair => pair[0]));
        const id = () => candidate.id.split('-').map(token => {
            const index = fields.findIndex(key => key !== 'id' && ['string','number'].includes(typeof candidate[key]) && String(candidate[key]) === token);
            return index >= 0 ? index : encodeText(token);
        });
        rows.push([format, ...fields.flatMap((key,index) => constants.has(index) ? [] : [key === 'id' ? id() : encode(candidate[key])])]);
    }
    const payload = [formats, strings, rows];
    const raw = Buffer.from(JSON.stringify(payload));
    const compressed = deflateRawSync(raw, { level: 9 }).toString('base64');
    const runtimeImport = path.posix.relative(path.posix.dirname(file), RUNTIME_FILE).replace(/\.ts$/, '');
    const prefix = source.slice(0, assignment.index);
    const content = prefix + '// Build-only lossless packing; edit the original candidate table.\n'
        + 'import { unpackWechatCandidates } from ' + JSON.stringify(runtimeImport.startsWith('.') ? runtimeImport : './' + runtimeImport) + ';\n'
        + 'const packed = unpackWechatCandidates(' + JSON.stringify(compressed) + ', ' + raw.length + ');\n'
        + 'function candidateValue(value: any): any {\n'
        + '    return typeof value === "number" && value < 0 ? packed[1][-value-1]\n'
        + '        : Array.isArray(value) ? value.map(candidateValue) : value;\n}\n'
        + 'const layouts = packed[0].map((format: any[]) => ({keys: format[0], defaults: new Map<number, any>(format[1])}));\n'
        + `export const ${assignment[1]}: readonly ${assignment[2]}[] = packed[2].map((row: any[]) => {\n`
        + '    const layout = layouts[row[0]]; let cursor = 1;\n'
        + '    const values = layout.keys.map((_key: string, index: number) => candidateValue(layout.defaults.has(index) ? layout.defaults.get(index) : row[cursor++]));\n'
        + '    const id = layout.keys.indexOf("id");\n'
        + '    values[id] = values[id].map((token: string | number) => typeof token === "number" ? String(values[token]) : token).join("-");\n'
        + `    return Object.fromEntries(layout.keys.map((key: string,index: number) => [key,values[index]])) as ${assignment[2]};\n});\n`;
    const restored = unpackCandidatePayload(payload);
    if (JSON.stringify(restored) !== JSON.stringify(candidates)) throw Error('Candidate packing changed published inputs.');
    return { content, payload, candidates, dataSha256: sha256(JSON.stringify(candidates)) };
}

function unpackCandidatePayload(payload) {
    const [formats, strings, rows] = payload;
    const decode = value => typeof value === 'number' && value < 0 ? strings[-value-1]
        : Array.isArray(value) ? value.map(decode) : value;
    return rows.map(row => {
        const [fields, pairs] = formats[row[0]], defaults = new Map(pairs); let cursor = 1;
        const values = fields.map((_field,index) => decode(defaults.has(index) ? defaults.get(index) : row[cursor++]));
        const id = fields.indexOf('id'); values[id] = values[id].map(token => typeof token === 'number' ? String(values[token]) : token).join('-');
        return Object.fromEntries(fields.map((field,index) => [field,values[index]]));
    });
}

function prepareWechatCandidates(project) {
    const plans = CANDIDATE_FILES.map(file => {
        const target = path.join(project, file), source = fs.readFileSync(target, 'utf8');
        const packed = packCandidateSource(source, file);
        return { file, target, source, ...packed };
    });
    const files = plans.map(plan => ({ file: plan.file, entries: plan.candidates.length,
        beforeBytes: Buffer.byteLength(plan.source), afterBytes: Buffer.byteLength(plan.content),
        beforeSha256: sha256(plan.source), afterSha256: sha256(plan.content), dataSha256: plan.dataSha256 }));
    const runtime = candidateRuntimeSource(), target = path.join(project, RUNTIME_FILE);
    for (const plan of plans) fs.writeFileSync(plan.target, plan.content);
    fs.writeFileSync(target, runtime);
    fs.writeFileSync(target + '.meta', JSON.stringify({ ver: '4.0.24', importer: 'typescript', imported: true,
        uuid: '49732bb2-416b-4aa6-9f25-6f1c1ea250b9', files: [], subMetas: {}, userData: {} }, null, 2) + '\n');
    return { version: 3, format: 'field layouts and interned strings, raw DEFLATE with a synchronous fflate decoder', lossless: true, files,
        runtime: { file: RUNTIME_FILE, sha256: sha256(runtime), vendor: 'fflate@0.8.3', license: 'MIT' },
        savedSourceBytes: files.reduce((sum, item) => sum + item.beforeBytes - item.afterBytes, 0) };
}

module.exports = { CANDIDATE_FILES, packCandidateSource, unpackCandidatePayload, prepareWechatCandidates };
