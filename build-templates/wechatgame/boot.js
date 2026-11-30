function withDeadline(start, milliseconds, stage) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('启动超时 ' + stage())), milliseconds);
    });
    return Promise.race([Promise.resolve().then(start), timeout]).finally(() => clearTimeout(timer));
}

function loadScene(engine, name) {
    const bundle = engine.assetManager.bundles.find(candidate => !!candidate.getSceneInfo(name));
    if (!bundle) throw new Error('找不到首场景 ' + name);
    return new Promise((resolve, reject) => {
        bundle.loadScene(name, (error, asset) => {
            if (error || !asset?.scene) reject(error || new Error('首场景资源为空 ' + name));
            else resolve(asset);
        });
    });
}

function installPackageRecovery(files) {
    const original = files?.loadSubpackage;
    if (!original) return;
    files.loadSubpackage = function (name, onProgress, onComplete) {
        if (!['adventure-scenes', 'resources'].includes(name)) return original.call(this, name, onProgress, onComplete);

        let attempt = 0;
        let timer;
        let settled = false;
        const finish = error => {
            settled = true;
            clearTimeout(timer);
            if (!error) console.info('[果连萌分包]', name, '微信加载完成');
            onComplete(error);
        };
        const load = () => {
            const current = ++attempt;
            let bytesWritten = -1;
            const failed = (error, timedOut = false) => {
                if (settled || current !== attempt) return;
                console.warn('[果连萌分包]', name, `第 ${current} 次加载失败`, error?.message || error);
                if (current === 1 && timedOut) load();
                else finish(error);
            };
            const resetTimer = () => {
                clearTimeout(timer);
                timer = setTimeout(() => failed(new Error(`微信分包无响应 ${name}`), true), 10000);
            };
            console.info('[果连萌分包]', name, `开始第 ${current} 次加载`);
            resetTimer();
            try {
                original.call(this, name, progress => {
                    if (settled || current !== attempt) return;
                    const written = progress?.totalBytesWritten ?? progress?.progress;
                    if (written > bytesWritten) {
                        bytesWritten = written;
                        resetTimer();
                    }
                    onProgress?.(progress);
                }, error => {
                    if (error) failed(error);
                    else if (!settled) finish();
                });
            } catch (error) { failed(error); }
        };
        load();
    };
}

async function bootWechat({ firstScreen, startSplash, loadApplication, loadEngine, installAdapter, platform, nativeFiles }) {
    let stage = 'W01';
    let startupEnded = false;
    let removeDrawListener = () => {};
    const mark = (code, description) => {
        stage = code;
        console.info('[果连萌启动]', code, description);
    };
    const deadline = milliseconds => start => withDeadline(start, milliseconds, () => stage);
    try {
        mark('W01', '启动入口');
        await deadline(5000)(startSplash).catch(error => console.warn('[果连萌启动] 开屏图未完成', error));
        firstScreen.setProgress(0.2);
        mark('W02', '读取应用和引擎');
        const { Application } = await deadline(15000)(loadApplication);
        const application = new Application();
        const engine = await deadline(25000)(loadEngine);
        installPackageRecovery(nativeFiles);
        installAdapter();
        await deadline(15000)(() => application.init(engine));

        engine.game.onPreProjectInitDelegate.add(() => {
            const entries = engine.settings.querySettings('assets', 'preloadBundles') || [];
            // Preserve Cocos' ordering so its module helpers are loaded before business scripts.
            engine.settings.overrideSettings('assets', 'preloadBundles', entries.filter(entry => entry.bundle !== 'resources'));
        });

        let launchAsset;
        engine.game.onPostProjectInitDelegate.add(async () => {
            if (startupEnded) throw new Error('本次启动已结束');
            mark('W04', '读取首页场景');
            const name = engine.settings.querySettings('launch', 'launchScene');
            if (!name) throw new Error('构建未配置首场景');
            try {
                launchAsset = await deadline(18000)(() => loadScene(engine, name));
            } catch (error) {
                if (startupEnded) throw error;
                console.warn('[果连萌启动] 重试读取首页场景', error);
                launchAsset = await deadline(18000)(() => loadScene(engine, name));
            }
            if (startupEnded) throw new Error('本次启动已结束');
            // Take over launch only after decoding the scene. Game.run would otherwise
            // request it on its first animation tick and never retry that request.
            engine.settings.overrideSettings('launch', 'launchScene', '');
        });

        firstScreen.setProgress(0.6);
        await firstScreen.present();
        firstScreen.end();
        mark('W03-local', '从微信主包初始化首页');
        await deadline(50000)(() => application.start());
        if (!launchAsset) throw new Error('首场景还未准备好');

        mark('W05', '等待首页第一帧');
        await deadline(12000)(() => new Promise(resolve => {
            const { director, Director } = engine;
            const afterDraw = () => {
                if (director.getScene() === launchAsset.scene
                    && launchAsset.scene.getComponentInChildren('LaunchScreen')?.ready) resolve();
            };
            director.on(Director.EVENT_AFTER_DRAW, afterDraw);
            removeDrawListener = () => director.off(Director.EVENT_AFTER_DRAW, afterDraw);
            director.runSceneImmediate(launchAsset);
        }));
        console.info('[果连萌启动] 首页已显示');
        return true;
    } catch (error) {
        startupEnded = true;
        console.error('[果连萌启动]', stage, error?.message || error, error?.stack || '');
        try { firstScreen.end(); } catch (splashError) { console.warn('[果连萌启动] 开屏释放失败', splashError); }
        try {
            platform.showModal?.({
                title: '游戏暂未启动',
                content: '请退出后重新打开。若仍无法进入，请提供启动码 ' + stage + '。',
                showCancel: false,
                confirmText: '知道了',
            });
        } catch (modalError) { console.warn('[果连萌启动] 提示显示失败', modalError); }
        return false;
    } finally {
        removeDrawListener();
    }
}

module.exports = { bootWechat };
