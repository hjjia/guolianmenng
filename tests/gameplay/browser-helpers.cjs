const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = path.resolve(process.env.GAMEPLAY_OUTPUT_DIR || 'temp/gameplay-checks');
fs.mkdirSync(output, { recursive: true });

async function inspect(page, action = 'read', argument) {
    return page.evaluate(async ({ action, argument }) => {
        const cc = await window.System.import('cc');
        const screen = cc.director.getScene()?.getComponentInChildren('GameplayScreen')?.controller;
        if (!screen) return null;
        const profile = screen.app?.snapshot();
        const canvas = document.querySelector('canvas').getBoundingClientRect(), visible = cc.view.getVisibleSize();
        const convert = point => ({ x: canvas.left + point.x / visible.width * canvas.width,
            y: canvas.top + (visible.height - point.y) / visible.height * canvas.height });
        if (action === 'button') {
            const find = node => {
                if (!node.activeInHierarchy) return null;
                if (node.name === argument) return node;
                for (const child of node.children) { const found = find(child); if (found) return found; }
                return null;
            };
            const node = screen.dialogs?.actionNode?.(argument) || find(screen.node); if (!node) throw new Error('Missing active UI node: ' + argument);
            const box=node.getComponent(cc.UITransform);
            return convert(box.convertToWorldSpaceAR(new cc.Vec3((.5-box.anchorX)*box.width,(.5-box.anchorY)*box.height)));
        }
        if (action === 'points') return argument.map(id => {
            const cell = profile.activeRun.board.cells.find(cell => cell.id === id);
            return convert(screen.board.root.getComponent(cc.UITransform).convertToWorldSpaceAR(screen.board.position(cell)));
        });
        if (action === 'findPath' || action === 'longPath') {
            const board = profile.activeRun.board;
            const goals = board.objectives.filter(item => item.remaining > 0).sort((a, b) => b.remaining - a.remaining).map(item => item.kind);
            const types = [...goals, ...board.kinds.filter(kind => !goals.includes(kind))];
            for (const kind of types) {
                const cells = board.cells.filter(cell => cell.active && cell.piece?.kind === kind);
                const adjacent = (a, b) => Math.abs(a.row - b.row) <= 1 && Math.abs(a.col - b.col) <= 1 && a.id !== b.id;
                for (let size = argument || 8; size >= (action === 'longPath' ? argument : 3); size--) {
                    const walk = trail => {
                        if (trail.length === size) return trail.map(cell => cell.id);
                        for (const next of cells.filter(cell => !trail.includes(cell) && adjacent(trail[trail.length - 1], cell))) {
                            const result = walk([...trail, next]); if (result) return result;
                        }
                        return null;
                    };
                    for (const cell of cells) { const trail = walk([cell]); if (trail) return trail; }
                }
            }
            return null;
        }
        if (action === 'fixture') {
            const value = screen.app.snapshot();
            if (argument === 'last-move') {
                value.activeRun.board.steps = 1;
                const original = screen.level.board.steps;
                value.activeRun.board.turn = original - 1;
            } else if (argument === 'shop') {
                value.wallet.coins = 600; value.inventory.shuffle = 0;
            }
            cc.sys.localStorage.setItem('guolianmeng.local.play.v1', JSON.stringify(value)); return;
        }
        if (action === 'specialFixture') {
            const value=screen.app.snapshot(),board=value.activeRun.board,definition=screen.level.board;
            board.steps=definition.steps;board.turn=0;board.score=0;board.status='ready';value.activeRun.settlement=null;
            board.bridge.energy=0;board.bridge.activated=false;
            board.objectives.forEach(goal=>goal.remaining=goal.required);
            board.cells.forEach(cell=>{
                cell.active=!definition.inactiveCells.includes(cell.id);
                if(!cell.active)cell.piece=null;
                else{cell.piece.kind='yellow';delete cell.piece.effect;}
            });
            if(['horizontal','vertical','cross','burst'].includes(argument))board.cells.find(cell=>cell.id==='r2c1').piece.effect=argument;
            if(argument==='chain'){
                board.cells.find(cell=>cell.id==='r2c1').piece.effect='horizontal';
                board.cells.find(cell=>cell.id==='r2c4').piece.effect='cross';
                board.cells.find(cell=>cell.id==='r4c4').piece.effect='burst';
            }
            cc.sys.localStorage.setItem('guolianmeng.local.play.v1',JSON.stringify(value));
            const preferences=JSON.parse(cc.sys.localStorage.getItem('guolianmeng.ui.preferences.v1'));
            preferences.guideSeen=true;cc.sys.localStorage.setItem('guolianmeng.ui.preferences.v1',JSON.stringify(preferences));return;
        }
        if (action === 'quota') {
            if (argument) {
                window.__realPlayStorage = screen.app.repository.storage;
                screen.app.repository.storage = { getItem: key => window.__realPlayStorage.getItem(key), setItem: () => { throw new Error('test quota'); } };
            } else screen.app.repository.storage = window.__realPlayStorage;
            return;
        }
        const hand=screen.board?.root.children.find(node=>node.name==='FirstLevelGuideHand'&&node.activeInHierarchy);
        const specials=screen.board?.feedback.assets?.special;
        return { dialogScale:screen.dialogs?.panel?.scale.x||1, harvest:{intro:!!screen.board?.screenEffects?.getChildByName('HarvestCelebration'),steps:screen.presentation?.board.steps,score:screen.presentation?.board.score}, bundles:['gameplay-ui','gameplay-effects'].filter(name=>cc.assetManager.getBundle(name)), profile, sceneName: cc.director.getScene().name, busy: screen.busy, dialog: screen.dialogs?.kind, language: screen.preferences.language,
            skinReady:!!screen.art?.starEmpty,mapReady:screen.map?.ready&&!screen.map?.travelling,mapDistrictId:screen.map?.districtId,mapMode:screen.map?.mode,skin:screen.currentArt?.presentation.id,mapWorldId:screen.map?.worldId,location:screen.location,mapActive:!!screen.map?.root.active,boardActive:!!screen.board?.root.active,
            guide:{active:screen.board?.guide.active,opacity:hand?.getComponent(cc.UIOpacity)?.opacity,
                clips:hand?.getComponent(cc.Animation)?.clips.map(clip=>({name:clip.name,duration:clip.duration}))},
            special: {previews:screen.board?.feedback.previewMarkers.size,
                markers:screen.board?.root.getComponentsInChildren(cc.Animation).filter(animation=>animation.node.name==='SpecialMarker').length,
                arriving:screen.board?.root.getComponentsInChildren(cc.Animation).filter(animation=>specials&&animation.getState(specials.arrive.name)?.isPlaying).length,
                idlePlaying:screen.board?.root.getComponentsInChildren(cc.Animation).filter(animation=>specials&&animation.getState(specials.idle.name)?.isPlaying).length,
                clipDurations:specials?{fly:specials.fly.duration,arrive:specials.arrive.duration,idle:specials.idle.duration}:null},
            sound: screen.preferences.sound, armed: screen.armedHammer, theme: screen.theme?.definition.id||screen.currentArt?.presentation.id,
            message: screen.hud?.footer.string, visible: { width: visible.width, height: visible.height },
            feedback: screen.board ? { ...screen.board.feedback.stats, selected: screen.board.feedback.selectedCount,
                particles: screen.board.feedback.connectionParticles, active: screen.board.feedback.activeTransient } : null };
    }, { action, argument });
}

