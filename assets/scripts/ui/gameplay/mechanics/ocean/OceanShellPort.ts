import { _decorator, Component, Graphics, isValid, Mask, Node, SpriteFrame, UIOpacity } from 'cc';
import { color, picture, uiNode } from '../../GameUI';
const { ccclass } = _decorator;
interface ShellLight { node: Node; opacity: UIOpacity; }

/** Two masked views of the original shell art share one hinge; the exit stays anchored. */
@ccclass('OceanShellPort')
export class OceanShellPort extends Component {
    private readonly size = 74;
    private time = 0;
    private elapsed = 0;
    private body: Node | null = null;
    private lid: Node | null = null;
    private bowl: Node | null = null;
    private glow: UIOpacity | null = null;
    private pending: Promise<void> | null = null;
    private resolve: (() => void) | null = null;
    private beacon: Node | null = null;
    private halo: ShellLight | null = null;
    private ripples: ShellLight[] = [];
    private motes: ShellLight[] = [];

    initialize(frame: SpriteFrame, awaitingPearl = true): void {
        this.createBeacon(awaitingPearl);
        const size = this.size, hinge = -6;
        this.body = uiNode('ShellVisual', this.node, size, size);
        this.lid = uiNode('ShellLid', this.body, size, size, 0, hinge);
        const lidClip = uiNode('LidClip', this.lid, size, size / 2 - hinge, 0, (size / 2 - hinge) / 2);
        lidClip.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        picture('OriginalLidArt', lidClip, frame, size, size, 0, -hinge - (size / 2 - hinge) / 2);
        const light = uiNode('ShellMouthLight', this.body, 65, 24, 0, hinge + 2), g = light.addComponent(Graphics);
        for (let r = 26; r >= 12; r -= 3) { g.fillColor = color('#FFF8CC', 22); g.ellipse(0, 0, r, r * .3); g.fill(); }
        this.glow = light.addComponent(UIOpacity); this.glow.opacity = 18;
        this.bowl = uiNode('ShellBowl', this.body, size, size / 2 + hinge, 0, (hinge - size / 2) / 2);
        this.bowl.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        picture('OriginalBowlArt', this.bowl, frame, size, size, 0, -(hinge - size / 2) / 2);
        light.setSiblingIndex(this.body.children.length - 1);
    }
    private createBeacon(awaitingPearl: boolean): void {
        this.beacon = uiNode('ExitBeacon', this.node, 124, 118); this.beacon.active = awaitingPearl;
        const halo = uiNode('ExitHalo', this.beacon, 132, 68, 0, -38), brush = halo.addComponent(Graphics);
        for (let r = 64; r >= 28; r -= 4) {
            brush.fillColor = color(r > 42 ? '#B9FFF1' : '#FFF1BC', 12); brush.ellipse(0, 0, r, r * .32); brush.fill();
        }
        this.halo = { node: halo, opacity: halo.addComponent(UIOpacity) };
        for (let i = 0; i < 2; i++) {
            const node = uiNode('ExitRipple_' + i, this.beacon, 112, 48, 0, -38), g = node.addComponent(Graphics);
            g.lineWidth = i ? 1.7 : 2.5; g.strokeColor = color(i ? '#BEFFF3' : '#FFDE84'); g.ellipse(0, 0, 33, 11); g.stroke();
            this.ripples.push({ node, opacity: node.addComponent(UIOpacity) });
        }
        for (let i = 0; i < 5; i++) {
            const node = uiNode('ExitMote_' + i, this.beacon, 10, 10), g = node.addComponent(Graphics);
            g.fillColor = color('#D1FFF6', 75); g.circle(0, 0, 4); g.fill();
            g.fillColor = color('#FFF6D2', 245); g.circle(0, 0, 1.8); g.fill();
            this.motes.push({ node, opacity: node.addComponent(UIOpacity) });
        }
        this.updateBeacon();
    }
    private updateBeacon(): void {
        if (!this.beacon?.active || !this.halo) return;
        const breath = .5 + .5 * Math.sin(this.time * 2.3);
        this.halo.opacity.opacity = Math.round(185 + breath * 65);
        this.halo.node.setScale(.96 + breath * .07, .96 + breath * .07, 1);
        this.ripples.forEach((ring, i) => {
            const phase = (this.time / 2.2 + i * .5) % 1, size = .8 + phase * .85;
            ring.node.setScale(size, size, 1); ring.opacity.opacity = Math.round(185 * (1 - phase) * (1 - phase));
        });
        this.motes.forEach((mote, i) => {
            const phase = (this.time / 2.4 + i / this.motes.length) % 1;
            const side = i % 2 ? -1 : 1;
            mote.node.setPosition(side * (13 + i * 3) * (1 - phase), 55 - phase * 61, 0);
            mote.opacity.opacity = Math.round(Math.sin(phase * Math.PI) * 225);
            const size = .95 - phase * .4; mote.node.setScale(size, size, 1);
        });
    }
    receive(): Promise<void> {
        if (!this.node.activeInHierarchy || !this.lid) return Promise.resolve();
        if (this.pending) return this.pending;
        this.setBodyScale(1);
        this.elapsed = 0;
        this.pending = new Promise(resolve => { this.resolve = resolve; });
        return this.pending;
    }
    protected update(dt: number): void {
        if (!this.lid || !this.bowl || !this.glow) return;
        this.time += dt;
        this.updateBeacon();
        if (!this.pending) {
            const amplitude = this.beacon?.active ? .06 : 0;
            this.setBodyScale(1 + Math.sin(this.time * Math.PI * 2 / 2.6) * amplitude);
            this.lid.setScale(1, 1 + Math.sin(this.time * 1.65) * .025, 1);
            this.glow.opacity = Math.round(17 + Math.sin(this.time * 1.65) * 9);
            return;
        }
        this.elapsed += dt; const t = this.elapsed;
        const smooth = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
        const height = t < .16 ? 1 + .1 * smooth(t / .16)
            : t < .4 ? 1.1 - 1.03 * smooth((t - .16) / .24)
            : t < .51 ? .07 : .07 + .93 * smooth((t - .51) / .37);
        this.lid.setScale(1, height, 1);
        const pulse = Math.sin(Math.min(1, t / .88) * Math.PI);
        this.bowl.setScale(1 + pulse * .035, 1 - pulse * .025, 1);
        this.glow.opacity = Math.round(18 + pulse * 210);
        if (t >= .88) this.finish();
    }
    private setBodyScale(scale: number): void {
        if (!this.body || !isValid(this.body, true)) return;
        this.body.setScale(scale, scale, 1);
        // Compensate around the bottom edge so breathing never lifts the exit off its landing.
        this.body.setPosition(0, (scale - 1) * this.size / 2, 0);
    }
    private finish(): void {
        this.setBodyScale(1);
        if (this.lid && isValid(this.lid, true)) this.lid.setScale(1, 1, 1);
        if (this.bowl && isValid(this.bowl, true)) this.bowl.setScale(1, 1, 1);
        if (this.glow && isValid(this.glow, true)) this.glow.opacity = 18;
        const done = this.resolve; this.resolve = null; this.pending = null; done?.();
    }
    protected onDisable(): void { this.finish(); }
    protected onDestroy(): void { this.finish(); }
}
