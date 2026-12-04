import { _decorator, Animation, AudioClip, Component, Node } from 'cc';
const { ccclass, property } = _decorator;

/** Only rates the score from one committed player link, before the harvest. */
export function moveRatingTier(score: number): number {
    if (score >= 4000) return 3;
    if (score >= 2200) return 2;
    if (score >= 1000) return 1;
    return score >= 250 ? 0 : -1;
}

@ccclass('MoveRatingView')
export class MoveRatingView extends Component {
    @property([Node]) tiers: Node[] = [];
    @property([AudioClip]) stingers: AudioClip[] = [];
    @property(Animation) animation: Animation | null = null;

    show(score: number, play: (clip: AudioClip) => void): boolean {
        const tier = moveRatingTier(score);
        if (tier < 0 || !this.animation) return false;
        this.animation.off(Animation.EventType.FINISHED, this.hide, this);
        this.node.active = true;
        this.tiers.forEach((node, index) => node.active = index === tier);
        this.animation.once(Animation.EventType.FINISHED, this.hide, this);
        this.animation.play();
        if (this.stingers[tier]) play(this.stingers[tier]);
        return tier === 3;
    }
    private hide(): void { this.node.active = false; }
}
