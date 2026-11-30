import { _decorator, Component, Graphics, Label, Node, SpriteFrame, tween, Tween, UIOpacity, UITransform, Vec3 } from 'cc';
import type { OceanBubbleGuide } from '../../../../gameplay/mechanics/ocean/OceanBubbleGuide';
import type { GameLanguage } from '../../GameText';
import { color, containedPicture, outlined, text, uiNode } from '../../GameUI';
const { ccclass } = _decorator;

export function paintOceanBubble(g: Graphics, radius: number): void {
    g.clear(); g.fillColor = color('#B7F7EE', 18); g.strokeColor = color('#BCFFF1', 220); g.lineWidth = 2.5;
    g.circle(0, 0, radius); g.fill(); g.stroke();
    g.strokeColor = color('#FFEDB5', 190); g.lineWidth = 1.2; g.arc(0, 0, radius + 2, -.9, .7, false); g.stroke();
    g.strokeColor = color('#FFFFFF', 235); g.lineWidth = 3; g.arc(0, 0, radius - 5, 1.7, 2.7, false); g.stroke();
    g.fillColor = color('#FFFFFF', 225); g.ellipse(-radius * .35, radius * .52, 4, 2.5); g.fill();
}

/** A visible reservoir, real landing highlight and per-clear feedback explain the conch. */
@ccclass('OceanBubbleLift')
export class OceanBubbleLift extends Component {
    private time = 0;
    private model!: OceanBubbleGuide;
    private source!: Vec3;
    private delta!: Vec3;
    private language: GameLanguage = 'zh';
    private body!: Node;
    private bodyOpacity!: UIOpacity;
    private landing!: Node;
    private landingOpacity!: UIOpacity;
    private pips!: Graphics;
    private caption!: Label;
    private air: Array<{ node: Node; opacity: UIOpacity }> = [];
    private motes: Node[] = [];
    private motion: Tween<{ t: number }> | null = null;
    private pending: (() => void) | null = null;
    private pulse = 1;

