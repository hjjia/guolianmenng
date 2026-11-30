import { _decorator, Component, instantiate, Material, Node, Prefab, Sprite, UITransform, Vec3, Vec4 } from 'cc';
import type { BoardRouteGuide } from '../../gameplay/mechanics/BoardRouteGuides';
import type { CellId } from '../../gameplay/model/BoardState';
import { routeFlowPartKey, routeFlowPath, splitSharedRouteSpans } from './RouteFlowGeometry';
const { ccclass, property } = _decorator;

interface GuideVisual {
    node: Node; sprite: Sprite; offset: Vec3; scale: Vec3; angle: number; width: number; height: number;
    material?: Material; instance?: Material;
}

/** Prefabs own stacking/templates; materials own the complete flowing-light appearance and clock. */
@ccclass('RouteGuidanceView')
export class RouteGuidanceView extends Component {
    @property(Node) segments: Node | null = null;
    @property(Node) corners: Node | null = null;
    @property(Prefab) segmentTemplate: Prefab | null = null;
    @property(Prefab) cornerTemplate: Prefab | null = null;
    @property(Material) forestMaterial: Material | null = null;
    @property(Material) brookMaterial: Material | null = null;
    @property({ min: 0, tooltip: '转弯半径，使用棋盘本地坐标。' }) cornerRadius = 0;
    private visuals = new Map<string, GuideVisual>();

    private visual(key: string, corner: boolean): GuideVisual {
        const old = this.visuals.get(key);
        if (old) return old;
        const template = corner ? this.cornerTemplate : this.segmentTemplate, parent = corner ? this.corners : this.segments;
        if (!template || !parent) throw Error('RouteGuidance.prefab 缺少直路或转弯模板绑定。');
        const node = instantiate(template), sprite = node.getComponent(Sprite), box = node.getComponent(UITransform);
        if (!sprite?.spriteFrame || !box || box.width <= 0 || box.height <= 0) {
            node.destroy(); throw Error('流光模板需要 Sprite、SpriteFrame 和有效 UITransform。');
        }
        sprite.spriteFrame.packable = false;
        const record: GuideVisual = { node, sprite, offset: node.position.clone(), scale: node.scale.clone(),
            angle: node.angle, width: box.width, height: box.height };
        node.name = key; parent.addChild(node); this.visuals.set(key, record);
        return record;
    }

    private bind(record: GuideVisual, material: Material, data: Vec4, geometry: Vec4, path: Vec4): void {
        if (record.material !== material) {
            record.sprite.customMaterial = material;
            record.material = material;
            record.instance = record.sprite.getMaterialInstance(0)!;
            const uv = record.sprite.spriteFrame!.uv, x = [uv[0], uv[2], uv[4], uv[6]], y = [uv[1], uv[3], uv[5], uv[7]];
            const minX = Math.min(...x), minY = Math.min(...y);
            record.instance.setProperty('uvRect', new Vec4(minX, minY, 1 / (Math.max(...x) - minX), 1 / (Math.max(...y) - minY)));
        }
        record.instance!.setProperty('routeData', data);
        record.instance!.setProperty('geometryData', geometry);
        record.instance!.setProperty('pathData', path);
        record.node.active = true;
    }

    render(routes: readonly BoardRouteGuide[], position: (id: CellId) => Vec3): void {
        // Ocean uses its existing native water materials; no second route effect is added.
        const visible = routes.filter(route => route.style !== 'ocean' && route.cells.length > 1);
        this.node.active = visible.length > 0;
        for (const record of this.visuals.values()) record.node.active = false;
        if (!visible.length) return;
        const unit = this.segmentTemplate?.data.getComponent(UITransform)?.width;
        if (!unit || unit <= 0) throw Error('RouteGuidance.prefab 缺少直路模板尺寸。');
        const shared = new Map<string, { distance: number; record: GuideVisual; open: boolean }>();
        const paths = splitSharedRouteSpans(visible.map(route => routeFlowPath(route.cells.map(position), route.open, this.cornerRadius)));
        for (const [index, route] of visible.entries()) {
            const material = route.style === 'forest' ? this.forestMaterial : this.brookMaterial;
            if (!material) throw Error('RouteGuidance.prefab 缺少主题材质：' + route.style);
            const path = paths[index];
            let phaseOffset = 0;
            for (const part of path.parts) {
                const key = route.style + ':' + routeFlowPartKey(part);
                const old = shared.get(key);
                if (old) { phaseOffset = old.distance - part.distance; break; }
                const retained = this.visuals.get('Flow:' + key)?.instance?.getProperty('routeData') as Vec4 | undefined;
                if (retained) { phaseOffset = retained.x * unit - part.distance; break; }
            }
            for (const part of path.parts) {
                const key = route.style + ':' + routeFlowPartKey(part), old = shared.get(key);
                if (old) {
                    if (part.open && !old.open) {
                        old.open = true;
                        const data = old.record.instance!.getProperty('routeData') as Vec4;
                        old.record.instance!.setProperty('routeData', new Vec4(data.x, data.y, 1, data.w));
                    }
                    continue;
                }
                const corner = part.kind === 'corner', record = this.visual('Flow:' + key, corner);
                const cos = Math.cos(part.angle), sin = Math.sin(part.angle), offset = record.offset;
                record.node.setPosition(part.center.x + offset.x * cos - offset.y * sin, part.center.y + offset.x * sin + offset.y * cos, offset.z);
                record.node.angle = part.angle * 180 / Math.PI + record.angle;
                record.node.setScale(record.scale.x * (corner ? 1 : part.length / record.width), record.scale.y, record.scale.z);
                this.bind(record, material,
                    new Vec4((part.distance + phaseOffset) / unit, part.length / unit, Number(part.open), Number(corner)),
                    new Vec4(record.width / unit, record.height / unit, part.radius / unit, part.turn),
                    new Vec4(part.distance / unit, path.length / unit, phaseOffset / unit, 0));
                shared.set(key, { distance: part.distance + phaseOffset, record, open: part.open });
            }
        }
    }

    protected onDestroy(): void { this.visuals.clear(); }
}
