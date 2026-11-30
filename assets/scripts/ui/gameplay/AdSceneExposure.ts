import { _decorator, Button, Component, Mask, Node, UITransform, view } from 'cc';
import { AdSceneOffer } from '../../gameplay/application/AdSceneAnalytics';
import type { RewardedAdService } from '../../gameplay/application/RewardedAds';
const { ccclass } = _decorator;

/** Observe authored buttons; never changes their layout, appearance or interaction. */
@ccclass('AdSceneExposure')
export class AdSceneExposure extends Component {
    private offer: AdSceneOffer | null = null;
    private service: RewardedAdService | null = null;
    bind(offer: AdSceneOffer | null, service: RewardedAdService | null): void {
        this.offer = offer; this.service = service;
        this.enabled = !!offer && !!service && !offer.exposed;
    }
    protected update(): void {
        if (!this.offer || !this.service || this.offer.exposed) { this.enabled = false; return; }
        if (!this.node.activeInHierarchy || !this.node.getComponent(Button)?.interactable) return;
        const bounds = this.node.getComponent(UITransform)?.getBoundingBoxToWorld();
        if (!bounds || bounds.width <= 0 || bounds.height <= 0) return;
        const visible = view.getVisibleSize();
        let left = Math.max(0, bounds.xMin), right = Math.min(visible.width, bounds.xMax);
        let bottom = Math.max(0, bounds.yMin), top = Math.min(visible.height, bounds.yMax);
        for (let parent = this.node.parent; parent; parent = parent.parent) {
            const mask = parent.getComponent(Mask), clip = mask?.enabled && parent.getComponent(UITransform)?.getBoundingBoxToWorld();
            if (clip) { left = Math.max(left, clip.xMin); right = Math.min(right, clip.xMax); bottom = Math.max(bottom, clip.yMin); top = Math.min(top, clip.yMax); }
        }
        if (Math.max(0, right-left) * Math.max(0, top-bottom) < bounds.width * bounds.height * .5) return;
        this.offer.expose(this.service); this.enabled = false;
    }
}

export function trackAdSceneExposure(node: Node | null, service: RewardedAdService | null | undefined, offer: AdSceneOffer, eligible: boolean): void {
    if (!node) return;
    const observer = node.getComponent(AdSceneExposure) || (eligible && service ? node.addComponent(AdSceneExposure) : null);
    observer?.bind(eligible ? offer : null, service || null);
}
