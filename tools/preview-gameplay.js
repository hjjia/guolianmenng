#!/usr/bin/env node
/** One bookmark for the production game scenes. */
const http = require('http'), fs = require('fs'), path = require('path');
const { pipeline } = require('stream');
const root = path.resolve(__dirname, '..');
const gameplayRoot = path.join(root, 'build/local-gameplay/web-mobile');
const mapRoot = path.join(root, 'build/park-map-preview/web-mobile');
const flag = process.argv.indexOf('--port');
const port = flag < 0 ? 8767 : Number(process.argv[flag + 1]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('无效预览端口');
if (!fs.existsSync(path.join(gameplayRoot, 'index.html'))) throw new Error('请先执行 npm run gameplay:build');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const server = http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store, max-age=0');
    response.setHeader('X-Preview-Scene', 'Launch');
    response.setHeader('X-Preview-Controller', 'LaunchScreen');
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); response.end(); return; }
    try {
        const url = new URL(request.url, 'http://127.0.0.1');
        const pathname = decodeURIComponent(url.pathname);
        if (pathname.includes('\0')) { response.writeHead(400); response.end(); return; }
        if (pathname === '/__preview.json') {
            response.setHeader('Content-Type', mime['.json']);
            response.end(JSON.stringify({ scene: 'Launch', controller: 'LaunchScreen',
                sceneUuid: JSON.parse(fs.readFileSync(path.join(root, 'assets/scenes/Launch.scene.meta'), 'utf8')).uuid })); return;
        }
        if (pathname === '/favicon.ico') { response.writeHead(204); response.end(); return; }
        if (pathname === '/maps') { response.writeHead(302, { Location: '/maps/' }); response.end(); return; }
        const maps = pathname.startsWith('/maps/');
        if (maps) { response.setHeader('X-Preview-Scene', 'AtlasMapV4'); response.setHeader('X-Preview-Controller', 'MapPageController'); }
        const base = maps ? mapRoot : gameplayRoot;
        const relative = maps ? pathname.slice('/maps/'.length) : pathname.slice(1);
        const file = path.resolve(base, relative || 'index.html');
        if (!file.startsWith(base + path.sep)) { response.writeHead(403); response.end(); return; }
        const stat = await fs.promises.stat(file).catch(() => null);
        if (!stat?.isFile()) { response.writeHead(404); response.end('Not found'); return; }
        response.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
        response.setHeader('Content-Length', stat.size);
        if (request.method === 'HEAD') { response.end(); return; }
        pipeline(fs.createReadStream(file), response, () => {});
    } catch { response.writeHead(400); response.end('Invalid request'); }
});
server.on('error', error => { console.error('预览服务未启动：' + error.message); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`新版游戏：http://127.0.0.1:${port}/（Launch → LaunchScreen）`));
