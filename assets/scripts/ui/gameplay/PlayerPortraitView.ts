import { _decorator, assetManager, Component, ImageAsset, isValid, Rect, Size, Sprite, SpriteFrame } from 'cc';
import type { AvatarId } from '../../gameplay/application/GardenWorkshop';
import type { GrowthCosmeticId } from '../../gameplay/application/GrowthCatalog';
import { avatarSprite } from './FeatureAssets';
import { applyAvatarFrame } from './GrowthAppearance';
import { usesWechatPortrait, wechatDisplayProfile } from './PlayerIdentity';

const { ccclass, property } = _decorator;
interface Photo { frame: SpriteFrame; image: ImageAsset; }
interface PhotoRequest { ready: Promise<Photo>; users: number; }
const requests = new Map<string, PhotoRequest>();
function loadPhoto(url: string): Promise<ImageAsset> {
    const wx = (globalThis as { wx?: { createImage?(): HTMLImageElement } }).wx;
    if (wx?.createImage) {
        // WeChat profile URLs commonly end in /132 or /0 and carry no file extension.
        return new Promise((resolve, reject) => {
            const image = wx.createImage!();
            if ('crossOrigin' in image) image.crossOrigin = 'anonymous';
            image.onload = () => resolve(new ImageAsset(image));
            image.onerror = () => reject(new Error('微信头像加载失败'));
            image.src = url;
        });
    }
    return new Promise((resolve, reject) => {
        assetManager.loadRemote<ImageAsset>(url, { ext: '.png', cacheAsset: false, cacheEnabled: false },
            (error, image) => error || !image ? reject(error) : resolve(image));
    });
}

function requestPhoto(url: string): PhotoRequest {
    const previous = requests.get(url);
    if (previous) { previous.users++; return previous; }
    const ready = loadPhoto(url).then(image => {
        if (!image.width || !image.height) throw new Error('头像图片暂时不可用');
        const frame = SpriteFrame.createWithImage(image);
        const size = Math.min(image.width, image.height);
        frame.rect = new Rect((image.width - size) / 2, (image.height - size) / 2, size, size);
        frame.originalSize = new Size(size, size);
        image.addRef();
        return { frame, image };
    });
    const entry = { ready, users: 1 };
    requests.set(url, entry);
    return entry;
}
function releasePhoto(url: string, request: PhotoRequest): void {
    if (--request.users) return;
    if (requests.get(url) === request) requests.delete(url);
    void request.ready.then(({ frame, image }) => {
        const texture = frame.texture;
        frame.destroy(); texture.destroy(); image.decRef();
    }, () => {});
}

@ccclass('PlayerPortraitView')
export class PlayerPortraitView extends Component {
    @property(Sprite) portrait: Sprite = null!;
    @property(Sprite) roundPhoto: Sprite = null!;
    @property({ type: Sprite, tooltip: '地图圆框内的装扮头像，可在 Prefab 中调整透明留白的裁切。' })
    maskedCostume: Sprite | null = null;
    private key = '';
    private url = '';
    private request?: PhotoRequest;
    private retryAt = 0;
    private original: SpriteFrame | null = null;

    show(avatar: AvatarId, frameId?: GrowthCosmeticId, source: 'active' | 'wechat' | 'costume' = 'active', starter?: SpriteFrame): void {
        const profile = source === 'costume' ? undefined : wechatDisplayProfile();
        const url = profile && (source === 'wechat' || usesWechatPortrait(profile)) && /^https:\/\//i.test(profile.avatar_url) ? profile.avatar_url : '';
        this.renderPhoto(avatar, frameId, url, starter);
    }

    showPublic(avatar: AvatarId, url: string, starter?: SpriteFrame, photoReady?: () => void): void {
        this.renderPhoto(avatar, undefined, url, starter, photoReady);
    }

    private renderPhoto(avatar: AvatarId, frameId: GrowthCosmeticId | undefined, url: string, starter?: SpriteFrame, onPhotoReady?: () => void): void {
        const key = [avatar,frameId,url].join('|');
        if (this.key === key && (!this.retryAt || Date.now() < this.retryAt)) return;
        this.original ||= this.portrait.spriteFrame;
        this.key = key; this.retryAt = 0;
        let photoReady = false;
        const assign = (frame: SpriteFrame | null, remote: boolean): void => {
            this.portrait.spriteFrame = frame;
            this.roundPhoto.spriteFrame = remote ? frame : null;
            this.roundPhoto.node.active = remote;
            if (this.maskedCostume) {
                this.maskedCostume.spriteFrame = remote ? null : frame;
                this.maskedCostume.node.active = !remote;
            }
            const masked = !frameId && (remote || !!this.maskedCostume);
            this.roundPhoto.node.parent!.active = masked;
            applyAvatarFrame(this.portrait, frameId);
            if (masked) this.portrait.enabled = false;
        };
        assign(starter || this.original, false);
        this.dropRequest();
        if (!starter || (avatar !== 'boy' && avatar !== 'girl')) void avatarSprite(avatar).then(frame => {
            if (this.key === key && !photoReady && isValid(this, true)) assign(frame, false);
        }).catch(() => {});
        if (!url) return;
        this.url = url;
        const request = this.request = requestPhoto(url);
        void request.ready.then(photo => {
            if (this.request !== request || this.key !== key || !isValid(this, true)) return;
            photoReady = true; assign(photo.frame, true); onPhotoReady?.();
        }, () => {
            if (this.request === request && this.key === key) { this.dropRequest(); this.retryAt = Date.now() + 30000;
                this.scheduleOnce(() => {
                    if (this.key === key && this.retryAt) this.renderPhoto(avatar, frameId, url, starter, onPhotoReady);
                }, 31); }
        });
    }
    private dropRequest(): void {
        if (this.request) releasePhoto(this.url, this.request);
        this.request = undefined;
    }
    protected onDestroy(): void { this.key = ''; this.dropRequest(); }
}
