const assert = require('node:assert/strict'), fs = require('node:fs');
const { managedBrowser } = require('./helpers/managed-browser.cjs');
const { wechatWebHost } = require('./helpers/wechat-web-host.cjs');
const { useLaunchConfiguration } = require('./helpers/launch-configuration.cjs');
const { LocalPlaySession } = require('../../temp/gameplay-tests/gameplay/application/LocalPlaySession.js');
const { LOCAL_CAMPAIGN } = require('../../temp/gameplay-tests/gameplay/levels/LocalLevelCatalog.js');
const { durableProfile } = require('../../temp/gameplay-tests/gameplay/application/GameTransactions.js');
const { CLOUD_RULES_VERSION } = require('../../temp/gameplay-tests/gameplay/application/CloudRulesVersion.js');
const output = (process.env.ACCOUNT_OUTPUT || 'output/wechat-account/browser').replace(/\/+$/, '') + '/';
const url = process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8779/';
(async () => {
    fs.mkdirSync(output, { recursive: true });
    let host;
    const session = await managedBrowser({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
    const page = await session.browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true }), errors = [];
    let avatarRequests = 0;
    await useLaunchConfiguration(page, {account:{enabled:true,baseUrl:'https://gameapi.test',gameId:'game_browser',applicationId:'app_browser',environment:'test'},developmentAccount:{enabled:false},showAccountEntry:true});
    page.on('request', request => { if (request.url().startsWith('https://wx.qlogo.cn/')) avatarRequests++; });
    page.setDefaultTimeout(45000); page.on('pageerror', error => errors.push(error.message));
    await page.route('https://wx.qlogo.cn/**', route => route.fulfill({ contentType: 'image/webp', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync('assets/bundles/map-marker-fx/avatars/girl.webp') }));
    const values = new Map(), disk = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
    const initialProfile = durableProfile(new LocalPlaySession(disk, LOCAL_CAMPAIGN).snapshot());
    await page.addInitScript(({ initialProfile, rulesVersion }) => {
        window.accountFixture = { offline: sessionStorage.getItem('test.start.offline') === '1', loginMode: sessionStorage.getItem('test.start.login') || 'online', sessionMode: sessionStorage.getItem('test.start.wx-session') || 'valid', sessionChecks: 0, authRequests: 0, loginRequests: 0, refreshRequests: 0, profileFailures: 0, loginFailures: 0, privacyRequests: 0, settingReads: 0, userInfoReads: 0, holdProfileSave: false, authorized: false, saveFailed: false, failStateRead: sessionStorage.getItem('test.fail-state') === '1', safeTop: 0, delay: 5, stateReads: 0, puts: 0, destroyed: 0, native: [], logins: 0,
            state: JSON.parse(sessionStorage.getItem('test.account.remote-state') || 'null') || { exists: false, game_id: 'game_browser', player_id: 'player_browser', profile: null,
                runs: {}, current_run: '', version: 0, rules_version: rulesVersion, write_generation: 0, device_id: '', updated_at: null },
            profile: { player_id: 'player_browser', game_id: 'game_browser', display_name: '旅人', avatar_url: '', source: 'default', version: 0, updated_at: null } };
        const f = window.accountFixture;
        window.wx = {
            getLaunchOptionsSync: () => ({ scene: Number(sessionStorage.getItem('test.start.scene') || 1011) }),
            getAccountInfoSync: () => {
                const edition = sessionStorage.getItem('test.wechat-edition') || 'trial';
                if (edition === 'unavailable') throw Error('Account info unavailable');
                return { miniProgram: { envVersion: edition } };
            },
            getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight }),
            getMenuButtonBoundingClientRect: () => ({ bottom: f.safeTop, height: f.safeTop ? 32 : 0 }),
            requirePrivacyAuthorize: options => { f.privacyRequests++; options.success({}); }, openPrivacyContract: options => options.success?.({}),
            login: options => { f.logins++; setTimeout(() => f.offline ? options.fail({}) : options.success({ code: 'browser-test-only' }), 5); },
            checkSession: options => { f.sessionChecks++; setTimeout(() => f.sessionMode === 'expired' ? options.fail({ errMsg: 'checkSession:fail' }) : options.success({}), 5); },
            request: options => setTimeout(() => {
                if (f.offline) { options.fail({}); return; }
                let data;
                if (options.url.endsWith('/auth/login') || options.url.endsWith('/auth/refresh')) {
                    f.authRequests++;
                    if (options.url.endsWith('/auth/login')) f.loginRequests++; else f.refreshRequests++;
                    if (options.url.endsWith('/auth/login')) f.loginHeaders = options.header;
                    if (f.loginMode === 'pending') return;
                    if (f.loginMode === 'failed') { f.loginFailures++; options.fail({ errno: 5 }); return; }
                    if (f.loginMode === 'revoked' && options.url.endsWith('/auth/refresh')) { options.success({ statusCode: 401, data: { error: { code: 'reauth_required' } } }); return; }
                    if (f.loginMode === 'limited' && options.url.endsWith('/auth/refresh')) { options.success({ statusCode: 429, data: { error: { code: 'refresh_limited' } } }); return; }
                    data = { access_token: 'a'.repeat(43), refresh_token: 'r'.repeat(43), expires_in: 900, player: { id: 'player_browser', game_id: 'game_browser', status: 'active' } };
                }
                else if (options.url.endsWith('/state')) {
                    f.stateReads++;
                    if (sessionStorage.getItem('test.hold-state')) {
                        f.releaseState = () => options.success({ statusCode: 200, data: { data: f.state } });
                        return;
                    }
                    if (f.failStateRead) { options.success({ statusCode: 503, data: { error: { code: 'test_unavailable' } } }); return; }
                    data = f.state;
                } else if (options.url.endsWith('/state/open')) {
                    f.state = { ...f.state, exists: true, profile: f.state.profile || options.data.migration.profile || initialProfile,
                        version: Math.max(1, f.state.version), write_generation: f.state.write_generation + 1, device_id: options.data.device_id };
                    sessionStorage.setItem('test.account.remote-state', JSON.stringify(f.state)); data = f.state;
                }
                else if (options.method === 'PUT') {
                    f.puts++;
                    if (f.saveFailed) { options.success({ statusCode: 503, data: { error: { code: 'test_unavailable' } } }); return; }
                    f.profile = { ...f.profile, ...options.data, version: f.profile.version + 1 }; data = f.profile;
                    if (f.holdProfileSave) { f.releaseProfile = () => options.success({statusCode:200,data:{data:f.profile}}); return; }
                } else {
                    if (options.url.endsWith('/display-profile') && f.loginMode === 'profile-unavailable') {
                        f.profileFailures++; options.success({ statusCode: 503, data: { error: { code: 'request_failed' } } }); return;
                    }
                    data = f.profile;
                }
                options.success({ statusCode: 200, data: { data } });
            }, f.delay),
            getSetting: options => { f.settingReads++; options.success({ authSetting: { 'scope.userInfo': f.authorized } }); },
            getUserInfo: options => { f.userInfoReads++; options.success({ userInfo: { nickName: '果园小伙伴', avatarUrl: 'https://wx.qlogo.cn/test/132' } }); },
            createUserInfoButton: options => {
                const element = document.createElement('button');
                for (const name of ['left', 'top', 'width', 'height']) element.style[name] = options.style[name] + 'px';
                Object.assign(element.style, { position: 'fixed', zIndex: '9999', border: '0', padding: '0', background: 'transparent' });
                element.dataset.testNativeProfile = 'true';
                for (const name of ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointerup']) element.addEventListener(name, event => event.stopPropagation());
                const button = { style: options.style, active: true, tap: null, element,
                    onTap(callback) { this.tap = callback; },
                    hide() { element.style.display = 'none'; },
                    destroy() { this.active = false; element.remove(); f.destroyed++; },
                };
                element.addEventListener('click', event => {
                    event.stopPropagation(); f.nativeTaps = (f.nativeTaps || 0) + 1;
                    const result = f.nextNativeResult || { errMsg: 'getUserInfo:fail auth deny' }; f.nextNativeResult = null;
                    button.tap?.(result);
                });
                document.body.appendChild(element);
                f.native.push(button); return button;
            },
        };
    }, { initialProfile, rulesVersion: CLOUD_RULES_VERSION });
    async function init() {
        await page.goto(host?.url || url, { waitUntil: 'networkidle' });
        await page.evaluate(async () => { const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(), launch: () => cc.director.getScene()?.getComponentInChildren('LaunchScreen'), dialog: () => cc.director.getScene()?.getComponentInChildren('GameAccountDialog') }; });
        await page.waitForFunction(() => f.launch()?.ready);
    }
    async function tap(name) {
        const point = await page.evaluate(name => {
            const walk = node => node.name === name && node.activeInHierarchy ? node : node.children.map(walk).find(Boolean);
            const node = name === 'AccountClose' ? f.dialog()?.frame.closeRoot
                : name === 'JourneyClose' ? f.scene().getComponentsInChildren('DialogSkinFrame').find(frame => frame.node.activeInHierarchy)?.closeRoot
                    : walk(f.scene()) || f.scene().getComponentInChildren('MapPageController')?.dialogs.actionNode(name);
            if (!node) throw Error('Missing active node: ' + name);
            const p = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), rect = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: rect.x + p.x / size.width * rect.width, y: rect.y + (1 - p.y / size.height) * rect.height };
        }, name); await page.touchscreen.tap(point.x, point.y);
    }
    async function enterMap() {
        await tap('StartAdventure');
        await page.waitForFunction(() => f.scene()?.getComponentInChildren('MapPageController')?.ready);
    }
    async function openAccount() {
        await page.evaluate(() => f.scene().getComponentInChildren('MapHeaderView').profileButton.node.emit(f.cc.Button.EventType.CLICK));
        await page.waitForFunction(() => !!f.scene().getComponentInChildren('GameAccountEntry'));
        await page.waitForTimeout(400);
        await tap('AccountProfileEntry'); await page.waitForFunction(() => !!f.dialog()?.frame);
    }
    async function closeAccount() {
        await tap('AccountClose'); await page.waitForFunction(() => !f.dialog());
        await tap('JourneyClose');
        await page.waitForFunction(() => !f.scene().getComponentsInChildren('DialogSkinFrame').some(frame => frame.node.activeInHierarchy));
    }
    try {
        if (process.env.COCOS_WECHAT_EXPORT) host = await wechatWebHost(process.env.COCOS_WECHAT_EXPORT);
        // Hold the engine's draw notification while the real launch scene finishes loading.
        // onLoad and start still run, so an eager login would already reach the WeChat fixture.
        const launchImports = '**/assets/main/import/**';
        const holdFirstDraw = async route => {
            await page.evaluate(async () => {
                const { director, Director } = await System.import('cc');
                const fixture = window.accountFixture;
                if (fixture.releaseFirstDraw) return;
                const emit = director.emit;
                director.emit = function (event, ...args) {
                    if (event === Director.EVENT_AFTER_DRAW && this.getScene()?.getComponentInChildren('LaunchScreen')?.ready) {
                        fixture.waitingForFirstDraw = true;
                        return;
                    }
                    return emit.call(this, event, ...args);
                };
                fixture.releaseFirstDraw = () => { director.emit = emit; };
            });
            await route.fallback();
        };
        await page.route(launchImports, holdFirstDraw);
        await init();
        await page.unroute(launchImports, holdFirstDraw);
        await page.waitForFunction(() => accountFixture.waitingForFirstDraw);
        assert.deepEqual(await page.evaluate(() => [accountFixture.logins, accountFixture.authRequests, accountFixture.stateReads]), [0, 0, 0]);
        await page.evaluate(() => accountFixture.releaseFirstDraw());
        await page.waitForFunction(() => System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(() => !!f.dialog()), false, 'opening the game must not open a custom account dialog');
        assert.equal(await page.evaluate(() => accountFixture.logins), 1);
        assert.equal(await page.evaluate(() => accountFixture.privacyRequests), 0, 'silent login must not proactively request profile consent');
        assert.equal(await page.evaluate(() => accountFixture.native.length), 0, 'launch must not create any profile authorization control');
        const authored=await page.evaluate(()=>{const label=f.launch().startCaption;const original=label.fontSize;label.fontSize=original+3;f.launch().busy=true;f.launch().refreshAccounts();f.launch().busy=false;f.launch().refreshAccounts();return{original,changed:label.fontSize};});
        for (const [width,height] of [[320,568],[390,844],[768,1024]]) {
            await page.setViewportSize({width,height}); await page.waitForTimeout(200);
            assert.equal(await page.evaluate(() => accountFixture.native.length), 0);
            assert.equal(await page.evaluate(()=>f.launch().startCaption.fontSize),authored.changed,'rendering and viewport changes retain the authored font size');
        }
        await page.evaluate(original=>{f.launch().startCaption.fontSize=original;},authored.original);
        await page.setViewportSize({width:390,height:844});
        await page.screenshot({path:output+'automatic-login.png'});
        await enterMap();
        assert.equal(await page.evaluate(()=>accountFixture.native.length),0,'starting the game must not request profile authorization');
        assert.equal(await page.evaluate(()=>accountFixture.privacyRequests+accountFixture.settingReads+accountFixture.userInfoReads+accountFixture.puts),0);
        assert.equal(await page.evaluate(()=>!!f.dialog()),false);
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.current().profile.source),'default');
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.hasCredentials()),true);
        assert.equal(await page.evaluate(()=>accountFixture.native.some(value=>value.active)),false);
        await init();
        await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(()=>accountFixture.logins),0,'a cold start with a valid session must not call wx.login');
        assert.equal(await page.evaluate(()=>accountFixture.authRequests),0,'a cold start with valid tokens must not call either auth endpoint');
        assert.equal(await page.evaluate(()=>accountFixture.sessionChecks),1);
        assert.equal(await page.evaluate(()=>accountFixture.native.length),0,'a returning player must enter without a profile prompt');
        await tap('StartAdventure'); await page.waitForFunction(()=>f.scene()?.getComponentInChildren('MapPageController')?.ready);

        await page.evaluate(() => {
            const key = Object.keys(localStorage).find(key => key.startsWith('gameapi.account.v1:'));
            const saved = JSON.parse(localStorage.getItem(key)); saved.accounts[saved.active].expiresAt = 0;
            localStorage.setItem(key, JSON.stringify(saved));
        });
        await init(); await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(()=>accountFixture.logins),0);
        assert.equal(await page.evaluate(()=>accountFixture.refreshRequests),1);
        assert.equal(await page.evaluate(()=>accountFixture.loginRequests),0);

        await page.evaluate(() => {
            const key=Object.keys(localStorage).find(key=>key.startsWith('gameapi.account.v1:'));
            const saved=JSON.parse(localStorage.getItem(key));saved.accounts[saved.active].expiresAt=0;
            localStorage.setItem(key,JSON.stringify(saved));sessionStorage.setItem('test.start.login','limited');
        });
        await init();await page.waitForFunction(()=>accountFixture.refreshRequests===1);
        assert.equal(await page.evaluate(()=>accountFixture.logins),0,'a refresh quota must not trigger wx.login');
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.hasCredentials()),true);
        assert.equal(await page.evaluate(()=>{
            const key=Object.keys(localStorage).find(key=>key.startsWith('gameapi.account.v1:'));
            const saved=JSON.parse(localStorage.getItem(key));return !!saved.accounts[saved.active].refreshPending;
        }),false,'a definite rate limit must not persist an uncertain rotation');
        await tap('StartAdventure');await page.waitForFunction(()=>f.scene()?.getComponentInChildren('MapPageController')?.ready);
        assert.equal(await page.evaluate(()=>accountFixture.refreshRequests),1,'the runtime ignored refresh cooldown');
        assert.equal(await page.evaluate(()=>accountFixture.logins),0);
        await page.screenshot({path:output+'rate-limited-map.png'});
        await page.evaluate(()=>sessionStorage.removeItem('test.start.login'));
        await init();await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(()=>accountFixture.refreshRequests),1);
        assert.equal(await page.evaluate(()=>accountFixture.logins),0,'a restart after a definite refusal lost the usable refresh token');

        await page.evaluate(() => {
            const key = Object.keys(localStorage).find(key => key.startsWith('gameapi.account.v1:'));
            const saved = JSON.parse(localStorage.getItem(key)); saved.accounts[saved.active].expiresAt = 0;
            localStorage.setItem(key, JSON.stringify(saved)); sessionStorage.setItem('test.start.login', 'revoked');
        });
        await init(); await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(()=>accountFixture.logins),1);
        assert.equal(await page.evaluate(()=>accountFixture.refreshRequests),1);
        assert.equal(await page.evaluate(()=>accountFixture.loginRequests),1);

        await page.evaluate(() => { sessionStorage.removeItem('test.start.login'); sessionStorage.setItem('test.start.wx-session', 'expired'); });
        await init(); await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(()=>accountFixture.logins),1);
        assert.equal(await page.evaluate(()=>accountFixture.refreshRequests),0);
        await page.evaluate(() => sessionStorage.removeItem('test.start.wx-session'));

        // Profile authorization belongs exclusively to the personal page.
        await page.evaluate(()=>localStorage.clear()); await init();
        await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        await enterMap();
        await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').authenticateGameAccount());
        const archive = await page.evaluate(()=>localStorage.getItem('guolianmeng.local.play.v1'));
        assert.equal(await page.evaluate(()=>accountFixture.native.length),0);
        await openAccount();
        await page.waitForFunction(()=>accountFixture.native.some(value=>value.active));
        assert.equal(await page.evaluate(()=>f.dialog().titleLabel.string),'微信账号');
        assert.equal(await page.evaluate(()=>accountFixture.privacyRequests+accountFixture.settingReads+accountFixture.userInfoReads+accountFixture.puts+(accountFixture.nativeTaps||0)),0,'viewing the account page does not request or save user information');
        await closeAccount();
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.needsProfilePrompt()),true,'closing a view must not record a refusal');
        assert.equal(await page.evaluate(()=>accountFixture.native.some(value=>value.active)),false);

        await openAccount();
        await page.waitForFunction(()=>accountFixture.native.some(value=>value.active));
        for (const [width,height] of [[320,568],[390,844],[768,1024]]) {
            await page.setViewportSize({width,height}); await page.waitForTimeout(200);
            const bounds=await page.evaluate(()=>{
                const b=accountFixture.native.filter(value=>value.active).at(-1), cc=f.cc;
                const box=f.dialog().authorizeButton.node.getComponent(cc.UITransform).getBoundingBoxToWorld(), size=cc.view.getVisibleSize(), canvas=document.querySelector('canvas').getBoundingClientRect();
                return {rect:b.style,width:innerWidth,height:innerHeight,expected:{left:canvas.left+box.x/size.width*canvas.width,top:canvas.top+(size.height-box.y-box.height)/size.height*canvas.height,width:box.width/size.width*canvas.width,height:box.height/size.height*canvas.height}};
            });
            assert.ok(bounds.rect.left>=-1 && bounds.rect.top>=-1);
            assert.ok(bounds.rect.left+bounds.rect.width<=bounds.width+1);
            assert.ok(bounds.rect.top+bounds.rect.height<=bounds.height+1);
            for (const key of ['left','top','width','height']) assert.ok(Math.abs(bounds.rect[key]-bounds.expected[key])<1,'native '+key+' must match the explicit settings button at high DPR');
        }
        await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(200);
        await page.screenshot({path:output+'optional-profile.png'});
        await tap(await page.evaluate(()=>f.dialog().authorizeButton.node.name));
        await page.waitForFunction(()=>accountFixture.nativeTaps===1&&!f.dialog().busy);
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.current().profile.source),'default');
        assert.equal(await page.evaluate(()=>accountFixture.puts),0);
        await closeAccount();

        // A previous refusal does not disable a later explicit request.
        await openAccount(); await page.waitForFunction(()=>accountFixture.native.some(value=>value.active));
        await page.evaluate(()=>{accountFixture.holdProfileSave=true;accountFixture.nextNativeResult={userInfo:{nickName:'果园小伙伴',avatarUrl:'https://wx.qlogo.cn/test/132'}};});
        await tap(await page.evaluate(()=>f.dialog().authorizeButton.node.name));
        await page.waitForFunction(()=>!!accountFixture.releaseProfile);
        assert.equal(await page.evaluate(()=>!!accountFixture.releaseProfile),true);
        assert.equal(await page.evaluate(()=>f.dialog().continueButton.interactable),true,'optional profile saves must not trap the player');
        await closeAccount();
        assert.equal(await page.evaluate(()=>f.scene().getComponentInChildren('MapContinueView').button.interactable),true);
        assert.equal(await page.evaluate(()=>accountFixture.native.some(value=>value.active)),false);
        await page.evaluate(()=>accountFixture.releaseProfile());
        await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.current().profile.source==='wechat');
        assert.equal(await page.evaluate(()=>accountFixture.puts),1);
        assert.equal(await page.evaluate(()=>!!f.dialog()),false,'a late save must not reopen the closed view');
        assert.equal(await page.evaluate(()=>localStorage.getItem('guolianmeng.local.play.v1')),archive,'profile consent must not modify game progress or assets');
        await page.screenshot({path:output+'authorized-map.png'});

        await openAccount(); await page.waitForFunction(()=>accountFixture.native.some(value=>value.active));
        assert.equal(await page.evaluate(()=>f.dialog().authorizeButton.node.getComponentInChildren(f.cc.Label).string),'更新微信头像昵称');
        assert.equal(await page.evaluate(()=>accountFixture.puts),1,'viewing saved profile data must not save it again');
        await closeAccount();

        // A previous default profile is presentation data, not proof that this
        // launch authenticated. A stale native overlay used to swallow Start.
        for (const mode of ['pending', 'failed', 'profile-unavailable']) {
            await page.evaluate(mode => {
                const key = Object.keys(localStorage).find(key => key.startsWith('gameapi.account.v1:'));
                const saved = JSON.parse(localStorage.getItem(key)), account = saved.accounts[saved.active];
                account.expiresAt = mode === 'profile-unavailable' ? Date.now() + 900000 : 0;
                account.accessToken = 'a'.repeat(43); account.refreshToken = 'r'.repeat(43); delete account.refreshPending;
                account.prompted = false; account.profileLoaded = true;
                account.profile = { ...account.profile, source: 'default', version: 0, display_name: '旅人', avatar_url: '' };
                localStorage.setItem(key, JSON.stringify(saved)); sessionStorage.setItem('test.start.login', mode);
            }, mode);
            await init();
            if (mode === 'profile-unavailable') {
                await page.waitForFunction(() => accountFixture.profileFailures > 0);
                assert.equal(await page.evaluate(() => accountFixture.logins), 0);
                assert.equal(await page.evaluate(() => accountFixture.authRequests), 0);
            } else await page.waitForFunction(() => accountFixture.authRequests > 0);
            if (mode === 'failed') await page.waitForFunction(() => accountFixture.loginFailures > 0);
            assert.equal(await page.evaluate(() => accountFixture.native.some(value => value.active)), false, mode + ': cached credentials must not create a native profile overlay');
            await tap('StartAdventure'); await page.waitForFunction(() => f.scene()?.getComponentInChildren('MapPageController')?.ready);
            assert.equal(await page.evaluate(() => !!f.dialog()), false);
        }

        await page.evaluate(() => sessionStorage.removeItem('test.start.login')); await init();
        await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(() => accountFixture.native.length), 0);
        await enterMap();

        // A verified local save can be used through an outage.
        await page.evaluate(()=>{sessionStorage.setItem('test.start.offline','1');});
        await init(); await tap('StartAdventure');
        await page.waitForFunction(()=>f.scene()?.getComponentInChildren('MapPageController')?.ready);
        assert.equal(await page.evaluate(()=>!!f.dialog()),false);
        assert.equal(await page.evaluate(()=>accountFixture.native.length),0);
        await openAccount();
        await page.waitForFunction(()=>f.dialog()?.loginButton.node.activeInHierarchy);
        assert.equal(await page.evaluate(()=>accountFixture.privacyRequests+accountFixture.settingReads+accountFixture.userInfoReads),0);
        await page.evaluate(()=>{accountFixture.offline=false;});
        await tap(await page.evaluate(()=>f.dialog().loginButton.node.name));
        await page.waitForFunction(()=>!!f.dialog()?.authorizeButton.node.activeInHierarchy&&accountFixture.native.some(value=>value.active));
        assert.equal(await page.evaluate(()=>accountFixture.privacyRequests+accountFixture.settingReads+accountFixture.userInfoReads+(accountFixture.nativeTaps||0)+accountFixture.puts),0,'signing in from settings must not automatically request profile consent');
        await closeAccount();

        // Reinstall removes every client key. Only the simulated server retains this player's balances.
        await page.evaluate(() => {
            const remote = JSON.parse(sessionStorage.getItem('test.account.remote-state'));
            remote.profile.wallet.coins = 345;
            remote.profile.character.experience = 76;
            sessionStorage.setItem('test.account.remote-state', JSON.stringify(remote));
            localStorage.clear();
        });
        await init(); await enterMap();
        assert.equal(await page.evaluate(() => f.scene().getComponentInChildren('MapPageController').app.snapshot().wallet.coins), 0);
        assert.equal(await page.evaluate(() => accountFixture.state.profile.wallet.coins), 345);
        await page.evaluate(() => { accountFixture.offline = false; window.dispatchEvent(new Event('online')); });
        await page.waitForFunction(() => f.scene().getComponentInChildren('MapPageController').app.snapshot().character.experience === 76);
        // The same exported game runs in every WeChat edition. Only the visible notices change.
        for (const edition of ['trial', 'develop', 'release', 'unavailable']) {
            await page.evaluate(edition => {
                localStorage.clear();
                sessionStorage.setItem('test.wechat-edition', edition);
                sessionStorage.removeItem('test.start.offline');
                sessionStorage.setItem('test.start.scene', '1007');
                sessionStorage.setItem('test.start.login', 'failed');
            }, edition);
            await init();
            await page.waitForFunction(() => System.get('chunks:///_virtual/GameAccountRuntime.ts').gameSyncStatus().code === 'wechat_request_timeout');
            const diagnosticEdition = edition === 'trial' || edition === 'develop';
            const notice = await page.evaluate(() => f.launch().status.string);
            if (diagnosticEdition) assert.match(notice, /账号连接超时/, edition);
            else assert.equal(notice, '', edition);
            await enterMap();
            if (!diagnosticEdition) {
                const hint = await page.evaluate(() => f.scene().getComponentInChildren('MapContinueView').hint.string);
                assert.doesNotMatch(hint, /云存档|cloud save/i, edition);
            }
            if (edition === 'release') {
                await openAccount();
                const neutral = '连接账号后可设置头像昵称，当前可继续游戏';
                assert.equal(await page.evaluate(() => f.dialog().statusLabel.string), neutral);
                await tap(await page.evaluate(() => f.dialog().loginButton.node.name));
                await page.waitForFunction(() => !f.dialog().busy && f.dialog().loginButton.interactable);
                assert.equal(await page.evaluate(() => f.dialog().statusLabel.string), neutral);
                await closeAccount();
            }
            await page.evaluate(() => { accountFixture.loginMode = 'online'; window.dispatchEvent(new Event('online')); });
            await page.waitForFunction(() => f.scene().getComponentInChildren('MapPageController').app.snapshot().character.experience === 76);
            assert.equal(await page.evaluate(() => f.scene().getComponentInChildren('MapHeaderView').coinsLabel.string), '345');
            const headers = await page.evaluate(() => accountFixture.loginHeaders);
            const reportedEdition = edition === 'unavailable' ? 'unknown' : edition;
            assert.equal(headers['X-Wechat-Scene'], '1007');
            assert.equal(headers['X-Wechat-Edition'], reportedEdition);
            assert.match(headers['X-Wechat-Last-Login-Failure'], /^\d{10}\.1007\./);
            assert.ok(headers['X-Wechat-Last-Login-Failure'].endsWith('.' + reportedEdition + '.request.timeout.5'));
        }
        // Login succeeds, but reading progress fails independently of the session.
        for (const edition of ['trial', 'release']) {
            await page.evaluate(edition => {
                localStorage.clear();
                sessionStorage.setItem('test.wechat-edition', edition);
                sessionStorage.removeItem('test.start.login');
                sessionStorage.setItem('test.fail-state', '1');
            }, edition);
            await init();
            await page.waitForFunction(() => System.get('chunks:///_virtual/GameAccountRuntime.ts').gameSyncStatus().code === 'test_unavailable');
            const notice = await page.evaluate(() => f.launch().status.string);
            if (edition === 'release') assert.equal(notice, '');
            else assert.match(notice, /云存档暂未就绪/);
            await enterMap();
            await page.evaluate(() => { accountFixture.failStateRead = false; window.dispatchEvent(new Event('online')); });
            await page.waitForFunction(() => f.scene().getComponentInChildren('MapPageController').app.snapshot().wallet.coins === 345);
        }
        await page.evaluate(() => {
            localStorage.clear();
            sessionStorage.removeItem('test.wechat-edition');
            sessionStorage.removeItem('test.fail-state');
            sessionStorage.removeItem('test.start.scene');
            sessionStorage.removeItem('test.start.login');
            sessionStorage.removeItem('test.start.offline');
            sessionStorage.setItem('test.hold-state', '1');
        });
        await init();
        await page.waitForFunction(() => !!accountFixture.releaseState);
        await enterMap();
        assert.equal(await page.evaluate(() => f.scene().getComponentInChildren('MapPageController').app.snapshot().wallet.coins), 0);
        await page.evaluate(() => { sessionStorage.removeItem('test.hold-state'); accountFixture.releaseState(); });
        await page.waitForFunction(() => f.scene().getComponentInChildren('MapPageController').app.snapshot().wallet.coins === 345);
        const balances = await page.evaluate(() => {
            const saved = f.scene().getComponentInChildren('MapPageController').app.snapshot();
            return [saved.wallet.coins, saved.character.experience];
        });
        assert.deepEqual(balances, [345, 76]);
        assert.equal(await page.evaluate(() => f.scene().getComponentInChildren('MapHeaderView').coinsLabel.string), '345');
        assert.equal(await page.evaluate(() => accountFixture.logins), 1);
        await page.evaluate(() => {
            const remote = JSON.parse(sessionStorage.getItem('test.account.remote-state'));
            remote.rules_version = '0'.repeat(64);
            sessionStorage.setItem('test.account.remote-state', JSON.stringify(remote));
            localStorage.clear();
        });
        await init(); await enterMap();
        await page.waitForFunction(() => f.scene().getComponentInChildren('MapPageController').app.snapshot().wallet.coins === 345);
        assert.deepEqual(errors,[]);
        fs.writeFileSync(output+'report.json',JSON.stringify({status:'passed',export:process.env.COCOS_WECHAT_EXPORT,realWechatVerified:false,wechatAPIMocked:true,highDevicePixelRatio:3,noLaunchProfileControl:true,noAutomaticProfileAuthorization:true,explicitProfileConsent:true,viewingProfileDoesNotRequestUserInfo:true,closingViewDoesNotRecordRefusal:true,denialUsesDefaults:true,explicitRetryAfterDenial:true,canCloseWhileProfileSaving:true,lateSaveDoesNotReopenView:true,profileDoesNotModifyProgress:true,loginDoesNotAutomaticallyAuthorizeProfile:true,nativeOverlayMatchesAuthoredButton:true,actualTouchHitsNativeOverlay:true,automaticLogin:true,cachedSessionReuse:true,expiredAccessRefresh:true,refreshRateLimitDoesNotRelogin:true,revokedRefreshRelogin:true,expiredWechatRelogin:true,profileFailureDoesNotRelogin:true,noLaunchAccountDialog:true,nativeButtonDisposed:true,threeViewports:true,authoredFontRetained:true,personalAccountEntry:true,cachedAccountPendingLoginEntry:true,cachedAccountFailedLoginEntry:true,offlineEntry:true,cleanInstallEntersOffline:true,slowCloudRestoresOnIdleMap:true,restoresCoinsAndExperience:true,unknownRulesRestoreReadOnly:true,errors},null,2)+'\n');
        console.log('微信账号验收通过：清除本机后的存档恢复、慢网进图与跨版本读取、已有存档的离线进入及按需资料授权。');
    } catch (error) { await page.screenshot({ path: output + 'failure.png' }).catch(() => {}); console.error(errors); throw error; }
    finally { await session.close(); await host?.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
