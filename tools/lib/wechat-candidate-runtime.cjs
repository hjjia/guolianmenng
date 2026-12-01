/** Produce a build-only module. Creator tree-shakes the vendored synchronous decoder. */
const fs = require('node:fs'), path = require('node:path');
const RUNTIME_FILE = 'assets/scripts/gameplay/levels/WechatCandidateInflater.ts';
function candidateRuntimeSource() {
    // Expose only our decoder. Keeping every upstream export prevents Creator's
    // SystemJS build from dropping unrelated ZIP, worker and compression APIs.
    const vendor = fs.readFileSync(path.join(__dirname, '../vendor/fflate/browser.js'), 'utf8')
        .replace(/^export\s*\{[^}]+\};\r?\n/gm, '')
        .replace(/^export (?=(?:var|function)\b)/gm, '');
    return '// @ts-nocheck\n// fflate 0.8.3, MIT; see licenses/fflate-MIT.txt. Generated only in the build copy.\n' + vendor + `
export function unpackWechatCandidates(encoded: string, bytes: number): any {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
    const input = new Uint8Array(encoded.length / 4 * 3 - padding);
    let cursor = 0, bits = 0, value = 0;
    for (let i = 0; i < encoded.length - padding; i++) {
        const digit = alphabet.indexOf(encoded[i]);
        if (digit < 0) throw Error('Invalid packed candidate encoding');
        value = (value << 6) | digit; bits += 6;
        if (bits >= 8) { bits -= 8; input[cursor++] = (value >> bits) & 255; }
    }
    const output = inflateSync(input, { out: new Uint8Array(bytes) });
    if (output.length !== bytes) throw Error('Invalid packed candidate length');
    return JSON.parse(strFromU8(output));
}
`;
}
module.exports = { RUNTIME_FILE, candidateRuntimeSource };
