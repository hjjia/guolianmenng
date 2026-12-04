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
    page.setDefaultTimeout(45000); page.on('pageerror', error => { if (!errors.length && process.env.ACCOUNT_DEBUG) console.error(error.stack); errors.push(error.message); });
    await page.route('https://wx.qlogo.cn/**', route => route.fulfill({ contentType: 'image/webp', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync('assets/bundles/growth-portraits/album/pet/panda.webp') }));
    const values = new Map(), disk = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
    const initialProfile = durableProfile(new LocalPlaySession(disk, LOCAL_CAMPAIGN).snapshot());
    await page.addInitScript(({ initialProfile, rulesVersion }) => {
        window.accountFixture = { toasts: [], offline: sessionStorage.getItem('test.start.offline') === '1', loginMode: sessionStorage.getItem('test.start.login') || 'online', sessionMode: sessionStorage.getItem('test.start.wx-session') || 'valid', sessionChecks: 0, authRequests: 0, loginRequests: 0, refreshRequests: 0, profileFailures: 0, loginFailures: 0, privacyRequests: 0, settingReads: 0, userInfoReads: 0, holdProfileSave: false, authorized: false, saveFailed: false, failStateRead: sessionStorage.getItem('test.fail-state') === '1', safeTop: 0, delay: 5, stateReads: 0, puts: 0, destroyed: 0, native: [], logins: 0,
            state: JSON.parse(sessionStorage.getItem('test.account.remote-state') || 'null') || { exists: false, game_id: 'game_browser', player_id: 'player_browser', profile: null,
                runs: {}, current_run: '', version: 0, rules_version: rulesVersion, write_generation: 0, device_id: '', updated_at: null },
            profile: { player_id: 'player_browser', game_id: 'game_browser', display_name: '旅人7ab239', avatar_url: '', source: 'default', version: 0, updated_at: null } };
        const f = window.accountFixture;
        const returningProfile = sessionStorage.getItem('test.returning.display-profile');
        if (returningProfile) f.profile = JSON.parse(returningProfile);
        window.wx = {
            createImage: () => new Image(),
            getLaunchOptionsSync: () => ({ scene: Number(sessionStorage.getItem('test.start.scene') || 1011) }),
            getAccountInfoSync: () => {
                const edition = sessionStorage.getItem('test.wechat-edition') || 'trial';
                if (edition === 'unavailable') throw Error('Account info unavailable');
                return { miniProgram: { envVersion: edition } };
            },
            showToast: options => { f.toasts.push({title:options.title,icon:options.icon}); },
            getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight }),
            getMenuButtonBoundingClientRect: () => ({ bottom: f.safeTop, height: f.safeTop ? 32 : 0 }),
            getPrivacySetting: options => options.success({needAuthorization: !!f.privacyNeeded}),
            requirePrivacyAuthorize: options => {
                f.privacyRequests++;
                if (f.declinePrivacy) { options.fail({errMsg:'requirePrivacyAuthorize:fail privacy permission is not authorized'}); return; }
                f.privacyNeeded = false; options.success({});
            },
            openSetting: options => { f.settingsVisits = (f.settingsVisits || 0) + 1; options.success({authSetting:{'scope.userInfo': f.authorized}}); },
            openPrivacyContract: options => options.success?.({}),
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
                else if (options.url.includes('/garden-rankings/')) {
                    const route = options.url.split('/garden-rankings/')[1];
                    const [garden, , metric = 'stars'] = route.split('/');
                    if (route.endsWith('/reminder')) data = { kind: '', rank: 0, gain: 0 };
                    else {
                        f.boardRequests = (f.boardRequests || 0) + 1;
                        const nicknames = ['拾光小满', f.profile.display_name, '橘子汽水', '山间来信', '海盐泡芙', '青禾', '一棵栗子树', '晚风', '枫叶红了', '胖松鼠', '小岛', '稻香', '听雨', '茶茶'];
                        const costumes = ['girl', 'boy', 'orchard-guardian-girl', 'forest-ranger-boy', 'ocean-warden-girl', 'girl', 'boy', 'forest-ranger-girl'];
                        const scoreField = metric === 'clears' ? 'cleared_levels' : 'stars';
                        const candidates = nicknames.map((name, i) => ({
                            name, stars: (garden === 'fruit' ? 28 : 18) - i, cleared_levels: [11,14,13,12,10,9,8,7,7,6,6,5,5,4][i],
                            costume: costumes[i % costumes.length], self: i === 1, avatar_url: ''
                        }));
                        if (f.fullRanking) {
                            const herbs = ['薄荷','青柠','乌龙','白桃','松露','琥珀'];
                            const places = ['山丘','小径','溪谷','花田','海岸','小岛'];
                            for (let n=0;n<36;n++) {
                                const leadsForestClears = garden === 'pet' && n < 34;
                                const stars = leadsForestClears ? 42 : Math.max(1, (garden === 'fruit' ? 14 : 4) - Math.floor(n/3));
                                candidates.push({name:herbs[Math.floor(n/6)]+places[n%6], stars,
                                    cleared_levels:leadsForestClears ? 15 : Math.ceil(stars/3), costume:costumes[n%costumes.length], self:false, avatar_url:''});
                            }
                        }
                        const sorted = (garden === 'ocean' ? [] : candidates.slice(0,f.rankingLimit ?? candidates.length))
                            .sort((a,b) => b[scoreField] - a[scoreField]);
                        const entries = sorted.map(item => ({
                            ...item, rank: sorted.findIndex(other => item[scoreField] === other[scoreField]) + 1
                        }));
                        data = { metric, entries: entries.slice(0,20), mine: entries.find(entry=>entry.self) || null };
                    }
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
                if (f.privacyNeeded) throw Error('Native profile button created before privacy consent');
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
        await page.evaluate(async () => { const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene(), launch: () => cc.director.getScene()?.getComponentInChildren('LaunchScreen'), map: () => cc.director.getScene()?.getComponentInChildren('GardenMapController') || cc.director.getScene()?.getComponentInChildren('MapPageController'),
            mapReady: () => !!f.map() && (f.map().ready || f.map().footer?.button.interactable),
            dialog: () => cc.director.getScene()?.getComponentInChildren('GameAccountDialog') }; });
        await page.waitForFunction(() => f.launch()?.ready);
    }
    async function tap(name) {
        const point = await page.evaluate(name => {
            const walk = node => node.name === name && node.activeInHierarchy ? node : node.children.map(walk).find(Boolean);
            const node = name === 'AccountClose' ? f.dialog()?.frame.closeRoot
                : name === 'JourneyClose' ? f.scene().getComponentsInChildren('DialogSkinFrame').find(frame => frame.node.activeInHierarchy)?.closeRoot
                    : walk(f.scene()) || f.map()?.dialogs.actionNode(name);
            if (!node) throw Error('Missing active node: ' + name);
            const p = node.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), rect = document.querySelector('canvas').getBoundingClientRect(), size = f.cc.view.getVisibleSize();
            return { x: rect.x + p.x / size.width * rect.width, y: rect.y + (1 - p.y / size.height) * rect.height };
        }, name); await page.touchscreen.tap(point.x, point.y);
    }
    async function enterMap() {
        await tap('StartAdventure');
        await page.waitForFunction(() => f.mapReady());
    }
    async function openAccount() {
        await tap(await page.evaluate(() => f.scene().getComponentInChildren('MapHeaderView').profileButton.node.name));
        await page.waitForFunction(() => !!f.scene().getComponentInChildren('GameAccountEntry'));
        await page.waitForTimeout(400);
        const entry = await page.evaluate(()=>f.scene().getComponentInChildren('GameAccountEntry').statusLabel.string);
        await page.screenshot({path:output+(entry === '换头像' ? 'profile-entry-saved.png' : 'profile-entry.png')});
        await tap('AccountProfileEntry'); await page.waitForFunction(() => !!f.dialog()?.frame);
    }
    async function closeAccount() {
        await tap('AccountClose'); await page.waitForFunction(() => !f.dialog());
        await tap('JourneyClose');
        await page.waitForFunction(() => !f.scene().getComponentsInChildren('DialogSkinFrame').some(frame => frame.node.activeInHierarchy));
    }
    async function verifyProfileAuthorization() {
        // Opening the personal page allows an explicit profile update.
        await page.evaluate(()=>localStorage.clear()); await init();
        await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        await enterMap();
        await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').authenticateGameAccount());
        const archive = await page.evaluate(()=>localStorage.getItem('guolianmeng.local.play.v1'));
        assert.equal(await page.evaluate(() => f.map().header.profileCaption.string), '旅人7ab239');
        await page.evaluate(() => localStorage.setItem('guolianmeng.avatar-source.v1:game_browser:player_browser','costume'));
        const previousPhotoRequests = avatarRequests;
        assert.equal(await page.evaluate(()=>accountFixture.native.length),0);
        await openAccount();
        await page.waitForFunction(()=>accountFixture.native.some(value=>value.active));
        assert.equal(await page.evaluate(()=>f.dialog().titleLabel.string),'微信资料');
        await page.screenshot({path:output+'profile-authorize.png'});
        assert.equal(await page.evaluate(()=>accountFixture.privacyRequests+accountFixture.settingReads+accountFixture.userInfoReads+accountFixture.puts+(accountFixture.nativeTaps||0)),0,'viewing the account page does not request or save user information');
        await closeAccount();
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.needsProfilePrompt()),true,'closing a view must not record a refusal');
        assert.equal(await page.evaluate(()=>accountFixture.native.some(value=>value.active)),false);

        await openAccount();
        await page.waitForFunction(()=>accountFixture.native.some(value=>value.active));
        const authored = await page.evaluate(() => {
            const dialog = f.dialog(), button = dialog.authorizeButton.node;
            const box = button.getComponent(f.cc.UITransform), label = button.getComponentInChildren(f.cc.Label);
            const original = { height: box.height, fontSize: label.fontSize };
            box.height += 8; label.fontSize -= 2;
            dialog.render();
            return original;
        });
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
        const retained = await page.evaluate(original => {
            const button = f.dialog().authorizeButton.node, box = button.getComponent(f.cc.UITransform);
            const label = button.getComponentInChildren(f.cc.Label), result = [box.height, label.fontSize];
            box.height = original.height; label.fontSize = original.fontSize;
            return result;
        }, authored);
        assert.deepEqual(retained, [authored.height + 8, authored.fontSize - 2]);
        await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(200);
        await page.screenshot({path:output+'optional-profile.png'});
        await tap(await page.evaluate(()=>f.dialog().authorizeButton.node.name));
        await page.waitForFunction(()=>accountFixture.nativeTaps===1&&!f.dialog().busy);
        assert.equal(await page.evaluate(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.current().profile.source),'default');
        assert.equal(await page.evaluate(()=>accountFixture.puts),0);
        assert.equal(await page.evaluate(()=>accountFixture.toasts.length),0);
        assert.equal(avatarRequests, previousPhotoRequests, 'declining profile consent must not download a picture');
        assert.equal(await page.evaluate(()=>f.dialog().profileConfirmation.activeInHierarchy),false);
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
        assert.equal(await page.evaluate(()=>accountFixture.toasts.length),0);
        await page.evaluate(()=>accountFixture.releaseProfile());
        await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccount().client.current().profile.source==='wechat');
        assert.equal(await page.evaluate(()=>accountFixture.puts),1);
        assert.equal(await page.evaluate(()=>!!f.dialog()),false,'a late save must not reopen the closed view');
        assert.equal(await page.evaluate(()=>localStorage.getItem('guolianmeng.local.play.v1')),archive,'profile consent must not modify game progress or assets');
        await page.waitForFunction(() => {
            const header = f.map().header, marker = f.map().marker.playerPortrait;
            return header.profileCaption.string === '果园小伙伴' && header.playerPortrait.roundPhoto.node.activeInHierarchy &&
                marker.roundPhoto.node.activeInHierarchy && marker.roundPhoto.spriteFrame === header.playerPortrait.roundPhoto.spriteFrame;
        });
        assert.equal(avatarRequests - previousPhotoRequests, 1, 'map and current level share a single photo download');
        assert.ok(await page.evaluate(() => {
            const frame = f.map().header.playerPortrait.roundPhoto.spriteFrame;
            return frame.originalSize.width === frame.rect.width && frame.originalSize.height === frame.rect.width;
        }), 'a rectangular photo must fill the circular slot with a centered square crop');
        assert.ok(await page.evaluate(() => {
            const header = f.map().header, label = header.profileCaption, old = label.fontSize;
            label.fontSize = old - 2;
            f.map().refreshView();
            const retained = label.fontSize === old - 2;
            label.fontSize = old;
            return retained;
        }), 'refreshing a saved nickname preserves the font size authored in the header');
        await page.screenshot({path:output+'authorized-map.png'});

        await openAccount(); await page.waitForFunction(()=>accountFixture.native.some(value=>value.active));
        assert.equal(await page.evaluate(()=>f.dialog().authorizeButton.node.getComponentInChildren(f.cc.Label).string),'更新微信头像昵称');
        assert.equal(await page.evaluate(()=>accountFixture.puts),1,'viewing saved profile data must not save it again');
        assert.deepEqual(await page.evaluate(()=>accountFixture.toasts),[{title:'微信头像已同步',icon:'success'}]);
        await page.evaluate(()=>{accountFixture.holdProfileSave=false; accountFixture.saveFailed=true;
            accountFixture.nextNativeResult={userInfo:{nickName:'果园小伙伴',avatarUrl:'https://wx.qlogo.cn/test/132'}};});
        await tap('AuthorizeWechatProfile');
        await page.waitForFunction(()=>!f.dialog().busy && f.dialog().statusLabel.string.includes('未保存'));
        assert.equal(await page.evaluate(()=>accountFixture.toasts.length),1);
        assert.equal(await page.evaluate(()=>f.dialog().profileConfirmation.activeInHierarchy),false);
        await page.evaluate(()=>{accountFixture.saveFailed=false;accountFixture.holdProfileSave=true;accountFixture.releaseProfile=null;
            accountFixture.nextNativeResult={userInfo:{nickName:'果园小伙伴',avatarUrl:'https://wx.qlogo.cn/test/132'}};});
        await tap('AuthorizeWechatProfile');
        await page.waitForFunction(()=>!!accountFixture.releaseProfile);
        assert.equal(await page.evaluate(()=>f.dialog().profileConfirmation.activeInHierarchy),false);
        assert.equal(await page.evaluate(()=>accountFixture.toasts.length),1);
        await page.evaluate(()=>accountFixture.releaseProfile());
        await page.waitForFunction(()=>f.dialog().profileConfirmation.activeInHierarchy);
        assert.equal(await page.evaluate(()=>f.dialog().confirmationDetail.string),'果园小伙伴');
        assert.equal(await page.evaluate(()=>accountFixture.toasts.length),2);
        assert.equal(await page.evaluate(()=>accountFixture.native.some(b=>b.active)),false);
        await page.evaluate(()=>f.dialog().render());
        assert.equal(await page.evaluate(()=>f.dialog().profileConfirmation.activeInHierarchy),true);
        await page.screenshot({path:output+'profile-saved.png'});
        await closeAccount();

        // Existing WeChat consent can also be used by the Cocos button when the native control is unavailable.
        await page.evaluate(() => {
            accountFixture.authorized = true;
            accountFixture.holdProfileSave = false;
            wx.createUserInfoButton = () => { throw new Error('Native button unavailable'); };
        });
        await openAccount();
        await page.waitForFunction(() => f.dialog()?.nativeUnavailable);
        await tap('AuthorizeWechatProfile');
        await page.waitForFunction(() => f.dialog()?.profileConfirmation.activeInHierarchy);
        assert.equal(await page.evaluate(() => accountFixture.userInfoReads), 1);
        assert.equal(await page.evaluate(() => accountFixture.toasts.length), 3);
        await closeAccount();

        // A saved WeChat identity works on a later launch without requesting consent again.
        await page.evaluate(() => {
            accountFixture.profile.display_name = '果园小伙伴🌻的花溪日记';
            sessionStorage.setItem('test.returning.display-profile', JSON.stringify(accountFixture.profile));
        });
        await init(); await enterMap();
        await page.waitForFunction(() => f.map().header.profileCaption.string === '果园小伙伴…' && f.map().header.playerPortrait.roundPhoto.node.activeInHierarchy);
        assert.equal(await page.evaluate(() => accountFixture.userInfoReads + accountFixture.puts), 0);
        await openAccount();
        assert.equal(await page.evaluate(() => f.scene().getComponentInChildren('GameAccountEntry').identityLabel.string), '果园小伙伴🌻的花溪日记');
        await page.waitForFunction(() => f.dialog().avatarPicker.wechatPhoto.roundPhoto.node.activeInHierarchy);
        await page.screenshot({ path: output+'avatar-picker.png' });
        await tap('UseCostumePhoto');
        await page.waitForFunction(() => !f.dialog() && !f.map().header.playerPortrait.roundPhoto.node.activeInHierarchy);
        assert.equal(await page.evaluate(() => f.map().header.profileCaption.string), '果园小伙伴…');
        await tap('JourneyClose');
        await init(); await enterMap();
        await page.waitForFunction(() => f.map().header.profileCaption.string === '果园小伙伴…');
        assert.equal(await page.evaluate(() => f.map().header.playerPortrait.roundPhoto.node.activeInHierarchy), false);
        await openAccount();
        await tap('UseWechatPhoto');
        await page.waitForFunction(() => !f.dialog() && f.scene().getComponentInChildren('GameAccountEntry').playerPortrait.roundPhoto.node.activeInHierarchy);
        await page.screenshot({ path: output+'journey-identity.png' });
        await tap('JourneyClose');
        await page.waitForFunction(() => f.map().marker.playerPortrait.roundPhoto.node.activeInHierarchy);
        await page.screenshot({ path: output+'map-identity.png' });
        if (process.argv.includes('--profile-only')) {
            await page.evaluate(() => {
                const remote = JSON.parse(sessionStorage.getItem('test.account.remote-state'));
                remote.profile.growth.cosmetics = ['frame.laurel'];
                remote.profile.equipment = {avatar:'girl',avatarFrame:'frame.laurel'};
                sessionStorage.setItem('test.account.remote-state', JSON.stringify(remote));
                localStorage.clear();
            });
            await init(); await enterMap();
            await page.waitForFunction(() => {
                const view = f.map().header.playerPortrait;
                const frame = view.node.getChildByPath('CollectionAvatarFrame/Opening/Photo')?.getComponent(f.cc.Sprite);
                return !!view.roundPhoto.spriteFrame && frame?.spriteFrame === view.roundPhoto.spriteFrame;
            });
            await page.screenshot({path:output+'map-with-avatar-frame.png'});
            await openAccount();
            await tap('NextCostume'); await tap('UseCostumePhoto');
            await page.waitForFunction(() => !f.dialog() && f.map().preferences.avatar === 'boy');
            assert.equal(await page.evaluate(() => f.map().app.snapshot().equipment.avatarFrame),'frame.laurel');
            assert.equal(await page.evaluate(() => f.map().header.profileCaption.string),'果园小伙伴…');
            await tap('JourneyClose');
            let failedPhotos = 0;
            await page.route('https://wx.qlogo.cn/missing/132', async route => {
                failedPhotos++; await route.fulfill({status:404, headers:{'Access-Control-Allow-Origin':'*'}});
            });
            await page.evaluate(() => {
                const profile = JSON.parse(sessionStorage.getItem('test.returning.display-profile'));
                profile.avatar_url = 'https://wx.qlogo.cn/missing/132';
                sessionStorage.setItem('test.returning.display-profile', JSON.stringify(profile));
                localStorage.clear();
            });
            await init(); await enterMap();
            await page.waitForFunction(() => f.map().header.playerPortrait.retryAt > 0 && !!f.map().header.portrait.spriteFrame);
            assert.ok(failedPhotos > 0);
            assert.equal(await page.evaluate(() => f.map().header.profileCaption.string),'果园小伙伴…');
            assert.equal(await page.evaluate(() => f.map().header.playerPortrait.roundPhoto.node.activeInHierarchy), false);
        }
        await page.evaluate(() => sessionStorage.removeItem('test.returning.display-profile'));
    }
    try {
        if (process.env.COCOS_WECHAT_EXPORT) host = await wechatWebHost(process.env.COCOS_WECHAT_EXPORT);
        if (process.argv.includes('--ranking-only')) {
            await init(); await enterMap();
            await page.evaluate(()=>{accountFixture.fullRanking=true;});
            const openRankingPrompt = async () => {
                await tap('RankEntry');
                await page.waitForFunction(() => f.dialog()?.titleLabel.string === '排行榜资料' && accountFixture.native.some(button => button.active));
            };
            await openRankingPrompt();
            assert.match(await page.evaluate(() => f.dialog().statusLabel.string), /其他玩家/);
            await tap('AccountClose');
            await page.waitForFunction(() => !f.dialog() && !f.map()?.busy);
            await page.evaluate(() => { accountFixture.privacyNeeded = accountFixture.declinePrivacy = true; });
            await tap('RankEntry');
            await page.waitForFunction(() => f.dialog()?.authorizeButton.node.activeInHierarchy);
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.dialog()?.statusLabel.string.includes('授权未完成'));
            assert.equal(await page.evaluate(() => accountFixture.native.some(button => button.active)), false);
            await page.evaluate(() => { accountFixture.declinePrivacy = false; });
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => accountFixture.native.some(button => button.active));
            await page.evaluate(() => { accountFixture.nextNativeResult = {}; });
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.dialog()?.statusLabel.string.includes('未返回头像昵称'));
            await page.evaluate(() => f.dialog().render());
            assert.match(await page.evaluate(() => f.dialog().statusLabel.string), /未返回头像昵称/);
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => accountFixture.native.some(button => button.active));
            await page.evaluate(() => { accountFixture.nextNativeResult = {errno:112,errMsg:'getUserInfo:fail api scope is not declared in the privacy agreement'}; });
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.dialog()?.statusLabel.string.includes('暂未配置好'));
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => accountFixture.native.some(button => button.active));
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.dialog()?.statusLabel.string.includes('微信设置'));
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => accountFixture.settingsVisits === 1 && f.dialog()?.statusLabel.string.includes('仍未开启'));
            assert.equal(await page.evaluate(() => accountFixture.puts), 0);
            assert.equal(await page.evaluate(() => accountFixture.boardRequests || 0), 0);
            await tap('AccountClose');
            await page.waitForFunction(() => !f.dialog() && !f.map()?.busy);
            await openRankingPrompt();
            const grant = () => page.evaluate(() => {
                accountFixture.nextNativeResult = {userInfo:{nickName:'果园小伙伴',avatarUrl:'https://wx.qlogo.cn/test/132'}};
            });
            await page.evaluate(() => { accountFixture.saveFailed = true; });
            await grant(); await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.dialog()?.statusLabel.string.includes('未保存'));
            assert.equal(await page.evaluate(() => accountFixture.boardRequests || 0), 0);
            await page.evaluate(() => { accountFixture.saveFailed = false; });
            await grant(); await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.scene().getComponentInChildren('GardenRankingPage')?.board?.mine?.rank === 2);
            const snapshot = () => page.evaluate(() => {
                const r = f.scene().getComponentInChildren('GardenRankingPage');
                return {
                    name:r.mine.nickname.string, score:r.mine.score.string, rank:r.mine.place.string,
                    header:r.scoreHeader.string, winner:r.winners[0].nickname.string,
                    offset:r.scroll.getScrollOffset().y, max:r.scroll.getMaxScrollOffset().y,
                    footer:r.mine.node.worldPosition.y
                };
            });
            const initial = await snapshot();
            // The device insets protect controls while the painted bands extend to the glass edges.
            for (const phone of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
                await page.setViewportSize(phone);
                const bounds = await page.evaluate(async () => {
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    const r = f.scene().getComponentInChildren('GardenRankingPage');
                    const cc = f.cc, size = cc.view.getVisibleSize(), scale = size.height / innerHeight;
                    f.originalSafeArea ||= cc.sys.getSafeAreaRect;
                    cc.sys.getSafeAreaRect = () => new cc.Rect(0, 34 * scale, size.width, size.height - 81 * scale);
                    accountFixture.safeTop = 76;
                    r.layout();
                    const box = node => node.getComponent(cc.UITransform).getBoundingBoxToWorld();
                    const top = box(r.headerFill.node), bottom = box(r.footerFill.node);
                    return {
                        gaps: [size.height - top.yMax, bottom.yMin, top.xMin, size.width - top.xMax,
                            bottom.xMin, size.width - bottom.xMax],
                        backFromTop: (size.height - box(r.back.node).yMax) / scale,
                        backRight: box(r.back.node).xMax / scale,
                        personalFromBottom: r.mine.nickname.node.worldPosition.y / scale
                    };
                });
                assert.ok(bounds.gaps.every(gap => Math.abs(gap) < 1), 'header and footer reach all screen edges');
                assert.ok(bounds.backFromTop >= 47 && bounds.backRight < phone.width - 98 &&
                    bounds.personalFromBottom > 34, 'navigation and personal rank clear the notch, capsule and home indicator: ' + JSON.stringify(bounds));
                if (phone.height === 844) await page.screenshot({ path: output + 'garden-ranking-safe-area.png' });
            }
            await page.setViewportSize({ width: 390, height: 844 });
            await page.evaluate(async () => {
                accountFixture.safeTop = 0;
                f.cc.sys.getSafeAreaRect = f.originalSafeArea;
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                f.scene().getComponentInChildren('GardenRankingPage').layout();
            });
            assert.equal(initial.name,'果园小伙伴');
            assert.equal(initial.score,'27 星'); assert.equal(initial.rank,'2');
            assert.equal(initial.winner,'拾光小满'); assert.ok(initial.max > 0); assert.ok(Math.abs(initial.offset)<2);
            await page.screenshot({path:output+'garden-ranking.png'});

            // Dispatch native touch events through the browser adapter so the test exercises the gesture recognizer.
            const cdp = await page.context().newCDPSession(page);
            const swipe = async () => {
                await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:191,y:681}]});
                for (let y=653;y>=247;y-=28) {
                    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:191,y}]});
                    await page.waitForTimeout(20);
                }
                await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            };
            await swipe();
            await page.waitForFunction(()=>f.scene().getComponentInChildren('GardenRankingPage').scroll.getScrollOffset().y>300);
            await page.screenshot({path:output+'garden-ranking-scrolled.png'});
            for(let i=0;i<8;i++){
                const state=await snapshot();
                if(state.offset>=state.max-3) break;
                await swipe();
            }
            await cdp.detach();
            await page.waitForFunction(() => {
                const r = f.scene().getComponentInChildren('GardenRankingPage');
                return Math.abs(r.scroll.getScrollOffset().y-r.scroll.getMaxScrollOffset().y)<3;
            });
            const bottom = await snapshot();
            assert.equal(bottom.footer,initial.footer);
            const visible = await page.evaluate(() => {
                const r = f.scene().getComponentInChildren('GardenRankingPage');
                const rows = r.rows.filter(row => row.node.active);
                return [r.winners.filter(winner => winner.node.active).length, rows.length, rows.at(-1).nickname.string];
            });
            assert.deepEqual(visible, [3, 17, '薄荷小岛']);
            const authored = await page.evaluate(() => {
                const r = f.scene().getComponentInChildren('GardenRankingPage');
                const label = r.rows[0].score; label.fontSize -= 2;
                return label.fontSize;
            });
            await tap('MetricTab1');
            await page.waitForFunction(()=>f.scene().getComponentInChildren('GardenRankingPage')?.board?.metric==='clears');
            const clears = await snapshot();
            assert.equal(clears.score,'14 关'); assert.equal(clears.rank,'1'); assert.equal(clears.winner,initial.name);
            assert.equal(clears.header,'已通关数'); assert.ok(Math.abs(clears.offset)<2);
            assert.equal(await page.evaluate(()=>f.scene().getComponentInChildren('GardenRankingPage').rows[0].score.fontSize),authored);
            await tap('GardenTab1');
            await page.waitForFunction(()=>f.scene().getComponentInChildren('GardenRankingPage')?.board?.mine?.stars===17);
            const forest = await snapshot();
            assert.equal(forest.name, initial.name);
            assert.equal(forest.rank, '35');
            await page.screenshot({path:output+'garden-ranking-clears.png'});
            await page.setViewportSize({width:390,height:660});
            await page.waitForFunction(max=>f.scene().getComponentInChildren('GardenRankingPage').scroll.getMaxScrollOffset().y>max+20,initial.max);
            // With few players the native horizontal layout centers the occupied seats.
            await page.evaluate(()=>{accountFixture.rankingLimit=2;});
            await tap('GardenTab0');
            await page.waitForFunction(()=>{
                const r=f.scene().getComponentInChildren('GardenRankingPage');
                return r.board?.entries.length===2 && !r.columns.active &&
                    Math.abs(r.winners[0].node.position.x + r.winners[1].node.position.x)<1;
            });
            await page.evaluate(()=>{accountFixture.rankingLimit=1;});
            await tap('GardenTab1');
            await page.waitForFunction(()=>{
                const r=f.scene().getComponentInChildren('GardenRankingPage');
                return r.board?.entries.length===1 && Math.abs(r.winners[0].node.position.x)<1 && !r.winners[1].node.active;
            });
            await tap('GardenTab2');
            await page.waitForFunction(()=>f.scene().getComponentInChildren('GardenRankingPage')?.status.string==='本园还没有通关成绩');
            assert.equal((await snapshot()).rank,'未上榜');
            await tap('MetricTab0');
            await page.waitForFunction(()=>f.scene().getComponentInChildren('GardenRankingPage')?.board?.metric==='stars');
            await tap('Back'); await page.waitForFunction(()=>f.mapReady()); assert.equal(await page.evaluate(()=>f.map().gardenId),'chapter.fruit.intro');
            const prompts = await page.evaluate(() => accountFixture.native.length);
            await tap('RankEntry');
            await page.waitForFunction(() => !!f.scene().getComponentInChildren('GardenRankingPage')?.board);
            assert.equal(await page.evaluate(() => accountFixture.native.length), prompts, 'a saved WeChat profile enters without a new prompt');
            await page.evaluate(() => localStorage.clear());
            await init(); await enterMap(); await openRankingPrompt();
            await page.evaluate(() => { accountFixture.nextNativeResult = {errno:104,errMsg:'getUserInfo:fail privacy permission is not authorized'}; });
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.dialog()?.statusLabel.string.includes('隐私指引'));
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => accountFixture.native.some(button => button.active));
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.dialog()?.statusLabel.string.includes('微信设置'));
            await page.evaluate(() => { accountFixture.authorized = true; });
            await tap('AuthorizeWechatProfile');
            await page.waitForFunction(() => f.scene().getComponentInChildren('GardenRankingPage')?.board?.mine?.name === '果园小伙伴');
            assert.equal(await page.evaluate(() => accountFixture.settingsVisits), 1);
            assert.deepEqual(errors,[]);console.log('全榜 20 人含领奖台、触屏滚动、榜外个人名次、切榜回顶、单人和双人居中、空榜与屏幕适配通过');return;
        }
        if (process.argv.includes('--profile-only')) {
            await init();
            await verifyProfileAuthorization();
            assert.deepEqual(errors, []);
            console.log('微信头像入口、授权热区、拒绝与重试、延迟保存、成功反馈和已同步状态均通过。');
            return;
        }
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
        await tap('StartAdventure'); await page.waitForFunction(()=>f.mapReady());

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
        await tap('StartAdventure');await page.waitForFunction(()=>f.mapReady());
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

        await verifyProfileAuthorization();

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
            await tap('StartAdventure'); await page.waitForFunction(() => f.mapReady());
            assert.equal(await page.evaluate(() => !!f.dialog()), false);
        }

        await page.evaluate(() => sessionStorage.removeItem('test.start.login')); await init();
        await page.waitForFunction(()=>System.get('chunks:///_virtual/GameAccountRuntime.ts').gameAccountAuthenticated());
        assert.equal(await page.evaluate(() => accountFixture.native.length), 0);
        await enterMap();

        // A verified local save can be used through an outage.
        await page.evaluate(()=>{sessionStorage.setItem('test.start.offline','1');});
        await init(); await tap('StartAdventure');
        await page.waitForFunction(()=>f.mapReady());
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
        assert.equal(await page.evaluate(() => f.map().app.snapshot().wallet.coins), 0);
        assert.equal(await page.evaluate(() => accountFixture.state.profile.wallet.coins), 345);
        await page.evaluate(() => { accountFixture.offline = false; window.dispatchEvent(new Event('online')); });
        await page.waitForFunction(() => f.map().app.snapshot().character.experience === 76);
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
            await page.waitForFunction(() => f.map().app.snapshot().character.experience === 76);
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
            await page.waitForFunction(() => f.map().app.snapshot().wallet.coins === 345);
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
        assert.equal(await page.evaluate(() => f.map().app.snapshot().wallet.coins), 0);
        await page.evaluate(() => { sessionStorage.removeItem('test.hold-state'); accountFixture.releaseState(); });
        await page.waitForFunction(() => f.map().app.snapshot().wallet.coins === 345);
        const balances = await page.evaluate(() => {
            const saved = f.map().app.snapshot();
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
        await page.waitForFunction(() => f.map().app.snapshot().wallet.coins === 345);
        assert.deepEqual(errors,[]);
        fs.writeFileSync(output+'report.json',JSON.stringify({status:'passed',export:process.env.COCOS_WECHAT_EXPORT,realWechatVerified:false,wechatAPIMocked:true,highDevicePixelRatio:3,noLaunchProfileControl:true,noAutomaticProfileAuthorization:true,explicitProfileConsent:true,viewingProfileDoesNotRequestUserInfo:true,closingViewDoesNotRecordRefusal:true,denialUsesDefaults:true,explicitRetryAfterDenial:true,canCloseWhileProfileSaving:true,lateSaveDoesNotReopenView:true,profileDoesNotModifyProgress:true,loginDoesNotAutomaticallyAuthorizeProfile:true,nativeOverlayMatchesAuthoredButton:true,actualTouchHitsNativeOverlay:true,automaticLogin:true,cachedSessionReuse:true,expiredAccessRefresh:true,refreshRateLimitDoesNotRelogin:true,revokedRefreshRelogin:true,expiredWechatRelogin:true,profileFailureDoesNotRelogin:true,noLaunchAccountDialog:true,nativeButtonDisposed:true,threeViewports:true,authoredFontRetained:true,personalAccountEntry:true,cachedAccountPendingLoginEntry:true,cachedAccountFailedLoginEntry:true,offlineEntry:true,cleanInstallEntersOffline:true,slowCloudRestoresOnIdleMap:true,restoresCoinsAndExperience:true,unknownRulesRestoreReadOnly:true,errors},null,2)+'\n');
        console.log('微信账号验收通过：清除本机后的存档恢复、慢网进图与跨版本读取、已有存档的离线进入及按需资料授权。');
    } catch (error) {
        if (process.env.ACCOUNT_DEBUG) console.error(await page.evaluate(() => ({
            scene:f.scene()?.name,
            display:f.map()?.header?.profileCaption?.string,
            profile:accountFixture.profile, activePortrait:f.map()?.header?.playerPortrait?.roundPhoto.node.activeInHierarchy,
            portraitRetry:f.map()?.header?.playerPortrait?.retryAt, source:f.map()?.header?.playerPortrait?.url
        })).catch(() => null));
        await page.screenshot({ path: output + 'failure.png' }).catch(() => {}); console.error(errors); throw error; }
    finally { await page.unrouteAll({behavior:'ignoreErrors'}).catch(()=>{}); await session.close(); await host?.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
