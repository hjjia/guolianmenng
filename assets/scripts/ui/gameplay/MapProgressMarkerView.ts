import type { AvatarId } from '../../gameplay/application/GardenWorkshop';
import { avatarSprite } from './FeatureAssets';
import { applyAvatarFrame } from './GrowthAppearance';
import type { GrowthCosmeticId } from '../../gameplay/application/GrowthCatalog';
import { _decorator, Component, instantiate, isValid, JsonAsset, Node, Prefab, Sprite, SpriteFrame, UIOpacity, UITransform, Vec3 } from 'cc';

const { ccclass, menu, property } = _decorator;
export type MapAvatar = AvatarId;

/** One reusable effect and portrait per page. Animation clips own all motion. */
@ccclass('MapProgressMarkerView')
@menu('UI/MapProgressMarkerView')
export class MapProgressMarkerView extends Component {
    @property({ type: Prefab, tooltip: '世界地图绑定 AtlasCurrentMarker；关卡页绑定 LevelCurrentMarker。' })
    effectPrefab: Prefab | null = null;
    @property(Prefab) portraitPrefab: Prefab | null = null;
    @property({ type: [SpriteFrame], tooltip: '共用男孩、女孩头像，按此顺序。' })
    avatarFrames: SpriteFrame[] = [];
    @property({ type: JsonAsset, tooltip: '按建筑贴图记录可见屋顶位置，忽略透明留白。' })
    roofAnchors: JsonAsset | null = null;
    @property({ tooltip: '头像定位针与可见屋顶的间距。' }) roofGap = 4;
    @property buildingPortraitScale = 1;
    @property buildingEffectScale = 1;
    @property buildingAura = true;
    @property clampBuildingPortrait = false;
    @property buildingTopInset = 16;
    @property levelAura = true;
    @property levelPortraitScale = 1;
    @property levelPortraitOffsetX = 0;
    @property levelPortraitOffsetY = -18;
    @property({ tooltip: '世界地图光效相对建筑宽度的比例。' }) worldEffectWidthRatio = 1.36;
    @property({ tooltip: '大园入口光效相对建筑宽度的比例。' }) gardenEffectWidthRatio = 1.24;
    @property({ tooltip: '找不到屋顶锚点时，从图片顶部留出的比例。' }) fallbackRoofRatio = .1;
    @property({ type: Vec3, tooltip: '关卡光效相对节点的位置。' }) levelEffectOffset = new Vec3(0,-19,0);
    target: Node | null = null;
    private effect: Node | null = null;
    private portrait: Node | null = null;
    private effectScale: Vec3 | null = null;
    private portraitScale: Vec3 | null = null;
    private portraitLayerOpacity: UIOpacity | null = null;
    private portraitLayerAlpha = 1;
    private avatarVersion = 0;

    showBuilding(entry: Node | null, avatar: MapAvatar, worldMap: boolean,frame?:GrowthCosmeticId): void {
        this.portraitLayerOpacity = null;
        const icon = entry?.getChildByPath('IconRoot/UnlockedState/Icon');
        const box = icon?.getComponent(UITransform), sprite = icon?.getComponent(Sprite), parent = icon?.parent?.parent;
        const parentBox = parent?.getComponent(UITransform);
        if (!entry || !icon?.activeInHierarchy || !box || !sprite?.spriteFrame || !parent || !parentBox) { this.hide(); return; }
        if (!this.place(parent, avatar,this.buildingAura,frame)) return;
        this.target = entry;
        // Keep the transparent-center rays visible over the artwork; the portrait stays above them.
        this.effect!.setSiblingIndex(parent.children.length - 1);
        this.portrait!.setSiblingIndex(parent.children.length - 1);
        const effectAnchor = entry.getChildByName('EffectAnchor');
        const center = parentBox.convertToNodeSpaceAR(effectAnchor?.worldPosition
            ?? box.convertToWorldSpaceAR(new Vec3((.5 - box.anchorX) * box.width, (.5 - box.anchorY) * box.height)));
        const ratio: number = this.roofAnchors?.json?.roofs?.[sprite.spriteFrame.name] ?? this.fallbackRoofRatio;
        const anchor = entry.getChildByName('AvatarAnchor');
        const roof = parentBox.convertToNodeSpaceAR(anchor?.worldPosition
            ?? box.convertToWorldSpaceAR(new Vec3((.5 - box.anchorX) * box.width, (1 - box.anchorY - ratio) * box.height)));
        const effectWidth = this.effect!.getComponent(UITransform)!.width;
        const scale = Math.min(effectWidth, box.width * (worldMap ? this.worldEffectWidthRatio : this.gardenEffectWidthRatio)) / effectWidth;
        const effectScale=this.effectScale!,portraitScale=this.portraitScale!;
        this.effect!.setPosition(center); this.effect!.setScale(effectScale.x*scale*this.buildingEffectScale,effectScale.y*scale*this.buildingEffectScale,effectScale.z);
        this.portrait!.setScale(portraitScale.x*this.buildingPortraitScale,portraitScale.y*this.buildingPortraitScale,portraitScale.z);
        this.portrait!.setPosition(roof.x, roof.y + this.roofGap);
        if (this.clampBuildingPortrait) {
            const terrain = entry.parent?.getComponent(UITransform), portraitBox = this.portrait!.getComponent(UITransform);
            if (terrain && portraitBox) {
                const point = terrain.convertToNodeSpaceAR(this.portrait!.worldPosition);
                const ratio = parent.worldScale.y / terrain.node.worldScale.y;
                const height = portraitBox.height * (1 - portraitBox.anchorY) * this.buildingPortraitScale * ratio;
                const overflow = point.y + height - (terrain.height * (1 - terrain.anchorY) - this.buildingTopInset);
                if (overflow > 0) this.portrait!.setPosition(roof.x, roof.y + this.roofGap - overflow / ratio);
            }
        }
    }

