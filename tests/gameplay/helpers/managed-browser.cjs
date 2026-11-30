const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
/** Own the browser process so concurrent WebGL runs cannot hang indefinitely during shutdown. */
async function managedBrowser(options) {
    const server = await chromium.launchServer({ ...options, host: '127.0.0.1' });
    let browser;
    try { browser = await chromium.connect(server.wsEndpoint()); }
    catch (error) { await server.kill(); throw error; }
    return { browser, async close() {
        // Playwright launches a separate process group on Unix. Stop only this run's browser
        // tree after assertions, then bound transport cleanup for WebGL/CDP shutdown stalls.
        const child = server.process();
        try { if (process.platform === 'win32') child.kill('SIGKILL'); else process.kill(-child.pid, 'SIGKILL'); }
        catch (error) { if (error.code !== 'ESRCH') throw error; }
        let timer;
        try { await Promise.race([server.kill(), new Promise(resolve => { timer = setTimeout(resolve, 2000); })]); }
        finally { clearTimeout(timer); }
        void browser.close().catch(() => {});
    } };
}
module.exports = { managedBrowser };
