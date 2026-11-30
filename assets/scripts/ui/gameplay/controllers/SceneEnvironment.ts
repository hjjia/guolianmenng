import { DEBUG } from 'cc/env';
import { GARDEN_PLAYTEST } from '../../../gameplay/levels/WorldCatalog';
import { openOtherGardenPlaytest } from '../../../gameplay/application/OtherGardenPlaytest';
import { openOrchardPlaytest } from '../../../gameplay/application/OrchardPlaytest';
import { configureWechatSharing } from '../../../gameplay/platform/WechatSharing';
import type { WechatShareApi } from '../../../gameplay/platform/WechatSharing';
import { profiler, ResolutionPolicy, sys, view } from 'cc';
import { loadAssetBundle } from '../AssetBundleLoader';
import { AdventureMusic } from '../AdventureMusic';
import { loadPreferences, savePreferences } from './AdventurePreferences';
import { resetLocalPreview } from '../../../gameplay/application/LocalPreviewReset';
import { openLocalGardens } from '../../../gameplay/application/LocalGardenPreview';
import { atlasPreviewMode, selectAtlasFocus } from '../SceneNavigation';
let checkedPlaytest = false;
let pendingSharing: Promise<void> | undefined;
/** Native boot defers resources; optional share artwork must never block scene activation. */
function prepareSceneSharing(): void {
    const host = globalThis as unknown as { wx?: WechatShareApi; tt?: unknown };
    if (host.tt || typeof host.wx?.showShareMenu !== 'function' || pendingSharing) return;
    pendingSharing = loadAssetBundle('resources')
        .then(bundle => configureWechatSharing(host, bundle.base + 'share/friend.jpg'))
        .catch(error => console.warn('[WechatSharing] 分享资源未就绪，后续进入页面时重试。', error))
        .finally(() => { pendingSharing = undefined; });
}
export function configureSceneEnvironment(): boolean {
    let previewReset = false;
    prepareSceneSharing();
    if (!DEBUG) { GARDEN_PLAYTEST.samples = false; GARDEN_PLAYTEST.unlockAll = false; GARDEN_PLAYTEST.brook = false; GARDEN_PLAYTEST.atlas = false; GARDEN_PLAYTEST.rescue = false; }
    if (!checkedPlaytest && DEBUG && sys.isBrowser && typeof location !== 'undefined') {
        checkedPlaytest = true;
        const reset = resetLocalPreview(sys.localStorage, location.href);
        if (reset) {
            previewReset = true;
            GARDEN_PLAYTEST.samples = false; GARDEN_PLAYTEST.unlockAll = false;
            history.replaceState(null, '', reset.href);
            const preferences = loadPreferences(sys.localStorage); preferences.location = 'game'; savePreferences(sys.localStorage, preferences);
            if (reset.report) navigator.sendBeacon(reset.report, JSON.stringify({ href: reset.href, removed: reset.removed, ticket: reset.ticket }));
        }
        const gardens = openLocalGardens(sys.localStorage, location.href);
        if (gardens) {
            GARDEN_PLAYTEST.samples = false; GARDEN_PLAYTEST.unlockAll = false;
            history.replaceState(null, '', gardens.href);
            const preferences = loadPreferences(sys.localStorage); preferences.location = 'map';
            savePreferences(sys.localStorage, preferences); selectAtlasFocus(gardens.gardenId);
            if (gardens.report) navigator.sendBeacon(gardens.report, JSON.stringify(gardens));
        }
        const url = new URL(location.href), query = url.searchParams;
        const sample = query.get('orchardTest'), garden = query.get('gardenTest');
        const atlas = atlasPreviewMode();
        if (atlas) {
            GARDEN_PLAYTEST.atlas = true;
            GARDEN_PLAYTEST.unlockAll = atlas === 'all';
        } else if (garden === 'brook' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
            GARDEN_PLAYTEST.brook = true;
            GARDEN_PLAYTEST.samples = true;
        } else {
            const openedGarden = !!garden && openOtherGardenPlaytest(sys.localStorage, garden);
            if (openedGarden || sample) {
                GARDEN_PLAYTEST.rescue = openedGarden && /^forest-rescue(?:-[123])?$/.test(garden || '');
                GARDEN_PLAYTEST.samples = true; if (!openedGarden && sample) openOrchardPlaytest(sys.localStorage, sample);
                GARDEN_PLAYTEST.challenge = !!(garden && /^(forest|ocean)-(normal|hard|trial)$/.test(garden)
                    || sample && ['normal', 'hard', 'trial', 'frozen', 'triple', 'triple-ice', 'triple-growth', 'triple-bridge-growth', 'triple-hard', 'triple-trial', 'variety'].includes(sample));
                const preferences = loadPreferences(sys.localStorage); preferences.location = 'game'; savePreferences(sys.localStorage, preferences);
            }
        }
    }
    AdventureMusic.configure(loadPreferences(sys.localStorage).sound);
    profiler.hideStats();
    if (sys.isBrowser && typeof document !== 'undefined') {
        const canvas = document.querySelector('canvas');
        if (canvas)
            canvas.style.touchAction = 'none';
    }
    view.setDesignResolutionSize(720, 1280, ResolutionPolicy.FIXED_WIDTH);
    return previewReset;
}
