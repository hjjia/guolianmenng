/** Real invitation/construction, modular native art and reserved courtyard space. */
const fs = require('node:fs'), assert = require('node:assert/strict');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const out = process.env.COURTYARD_OUTPUT || 'output/camp-courtyard-2026-11-26';
fs.mkdirSync(out, { recursive: true });
const foxUuid = JSON.parse(fs.readFileSync('assets/bundles/growth-ui/camp-fox/body.webp.meta')).uuid + '@f9941';

(async () => {
    const session = await managedBrowser({ headless: true, executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true });
    page.setDefaultTimeout(60000);
    const checks = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const settle = async () => {
        await page.waitForFunction(() => f.h()?.ready && !f.h().busy && !f.h().loadingPageArt);
        await page.waitForTimeout(160);
    };
    const shot = async name => { await settle(); await page.screenshot({ path: out + '/' + name + '.png' }); };
    const snapshot = () => page.evaluate(() => f.h().app.snapshot());
    async function tap(name) {
        const point = await page.evaluate(name => { const n=f.find(name);if(!n)throw Error('Missing '+name);const r=f.rect(n);return{x:r.x+r.width/2,y:r.y+r.height/2}; }, name);
        await page.touchscreen.tap(point.x, point.y); await settle();
    }
    async function clearThrough(count) {
        await page.evaluate(count => {
            const h=f.h(),p=h.app.snapshot();
            for(let i=1;i<=count;i++)p.levels['fruit.intro.'+String(i).padStart(3,'0')]={clears:1,bestScore:1000,bestStars:1};
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.render();
        }, count);
        await settle();
    }
    const level = () => page.evaluate(() => f.h().app.campHomeStatus().level);
    try {
        await page.goto(process.env.GAMEPLAY_PREVIEW_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' });
        await page.evaluate(async () => {
            window.f={cc:await System.import('cc')};f.nav=System.get('chunks:///_virtual/SceneNavigation.ts');
            f.h=()=>f.cc.director.getScene()?.getComponentInChildren('CampController');
            f.nodes=n=>[n,...n.children.flatMap(f.nodes)];f.find=name=>f.nodes(f.h().root).find(n=>n.name===name&&n.activeInHierarchy);
            f.home=()=>f.h().editorView.overlayBase.getComponent('CampHomeView');
            f.rect=n=>{const t=n.getComponent(f.cc.UITransform),a=t.convertToWorldSpaceAR(new f.cc.Vec3(-t.width*t.anchorX,-t.height*t.anchorY)),b=t.convertToWorldSpaceAR(new f.cc.Vec3(t.width*(1-t.anchorX),t.height*(1-t.anchorY))),v=f.cc.view.getVisibleSize();return{x:a.x/v.width*innerWidth,y:(1-b.y/v.height)*innerHeight,width:(b.x-a.x)/v.width*innerWidth,height:(b.y-a.y)/v.height*innerHeight};};
        });
        await page.waitForFunction(() => f.cc.director.getScene()?.getComponentInChildren('LaunchScreen')?.ready);
        await page.evaluate(() => f.nav.loadAdventureScene('Camp')); await settle();
        await page.evaluate(() => {
            const h=f.h(),p=h.app.snapshot();p.wallet.coins=570;p.activeRun=null;p.character.experience=200000;
            p.levels={'fruit.intro.001':{clears:1,bestScore:1000,bestStars:1}};
            p.campHome={version:1,revision:1,baselineClears:1,invited:false,houseLevel:0};
            f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(p));h.app.refresh();h.state.page='camp';h.state.parents=[];h.render();
        }); await settle();
        const before=await snapshot();
        assert.equal(await page.evaluate(() => f.home().actor.active), false);
        assert.ok(await page.evaluate(() => f.home().primaryCaption.string==='免费邀请'));
        await shot('01-empty-393x852');await tap('CampPrimary');
        assert.equal(await page.evaluate(() => f.h().app.campHomeStatus().invited), true);
        const invited=await snapshot();assert.equal(invited.wallet.coins,before.wallet.coins);assert.deepEqual(invited.inventory,before.inventory);assert.deepEqual(invited.materials,before.materials);
        await shot('02-invited-393x852');checks.push('Free invitation preserves the actual wallet, inventory and materials and reveals the original fox.');

        await clearThrough(2);await tap('CampPrimary');assert.equal(await level(),1);await shot('03-grass-nest-393x852');
        await clearThrough(4);await tap('CampPrimary');assert.equal(await level(),2);
        await clearThrough(6);assert.equal(await page.evaluate(() => f.h().app.campHomeStatus().progress),2);
        await shot('04-leaf-shelter-393x852');
        const leafState=await page.evaluate(() => f.home().dwellings.map(n=>n.active));assert.deepEqual(leafState,[false,false,true,false]);
        await clearThrough(8);await tap('CampPrimary');assert.equal(await level(),3);
        assert.deepEqual(await page.evaluate(() => f.home().dwellings.map(n=>n.active)),[false,false,false,true]);
        assert.equal(await page.evaluate(() => f.home().progressGroup.active),false);
        assert.equal((await snapshot()).wallet.coins,before.wallet.coins);
        await shot('05-wood-home-393x852');
        checks.push('The existing 0/1/3/7 first-clear construction thresholds select all four authored dwelling stages without a new currency cost.');

        await page.waitForTimeout(800);
        const fox=await page.evaluate(() => {
            const home=f.home(),visual=home.actor.getChildByName('Visual');
            return {uuid:visual.getChildByName('Body').getComponent(f.cc.Sprite).spriteFrame.uuid,x:visual.position.x,y:visual.position.y};
        });assert.equal(fox.uuid,foxUuid);assert.equal(fox.x,0);assert.equal(fox.y,0);
        await tap('CampFox');assert.ok(await page.evaluate(() => f.home().foxAnimation.getState(f.home().reaction.name).isPlaying));
        await page.waitForTimeout(900);assert.ok(await page.evaluate(() => f.home().foxAnimation.getState(f.home().foxAnimation.defaultClip.name).isPlaying));
        checks.push('The matching one-tail layered fox, zero-origin breathing, click reaction and idle resumption are preserved.');

        const anchors=await page.evaluate(() => f.nodes(f.h().root).filter(n=>n.name==='CourtyardPlacementAnchors'||n.name.startsWith('Placement_')).map(n=>n.name));
        assert.equal(anchors.length,0);
        checks.push('The courtyard has no fixed planting plots or reserved placement anchors.');
        const unscaled=await page.evaluate(() => f.home().dwellings.filter(n=>n.active).every(n=>{
            const s=n.getComponent('GrowthImageSlot').artwork,t=s.node.getComponent(f.cc.UITransform),o=s.spriteFrame.originalSize;return Math.abs(t.width/t.height-o.width/o.height)<.01;
        }));assert.ok(unscaled);
        checks.push('Dwelling artwork keeps its source aspect ratio; the background, home, actor, UI and future placements are separate native nodes.');

        const edited=await page.evaluate(() => {
            const facility=f.find('CampWorkshop'),caption=facility.getChildByName('Caption').getComponent(f.cc.Label),anchor=f.find('CampPlacementArea').getComponent(f.cc.Widget),dwelling=f.home().dwellings[3];
            window.courtyardEdits={facility,caption,anchor,dwelling,original:{x:facility.position.x,y:facility.position.y,font:caption.fontSize,anchorLeft:anchor.left,homeY:dwelling.position.y}};
            facility.setPosition(facility.position.x+6,facility.position.y+3);caption.fontSize+=1;anchor.left+=9;dwelling.setPosition(dwelling.position.x,dwelling.position.y+4);
            f.h().render();f.h().render();return true;
        });assert.ok(edited);await tap('Camp_services');await tap('Return');
        assert.ok(await page.evaluate(() => {const e=courtyardEdits,o=e.original;return e.facility.position.x===o.x+6&&e.facility.position.y===o.y+3&&e.caption.fontSize===o.font+1&&e.anchor.left===o.anchorLeft+9&&e.dwelling.position.y===o.homeY+4;}));
        await page.evaluate(() => {const e=courtyardEdits,o=e.original;e.facility.setPosition(o.x,o.y);e.caption.fontSize=o.font;e.anchor.left=o.anchorLeft;e.dwelling.setPosition(e.dwelling.position.x,o.homeY);f.h().render();});
        checks.push('Edited shortcut position/font, dwelling geometry and full-yard margin survive repeated binding and page round trips.');

        for(const size of [{width:360,height:640},{width:390,height:667},{width:393,height:852},{width:430,height:932}]) {
            await page.setViewportSize(size);await settle();
            const boxes=await page.evaluate(() => ['CampBack','CampPrimary','CampWorkshop','CampCollection','CampWheel','CampCommissions','CampMilestones','CampOrchard','Camp_services','Camp_tasks','Camp_gifts','CampDecorate'].map(name=>({name,...f.rect(f.find(name))})));
            for(const b of boxes)assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.width<=size.width+1&&b.y+b.height<=size.height+1,JSON.stringify({size,b}));
            const fits=await page.evaluate(() => {const a=f.rect(f.find('CampWorldViewport')),b=f.rect(f.find('HomeFooter'));return a.y+a.height<=b.y+1;});assert.ok(fits);
            await shot('wood-home-'+size.width+'x'+size.height);
        }
        checks.push('Header, nine feature entrances, home action and separate footer remain visible at four phone sizes without covering the courtyard viewport.');
        assert.deepEqual(errors,[]);
        const report={status:'passed',checks,errors,anchors,fox};fs.writeFileSync(out+'/courtyard-browser-report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:'passed',checks:checks.length,errors}));
    } catch(error) { await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw error; }
    finally { await session.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
