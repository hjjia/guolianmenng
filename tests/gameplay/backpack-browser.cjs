const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict'), fs = require('node:fs');
const out = 'temp/gameplay-checks/backpack/'; fs.mkdirSync(out, { recursive: true });
(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=swiftshader', '--enable-webgl'] });
 const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }), errors = [], themes = [], layouts = [], walletCases = [];
 page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.stack || e.message));
 const install = () => page.evaluate(async () => {
  const cc = await System.import('cc'); window.f = { cc, scene: () => cc.director.getScene() };
  f.map = () => f.scene()?.getComponentInChildren('MapPageController'); f.garden = () => f.scene()?.getComponentInChildren('GardenMapController');
  f.features = () => f.scene()?.getComponentInChildren('MapFeaturesController'); f.bag = () => f.scene()?.getComponentInChildren('BackpackController');
  f.amountInk = label => {
   const canvas = label._assemblerData.canvas, rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
   let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
   for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) { const i = (y * canvas.width + x) * 4; if (rgba[i + 3] > 128 && rgba[i] > 210 && rgba[i + 1] > 200 && rgba[i + 2] > 150) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); } }
   if (right < left) throw Error('Missing rendered amount');
   const vertices = label.renderData.data, x0 = Math.min(...vertices.map(v => v.x)), x1 = Math.max(...vertices.map(v => v.x)), y0 = Math.min(...vertices.map(v => v.y)), y1 = Math.max(...vertices.map(v => v.y)), t = label.node.getComponent(cc.UITransform);
   const lo = t.convertToWorldSpaceAR(new cc.Vec3(x0 + left / canvas.width * (x1 - x0), y1 - (bottom + 1) / canvas.height * (y1 - y0))), hi = t.convertToWorldSpaceAR(new cc.Vec3(x0 + (right + 1) / canvas.width * (x1 - x0), y1 - top / canvas.height * (y1 - y0)));
   return { x: lo.x, y: (lo.y + hi.y) / 2, width: hi.x - lo.x, height: hi.y - lo.y };
  };
 });
 const atlas = () => page.waitForFunction(() => f.map()?.ready && f.features()?.side?.backpackButton?.interactable);
 const garden = () => page.waitForFunction(() => f.garden()?.model && !f.garden().busy && f.features()?.side?.backpackButton?.interactable);
 const bag = () => page.waitForFunction(() => f.bag()?.ready && !f.bag().busy);
 const raw = () => page.evaluate(() => f.cc.sys.localStorage.getItem('guolianmeng.local.play.v1'));
 const tap = async name => {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const p = await page.evaluate(name => {
   const c = f.bag(), n = name === 'OpenBackpack' ? f.features().side.backpackButton.node : name.startsWith('avatar.') || name.startsWith('tool.') ? c.view.part('Items').getChildByName(name) : c.view.part(name);
   if (!n?.activeInHierarchy) throw Error('Missing visible action ' + name);
   const w = n.getComponent(f.cc.UITransform).convertToWorldSpaceAR(new f.cc.Vec3()), r = document.querySelector('canvas').getBoundingClientRect(), s = f.cc.view.getVisibleSize();
   return { x: r.x + w.x / s.width * r.width, y: r.y + (1 - w.y / s.height) * r.height };
  }, name); await page.touchscreen.tap(p.x, p.y);
 };
 const state = () => page.evaluate(() => {
  const c = f.bag(), v = c.view;
  return { category: c.category, selected: c.selectedId, avatar: c.preferences.avatar, saved: JSON.parse(f.cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1') || '{}').avatar,
   actionEnabled: v.actions.find(b => b.node.name === 'DetailAction').interactable, status: v.fields.find(l => l.node.name === 'BackpackStatus').string,
   cards: v.part('Items').children.filter(n => n.active).map(n => ({ id: n.name, quantity: n.getComponent('FeaturePanelView').fields.find(l => l.node.name === 'ItemQuantity').string, equipped: n.getComponent('BackpackItemView').equipped })),
   empty: v.part('EmptyState').active, details: v.part('ItemDetails').active };
 });
 const mapAvatar = () => page.evaluate(() => {
  const c = f.garden() || f.map(), m = c.marker;
  return { avatar: c.preferences.avatar, actual: m.portrait.getChildByPath('Float/Portrait').getComponent(f.cc.Sprite).spriteFrame.uuid, expected: m.avatarFrames[c.preferences.avatar === 'girl' ? 1 : 0].uuid };
 });
 const checkDock = async () => {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const dock = await page.evaluate(() => {
   const side = f.features().side, owner = f.garden() || f.map(), button = owner.footer.button.node;
   const rect = n => { const b = n.getComponent(f.cc.UITransform), p = b.convertToWorldSpaceAR(new f.cc.Vec3(-b.width / 2, 0)); return { x: p.x, y: p.y, width: b.width * n.worldScale.x }; };
   const face = button.getChildByName('Face') || button.getChildByName('ContinueFace');
   const left = [side.dailyButton, side.campButton, side.shopButton].map(b => rect(b.node));
   const right = [side.eventsButton, side.backpackButton, side.worldButton].map(b => rect(b.node));
   return { left, right, button: rect(button), face: rect(face), header: { titleVisible: owner.header.placeLabel.node.activeInHierarchy, coin: rect(owner.header.coinIcon.node), coins: f.amountInk(owner.header.coinsLabel), wallet: rect(owner.header.coinsLabel.node.parent), settings: rect(owner.header.settingsButton.node), centeredAmount: owner.header.coinsLabel.horizontalAlign === f.cc.Label.HorizontalAlign.CENTER, amount: owner.header.coinsLabel.string, pixelScale: document.querySelector('canvas').getBoundingClientRect().width / f.cc.view.getVisibleSize().width } };
  });
  for (const column of [dock.left, dock.right]) {
   assert(column.every(item => Math.abs(item.x - column[0].x) < 1));
   assert(column[0].y > column[1].y && column[1].y > column[2].y && column[2].y > dock.button.y);
  }
  assert(dock.left[0].x + dock.left[0].width < dock.right[0].x);
  assert(dock.face.width >= dock.button.width * .9, 'Continue artwork must fill its clickable button');
  const h = dock.header;
  assert(h.centeredAmount, 'Amount must be centered between the coin and settings');
  assert.equal(h.titleVisible, false, 'Map header title stays hidden');
  const amountGap = h.coins.x - (h.coin.x + h.coin.width);
  assert(amountGap >= 3 && amountGap <= 10, 'Coin must sit beside the actual numeral glyphs: ' + JSON.stringify(h));
  assert(Math.abs(h.coin.y - h.coins.y) * h.pixelScale <= 1.5, 'Coin must align with the visible numeral center: ' + JSON.stringify(h));
  const gearGap = h.settings.x - (h.wallet.x + h.wallet.width);
  assert(gearGap >= 0 && gearGap <= h.settings.width / 2, 'Wallet and settings cloud must fit side by side: ' + JSON.stringify(h));
  return { amount: h.amount, gap: amountGap, centerOffset: h.coin.y - h.coins.y };
 };
 const checkAmounts = async () => {
  for (const amount of [0, 9, 5910, 123456]) {
   await page.evaluate(amount => { const c = f.garden() || f.map(), p = c.app.snapshot(); p.wallet.coins = amount; c.header.render(p, false, c.preferences.language); }, amount);
   const measured = await checkDock(); assert.equal(measured.amount, String(amount)); walletCases.push({ viewport: page.viewportSize(), ...measured });
  }
  await page.evaluate(() => { const c = f.garden() || f.map(); c.header.render(c.app.snapshot(), false, c.preferences.language); }); await checkDock();
 };
 try {
  await page.goto(process.env.PARK_MAP_PREVIEW_URL || 'http://127.0.0.1:8767/maps/', { waitUntil: 'networkidle' }); await install(); await atlas();
  await page.evaluate(() => { const c = f.map(), p = c.app.snapshot(); p.wallet.coins = 5910; f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p)); c.reloadProgress(); c.app.start('fruit.intro.001'); }); const archive = await raw(); await checkDock();
  for (const size of [{ width: 390, height: 844 }, { width: 390, height: 667 }, { width: 768, height: 1024 }]) { await page.setViewportSize(size); await page.waitForTimeout(250); await checkAmounts(); await page.screenshot({ path: out + `world-map-${size.width}x${size.height}.png` }); }
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250); await page.screenshot({ path: out + 'map-entry.png' }); await tap('OpenBackpack'); await bag();
  let s = await state(); assert.equal(s.avatar, 'boy'); assert.deepEqual(s.cards.map(c => c.id), ['avatar.boy', 'avatar.girl']);
  await tap('avatar.girl'); s = await state(); assert.equal(s.selected, 'avatar.girl'); assert.equal(s.avatar, 'boy'); assert(s.actionEnabled);
  await tap('DetailAction'); s = await state(); assert.equal(s.avatar, 'girl'); assert.equal(s.saved, 'girl'); assert(!s.actionEnabled); assert(s.cards.find(c => c.id === 'avatar.girl').equipped); assert.equal(await raw(), archive);
  // A genuine preference storage failure must preserve the previously equipped avatar.
  await tap('avatar.boy'); await page.evaluate(() => { const proto = Object.getPrototypeOf(f.cc.sys.localStorage); f.storageProto = proto; f.oldSet = proto.setItem; proto.setItem = function(k, v) { if (k === 'guolianmeng.ui.preferences.v1') throw Error('quota'); return f.oldSet.call(this, k, v); }; });
  await tap('DetailAction'); s = await state(); assert.equal(s.avatar, 'girl'); assert.equal(s.saved, 'girl'); assert.match(s.status, /未保存/);
  await page.evaluate(() => f.storageProto.setItem = f.oldSet); await tap('avatar.girl');
  for (const size of [{ width: 390, height: 844 }, { width: 390, height: 667 }, { width: 768, height: 1024 }]) {
   await page.setViewportSize(size); await page.waitForTimeout(300);
   const rects = await page.evaluate(() => {
    const v = f.bag().view, rect = n => { const b = n.getComponent(f.cc.UITransform), lo = b.convertToWorldSpaceAR(new f.cc.Vec3(-b.width * b.anchorX, -b.height * b.anchorY)), hi = b.convertToWorldSpaceAR(new f.cc.Vec3(b.width * (1 - b.anchorX), b.height * (1 - b.anchorY))); return { x: lo.x, y: lo.y, width: hi.x - lo.x, height: hi.y - lo.y }; };
    const plates = ['BackFace', 'WalletFace', 'DetailActionFace', ...['avatars', 'tools', 'materials'].flatMap(c => ['TabFace_' + c, 'TabSelected_' + c])].map(name => v.part(name)).filter(n => n.activeInHierarchy).map(n => { const s = n.getComponent(f.cc.Sprite), b = n.getComponent(f.cc.UITransform); return { name: n.name, scaleX: n.scale.x, scaleY: n.scale.y, width: b.width, height: b.height, capWidth: s.spriteFrame.insetLeft + s.spriteFrame.insetRight, capHeight: s.spriteFrame.insetTop + s.spriteFrame.insetBottom }; });
    return { screen: f.cc.view.getVisibleSize(), grid: rect(v.part('Catalog')), details: rect(v.part('ItemDetails')), back: rect(v.part('Back')), cards: v.part('Items').children.filter(n => n.active).map(rect), plates };
   });
   assert(rects.grid.height > 200); assert(rects.grid.y >= rects.details.y + rects.details.height); for (const r of [rects.details, rects.back, ...rects.cards]) assert(r.x >= -1 && r.x + r.width <= rects.screen.width + 1 && r.y >= -1 && r.y + r.height <= rects.screen.height + 1, JSON.stringify(rects));
   for (const p of rects.plates) { assert(Math.abs(p.scaleX - p.scaleY) < .0001, 'Button decorations must scale uniformly: ' + p.name); assert(p.width >= p.capWidth && p.height >= p.capHeight, 'Nine-slice corners must fit without compression: ' + p.name); }
   layouts.push(size); await page.screenshot({ path: out + `avatars-${size.width}x${size.height}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250);
  await tap('Tab_tools'); s = await state(); assert(s.cards.every(c => c.id.startsWith('tool.'))); assert(s.cards.length > 0);
  await tap('tool.hammer'); assert(!(await state()).actionEnabled); const tools = await page.evaluate(() => f.bag().app.snapshot().inventory);
  for (const card of s.cards) assert.equal(card.quantity, '×' + tools[card.id.slice(5)]);
  await page.screenshot({ path: out + 'tools.png' }); await tap('DetailAction'); assert.equal(await raw(), archive);
  await tap('Tab_materials'); s = await state(); assert(s.empty && !s.details && !s.cards.length); await page.screenshot({ path: out + 'materials.png' });
  await tap('Back'); await atlas(); let a = await mapAvatar(); assert.equal(a.avatar, 'girl'); assert.equal(a.actual, a.expected); assert.equal(await raw(), archive);
  await page.reload({ waitUntil: 'networkidle' }); await install(); await atlas(); await tap('OpenBackpack'); await bag(); assert.equal((await state()).avatar, 'girl'); await tap('Back'); await atlas();
  console.log('Backpack ownership, equip, storage rollback, layouts and reload passed');
  // Three real garden themes share the collection, preserving the exact active board on every visit.
  await page.evaluate(() => { const c = f.map(), p = c.app.snapshot(); for (const t of ['fruit', 'pet']) for (let n = 1; n <= 6; n++) p.levels[t + '.intro.' + String(n).padStart(3, '0')] = { clears: 1, bestScore: 3000, bestStars: 3 }; delete p.discoveries; f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p)); c.reloadProgress(); });
  for (const theme of ['fruit', 'pet', 'ocean']) {
   await page.evaluate(t => f.map().enterGarden('chapter.' + t + '.intro'), theme); await garden();
   for (const size of [{ width: 390, height: 844 }, { width: 390, height: 667 }, { width: 768, height: 1024 }]) { await page.setViewportSize(size); await page.waitForTimeout(250); await checkAmounts(); await page.screenshot({ path: out + theme + `-map-${size.width}x${size.height}.png` }); }
   await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250); await page.screenshot({ path: out + theme + '-map.png' }); const before = await raw(), expected = await page.evaluate(() => ({ id: f.garden().gardenId, stage: f.garden().level.stage }));
   await tap('OpenBackpack'); await bag(); await tap('Tab_tools'); await page.screenshot({ path: out + theme + '-tools.png' }); await tap('Tab_avatars'); await tap('avatar.boy'); await tap('DetailAction'); await tap('Back'); await garden();
   a = await mapAvatar(); assert.equal(a.avatar, 'boy'); assert.equal(a.actual, a.expected); assert.equal(await raw(), before);
   const focus = await page.evaluate(() => { const c = f.garden(), n = c.mapView.levelAnchor(c.level.stage); return { id: c.gardenId, stage: c.level.stage, y: n.worldPosition.y, height: f.cc.view.getVisibleSize().height }; });
   assert.equal(focus.id, expected.id); assert.equal(focus.stage, expected.stage); assert(focus.y > 136 && focus.y < focus.height - 96);
   await tap('OpenBackpack'); await bag(); await tap('avatar.girl'); await tap('DetailAction'); await tap('Back'); await garden(); assert.equal(await raw(), before);
   await page.evaluate(() => f.garden().returnToMap()); await atlas(); themes.push(theme);
  }
  // Exhausted items disappear instead of being presented as owned. No material balances are invented.
  await page.evaluate(() => { const c = f.map(), p = c.app.snapshot(); p.inventory = { hint: 0, hammer: 0, shuffle: 0 }; f.cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(p)); c.reloadProgress(); });
  const emptyArchive = await raw(); await tap('OpenBackpack'); await bag(); await tap('Tab_tools'); s = await state(); assert(s.empty && !s.cards.length); assert.equal(await raw(), emptyArchive); await page.screenshot({ path: out + 'empty-tools.png' });
  await tap('Back'); await atlas(); await page.evaluate(() => { const c = f.map(); c.preferences.language = 'en'; c.savePreferences(); }); await tap('OpenBackpack'); await bag(); await page.screenshot({ path: out + 'english.png' });
  await page.goto(process.env.COCOS_GAMEPLAY_URL || 'http://127.0.0.1:8767/', { waitUntil: 'networkidle' }); await install();
  await page.waitForFunction(() => f.scene()?.getComponentInChildren('LaunchScreen')?.ready);
  await page.evaluate(() => new Promise((resolve, reject) => f.cc.director.loadScene('Backpack', error => error ? reject(error) : resolve()))); await bag(); assert.equal((await state()).avatar, 'girl'); assert.equal(await raw(), emptyArchive);
  await tap('Back'); await atlas(); await checkDock(); assert.equal(await raw(), emptyArchive);
  assert.deepEqual(errors, []); assert.equal(walletCases.length, 48); const report = { status: 'passed', themes, layouts, mapHudLayouts: 12, walletCases, sideColumnsAligned: true, walletBesideSettings: true, walletGlyphsAligned: true, realTouchEntry: true, inspectBeforeEquip: true, failedEquipRollsBack: true, activeRunUnchanged: true, emptyInventory: true, persistedAfterReload: true, mapProgressFocused: true, productionSceneLoad: true, languages: ['zh', 'en'], errors };
  fs.writeFileSync(out + 'report.json', JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ ...report, walletCases: walletCases.length }));
 } catch (e) { await page.screenshot({ path: out + 'failure.png' }).catch(() => {}); console.error(errors); throw e; } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
