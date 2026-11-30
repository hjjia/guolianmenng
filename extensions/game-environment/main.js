const fs = require('fs'), path = require('path');
const { syncPreviewEnvironment } = require('../../tools/lib/game-environment.cjs');
let watched = [], timer, generation = 0;

function synchronize(root) {
    try { syncPreviewEnvironment(root); }
    catch (error) { console.error('[game-environment] ' + error.message); }
}

exports.unload = function () {
    generation++;
    clearTimeout(timer); timer = undefined;
    for (const { file, listener } of watched) fs.unwatchFile(file, listener);
    watched = [];
};

exports.load = function () {
    exports.unload();
    const root = Editor.Project.path, active = generation;
    synchronize(root);
    // Watch the four preview inputs directly, including overrides created later.
    // Native directory notifications can be coalesced during Creator asset imports.
    for (const name of ['.env', '.env.local', '.env.development', '.env.development.local']) {
        const file = path.join(root, name);
        const listener = (current, previous) => {
            if (active !== generation || current.mtimeMs === previous.mtimeMs && current.ctimeMs === previous.ctimeMs
                && current.size === previous.size && current.ino === previous.ino) return;
            clearTimeout(timer);
            timer = setTimeout(() => { timer = undefined; if (active === generation) synchronize(root); }, 150);
        };
        fs.watchFile(file, { persistent: false, interval: 500 }, listener);
        watched.push({ file, listener });
    }
};
