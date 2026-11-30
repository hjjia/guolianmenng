import { _decorator, assetManager, AudioClip, AudioSource, Component, director, Game, game, input, Input, isValid, Node } from 'cc';

const { ccclass } = _decorator;
interface WechatAudioFocus {
    onAudioInterruptionBegin?(listener: () => void): void;
    offAudioInterruptionBegin?(listener: () => void): void;
    onAudioInterruptionEnd?(listener: () => void): void;
    offAudioInterruptionEnd?(listener: () => void): void;
}

/** One continuous music loop across the adventure scenes; settings also control battle effects. */
@ccclass('AdventureMusic')
export class AdventureMusic extends Component {
    private static instance: AdventureMusic | null = null;
    private static adHolds = 0;
    private source!: AudioSource;
    private wanted = false;
    private hidden = false;
    private loading = false;
    private requested = false;
    private requestedAt = 0;
    private startedOnce = false;
    private interrupted = false;
    private native: WechatAudioFocus | null = null;
    private readonly started = (): void => {
        this.requested = false; this.startedOnce = true;
        // A queued play may finish after mute, hide or an ad acquired audio focus.
        if (!this.canPlay()) this.source.pause();
    };
    private readonly ended = (): void => { this.requested = false; this.resumeSoon(); };
    private readonly check = (): void => { this.play(); };
    private readonly recover = (): void => { this.play(); };
    private readonly interruptionBegin = (): void => { this.interrupted = true; this.pause(); };
    private readonly interruptionEnd = (): void => { this.interrupted = false; this.resumeSoon(); };

    static configure(enabled: boolean): void {
        let music = this.instance;
        if (!music || !isValid(music, true)) {
            const scene = director.getScene();
            if (!scene) return;
            const node = new Node('AdventureMusic');
            scene.addChild(node);
            director.addPersistRootNode(node);
            music = node.addComponent(AdventureMusic);
            this.instance = music;
        }
        music.setEnabled(enabled);
    }

    /** Every ad owns one release token; overlapping operations cannot resume music early. */
    static suspendForAd(): () => void {
        this.adHolds++; this.instance?.pause();
        let released = false;
        return () => {
            if (released) return;
            released = true; this.adHolds--;
            if (!this.adHolds) this.instance?.resumeSoon();
        };
    }

    onLoad(): void {
        this.source = this.node.addComponent(AudioSource);
        this.source.playOnAwake = false;
        this.source.loop = true;
        this.source.volume = 0.2;
        this.node.on(AudioSource.EventType.STARTED, this.started, this);
        this.node.on(AudioSource.EventType.ENDED, this.ended, this);
        game.on(Game.EVENT_HIDE, this.hide, this);
        game.on(Game.EVENT_SHOW, this.show, this);
        input.on(Input.EventType.TOUCH_END, this.check, this);
        const host = globalThis as unknown as { wx?: WechatAudioFocus; tt?: unknown };
        this.native = host.tt ? null : host.wx || null;
        try { this.native?.onAudioInterruptionBegin?.(this.interruptionBegin); } catch { /* Older SDKs retain game visibility recovery. */ }
        try { this.native?.onAudioInterruptionEnd?.(this.interruptionEnd); } catch { /* Older SDKs retain game visibility recovery. */ }
        // A single state check per second; never replay a healthy loop or allocate per frame.
        this.schedule(this.check, 1);
    }

    private setEnabled(enabled: boolean): void {
        this.wanted = enabled;
        if (!enabled) {
            this.pause();
            return;
        }
        if (this.source.clip) { this.play(); return; }
        if (this.loading) return;
        this.loading = true;
        // The background music bundle can arrive after the launch scene is visible.
        assetManager.loadBundle('resources', (bundleError, bundle) => {
            if (!isValid(this, true)) return;
            if (bundleError || !bundle) {
                this.loading = false;
                console.warn('[AdventureMusic] 背景音乐暂时无法加载。', bundleError);
                return;
            }
            bundle.load('audio/music/bgm', AudioClip, (error, clip) => {
                if (!isValid(this, true)) return;
                this.loading = false;
                if (error) { console.warn('[AdventureMusic] 背景音乐暂时无法加载。', error); return; }
                this.source.clip = clip;
                this.play();
            });
        });
    }

    private canPlay(): boolean { return this.wanted && !this.hidden && !this.interrupted && !AdventureMusic.adHolds; }
    private play(): void {
        if (!isValid(this, true) || !this.canPlay() || !this.source.clip) return;
        if (this.source.playing) { this.requested = false; return; }
        // Initial browser autoplay can await a gesture indefinitely. Later failed recoveries retry slowly.
        if (this.requested && (!this.startedOnce || Date.now() - this.requestedAt < 3000)) return;
        this.requested = true; this.requestedAt = Date.now();
        // Cocos defers browser autoplay until the first user gesture when required.
        try { this.source.play(); } catch { this.requested = false; }
    }
    private pause(): void { this.source?.pause(); this.requested = false; }
    private resumeSoon(): void {
        this.unschedule(this.recover);
        // Let the platform/engine finish recovering audio focus before checking actual playback.
        this.scheduleOnce(this.recover, .1);
    }
    private hide(): void { this.hidden = true; this.pause(); }
    private show(): void { this.hidden = false; this.resumeSoon(); }

    onDestroy(): void {
        game.off(Game.EVENT_HIDE, this.hide, this);
        game.off(Game.EVENT_SHOW, this.show, this);
        input.off(Input.EventType.TOUCH_END, this.check, this);
        this.node.off(AudioSource.EventType.STARTED, this.started, this);
        this.node.off(AudioSource.EventType.ENDED, this.ended, this);
        this.unschedule(this.check); this.unschedule(this.recover);
        try { this.native?.offAudioInterruptionBegin?.(this.interruptionBegin); } catch { /* SDK teardown. */ }
        try { this.native?.offAudioInterruptionEnd?.(this.interruptionEnd); } catch { /* SDK teardown. */ }
        if (AdventureMusic.instance === this) AdventureMusic.instance = null;
    }
}
