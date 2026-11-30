const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), vm = require('node:vm');

const MARKER = '/* guolianmeng code protection v1 */';
const BUSINESS_FILE = 'assets/main/index.js';
// Static transforms only. Cocos fields, native APIs and module identities must survive.
const OPTIONS = Object.freeze({
    target: 'browser-no-eval', compact: true, advertisement: false,
    renameGlobals: false, renameProperties: false, ignoreImports: true,
    controlFlowFlattening: false, deadCodeInjection: false, numbersToExpressions: false,
    debugProtection: false, debugProtectionInterval: 0, selfDefending: false,
    disableConsoleOutput: false, domainLock: [], sourceMap: false,
    // These scripts now live in WeChat's size-limited main package.
    identifierNamesGenerator: 'mangled-shuffled',
    stringArray: true, stringArrayEncoding: ['rc4'], stringArrayThreshold: 0.25,
    stringArrayCallsTransform: false, stringArrayRotate: false, stringArrayShuffle: true,
    stringArrayWrappersCount: 1, splitStrings: false, transformObjectKeys: false,
    unicodeEscapeSequence: false,
    reservedStrings: ['^chunks:///', '^virtual:///', '^cc$', '^cc/'],
});
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
function filesIn(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(e => {
        const file = path.join(directory, e.name);
        return e.isDirectory() ? filesIn(file) : [file];
    });
}
function auditNoSourceMaps(directory) {
    for (const file of filesIn(directory)) {
        if (/\.(?:map|ts|tsx)$/i.test(file)) throw Error('Release package contains source material: ' + path.relative(directory, file));
        if (file.endsWith('.js') && /sourceMappingURL\s*=/.test(fs.readFileSync(file, 'utf8'))) {
            throw Error('Release package contains a source map reference: ' + path.relative(directory, file));
        }
    }
}
// Registering a bundle must not execute gameplay, require eval, or change import names.
function registrations(source) {
    const modules = [];
    const sandbox = { System: { register(name, dependencies, declare) {
        if (typeof name !== 'string' || !Array.isArray(dependencies) || typeof declare !== 'function') {
            throw Error('Expected named Cocos System.register modules');
        }
        modules.push({ name, dependencies: Array.from(dependencies) });
    } } };
    vm.runInNewContext(source, sandbox, { timeout: 5000, contextCodeGeneration: { strings: false, wasm: false } });
    return modules;
}
function protectWechatCode(directory, { reportFile } = {}) {
    const root = path.resolve(directory);
    const settings = JSON.parse(fs.readFileSync(path.join(root, 'src/settings.json'), 'utf8'));
    if (settings.engine?.debug !== false) throw Error('Code protection requires a release build');
    auditNoSourceMaps(root);
    const file = path.join(root, BUSINESS_FILE);
    const before = fs.readFileSync(file, 'utf8');
    if (before.startsWith(MARKER)) throw Error('Already protected; rebuild before applying code protection again');
    const modules = registrations(before);
    if (!modules.length) throw Error('No business modules found for code protection');
    const JavaScriptObfuscator = require('javascript-obfuscator');
    const hash = digest(before);
    const code = JavaScriptObfuscator.obfuscate(before, {
        ...OPTIONS, seed: parseInt(hash.slice(0, 8), 16) >>> 1, identifiersPrefix: 'glm_' + hash.slice(0, 6) + '_',
    }).getObfuscatedCode();
    if (JSON.stringify(registrations(code)) !== JSON.stringify(modules)) throw Error('Code protection changed Cocos module imports');
    const after = MARKER + '\n' + code + '\n';
    if (/sourceMappingURL\s*=/.test(after)) throw Error('Code protection unexpectedly generated a source map');
    const report = { version: 1, tool: 'javascript-obfuscator', toolVersion: require('javascript-obfuscator/package.json').version,
        mode: 'static-business-code-obfuscation-and-rc4-string-concealment',
        file: path.relative(root, file), modules: modules.length, beforeBytes: Buffer.byteLength(before),
        afterBytes: Buffer.byteLength(after), beforeSha256: digest(before), afterSha256: digest(after),
        preserves: ['Cocos serialized properties', 'System.register identities and imports', 'wx and engine APIs'],
        sourceMaps: false, dynamicCodeLoading: false, antiDebugging: false };
    // Do not put the unprotected backup, report or tool configuration in the upload package.
    if (reportFile && path.resolve(reportFile).startsWith(root + path.sep)) throw Error('Protection report must be outside the upload package');
    fs.writeFileSync(file + '.protected-tmp', after);
    fs.renameSync(file + '.protected-tmp', file);
    if (reportFile) {
        fs.mkdirSync(path.dirname(reportFile), { recursive: true });
        fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n');
    }
    return report;
}

module.exports = { BUSINESS_FILE, protectWechatCode, auditNoSourceMaps, registrations };
