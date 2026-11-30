/** Verify real animation sampling changes only the separately masked eyes, never the body bitmap. */
const fs = require('node:fs'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const sharp = require('/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const out = process.env.FOX_EYES_OUTPUT || 'output/camp-fox-eyes-2026-11-26';
fs.mkdirSync(out + '/frames', { recursive: true });
fs.rmSync(out + '/browser-report.json', { force: true });

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true });
    page.setDefaultTimeout(60000); const checks = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const settle = async () => {
        await page.waitForFunction(() => f.h()?.ready && !f.h().busy && !f.h().loadingPageArt);
        await page.waitForTimeout(200);
    };
    async function tap(name) {
        const point = await page.evaluate(name => { const rect = f.rect(f.find(name)); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; }, name);
        await page.touchscreen.tap(point.x, point.y); await settle();
    }
    try {
        await page.goto(process.env.GAMEPLAY_PREVIEW_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            window.f = { cc: await System.import('cc') }; f.nav = System.get('chunks:///_virtual/SceneNavigation.ts');
            f.h = () => f.cc.director.getScene()?.getComponentInChildren('CampController');
            f.home = () => f.h().editorView.overlayBase.getComponent('CampHomeView');
            f.nodes = node => [node, ...node.children.flatMap(f.nodes)];
            f.find = name => f.nodes(f.h().root).find(n => n.name === name && n.activeInHierarchy);
            f.rect = node => {
                const t = node.getComponent(f.cc.UITransform), a = t.convertToWorldSpaceAR(new f.cc.Vec3(-t.width * t.anchorX, -t.height * t.anchorY));
                const b = t.convertToWorldSpaceAR(new f.cc.Vec3(t.width * (1 - t.anchorX), t.height * (1 - t.anchorY))), v = f.cc.view.getVisibleSize();
                return { x: a.x / v.width * innerWidth, y: (1 - b.y / v.height) * innerHeight, width: (b.x - a.x) / v.width * innerWidth, height: (b.y - a.y) / v.height * innerHeight };
            };
            f.pose = time => {
                const h = f.home(), visual = h.actor.getChildByName('Visual'), body = visual.getChildByName('Body');
                h.foxAnimation.stop(); h.expression.stop();
                const state = h.expression.getState(h.expression.defaultClip.name); state.play(); state.pause(); state.time = time; state.sample();
                return { frame: body.getComponent(f.cc.Sprite).spriteFrame.uuid, opacity: body.getComponent(f.cc.UIOpacity).opacity,
                    position: body.position.clone(), scale: body.scale.clone(), visualPosition: visual.position.clone(), visualScale: visual.scale.clone(),
                    blink: visual.getChildByName('Blink').getChildByName('LeftEye').getChildByName('ClosedLid').getComponent(f.cc.UIOpacity).opacity };
            };
        });
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.nav.loadAdventureScene('Camp')); await settle();
        await page.evaluate(() => {
            const h = f.h(), p = h.app.snapshot(); p.activeRun = null; p.wallet.coins = 810;
            p.levels = { 'fruit.intro.001': { clears: 1, bestScore: 1000, bestStars: 1 }, 'fruit.intro.002': { clears: 1, bestScore: 1000, bestStars: 1 } };
            p.campHome = { version: 1, revision: 3, baselineClears: 1, invited: true, houseLevel: 1 };
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p)); h.app.refresh(); h.state.page = 'camp'; h.state.parents = []; h.render();
        }); await settle();
        const rig = await page.evaluate(() => {
            const visual = f.home().actor.getChildByName('Visual'), blink = visual.getChildByName('Blink');
            return { fullBodyBlink: !!blink.getComponent(f.cc.Sprite), children: blink.children.map(n => ({ name: n.name, mask: !!n.getComponent(f.cc.Mask), material: n.getChildByName('ClosedLid').getComponent(f.cc.Sprite).customMaterial?.uuid, frame: n.getChildByName('ClosedLid').getComponent(f.cc.Sprite).spriteFrame.uuid })) };
        });
        assert.equal(rig.fullBodyBlink, false); assert.deepEqual(rig.children.map(n => n.name), ['LeftEye', 'RightEye']); assert.ok(rig.children.every(n => !n.mask && n.material));
        checks.push('Left and right eyelids have separate native sprites with soft ellipse materials; the full-body closed-eye renderer is removed.');
        const bodyBounds = await page.evaluate(() => f.rect(f.home().actor));
        const crop = { x: Math.floor(bodyBounds.x), y: Math.floor(bodyBounds.y), width: Math.ceil(bodyBounds.width), height: Math.ceil(bodyBounds.height) };
        const eyeBounds = await page.evaluate(() => f.home().actor.getChildByName('Visual').getChildByName('Blink').children.map(n => f.rect(n)));
        const open = await page.evaluate(() => f.pose(2.6)); await page.waitForTimeout(100);
        await page.screenshot({ path: out + '/open-body.png', clip: crop });
        const closed = await page.evaluate(() => f.pose(2.81)); await page.waitForTimeout(100);
        await page.screenshot({ path: out + '/closed-body.png', clip: crop });
        assert.equal(open.blink, 0); assert.equal(closed.blink, 255);
        const { blink: openBlink, ...openBody } = open, { blink: closedBlink, ...closedBody } = closed;
        assert.deepEqual(closedBody, openBody); assert.equal(closedBody.opacity, 255);
        const a = await sharp(out + '/open-body.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const b = await sharp(out + '/closed-body.png').ensureAlpha().raw().toBuffer();
        let outsideChanged = 0, insideChanged = 0;
        for (let y = 0; y < a.info.height; y++) for (let x = 0; x < a.info.width; x++) {
            const offset = (y * a.info.width + x) * 4;
            const changed = [0, 1, 2, 3].some(channel => a.data[offset + channel] !== b[offset + channel]);
            if (!changed) continue;
            const inEye = eyeBounds.some(r => x + crop.x >= r.x - 1 && x + crop.x <= r.x + r.width + 1 && y + crop.y >= r.y - 1 && y + crop.y <= r.y + r.height + 1);
            if (inEye) insideChanged++; else outsideChanged++;
        }
        assert.equal(outsideChanged, 0, 'Blink changed pixels outside the eye regions.'); assert.ok(insideChanged > 8);
        checks.push('Sampling the real open/closed animation keeps body texture, opacity, position and scale identical; zero changed pixels outside the two eye regions.');
        const geometry = await page.evaluate(() => {
            const v=f.home().actor.getChildByName('Visual');
            return f.nodes(v).filter(n=>['Body','Blink','LeftEye','RightEye','ClosedLid'].includes(n.name)).map(n=>({name:n.name,rect:f.rect(n),position:n.position,scale:n.scale,anchor:n.getComponent(f.cc.UITransform)?.anchorPoint,frame:n.getComponent(f.cc.Sprite)?.spriteFrame?.originalSize,frameRect:n.getComponent(f.cc.Sprite)?.spriteFrame?.rect}));
        });
        fs.writeFileSync(out+'/geometry.json',JSON.stringify(geometry,null,2));
        // Larger native rendering makes the eye edges reviewable without resampling screenshots.
        await page.evaluate(() => { f.originalActorScale = f.home().actor.scale.clone(); f.home().actor.setScale(f.originalActorScale.x * 3, f.originalActorScale.y * 3, 1); f.pose(2.6); });
        await page.waitForTimeout(200);
        const large = await page.evaluate(specs => {
            const body = f.rect(f.home().actor.getChildByName('Visual').getChildByName('Body'));
            return { body, eyes: specs.map(spec => ({ x: body.x + spec.crop.left / spec.sourceWidth * body.width,
                y: body.y + spec.crop.top / spec.sourceHeight * body.height, width: spec.crop.width / spec.sourceWidth * body.width,
                height: spec.crop.height / spec.sourceHeight * body.height })) };
        }, JSON.parse(fs.readFileSync('art-handoff/camp-fox-eyes-2026-11-26/assets.json')).images);
        await page.screenshot({ path: out + '/eyes-open-large.png' });
        await page.evaluate(() => f.pose(2.81)); await page.waitForTimeout(100); await page.screenshot({ path: out + '/eyes-closed-large.png' });
        const imageOpen = await sharp(out + '/eyes-open-large.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const imageClosed = await sharp(out + '/eyes-closed-large.png').ensureAlpha().raw().toBuffer();
        const greens = buffer => {
            let count = 0;
            for (const eye of large.eyes) for (let y = Math.ceil(eye.y); y < Math.floor(eye.y + eye.height); y++) for (let x = Math.ceil(eye.x); x < Math.floor(eye.x + eye.width); x++) {
                const i = (y * imageOpen.info.width + x) * 4, red = buffer[i], green = buffer[i + 1], blue = buffer[i + 2];
                if (green > red * .94 && green > blue * 2 && red < 210 && green > 60) count++;
            }
            return count;
        };
        const greenOpen = greens(imageOpen.data), greenClosed = greens(imageClosed);
        assert.ok(greenOpen > 8 && greenClosed < greenOpen * .4, JSON.stringify({ greenOpen, greenClosed, large }));
        checks.push('At enlarged native scale, both closed eyelids cover the original green irises and remain aligned with the face.');

        await page.evaluate(() => { f.home().actor.setScale(f.originalActorScale); f.pose(0); f.home().foxAnimation.play(); f.home().expression.play(); });
        await page.waitForTimeout(200); await page.screenshot({ path: out + '/camp-eyes.png' });
        await tap('CampFox');
        assert.ok(await page.evaluate(() => f.home().expression.getState(f.home().happyExpression.name).isPlaying));
        await page.waitForTimeout(1100);
        assert.ok(await page.evaluate(() => f.home().expression.getState(f.home().expression.defaultClip.name).isPlaying));
        checks.push('Clicking still plays the happy eyelid and tail reaction, then resumes the normal idle animation.');
        await page.evaluate(() => {
            const left = f.home().actor.getChildByName('Visual').getChildByName('Blink').getChildByName('LeftEye');
            f.editorEye = left; f.editorEyeOriginal = left.position.clone(); left.setPosition(left.position.x + .4, left.position.y + .3); f.h().render(); f.h().render();
        });
        await tap('Camp_services'); await tap('Return');
        assert.ok(await page.evaluate(() => f.editorEye.position.x === f.editorEyeOriginal.x + .4 && f.editorEye.position.y === f.editorEyeOriginal.y + .3));
        await page.evaluate(() => f.editorEye.setPosition(f.editorEyeOriginal));
        checks.push('Authored eye placement survives repeated rendering and a services-page round trip.');
        const started = Date.now(), frames = 48;
        const clip = { x: Math.max(0, crop.x - 20), y: Math.max(0, crop.y - 15), width: crop.width + 40, height: crop.height + 30 };
        for (let i = 0; i < frames; i++) { await page.screenshot({ path: out + '/frames/eye-' + String(i).padStart(3, '0') + '.png', clip }); await page.waitForTimeout(90); }
        const seconds = (Date.now() - started) / 1000;
        execFileSync('/opt/homebrew/bin/ffmpeg', ['-loglevel', 'error', '-y', '-framerate', (frames / seconds).toFixed(3), '-i', out + '/frames/eye-%03d.png', '-filter_complex', 'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0', out + '/fox-eyes.gif']);
        assert.deepEqual(errors, []);
        fs.writeFileSync(out + '/browser-report.json', JSON.stringify({ status: 'passed', checks, errors, rig, outsideChanged, insideChanged, greenOpen, greenClosed, open, closed, frames, seconds }, null, 2) + '\n');
        console.log(JSON.stringify({ status: 'passed', checks: checks.length, outsideChanged, insideChanged, errors }));
    } catch (error) { await page.screenshot({ path: out + '/failure.png' }).catch(() => {}); throw error; }
    finally { await session.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