    showLevel(point: Node | null, avatar: MapAvatar,frame?:GrowthCosmeticId,portraitLayer?:Node|null): void {
        const pedestal = point?.getChildByName('Pedestal'), box = pedestal?.getComponent(UITransform);
        if (!point?.activeInHierarchy || !pedestal || !box) { this.hide(); return; }
        if (!this.place(point, avatar, this.levelAura,frame)) return;
        this.target = point;
        this.effect!.active=this.levelAura;
        this.effect!.setPosition(this.levelEffectOffset);this.effect!.setScale(this.effectScale!);
        // Each map can keep the player's portrait clear of its token and current-level trails.
        const top = pedestal.position.y + (1 - box.anchorY) * box.height * pedestal.scale.y;
        this.portrait!.setPosition(pedestal.position.x+this.levelPortraitOffsetX, top+this.levelPortraitOffsetY);
        const portraitScale=this.portraitScale!;
        this.portrait!.setScale(portraitScale.x*this.levelPortraitScale,portraitScale.y*this.levelPortraitScale,portraitScale.z);
        // Keep the authored point-relative transform, then draw above every level, including recycled segments.
        const opacity = portraitLayer?.getComponent(UIOpacity) || null;
        if (opacity !== this.portraitLayerOpacity) {
            this.portraitLayerOpacity = opacity;
            this.portraitLayerAlpha = opacity?.opacity ?? 1;
        }
        if (portraitLayer) this.portrait!.setParent(portraitLayer, true);
        this.syncLevelPortrait();
    }

    private syncLevelPortrait(): void {
        if (!this.portraitLayerOpacity || !isValid(this.portraitLayerOpacity, true) || !this.portrait || !isValid(this.portrait, true)) return;
        const visible = !!this.target && isValid(this.target, true) && this.target.activeInHierarchy;
        this.portrait.active = visible;
        this.portraitLayerOpacity.opacity = Math.round(this.portraitLayerAlpha * (visible ? this.target!.getComponent(UIOpacity)?.opacity ?? 255 : 0) / 255);
    }

    protected lateUpdate(): void { this.syncLevelPortrait(); }

    hide(): void {
        this.avatarVersion++; this.target = null;
        if (this.effect && isValid(this.effect, true)) this.effect.active = false;
        if (this.portrait && isValid(this.portrait, true)) this.portrait.active = false;
    }

    private place(parent: Node, avatar: MapAvatar, withEffect = true,frame?:GrowthCosmeticId): boolean {
        if (!this.effectPrefab || !this.portraitPrefab) { this.hide(); return false; }
        if (!this.effect || !isValid(this.effect, true)) {this.effect = instantiate(this.effectPrefab);this.effectScale=this.effect.scale.clone();}
        if (!this.portrait || !isValid(this.portrait, true)) {this.portrait = instantiate(this.portraitPrefab);this.portraitScale=this.portrait.scale.clone();}
        if (this.effect.parent !== parent) this.effect.parent = parent;
        if (this.portrait.parent !== parent) this.portrait.parent = parent;
        this.effect.setSiblingIndex(0); this.portrait.setSiblingIndex(parent.children.length - 1);
        const sprite = this.portrait.getChildByPath('Float/Portrait')?.getComponent(Sprite);
        const token = ++this.avatarVersion;
        if (sprite) {
            sprite.spriteFrame = this.avatarFrames[avatar === 'girl' ? 1 : 0] || sprite.spriteFrame;
            applyAvatarFrame(sprite,frame);
            if (avatar !== 'boy' && avatar !== 'girl') void avatarSprite(avatar).then(picture => {
                if (token !== this.avatarVersion || !isValid(sprite, true)) return;
                sprite.spriteFrame = picture;
                applyAvatarFrame(sprite,frame);
            }).catch(error => console.warn('[Avatar]', error));
        }
        this.effect.active = withEffect; this.portrait.active = true;
        return true;
    }

    protected onDisable(): void { this.hide(); }
    protected onDestroy(): void {
        for (const node of [this.effect, this.portrait]) if (node && isValid(node, true)) node.destroy();
    }
}
