/** Open the requested local browser profile and require acknowledgement before reporting success. */
const http = require('node:http'), fs = require('node:fs');
const { spawn } = require('node:child_process'), { randomUUID } = require('node:crypto');
const base = new URL(process.argv.slice(2).find(arg => !arg.startsWith('--')) || 'http://127.0.0.1:8767/'), ticket = randomUUID();
const collectMaterials = process.argv.includes('--materials');
if (base.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(base.hostname)) throw Error('Local preview URL required');
let deadline;
const server = http.createServer((request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    if (request.method !== 'POST' || request.url !== '/garden-preview-receipt') { response.writeHead(404); response.end(); return; }
    let body = ''; request.on('data', chunk => { body += chunk; if (body.length > 4096) request.destroy(); });
    request.on('end', () => {
        try {
            const result = JSON.parse(body);
            if (result.ticket !== ticket || new URL(result.href).origin !== base.origin || result.openGardens !== 9) throw Error('Invalid acknowledgement');
            if (collectMaterials && (!result.materialsUnlocked || !result.materialClears || Object.values(result.materialClears).length !== 3
                || Object.values(result.materialClears).some(count => !Number.isInteger(count) || count < 20))) throw Error('Material access not confirmed');
            const record = { origin: base.origin, gardenId: result.gardenId, experience: result.experience, openGardens: result.openGardens,
                materialClears: result.materialClears, materialsUnlocked: result.materialsUnlocked, confirmedAt: new Date().toISOString() };
            fs.mkdirSync('temp/gameplay-checks/garden-access', { recursive: true });
            fs.writeFileSync('temp/gameplay-checks/garden-access/' + base.hostname + '.json', JSON.stringify(record, null, 2) + '\n');
            console.log(JSON.stringify(record)); response.writeHead(204); response.end(); clearTimeout(deadline); server.close();
        } catch { response.writeHead(400); response.end(); }
    });
});
server.listen(0, '127.0.0.1', () => {
    const url = new URL(base); url.searchParams.set('unlockGardens', '1'); url.searchParams.set('previewGarden', 'chapter.pet.intro');
    if (collectMaterials) url.searchParams.set('collectMaterials', '1');
    url.searchParams.set('unlockTicket', ticket); url.searchParams.set('unlockReport', `http://127.0.0.1:${server.address().port}/garden-preview-receipt`);
    const opening = spawn('open', ['-a', 'Google Chrome', url.href], { stdio: 'inherit' });
    opening.on('error', error => { console.error(error); clearTimeout(deadline); server.close(); process.exitCode = 1; });
    deadline = setTimeout(() => { console.error('Browser acknowledgement missing; do not assume the user profile changed.'); server.close(); process.exitCode = 1; }, 45000);
});
