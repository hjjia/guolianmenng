import { _decorator, Component, Graphics, isValid, Node, UIOpacity, Vec3 } from 'cc';
import { color, uiNode } from '../../GameUI';
import { pearlSparkle } from './OceanPearlGlow';
const { ccclass } = _decorator;
interface Light { node: Node; opacity: UIOpacity; }

/** Short presentation-only landing. Disabling/destroying the scene always releases its waiter. */
@ccclass('OceanPearlArrival')
export class OceanPearlArrival extends Component {
    private time = 0;
    private actor: Node | null = null;
    private origin = new Vec3();
    private baseScale = new Vec3(1, 1, 1);
    private actorOpacity: UIOpacity | null = null;
    private rings: Light[] = [];
    private drops: Light[] = [];
    private resolve: (() => void) | null = null;
    private finished = false;
    play(actor: Node): Promise<void> {
        this.actor = actor; this.origin = actor.position.clone(); this.baseScale = actor.scale.clone();
        this.actorOpacity = actor.getComponent(UIOpacity) || actor.addComponent(UIOpacity);
        for (let i = 0; i < 2; i++) {
            const ring = uiNode('PearlArrivalRing_' + i, this.node, 100, 70), g = ring.addComponent(Graphics);
            g.lineWidth = 3; g.strokeColor = color(i ? '#FFE7A1' : '#DEFFF9'); g.ellipse(0, 0, 25, 10); g.stroke();
            this.rings.push({ node: ring, opacity: ring.addComponent(UIOpacity) });
        }
        for (let i = 0; i < 7; i++) this.drops.push(pearlSparkle(this.node, 'PearlArrivalSparkle_' + i, i % 3 ? 3 : 5, i % 2 ? '#E3FFF9' : '#FFF4CE'));
        return new Promise(resolve => { this.resolve = resolve; });
    }
    protected update(dt: number): void {
        if (!this.actor || !this.resolve) return;
        if (!isValid(this.actor, true)) { this.finish(false); return; }
        this.time += dt; const u = Math.min(1, this.time / .58), sink = Math.min(1, this.time / .22);
        const ease = 1 - (1 - sink) * (1 - sink);
        this.actor.setPosition(this.origin.x, this.origin.y - 29 * ease, this.origin.z);
        const scale = 1 - ease * .92;
        this.actor.setScale(this.baseScale.x * scale, this.baseScale.y * scale, this.baseScale.z);
        this.actorOpacity!.opacity = Math.round(255 * (1 - sink));
        this.rings.forEach((ring, i) => {
            const t = (this.time - i * .1) / .48; ring.node.active = t >= 0 && t <= 1;
            if (!ring.node.active) return;
            ring.node.setScale(.7 + t * 1.5, .7 + t * 1.5, 1); ring.opacity.opacity = Math.round(230 * (1 - t) * (1 - t));
        });
        this.drops.forEach((drop, i) => {
            const angle = Math.PI * (.1 + i * .8 / 6), spread = 5 + u * 43;
            drop.node.setPosition(Math.cos(angle) * spread, Math.sin(angle) * spread - 21 * u * u, 0);
            drop.opacity.opacity = Math.round(245 * (1 - u)); const size = 1 - u * .45; drop.node.setScale(size, size, 1);
        });
        if (u >= 1) this.finish(true);
    }
    private finish(completed: boolean): void {
        if (this.finished) return; this.finished = true;
        if (this.actor && isValid(this.actor, true)) {
            if (completed) this.actor.active = false;
            else { this.actor.setPosition(this.origin); this.actor.setScale(this.baseScale); if (this.actorOpacity) this.actorOpacity.opacity = 255; }
        }
        const done = this.resolve; this.resolve = null; done?.();
    }
    protected onDisable(): void { this.finish(false); }
    protected onDestroy(): void { this.finish(false); }
}

export async function playPearlArrival(actor: Node, parent: Node): Promise<void> {
    if (!isValid(actor, true) || !isValid(parent, true)) return;
    const effect = uiNode('PearlArrival_' + actor.name, parent, 140, 110, actor.position.x, actor.position.y - 29);
    try { await effect.addComponent(OceanPearlArrival).play(actor); }
    finally { if (isValid(effect, true)) { effect.active = false; effect.removeFromParent(); effect.destroy(); } }
}
