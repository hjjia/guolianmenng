#!/usr/bin/env node
/** Fresh browser + fixed network/CPU simulation. This is not a physical-phone benchmark. */
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const tag = process.argv[2] || 'latest';
if (!/^[a-z0-9_-]+$/i.test(tag)) throw Error('Use a simple filename tag.');
const url = process.env.FLOW_URL || 'http://127.0.0.1:7456/';
const cpuThrottle = Number(process.env.FLOW_CPU || 4);

(async () => {
    const browser = await chromium.launch({ headless: true,
        executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const errors = [], timings = [];
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
        page.setDefaultTimeout(120000);
        page.on('pageerror', error => errors.push(error.message));
        page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60,
            downloadThroughput: 1024 * 1024, uploadThroughput: 512 * 1024 });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
        await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 });
        await page.evaluate(async () => {
            const cc = await System.import('cc');
            window.flowProfile = { cc,
                scene: () => cc.director.getScene(),
                atlas: () => cc.director.getScene()?.getComponentInChildren('MapPageController'),
                garden: () => cc.director.getScene()?.getComponentInChildren('GardenMapController'),
                battle: () => cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller };
        });
        await page.waitForFunction(() => flowProfile.scene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => flowProfile.scene().getComponentInChildren('LaunchScreen').begin());
        await page.waitForFunction(() => flowProfile.atlas()?.ready);
        await page.waitForTimeout(250);
        const measure = async (name, command, ready) => {
            const start = await page.evaluate(() => performance.now());
            await page.evaluate(command);
            await page.waitForFunction(ready);
            const end = await page.evaluate(() => performance.now());
            timings.push({ name, milliseconds: Math.round(end - start) });
        };
        await measure('atlasToGarden', () => flowProfile.atlas().enterGarden('chapter.fruit.intro'),
            () => flowProfile.garden()?.model && !flowProfile.garden().busy);
        await measure('gardenToPlayableBattle', () => flowProfile.garden().continueAdventure(true),
            () => flowProfile.battle()?.board && !flowProfile.battle().busy && flowProfile.battle().dialogs.kind === 'none');
        const moveBefore = await page.evaluate(() => {
            const c = flowProfile.battle(); c.board.stopGuide();
            flowProfile.nodeIds = new Map([...c.board.nodes.values()].map(node => [node.name, node.uuid]));
            return { pieces: c.board.nodes.size, turn: c.app.snapshot().activeRun.board.turn };
        });
        await measure('clearRefillAndUnlock', () => flowProfile.battle().submit(flowProfile.battle().app.hint()),
            () => !flowProfile.battle().busy);
        const moveAfter = await page.evaluate(() => {
            const c = flowProfile.battle();
            return { pieces: c.board.nodes.size, turn: c.app.snapshot().activeRun.board.turn,
                reusedNodes: [...c.board.nodes.values()].filter(node => flowProfile.nodeIds.get(node.name) === node.uuid).length };
        });
        const report = { tag, url, simulation: true, cpuThrottle, latency: 60, downloadBytesPerSecond: 1024 * 1024,
            atlasIdleMilliseconds: 250, gardenIdleMilliseconds: 0, timings, moveBefore, moveAfter, errors };
        fs.mkdirSync('temp/gameplay-checks', { recursive: true });
        fs.writeFileSync(`temp/gameplay-checks/performance-${tag}.json`, JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify(report));
        if (errors.length || moveAfter.turn !== moveBefore.turn + 1) process.exitCode = 1;
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
