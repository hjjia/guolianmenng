import { Animation, instantiate, isValid, Node, tween, Tween, UITransform, Vec3 } from 'cc';
import { RunSettlement } from '../../../gameplay/application/LocalPlaySession';
import { picture } from '../GameUI';
import type { BattleDialogContext } from '../dialogs/DialogContext';
import { growthPrefab, growthSprite, materialArtId } from '../GrowthAssets';
import { GrowthImageSlot } from '../GrowthImageSlot';
import { REGIONAL_MATERIALS, craftedForWorld } from '../../../gameplay/application/GrowthCatalog';
import type { GrowthWorld } from '../../../gameplay/application/GrowthCatalog';
import { gardenAlbum } from '../../../gameplay/application/GardenDiscoveries';
import { DiscoveryCelebrationView } from '../DiscoveryCelebrationView';
export class RewardPresenter {
    private rewardNodes = new Set<Node>();
    private rewardCounters = new Set<object>();
    constructor(private readonly host: BattleDialogContext) { }
    public play(result: RunSettlement): void {
        if (this.host.preferences.resultRunId === result.runId)
            return;
        this.host.preferences.resultRunId = result.runId;
        this.host.savePreferences();
        if (result.discoveryReward) {
            const album = gardenAlbum(this.host.app.snapshot(), this.host.level.worldId as GrowthWorld);
            const overlay = this.host.dialogs.content.root.getComponentInChildren(DiscoveryCelebrationView)!;
            const version = this.host.modalVersion;
            overlay.show(result.discoveryReward, album, this.host.preferences.language === 'en', () => {
                if (this.host.alive && this.host.modalVersion === version) this.playPayout(result);
            });
            return;
        }
        this.playPayout(result);
    }
    private playPayout(result: RunSettlement): void {
        this.regionalArrival(result);
        if (result.coins === 0) return;
        const wallet = this.host.app.snapshot().wallet.coins;
        const counter = { value: wallet - result.coins };
        this.rewardCounters.add(counter);
        this.host.hud.setCoins(counter.value);
        tween(counter).delay(0.22).to(0.65, { value: wallet }, { onUpdate: () => { if (this.host.alive)
                this.host.hud.setCoins(counter.value); } })
            .call(() => this.rewardCounters.delete(counter)).start();
        const source = this.host.dialogs.current?.find('CoinIcon');
        const origin = source ? this.host.node.getComponent(UITransform)!.convertToNodeSpaceAR(source.worldPosition) : new Vec3(-121, -45);
        for (let index = 0; index < 7; index++) {
            const coin = picture('RewardCoinFlight', this.host.node, this.host.art.coin, 28, 28, origin.x, origin.y).node;
            this.rewardNodes.add(coin);
            tween(coin).delay(index * 0.045 + 0.12).to(0.16, { position: new Vec3(origin.x + 41 + index * 10, origin.y - 5 + index % 2 * 18, 0) }, { easing: 'quadOut' })
                .to(0.45, { position: new Vec3(this.host.hud.coinPosition.x, this.host.hud.coinPosition.y, 0), scale: new Vec3(0.6, 0.6, 1) }, { easing: 'sineIn' })
                .call(() => { this.rewardNodes.delete(coin); if (isValid(coin, true))
                coin.destroy(); }).start();
        }
    }
    private regionalArrival(result:RunSettlement):void {
        const reward=result.growthReward;if(!reward||!reward.amount&&!reward.welcomeBadge)return;
        const material=REGIONAL_MATERIALS.find(m=>m.id===reward.material)!,id=reward.amount?material.art:materialArtId(craftedForWorld(material.world)),token=this.host.modalVersion;
        void Promise.all([growthPrefab('RegionalArrival'),growthSprite(id)]).then(([prefab,frame])=>{
            if(!this.host.alive||this.host.modalVersion!==token)return;
            const source=this.host.dialogs.current?.find('DewIcon');if(!source)return;
            const node=instantiate(prefab);node.name='RegionalRewardArrival';node.parent=source;this.rewardNodes.add(node);
            node.getComponentsInChildren(GrowthImageSlot).forEach(slot=>slot.setFrame(frame));
            node.getComponent(Animation)!.once(Animation.EventType.FINISHED,()=>{this.rewardNodes.delete(node);if(isValid(node,true))node.destroy();});
        }).catch(e=>console.warn('[RegionalRewardArrival]',e));
    }
    dispose(): void {
        for (const node of this.rewardNodes) {
            Tween.stopAllByTarget(node);
            if (isValid(node, true)) node.destroy();
        }
        for (const counter of this.rewardCounters)
            Tween.stopAllByTarget(counter);
        this.rewardNodes.clear();
        this.rewardCounters.clear();
    }
}
