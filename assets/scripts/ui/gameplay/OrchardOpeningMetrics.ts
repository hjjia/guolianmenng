import type { ActiveRun } from '../../gameplay/application/LocalPlaySession';
import { sys } from 'cc';

type OpeningStep = 'map' | 'start' | 'ready' | 'link_1' | 'link_2' | 'first_six' | 'special_used' | 'win' | 'loss' | 'level_2';
interface OpeningVisit { started: number; sent: OpeningStep[]; }
interface WechatEvents { reportEvent?(event: string, data: Record<string, string | number>): void; }
const key = 'guolianmeng.metrics.orchard-opening.v2';

/** Enrol a fresh installation on the first orchard map. Re-entry and resumed turns
 * cannot count the same player twice. Reporting never gates gameplay or login. */
export function reportOrchardOpening(step: OpeningStep): void {
    const wx = (globalThis as unknown as { wx?: WechatEvents }).wx;
    if (!wx?.reportEvent) return;
    try {
        const raw = sys.localStorage.getItem(key);
        if (!raw && step !== 'map') return;
        const visit: OpeningVisit = raw ? JSON.parse(raw) : { started: Date.now(), sent: [] };
        if (visit.sent.includes(step)) return;
        wx.reportEvent('orchard_opening', { step, edition: 'orchard_v2', elapsed_ms: Math.max(0, Date.now() - visit.started) });
        visit.sent.push(step);
        sys.localStorage.setItem(key, JSON.stringify(visit));
    } catch { /* Platform analytics is optional and independent of the player's archive. */ }
}

/** Count resolved orchard attempts, including retries. The harvest stores its spare steps before conversion. */
export function reportOrchardBalance(run: ActiveRun): void {
    const match = /^fruit\.intro\.0(0[4-9]|10)$/.exec(run.context.levelId);
    const wx = (globalThis as unknown as { wx?: WechatEvents }).wx;
    if (!match || !run.settlement || !wx?.reportEvent) return;
    const storageKey = 'guolianmeng.metrics.balance.v2.' + run.context.levelId;
    try {
        if (sys.localStorage.getItem(storageKey) === run.context.runId) return;
        wx.reportEvent('orchard_balance', { edition: 'orchard_v2', stage: Number(match[1]), outcome: run.settlement.outcome,
            steps_left: run.board.victoryBonus?.spentSteps ?? run.board.steps,
            used_tool: Number(run.hintSequence + run.boostersUsed.hammer + run.boostersUsed.shuffle > 0),
            continued: Number(!!run.continuationAd) });
        sys.localStorage.setItem(storageKey, run.context.runId);
    } catch { /* Analytics never blocks settlement. */ }
}
