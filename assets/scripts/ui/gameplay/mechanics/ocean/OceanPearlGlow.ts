import { _decorator, Component, Graphics, Node, UIOpacity, Vec3 } from 'cc';
import { color, uiNode } from '../../GameUI';
const { ccclass } = _decorator;
interface Light { node: Node; opacity: UIOpacity; }

export function pearlSparkle(parent: Node, name: string, radius: number, ink: string): Light {
    const node = uiNode(name, parent, radius * 2, radius * 2), g = node.addComponent(Graphics);
    g.fillColor = color(ink); g.moveTo(0, radius); g.lineTo(radius * .24, radius * .24);
    g.lineTo(radius, 0); g.lineTo(radius * .24, -radius * .24); g.lineTo(0, -radius);
    g.lineTo(-radius * .24, -radius * .24); g.lineTo(-radius, 0); g.lineTo(-radius * .24, radius * .24); g.close(); g.fill();
    return { node, opacity: node.addComponent(UIOpacity) };
}

/** Idle and movement accents affect children only; the cargo root remains the gravity anchor. */
@ccclass('OceanPearlGlow')
export class OceanPearlGlow extends Component {
    private time = 0;
    private visual: Node | null = null;
    private aura: Light | null = null;
    private glints: Light[] = [];
    private trail: Light[] = [];
    private previous: Vec3 | null = null;
    private samples: { point: Vec3; age: number }[] = [];

    initialize(visual: Node): void {
        this.visual = visual;
        const halo = uiNode('PearlAura', this.node, 112, 112), g = halo.addComponent(Graphics);
        for (let r = 53; r >= 35; r -= 3) { g.fillColor = color('#FFF5D6', 8); g.circle(0, 0, r); g.fill(); }
        g.lineWidth = 1.5; g.strokeColor = color('#D7FFF8', 140); g.ellipse(0, -26, 43, 11); g.stroke();
        halo.setSiblingIndex(0); this.aura = { node: halo, opacity: halo.addComponent(UIOpacity) };
        this.glints = [pearlSparkle(this.node, 'PearlGlint_0', 6, '#FFF7D9'), pearlSparkle(this.node, 'PearlGlint_1', 4.5, '#E8FFFF')];
        for (let i = 0; i < 7; i++) {
            const node = uiNode('PearlTrail_' + i, this.node, 10, 10), brush = node.addComponent(Graphics);
            brush.fillColor = color('#D8FFF7', 65); brush.circle(0, 0, 5); brush.fill();
            brush.fillColor = color('#FFF8DB', 220); brush.circle(0, 0, 2.2); brush.fill();
            node.active = false; node.setSiblingIndex(0); this.trail.push({ node, opacity: node.addComponent(UIOpacity) });
        }
    }
    protected update(dt: number): void {
        if (!this.visual || !this.aura) return;
        this.time += dt; const breath = Math.sin(this.time * 2.7);
        this.visual.setScale(1.035 + breath * .025, 1.035 + breath * .025, 1);
        this.visual.setPosition(0, Math.sin(this.time * 2) * 2, 0);
        this.aura.node.setScale(1.02 + breath * .04, 1.02 + breath * .04, 1);
        this.aura.opacity.opacity = Math.round(165 + breath * 45);
        this.glints.forEach((light, i) => {
            const angle = this.time * .65 + i * Math.PI + .7;
            light.node.setPosition(Math.cos(angle) * 41, Math.sin(angle) * 37, 0);
            const pulse = .8 + Math.sin(this.time * 3.1 + i * 2) * .2;
            light.node.setScale(pulse, pulse, 1); light.opacity.opacity = Math.round(165 + pulse * 70);
        });
        this.samples.forEach(p => p.age += dt);
        const point = this.node.position;
        if (this.previous && (Math.abs(point.x - this.previous.x) + Math.abs(point.y - this.previous.y) > .4)) {
            this.samples.unshift({ point: this.previous, age: 0 }); if (this.samples.length > 7) this.samples.pop();
        }
        this.previous = point.clone();
        this.trail.forEach((light, i) => {
            const sample = this.samples[i]; light.node.active = !!sample && sample.age < .26;
            if (!light.node.active || !sample) return;
            light.node.setPosition(sample.point.x - point.x, sample.point.y - point.y, 0);
            light.opacity.opacity = Math.round(210 * (1 - sample.age / .26));
            const scale = 1 - sample.age * 2; light.node.setScale(scale, scale, 1);
        });
    }
}
