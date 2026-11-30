import { game, Game, sys } from 'cc';
import { AdAnalyticsClient } from '../../gameplay/platform/gameapi/ads';
import { deviceOS } from '../../gameplay/platform/gameapi/activity';
import { operationID } from '../../gameplay/platform/gameapi/state';
import type { AccountClient } from '../../gameplay/platform/gameapi/client';
import type { RewardedAdAnalytics } from '../../gameplay/application/RewardedAds';

let account: AccountClient | undefined, client: AdAnalyticsClient | undefined;
let visible = true, running = false, delay = 5000;
let timer: ReturnType<typeof setTimeout> | undefined;
function cancel(): void { if (timer !== undefined) clearTimeout(timer); timer = undefined; }
function schedule(wait: number): void {
    if (!visible || timer !== undefined || !client || !account?.hasCredentials()) return;
    timer = setTimeout(() => { timer = undefined; void flush(); }, wait);
}
async function flush(): Promise<void> {
    if (running || !visible || !client || !account?.hasCredentials()) return;
    const current = client;
    running = true;
    try { await current.flush(); delay = 5000; if (current === client && current.pending()) schedule(250); }
    catch { if (current === client) { schedule(delay); delay = Math.min(delay * 2, 60000); } }
    finally { running = false; if (current !== client) schedule(2000); }
}
function hide(): void { visible = false; cancel(); }
function show(): void { visible = true; schedule(2000); }
/** Observers retain their starting owner, so an account switch cannot reattribute an in-flight video. */
export const gameAdAnalytics: RewardedAdAnalytics = {
    start(placement, entry, provider) {
        const current = client, owner = account?.current()?.player.id, attemptId = operationID();
        const entryKey = entry.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
        const recorded = new Set<string>();
        return { record(kind, errorCode) {
            if (!current || !owner || current !== client || account?.current()?.player.id !== owner || recorded.has(kind)) return;
            try {
                current.capture({ attemptId, kind, placement, entry: /^[a-z][a-z0-9_-]{1,31}$/.test(entryKey) ? entryKey : 'unknown', provider, errorCode });
                recorded.add(kind); schedule(2000);
            } catch { /* Preserve gameplay and the existing journal if persistence is unavailable. */ }
        } };
    },
};
export function installGameAdAnalytics(value: AccountClient, foreground: boolean): void {
    if (account === value) { visible = foreground; if (!visible) cancel(); else schedule(2000); return; }
    stopGameAdAnalytics();
    account = value; visible = foreground;
    const version = value.config.clientVersion || 'unknown';
    client = new AdAnalyticsClient(value, sys.localStorage, { os: deviceOS(String(sys.os)), clientVersion: /^[A-Za-z0-9._+-]{1,40}$/.test(version) ? version : 'unknown' });
    game.on(Game.EVENT_HIDE, hide); game.on(Game.EVENT_SHOW, show);
    schedule(2000);
}
export function stopGameAdAnalytics(): void {
    cancel(); game.off(Game.EVENT_HIDE, hide); game.off(Game.EVENT_SHOW, show);
    account = undefined; client = undefined;
}
