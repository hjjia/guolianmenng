const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), vm = require('node:vm');
const { minifySync } = require('@swc/core');

/** Remove formatting from the exported startup helpers; keep names, strings and behavior. */
function prepareWechatStartup(directory) {
    const startupScripts = ['boot.js', 'first-screen.js', 'application.js', 'game.js', 'web-adapter.js', 'engine-adapter.js'];
    const changes = startupScripts.map(name => {
        const file = path.join(directory, name), source = fs.readFileSync(file, 'utf8');
        const { code } = minifySync(source, { compress: false, mangle: false, format: { comments: 'some' } });
        new vm.Script(code, { filename: name });
        return { file, name, code, beforeBytes: Buffer.byteLength(source), afterBytes: Buffer.byteLength(code),
            beforeSha256: crypto.createHash('sha256').update(source).digest('hex'), afterSha256: crypto.createHash('sha256').update(code).digest('hex') };
    });
    for (const change of changes) if (change.afterBytes < change.beforeBytes) fs.writeFileSync(change.file, change.code);
    return { files: changes.map(({ file, code, ...report }) => report), savedBytes: changes.reduce((sum, row) => sum + Math.max(0, row.beforeBytes - row.afterBytes), 0) };
}

module.exports = { prepareWechatStartup };
