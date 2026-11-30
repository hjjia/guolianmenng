import { game, Game, sys } from 'cc';
import { ActivityClient, deviceOS } from '../../gameplay/platform/gameapi/activity';
import type { AccountClient } from '../../gameplay/platform/gameapi/client';

let account: AccountClient | undefined;
let activity: ActivityClient | undefined;
let gameplay = false, visible = true, recorded = false, running = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let rolloverTimer: ReturnType<typeof setTimeout> | undefined;
let delay = 5000;

function cancelRollover(): void { if (rolloverTimer !== undefined) clearTimeout(rolloverTimer); rolloverTimer = undefined; }
function cancelTimer(): void { if (timer !== undefined) clearTimeout(timer); timer = undefined; cancelRollover(); }
function armRollover(): void {
    cancelRollover();
    if (!visible || !gameplay || !activity || !account?.hasCredentials()) return;
    const wait = activity.nextBusinessDayDelay();
    if (wait === undefined) return;
    rolloverTimer = setTimeout(() => {
        rolloverTimer = undefined;
        if (!visible || !gameplay || !activity || !account?.hasCredentials()) return;
        try { activity.active(); schedule(0); } catch { /* Analytics cannot interrupt gameplay. */ }
    }, Math.max(1000, wait));
}
function schedule(wait: number): void {
    if (!visible || timer !== undefined || !activity || !account?.hasCredentials()) return;
    timer = setTimeout(() => { timer = undefined; void flush(); }, wait);
}
async function flush(): Promise<void> {
    if (running || !visible || !activity || !account?.hasCredentials()) return;
    const current = activity;
    running = true;
    try {
        await current.flush(); delay = 5000;
        if (current === activity) {
            if (current.pending()) schedule(250);
            else if (visible && gameplay && current.needsDayActivity()) { current.active(); schedule(0); }
            else armRollover();
        }
    } catch {
        // Analysis delivery never changes the success of login or a game transaction.
        if (current === activity) { schedule(delay); delay = Math.min(delay * 2, 60000); }
    } finally { running = false; if (current !== activity && visible) observeEntry(); }
}
function observeEntry(): void {
    if (!gameplay || !visible || !activity || !account?.hasCredentials()) return;
    try { if (!recorded) { activity.enter(); recorded = true; } schedule(0); } catch { /* Keep a corrupt analysis journal intact; gameplay still works. */ }
}
function hide(): void { visible = false; recorded = false; cancelTimer(); }
function show(): void { visible = true; observeEntry(); }

export function installGameActivity(client: AccountClient, foreground: boolean): void {
    if (account === client) { visible = foreground; if (!visible) cancelTimer(); observeEntry(); return; }
    stopGameActivity();
    account = client;
    const version = client.config.clientVersion || 'unknown';
    activity = new ActivityClient(client, sys.localStorage, { os: deviceOS(String(sys.os)), clientVersion: /^[A-Za-z0-9._+-]{1,40}$/.test(version) ? version : 'unknown' });
    visible = foreground;
    game.on(Game.EVENT_HIDE, hide); game.on(Game.EVENT_SHOW, show);
    observeEntry();
}
/** Called only after SceneNavigation has loaded the actual destination scene. */
export function recordGameplayScene(scene: string): void {
    gameplay = scene !== 'Launch';
    if (!gameplay) { recorded = false; cancelRollover(); }
    observeEntry();
}
export function stopGameActivity(): void {
    cancelTimer(); game.off(Game.EVENT_HIDE, hide); game.off(Game.EVENT_SHOW, show);
    account = undefined; activity = undefined; recorded = false;
}
