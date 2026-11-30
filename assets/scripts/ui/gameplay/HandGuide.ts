import { Animation, instantiate, isValid, Node, Prefab, tween, Tween, Vec3 } from 'cc';

/** Original press/release clips and distance / 150 movement, with explicit cancellation on input or exit. */
export class HandGuide {
    private hand: Node | null = null;
    private generation = 0;
    get active(): boolean { return this.hand !== null; }

    constructor(private readonly parent: Node, private readonly prefab: Prefab | null) {}

    start(points: Vec3[], step: (index: number) => void): void {
        if (this.active || !this.prefab || points.length < 3) return;
        const hand = instantiate(this.prefab); this.hand = hand; hand.name = 'FirstLevelGuideHand';
        hand.layer = this.parent.layer; this.parent.addChild(hand); hand.setScale(1.25, 1.25, 1);
        const animation = hand.getComponent(Animation)!, generation = ++this.generation;
        const current = (): boolean => generation === this.generation && isValid(hand, true);
        const play = (name: string, next: () => void): void => {
            if (!current()) return;
            const clip = animation.clips.find(item => item?.name === name);
            if (!clip) return;
            animation.once(Animation.EventType.FINISHED, () => { if (current()) next(); }); animation.play(clip.name);
        };
        const cycle = (): void => {
            if (!current()) return;
            hand.setPosition(points[0]); step(0);
            play('press', () => {
                let sequence = tween(hand);
                for (let index = 1; index < points.length; index++) {
                    sequence = sequence.to(points[index].clone().subtract(points[index - 1]).length() / 150,
                        { position: points[index] }).call(() => { if (current()) step(index); });
                }
                sequence.call(() => play('release', () => { if (current()) tween(hand).delay(0.5).call(cycle).start(); })).start();
            });
        };
        cycle();
    }

    stop(): void {
        this.generation++;
        if (this.hand && isValid(this.hand, true)) {
            Tween.stopAllByTarget(this.hand);
            const animation = this.hand.getComponent(Animation);
            if (animation && isValid(animation, true)) { animation.off(Animation.EventType.FINISHED); animation.stop(); }
            this.hand.active = false; this.hand.destroy();
        }
        this.hand = null;
    }
}
