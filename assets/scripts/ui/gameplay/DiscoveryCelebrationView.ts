import { _decorator, Animation, Component, isValid, Label, Node } from 'cc';
import { GrowthImageSlot } from './GrowthImageSlot';
import { growthSprite } from './GrowthAssets';
const { ccclass, property } = _decorator;

interface RevealedSpecies { name: string; en: string; art: string; }

/** Presentation only. Dismissing the overlay never grants or consumes a reward. */
@ccclass('DiscoveryCelebrationView')
export class DiscoveryCelebrationView extends Component {
    @property(Label) heading!: Label;
    @property(Label) speciesName!: Label;
    @property(Label) progress!: Label;
    @property(Label) dismissHint!: Label;
    @property(GrowthImageSlot) portrait!: GrowthImageSlot;
    @property(Animation) entrance!: Animation;

    private queue: readonly RevealedSpecies[] = [];
    private index = 0;
    private english = false;

    show(reveals: readonly RevealedSpecies[], owned: number, total: number, english: boolean): void {
        if (!reveals.length) return;
        this.queue = reveals;
        this.index = 0;
        this.english = english;
        this.heading.string = english ? 'New discovery' : '图鉴点亮';
        this.progress.string = (english ? 'Garden album  ' : '本园图鉴  ') + owned + ' / ' + total;
        this.dismissHint.string = english ? 'Tap to continue' : '轻触继续';
        this.node.active = true;
        this.present();
    }

    protected onEnable(): void { this.node.on(Node.EventType.TOUCH_END, this.advance, this); }
    protected onDisable(): void { this.node.off(Node.EventType.TOUCH_END, this.advance, this); }

    private advance(): void {
        this.index++;
        if (this.index === this.queue.length) this.node.active = false;
        else this.present();
    }

    private present(): void {
        const species = this.queue[this.index];
        this.speciesName.string = this.english ? species.en : species.name;
        this.portrait.setFrame(null);
        this.entrance.stop();
        void growthSprite(species.art).then(frame => {
            if (!isValid(this, true) || !this.node.activeInHierarchy || this.queue[this.index] !== species) return;
            this.portrait.setFrame(frame);
            this.entrance.play();
        }).catch(error => console.warn('[DiscoveryCelebration] 收藏图像未加载', species.art, error));
    }
}
