import { _decorator, Animation, AnimationClip, CCObject, Component, instantiate, isValid, Node, Prefab } from 'cc';
import { EDITOR } from 'cc/env';

const { ccclass, property, executeInEditMode } = _decorator;

/** State and lifecycle only; artwork, palette and motion are authored Cocos assets. */
@ccclass('GardenCurrentEffect')
@executeInEditMode
export class GardenCurrentEffect extends Component {
    @property(Node) visualRoot: Node | null = null;
    @property(Animation) animation: Animation | null = null;
    @property({type:[Prefab],tooltip:'按关卡主题排列的原生光效模板。'}) themeEffects: Prefab[] = [];
    @property(AnimationClip) idleClip: AnimationClip | null = null;
    @property(AnimationClip) completionClip: AnimationClip | null = null;
    @property theme = 0;
    private visual: Node | null = null;
    private boundTheme = -1;
    private identity = -1;
    private current = false;
    private completing = false;
    private readonly finished = (): void => {
        this.completing = false;
        if (this.current) this.playIdle(); else this.node.active = false;
    };
    setCurrent(current: boolean, theme: number, identity = 0): void {
        const changed = identity !== this.identity;
        if (changed) { this.identity = identity; this.completing = false; this.animation?.off(Animation.EventType.FINISHED,this.finished,this); }
        this.theme = theme; this.current = current;
        if (!current && !this.completing) { this.node.active = false; return; }
        this.node.active = true; this.bindTheme();
        if (current && !this.completing && (changed || !this.animation?.getState(this.idleClip!.name)?.isPlaying)) this.playIdle();
    }
    playCompletion(): void {
        this.node.active = true; this.bindTheme();
        if (!this.animation || !this.completionClip) throw new Error('关卡光效缺少完成动画绑定。');
        this.completing = true;
        this.animation.off(Animation.EventType.FINISHED,this.finished,this);
        this.animation.once(Animation.EventType.FINISHED,this.finished,this);
        this.animation.play(this.completionClip.name);
    }
    private playIdle(): void {
        if (!this.animation || !this.idleClip) throw new Error('关卡光效缺少常驻动画绑定。');
        this.animation.play(this.idleClip.name);
    }
    private bindTheme(): void {
        if (this.boundTheme === this.theme && this.visual && isValid(this.visual,true)) return;
        const prefab = this.themeEffects[this.theme];
        if (!prefab || !this.visualRoot) throw new Error('关卡光效主题模板未绑定。');
        if(this.visual){this.visual.active=false;this.visual.removeFromParent();this.visual.destroy();}
        this.visual = instantiate(prefab); this.visual.parent = this.visualRoot;
        if (EDITOR) this.visual.hideFlags |= CCObject.Flags.DontSave | CCObject.Flags.LockedInEditor;
        this.boundTheme = this.theme;
    }
    protected onDisable(): void {
        this.animation?.off(Animation.EventType.FINISHED,this.finished,this);
        this.completing = false;
    }
    protected onDestroy(): void { this.visual?.destroy(); }
}
