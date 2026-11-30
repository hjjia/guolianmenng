import { _decorator, Component, Graphics, isValid, Node, tween, Tween, UIOpacity, Vec3 } from 'cc';
import { color, uiNode } from '../../GameUI';
import { paintOceanBubble } from './OceanBubbleLift';
const { ccclass } = _decorator;

/** Replay a recorded upward segment inside a bubble, then release the pearl on the upper bank. */
@ccclass('OceanBubbleRide')
export class OceanBubbleRide extends Component {
    private motion: Tween<Node> | null = null;
    private scaleMotion: Tween<Node> | null = null;
    private fadeMotion: Tween<UIOpacity> | null = null;
    private overlay: Node | null = null;
    private release: (() => void) | null = null;
    private lifting = false;
    play(points: Vec3[], lifts: number[]): Promise<void> {
        if (!this.node.activeInHierarchy || points.length < 2) return Promise.resolve();
        this.node.setPosition(points[0]);
        return new Promise(resolve => {
            this.release = resolve; let sequence = tween(this.node);
            for (let i = 1; i < points.length; i++) {
                if (lifts.includes(i)) {
                    sequence = sequence.call(() => this.enclose()).delay(.12)
                        .to(.55, { position:points[i] }, { easing:'sineInOut' })
                        .call(() => this.open()).delay(.12);
                } else sequence = sequence.to(Math.max(.06, .8/points.length), { position:points[i] });
            }
            this.motion = sequence.call(() => this.finish()).start();
        });
    }
    private enclose(): void {
        this.lifting = true;
        const bubble = uiNode('PearlLiftBubble', this.node, 110, 110); paintOceanBubble(bubble.addComponent(Graphics), 49);
        const wake = bubble.getComponent(Graphics)!; wake.strokeColor = color('#D8FFF5', 215); wake.lineWidth = 2;
        for (const [x,y,r] of [[-12,-56,5],[9,-68,4],[-7,-81,3]]) { wake.circle(x,y,r); wake.stroke(); }
        this.overlay = bubble;
    }
    private open(): void {
        this.lifting = false;
        if (!this.overlay) return;
        const bubble = this.overlay, opacity = bubble.addComponent(UIOpacity);
        this.scaleMotion = tween(bubble).to(.12, { scale:new Vec3(1.2,1.2,1) }).start();
        this.fadeMotion = tween(opacity).to(.12, { opacity:0 }).call(() => {
            if (isValid(bubble,true)) { bubble.active = false; bubble.destroy(); }
            if (this.overlay === bubble) this.overlay = null;
        }).start();
    }
    private finish(): void {
        this.motion?.stop(); this.scaleMotion?.stop(); this.fadeMotion?.stop();
        this.motion = this.scaleMotion = null; this.fadeMotion = null; this.lifting = false;
        if (this.overlay && isValid(this.overlay,true)) { this.overlay.active = false; this.overlay.destroy(); }
        this.overlay = null; const done = this.release; this.release = null; done?.();
    }
    protected onDisable(): void { this.finish(); }
}
