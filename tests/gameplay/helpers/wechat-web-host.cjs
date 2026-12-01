/** Run exported WeChat assets and business JS in the real Cocos Web engine.
 * The browser bootstrap/engine and its built-in shaders come from the Web build.
 * Game scenes, artwork and business code never fall back to Web assets.
 * This checks release serialization and bundle boundaries, not the WeChat SDK/device adapter.
 */
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
const types = { '.js': 'application/javascript', '.json': 'application/json', '.html': 'text/html', '.css': 'text/css',
    '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };
async function wechatWebHost(directory, { port = 0 } = {}) {
    directory = path.resolve(directory);
    const es5 = process.env.WECHAT_HUB_ES5 === '1';
    const web = path.join(root, 'build/local-gameplay/web-mobile'), served = new Map(), missing = [];
    const server = http.createServer((request, response) => {
        try {
            const url = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
            if (url.split('/').includes('..')) throw Error('Invalid path');
            const asset = /^\/assets\/([^/]+)\/(.+)$/.exec(url);
            let file;
            if (asset?.[1] === 'internal') file = path.join(web, url);
            else if (asset) {
                const [, bundle, relative] = asset;
                const roots = ['assets', 'subpackages'].map(folder => path.join(directory, folder, bundle));
                const folder = roots.find(folder => fs.existsSync(folder));
                if (folder) file = path.join(folder, relative === 'index.js' && folder === roots[1] ? 'game.js' : relative);
                // Same filename mapping as the shipped engine-adapter; CCON bytes are unchanged.
                file = file?.replace(/\.cconb$/, '.bin').replace(/\.ccon$/, '.json');
            } else if (url === '/src/chunks/bundle.js') {
                // This bundle owns cc/env and the shared script helpers. The Web
                // debug bundle would enable browser-only development login in a
                // release test even though the shipped WeChat environment disables it.
                file = path.join(directory, 'src/chunks/bundle.js');
            } else file = path.join(web, url === '/' ? 'index.html' : url);
            if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
                missing.push(url); response.writeHead(404); response.end('Missing exported file'); return;
            }
            let data = fs.readFileSync(file);
            // Match the native boot.js hook: music/share resources are deferred past the home frame.
            if (url === '/src/settings.json') {
                const settings = JSON.parse(data);
                settings.assets.preloadBundles = settings.assets.preloadBundles.filter(entry => entry.bundle !== 'resources');
                data = Buffer.from(JSON.stringify(settings));
            }
            // The production WeChat builder disables WebGL2 and exports GLSL1 shader variants.
            if (url === '/') data = Buffer.from(data.toString().replace('<head>', '<head><script>const context=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==="webgl2"?null:context.call(this,type,...args);};</script>'));
            if (asset && asset[1] !== 'internal') served.set(url, { file: path.relative(directory, file), bytes: data.length,
                sha256: crypto.createHash('sha256').update(data).digest('hex') });
            // A WeChat require scopes business declarations to its module too.
            if (url === '/assets/main/index.js') {
                const code = es5 ? require('@swc/core').transformSync(data.toString(), { jsc: { target: 'es5' }, minify: false }).code : data.toString();
                data = Buffer.from('(function(){\n' + code + '\n}).call(globalThis);');
            }
            response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
            response.end(data);
        } catch (error) { response.writeHead(500); response.end(error.message); }
    });
    await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
    return { url: 'http://127.0.0.1:' + server.address().port + '/', served, missing,
        close: () => new Promise(resolve => server.close(resolve)) };
}
module.exports = { wechatWebHost };
if (require.main === module) {
    const directory = process.argv.find(arg => arg.startsWith('--export='))?.slice(9);
    const port = Number(process.argv.find(arg => arg.startsWith('--port='))?.slice(7) || 8789);
    if (!directory) throw Error('--export is required');
    wechatWebHost(directory, { port }).then(host => console.log(host.url));
}
