import { _decorator, Component, Node, Rect, UITransform, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

/** A screen-sized speech bubble follows the fox without inheriting the courtyard's fit scale. */
@ccclass('CampFoxSpeechView')
export class CampFoxSpeechView extends Component {
    @property(Node) target: Node | null = null;
    @property(Node) viewport: Node | null = null;
    @property(Node) pointer: Node | null = null;
    @property([Node]) obstacles: Node[] = [];
    @property([Node]) sceneObstacles: Node[] = [];
    @property protectedObstacleWeight = 4;
    @property gap = 16;
    @property margin = 16;
    @property pointerInset = 34;
    protected lateUpdate(): void {
        const parent = this.node.parent?.getComponent(UITransform), box = this.node.getComponent(UITransform);
        const target = this.target?.getComponent(UITransform), viewport = this.viewport?.getComponent(UITransform);
        if (!parent || !box || !target || !viewport) return;
        const local = (node: UITransform): Rect => {
            const world = node.getBoundingBoxToWorld();
            const min = parent.convertToNodeSpaceAR(new Vec3(world.xMin, world.yMin));
            const max = parent.convertToNodeSpaceAR(new Vec3(world.xMax, world.yMax));
            return new Rect(min.x, min.y, max.x - min.x, max.y - min.y);
        };
        const actor = local(target), available = local(viewport);
        const width = box.width, height = box.height;
        const clampLeft = (left: number) => Math.max(available.xMin + this.margin,
            Math.min(available.xMax - width - this.margin, left));
        const centered = clampLeft(actor.center.x - width / 2);
        const clampTop = (top: number) => Math.max(available.yMin + height + this.margin, Math.min(available.yMax - this.margin, top));
        const columns = [centered, clampLeft(available.xMin + this.margin), clampLeft(available.xMax - width - this.margin)];
        const candidates = columns
            .flatMap(left => [actor.yMin - this.gap, actor.yMax + this.gap + height].map(top => ({ left, top: clampTop(top) })));
        // Prefer the fox's immediate surroundings, then the viewport edges when native scenery overlaps.
        candidates.push(...columns.flatMap(left => [available.yMax - this.margin, available.yMin + height + this.margin]
            .map(top => ({ left, top: clampTop(top) }))));
        const obstacles = [{ box: actor, weight: this.protectedObstacleWeight },
            ...this.obstacles.filter(n => n.activeInHierarchy).map(n => ({ box: local(n.getComponent(UITransform)!), weight: this.protectedObstacleWeight })),
            ...this.sceneObstacles.filter(n => n.activeInHierarchy && n.getComponent(UITransform))
                .map(n => ({ box: local(n.getComponent(UITransform)!), weight: 1 }))];
        const score = ({ left, top }: { left: number; top: number }) => obstacles.reduce((sum, { box, weight }) => {
            const w = Math.max(0, Math.min(left + width, box.xMax) - Math.max(left, box.xMin));
            const h = Math.max(0, Math.min(top, box.yMax) - Math.max(top - height, box.yMin));
            return sum + w * h * weight;
        }, 0);
        const { left, top } = candidates.reduce((best, candidate) => score(candidate) < score(best) ? candidate : best);
        this.node.setPosition(left, top, this.node.position.z);
        if (this.pointer) {
            const below = top - height / 2 < actor.center.y;
            const x = Math.max(this.pointerInset, Math.min(width - this.pointerInset, actor.center.x - left));
            this.pointer.setPosition(x, below ? 6 : -height - 6, this.pointer.position.z);
            this.pointer.setRotationFromEuler(0, 0, below ? 0 : 180);
        }
    }
}