async function ready(page, dialog) {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
        const value = await inspect(page);
        if (value?.profile && !value.busy && value.theme && value.skinReady && (!value.mapActive||value.mapReady) && (dialog === undefined || value.dialog === dialog) && (value.dialog==='none'||Math.abs(value.dialogScale-1)<.002)) {if(value.location==='map')await page.waitForTimeout(350);else if(value.dialog!=='none')await page.waitForTimeout(120);return value;}
        await page.waitForTimeout(100);
    }
    throw new Error('Screen did not settle: ' + JSON.stringify(await inspect(page)));
}

async function tap(page, name) {
    const point = await inspect(page, 'button', name);
    await page.touchscreen.tap(point.x, point.y);
}

async function gesture(page, ids, cancel = false, held) {
    const points = await inspect(page, 'points', ids), input = await page.context().newCDPSession(page);
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...points[0], id: 1 }] });
    for (let index = 1; index < points.length; index++) for (let step = 1; step <= 4; step++) {
        const a = points[index - 1], b = points[index];
        await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * step / 4, y: a.y + (b.y - a.y) * step / 4, id: 1 }] });
        await page.waitForTimeout(12);
    }
    if (held) await held();
    await input.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
    await input.detach();
}

module.exports={inspect,ready,tap,gesture};
