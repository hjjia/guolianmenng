export interface WechatSharePayload { title: string; query: string; imageUrl?: string; }
type ShareMenu = 'shareAppMessage' | 'shareTimeline';
export interface WechatShareApi {
    canIUse?(name: string): boolean;
    onShareAppMessage?(listener: () => WechatSharePayload): void;
    onShareTimeline?(listener: () => WechatSharePayload): void;
    showShareMenu?(options: { menus: ShareMenu[]; fail: () => void }): void;
}
interface ShareState {
    friend: boolean; timeline: boolean; timelineUnavailable: boolean; menu: string;
    friendTitle: () => string; timelineTitle: () => string; imageUrl: string;
}
interface WechatShareHost { wx?: WechatShareApi; tt?: unknown; }
const installed = new WeakMap<WechatShareApi, ShareState>();
export const WECHAT_SHARE_TITLES = {
    friend: [
        '脑子：这关稳了。手指：你先别急😂果连萌，换你试试！',
        '本来想玩一关，结果在果连萌里又连了一串🍓',
        '水果连成串，烦恼先放一边。来果连萌歇一会儿🌿',
        '看着挺简单，连起来才知道。果连萌，等你来挑战！',
        '这条路怎么连？来果连萌，帮我找找思路💡',
        '果园采水果，森林救伙伴。果连萌，一起逛逛吧🍃',
        '指尖动一动，水果串一串。果连萌，来试试手感🍎',
        '我的下一步，你会怎么连？果连萌等你来接招✨',
    ],
    timeline: [
        '今日水果摄入量：全靠手指🍓在果连萌，快乐都是一串串的！',
        '今天的小快乐，是在果连萌里连出一长串🍓',
        '给脑袋放个小假，来果连萌逛逛果园🌿',
        '以为只是连水果，后来还去森林接伙伴回家了。果连萌🍃',
        '果连萌日常：眼睛说会了，手指还在研究😂',
        '把零碎时间，连成一串小快乐。果连萌🍎',
        '这一串连得刚刚好。果连萌，指尖上的小果园✨',
        '果园、森林、海洋，今天在果连萌里走走看看🌊',
    ],
} as const;

/** Presentation-only shuffle: each title appears once per round; round boundaries cannot repeat. */
function titleRotation(titles: readonly string[]): () => string {
    let remaining: string[] = [], previous = '';
    return () => {
        if (!remaining.length) {
            remaining = [...titles];
            for (let index = remaining.length - 1; index > 0; index--) {
                const other = Math.floor(Math.random() * (index + 1));
                [remaining[index], remaining[other]] = [remaining[other], remaining[index]];
            }
            const last = remaining.length - 1;
            if (remaining[last] === previous) [remaining[0], remaining[last]] = [remaining[last], remaining[0]];
        }
        previous = remaining.pop()!;
        return previous;
    };
}

/** App-lifetime native menu handlers: no scene references, save writes or inferred share rewards.
 * The scene registers sharing after its resources bundle is ready. Moments omits imageUrl/imageUrlId
 * to use the configured game icon instead of a local-poster thumbnail override.
 * https://developers.weixin.qq.com/minigame/dev/api/share/wx.onShareTimeline.html
 */
export function configureWechatSharing(host: WechatShareHost = globalThis as WechatShareHost, imageUrl = 'share/friend.jpg'): void {
    const api = host.wx;
    if (!api || host.tt || typeof api.showShareMenu !== 'function') return;
    const state = installed.get(api) || { friend: false, timeline: false, timelineUnavailable: false, menu: '',
        friendTitle: titleRotation(WECHAT_SHARE_TITLES.friend), timelineTitle: titleRotation(WECHAT_SHARE_TITLES.timeline), imageUrl };
    state.imageUrl = imageUrl;
    installed.set(api, state);
    if (!state.friend && typeof api.onShareAppMessage === 'function') {
        try {
            api.onShareAppMessage(() => ({ title: state.friendTitle(), query: 'source=friend', imageUrl: state.imageUrl }));
            state.friend = true;
        } catch { /* Retry on the next scene. */ }
    }
    if (!state.timeline && !state.timelineUnavailable && typeof api.onShareTimeline === 'function') {
        try {
            if (!api.canIUse || api.canIUse('onShareTimeline')) {
                api.onShareTimeline(() => ({ title: state.timelineTitle(), query: 'source=timeline' }));
                state.timeline = true;
            }
            else state.timelineUnavailable = true;
        } catch { state.timelineUnavailable = true; }
    }
    const publish = (menus: ShareMenu[]): void => {
        const key = menus.join(',');
        if (!key || state.menu === key) return;
        state.menu = key;
        const fail = (): void => {
            if (state.menu !== key) return;
            state.menu = '';
            if (menus.includes('shareTimeline')) {
                state.timelineUnavailable = true;
                if (state.friend) publish(['shareAppMessage']);
            }
        };
        try { api.showShareMenu!({ menus, fail }); } catch { fail(); }
    };
    const menus: ShareMenu[] = [];
    if (state.friend) menus.push('shareAppMessage');
    if (state.timeline && !state.timelineUnavailable) menus.push('shareTimeline');
    publish(menus);
}
