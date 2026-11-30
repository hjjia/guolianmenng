interface WechatVibrationOptions {
    type?: 'medium';
    success?: () => void;
    fail: (error?: { errMsg?: string }) => void;
}

interface WechatVibration { vibrateShort?: (options: WechatVibrationOptions) => void }

export interface HapticHost {
    wx?: WechatVibration;
    GameGlobal?: { wx?: WechatVibration };
    navigator?: { vibrate?: (milliseconds: number) => boolean };
}

// WeChat also injects wx as a native binding in separate script contexts.
declare const wx: WechatVibration | undefined;
const device = globalThis as unknown as HapticHost;

/** Optional tactile feedback for real input only; unavailable hardware never interrupts a move. */
export class TouchHaptics {
    private lastPulse = -Infinity;
    private enabled = false;
    private supportsStyle = true;
    private failureReported = false;
    constructor(private readonly host: HapticHost = device,
        private readonly clock: () => number = () => Date.now()) { }

    private readonly notifyFailure = (error?: unknown): void => {
        if (this.failureReported) return;
        this.failureReported = true;
        if (error) console.warn('[TouchHaptics] 短震动调用失败', error);
    };

    pulse(enabled: boolean, result?: (accepted: boolean, error?: unknown) => void): boolean {
        this.enabled = enabled;
        if (!enabled) return false;
        const now = this.clock();
        if (now - this.lastPulse < 45) return false;
        const fail = (error?: unknown) => { this.notifyFailure(error); result?.(false, error); };
        try {
            const native = this.host === device && typeof wx !== 'undefined' ? wx : this.host.wx;
            const api = typeof native?.vibrateShort === 'function' ? native : this.host.GameGlobal?.wx;
            if (typeof api?.vibrateShort === 'function') {
                this.lastPulse = now;
                const plain: WechatVibrationOptions = { fail, success: result && (() => result(true)) };
                if (!this.supportsStyle) api.vibrateShort(plain);
                else api.vibrateShort({ ...plain, type: 'medium', fail: error => {
                    if (!error?.errMsg?.includes('style is not support')) { fail(error); return; }
                    this.supportsStyle = false;
                    if (!this.enabled || this.lastPulse !== now) return;
                    try { api.vibrateShort!(plain); } catch (failure) { fail(failure); }
                } });
                return true;
            }
            if (typeof this.host.navigator?.vibrate === 'function') {
                this.lastPulse = now;
                const accepted = this.host.navigator.vibrate(20);
                result?.(accepted);
                return accepted;
            }
            result?.(false, 'no vibration API');
        } catch (error) { fail(error); }
        return false;
    }
}

export const touchHaptics = new TouchHaptics();
