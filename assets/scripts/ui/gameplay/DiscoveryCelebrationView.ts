import { _decorator, Animation, Component, isValid, Label, Node, SpriteFrame } from 'cc';
import type { DiscoveryReward, gardenAlbum } from '../../gameplay/application/GardenDiscoveries';
import { GrowthImageSlot } from './GrowthImageSlot';
import { growthSprite } from './GrowthAssets';
const { ccclass, property } = _decorator;

type Album = ReturnType<typeof gardenAlbum>;

/** Presents the settlement receipt. Advancing the overlay never changes the album. */
@ccclass('DiscoveryCelebrationView')
export class DiscoveryCelebrationView extends Component {
    @property(Label) heading!: Label;
    @property(Label) speciesName!: Label;
    @property(Label) progress!: Label;
    @property(Label) dismissHint!: Label;
    @property(GrowthImageSlot) portrait!: GrowthImageSlot;
    @property(Animation) entrance!: Animation;
    @property(SpriteFrame) fragmentArt!: SpriteFrame;

    private reveals: Album = [];
    private current?: Album[number];
    private albumCount = '';
    private english = false;
    private onFinished?: () => void;

    show(receipt: DiscoveryReward, album: Album, english: boolean, onFinished: () => void): void {
        const changed = receipt.slots.map(slot => album[slot]);
        const partial = changed.find(row => !row.owned);
        this.reveals = changed.filter(row => row.owned);
        this.english = english;
        this.onFinished = onFinished;
        this.albumCount = (english ? 'Garden album  ' : '本园图鉴  ') + album.filter(row => row.owned).length + ' / ' + album.length;
        this.current = undefined;
        this.node.active = true;
        this.heading.string = english ? 'Album fragments' : '获得图鉴碎片';
        this.speciesName.string = '+' + receipt.pieces + (english ? '' : ' 片');
        this.progress.string = partial
            ? (english ? 'Mystery discovery  ' : '神秘收藏  ') + partial.held + ' / ' + partial.total
            : (english ? 'Discovery complete!' : '碎片集齐，点亮新图鉴');
        this.updateDismissHint();
        this.portrait.setFrame(this.fragmentArt);
        this.entrance.stop();
        this.entrance.play();
    }

    protected onEnable(): void { this.node.on(Node.EventType.TOUCH_END, this.advance, this); }
    protected onDisable(): void {
        this.node.off(Node.EventType.TOUCH_END, this.advance, this);
        this.onFinished = undefined;
        this.current = undefined;
    }

    private updateDismissHint(): void {
        if (this.reveals.length) this.dismissHint.string = this.english ? 'Tap to continue' : '轻触继续';
        else this.dismissHint.string = this.english ? 'Tap to close' : '轻触关闭';
    }

    private advance(): void {
        const species = this.reveals.shift();
        this.current = species;
        if (!species) {
            const finish = this.onFinished;
            this.node.active = false;
            finish?.();
            return;
        }
        this.heading.string = this.english ? 'New discovery' : '图鉴点亮';
        this.speciesName.string = this.english ? species.en : species.name;
        this.progress.string = this.albumCount;
        this.updateDismissHint();
        this.portrait.setFrame(null);
        this.entrance.stop();
        this.entrance.play();
        void growthSprite(species.art).then(frame => {
            if (isValid(this, true) && this.current === species) this.portrait.setFrame(frame);
        }).catch(error => console.warn('[DiscoveryCelebration] 收藏图像未加载', species.art, error));
    }
}