    initialize(model: OceanBubbleGuide, source: Vec3, delta: Vec3, conch: SpriteFrame, language: GameLanguage): void {
        this.model = { ...model }; this.source = source.clone(); this.delta = delta.clone(); this.language = language;
        this.body = uiNode('LiftReservoir', this.node, 100, 100); this.bodyOpacity = this.body.addComponent(UIOpacity);
        paintOceanBubble(this.body.addComponent(Graphics), 44);
        containedPicture('BubbleConch', this.node, conch, 70, 70, 0, -27);
        this.pips = uiNode('LiftChargeLights', this.node, 70, 24, 0, -44).addComponent(Graphics);
        this.landing = uiNode('LiftLanding', this.node, 100, 100, delta.x, delta.y); this.landingOpacity = this.landing.addComponent(UIOpacity);
        const halo = this.landing.addComponent(Graphics); halo.fillColor = color('#E1FFF1', 10); halo.strokeColor = color('#E9FFD1'); halo.lineWidth = 5;
        halo.roundRect(-45, -45, 90, 90, 20); halo.fill(); halo.stroke();
        halo.strokeColor = color('#F9DB8D', 200); halo.lineWidth = 1.3; halo.roundRect(-48, -48, 96, 96, 22); halo.stroke();
        for (const [x,y] of [[-43,-43],[-43,43],[43,-43],[43,43]]) {
            halo.fillColor = color('#FFF0AE'); halo.circle(x,y,5); halo.fill();
            halo.fillColor = color('#FFFFFF'); halo.circle(x-1,y+1.5,2); halo.fill();
        }
        this.caption = outlined(text('LiftInstruction', this.node, '', delta.x / 2, delta.y / 2, 20, 142, '#21566B'), '#F0FFF8', 2);
        this.caption.node.getComponent(UITransform)!.setContentSize(142, 56);
        for (let i = 0; i < 5; i++) {
            const node = uiNode('LiftBubble_' + i, this.node, 18, 18), g = node.addComponent(Graphics);
            g.lineWidth = 1.8; g.strokeColor = color('#D7FFF5', 225); g.circle(0, 0, 4 + i % 3); g.stroke();
            g.fillColor = color('#FFFFFF', 215); g.circle(-1.5, 2, 1.3); g.fill();
            this.air.push({ node, opacity: node.addComponent(UIOpacity) });
        }
        this.paint();
    }
    private paint(): void {
        const m = this.model, g = this.pips;
        g.clear(); g.fillColor = color('#20566B', 230); g.strokeColor = color('#F3DDAB'); g.lineWidth = 1.2;
        g.roundRect(-m.required * 11 - 5, -9, m.required * 22 + 10, 18, 9); g.fill(); g.stroke();
        for (let i = 0; i < m.required; i++) {
            const x = -(m.required - 1) * 11 + i * 22;
            g.fillColor = color(i < m.charge ? '#FFE79C' : '#47899A'); g.circle(x, 0, 6.5); g.fill();
            g.lineWidth = 1; g.strokeColor = color('#FCFFF6', 230); g.stroke();
            if (i < m.charge) { g.fillColor = color('#FFFFFF'); g.circle(x - 1.6, 2, 1.8); g.fill(); }
        }
        const zh: Record<OceanBubbleGuide['phase'], string> = {
            charging:'连消4只\n给海螺蓄气', 'bring-pearl':'气泡已满\n先送珍珠入泡', 'clear-fish':'气泡已满\n清除上方的鱼',
            'clear-barrier':'气泡已满\n清开上方落点', 'wait-gate':'气泡已满\n等上方潮门开启', ready:'珍珠入泡\n准备向上托起', spent:'',
        };
        const en: Record<OceanBubbleGuide['phase'], string> = {
            charging:'Clear 4+ fish\nCharge the conch', 'bring-pearl':'Fully charged\nBring the pearl', 'clear-fish':'Fully charged\nClear fish above',
            'clear-barrier':'Fully charged\nClear the landing', 'wait-gate':'Fully charged\nWait for the gate', ready:'Pearl aboard\nReady to rise', spent:'',
        };
        this.caption.string = (this.language === 'en' ? en : zh)[m.phase]; this.caption.node.active = m.phase !== 'spent';
        this.body.active = m.phase !== 'spent';
        this.landing.active = ['clear-fish','clear-barrier','wait-gate','ready'].includes(m.phase);
        for (const bubble of this.air) bubble.node.active = m.phase !== 'spent';
    }
    receive(model: OceanBubbleGuide, sources: Vec3[]): Promise<void> {
        this.finish();
        if (!this.node.activeInHierarchy) return Promise.resolve();
        const starts = sources.slice(0, 4).map(p => p.clone().subtract(this.source));
        for (const start of starts) {
            const mote = uiNode('ConchChargeMote', this.node, 14, 14, start.x, start.y), g = mote.addComponent(Graphics);
            g.fillColor = color('#FFF1AD'); g.strokeColor = color('#F4FFFA'); g.lineWidth = 2; g.circle(0, 0, 5); g.fill(); g.stroke(); this.motes.push(mote);
        }
        return new Promise(resolve => {
            const track = { t: 0 }; this.pending = resolve;
            this.motion = tween(track).to(.32, { t: 1 }, { easing:'quadIn', onUpdate: () => {
                this.motes.forEach((node, i) => { const p = starts[i], q = track.t; node.setPosition(p.x * (1-q), p.y * (1-q) - 27*q + Math.sin(q*Math.PI)*20); });
            } }).call(() => { this.model = { ...model }; this.paint(); this.clearMotes(); })
                .to(.2, { t: 2 }, { onUpdate: () => { this.pulse = 1 + Math.sin((track.t-1)*Math.PI)*.16; } })
                .call(() => this.finish()).start();
        });
    }
    private clearMotes(): void { for (const node of this.motes) { node.active = false; node.destroy(); } this.motes = []; }
    private finish(): void {
        this.motion?.stop(); this.motion = null; this.clearMotes(); this.pulse = 1;
        const done = this.pending; this.pending = null; done?.();
    }
    protected update(dt: number): void {
        if (!this.model) return; this.time += dt;
        const full = this.model.charge >= this.model.required, breath = Math.sin(this.time*2.2);
        const scale = (full ? 1 : .55 + this.model.charge/this.model.required*.35) * (1 + breath*.025) * this.pulse;
        this.body.setScale(scale, scale, 1); this.bodyOpacity.opacity = Math.round((full ? 215 : 160) + breath*18);
        this.landingOpacity.opacity = Math.round(205 + Math.sin(this.time*3)*45);
        const landingScale = 1 + Math.sin(this.time*3)*.025; this.landing.setScale(landingScale,landingScale,1);
        this.air.forEach((bubble, i) => {
            const phase = (this.time * (full ? .42 : .3) + i/this.air.length) % 1;
            const height = full ? this.delta.y - 18 : this.delta.y*.4;
            bubble.node.setPosition(Math.sin(phase*5+i)*13, 20 + phase*height);
            bubble.opacity.opacity = Math.round(Math.sin(phase*Math.PI)*(full ? 230 : 145));
        });
    }
    protected onDisable(): void { this.finish(); }
}
