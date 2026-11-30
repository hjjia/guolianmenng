/** Shared gameplay policy. Platforms only report ad completion; they never alter this state. */
export const STAMINA = { maximum: 5, recoveryMs: 30 * 60 * 1000, protectedClears: 8, adLives: 1, dailyAds: 5, continueSteps: 3 } as const;
export interface StaminaState { version: 1; lives: number; recoveryAt: number; lastAt: number; }
export const natural = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
export function validStamina(s: StaminaState | undefined): boolean {
    return s === undefined || !!s && s.version === 1 && natural(s.lives) && s.lives <= STAMINA.maximum
        && natural(s.recoveryAt) && natural(s.lastAt) && s.recoveryAt <= s.lastAt;
}
export function syncStamina(s: StaminaState | undefined, now: number): StaminaState {
    if (!natural(now)) throw new Error('体力时间无效。');
    if (!s) return { version: 1, lives: STAMINA.maximum, recoveryAt: now, lastAt: now };
    const at = Math.max(s.lastAt, now); s.lastAt = at;
    if (s.lives < STAMINA.maximum) {
        const recovered = Math.floor((at - s.recoveryAt) / STAMINA.recoveryMs);
        s.lives = Math.min(STAMINA.maximum, s.lives + recovered); s.recoveryAt += recovered * STAMINA.recoveryMs;
    }
    if (s.lives === STAMINA.maximum) s.recoveryAt = at;
    return s;
}
export function spendLife(s: StaminaState): void {
    if (s.lives === STAMINA.maximum) s.recoveryAt = s.lastAt;
    s.lives = Math.max(0, s.lives - 1);
}
