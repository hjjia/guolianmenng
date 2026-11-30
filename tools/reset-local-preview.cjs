const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto'), { spawn } = require('node:child_process');
const ticket = randomUUID(), port = 8768;
const origins = ['http://127.0.0.1:7456', 'http://localhost:7456', 'http://127.0.0.1:8767', 'http://localhost:8767'];
const receipts = new Map(), directory = path.resolve('temp/gameplay-checks/fruit-v9');
fs.mkdirSync(directory, { recursive: true });
function openOrigin(origin, reset = true) {
    const url = new URL(origin);
    if (reset) {
        url.searchParams.set('resetLocal', '1'); url.searchParams.set('resetTicket', ticket);
        url.searchParams.set('resetReport', `http://127.0.0.1:${port}/reset-receipt`);
    }
    const opening = spawn('open', ['-a', 'Google Chrome', url.href], { stdio: 'inherit' });
    opening.on('error', error => { clearTimeout(deadline); server.close(); console.error(error.message); process.exitCode = 1; });
}
const server = http.createServer((request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    if (request.method !== 'POST' || request.url !== '/reset-receipt') { response.writeHead(404); response.end(); return; }
    let body = '';
    request.on('data', chunk => { body += chunk; if (body.length > 4096) request.destroy(); });
    request.on('end', () => {
        try {
            const receipt = JSON.parse(body), origin = new URL(receipt.href).origin;
            if (receipt.ticket !== ticket || !origins.includes(origin) || !Number.isInteger(receipt.removed)) throw Error('Invalid receipt');
            const fresh = !receipts.has(origin);
            receipts.set(origin, { origin, removed: receipt.removed, receivedAt: new Date().toISOString() });
            fs.writeFileSync(path.join(directory, 'local-reset.json'), JSON.stringify({ browser: 'user Google Chrome', receipts: [...receipts.values()] }, null, 2) + '\n');
            console.log(JSON.stringify({ origin, removed: receipt.removed, confirmed: true }));
            response.writeHead(204); response.end();
            if (receipts.size === origins.length) { clearTimeout(deadline); server.close(); openOrigin(origins[0], false); }
            else if (fresh) openOrigin(origins.find(next => !receipts.has(next)));
        } catch { response.writeHead(400); response.end(); }
    });
});
const deadline = setTimeout(() => {
    console.error('Reset receipts missing: ' + origins.filter(origin => !receipts.has(origin)).join(', '));
    server.close(); process.exitCode = 1;
}, 90000);
server.on('error', error => { clearTimeout(deadline); console.error(error.message); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => openOrigin(origins[0]));
