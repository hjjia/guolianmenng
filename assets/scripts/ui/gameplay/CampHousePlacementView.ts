import { _decorator, Component, EventTouch, isValid, Node, UITransform, Vec3 } from 'cc';
import type { CampHomeStatus } from '../../gameplay/application/CampHome';
const { ccclass, property } = _decorator;
type Point = { u: number; v: number };

/** This component exclusively owns player positioning; source poses stay intact until a player places the house. */
@ccclass('CampHousePlacementView')
export class CampHousePlacementView extends Component {
    @property(Node) house: Node | null = null;
    @property(Node) yard: Node | null = null;
    @property dragThreshold = 10;
    private save: ((point: Point, revision: number) => boolean | Promise<boolean>) | undefined;
    private saving = false;
    private status: CampHomeStatus | undefined;
    private touchStart: Vec3 | null = null;
    private origin: Vec3 | null = null;
    private dragging = false;
    private applied = '';
    bind(status: CampHomeStatus, save: NonNullable<CampHousePlacementView['save']>): void {
        this.status = status; this.save = save;
        if (!this.house || !this.yard) throw Error('小屋拖放缺少小屋与庭院绑定。');
        this.house.off(Node.EventType.TOUCH_START, this.down, this); this.house.on(Node.EventType.TOUCH_START, this.down, this);
        this.house.off(Node.EventType.TOUCH_MOVE, this.move, this); this.house.on(Node.EventType.TOUCH_MOVE, this.move, this);
        this.house.off(Node.EventType.TOUCH_END, this.up, this); this.house.on(Node.EventType.TOUCH_END, this.up, this);
        this.house.off(Node.EventType.TOUCH_CANCEL, this.cancel, this); this.house.on(Node.EventType.TOUCH_CANCEL, this.cancel, this);
        this.restore();
    }
    private local(event: EventTouch): Vec3 {
        const point = event.getUILocation();
        return this.house!.parent!.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(point.x, point.y));
    }
    private down(event: EventTouch): void {
        if (this.saving || !this.status?.invited || this.status.level < 1) return;
        this.touchStart = this.local(event); this.origin = this.house!.position.clone(); this.dragging = false;
        event.propagationStopped = true;
    }
    private limits() {
        const area = this.yard!.getComponent(UITransform)!.getBoundingBox();
        const box = this.house!.getComponent(UITransform)!;
        const scale = this.house!.scale, anchor = box.anchorPoint;
        return { x: area.x + box.width * scale.x * anchor.x, y: area.y + box.height * scale.y * anchor.y,
            width: Math.max(0, area.width - box.width * scale.x), height: Math.max(0, area.height - box.height * scale.y) };
    }
    private move(event: EventTouch): void {
        if (!this.touchStart || !this.origin) return;
        const point = this.local(event), dx = point.x - this.touchStart.x, dy = point.y - this.touchStart.y;
        if (!this.dragging && Math.hypot(dx, dy) < this.dragThreshold) return;
        this.dragging = true;
        const b = this.limits();
        this.house!.setPosition(Math.max(b.x, Math.min(b.x + b.width, this.origin.x + dx)),
            Math.max(b.y, Math.min(b.y + b.height, this.origin.y + dy)), this.origin.z);
        event.propagationStopped = true;
    }
    private async up(event: EventTouch): Promise<void> {
        if (!this.touchStart) return;
        const wasDragging = this.dragging, origin = this.origin!;
        this.touchStart = null; this.origin = null; this.dragging = false;
        if (!wasDragging) return;
        const b = this.limits(), pos = this.house!.position;
        const unit = (value: number) => Math.max(0, Math.min(1, value));
        const point = { u: b.width ? unit((pos.x - b.x) / b.width) : 0, v: b.height ? unit((pos.y - b.y) / b.height) : 0 };
        event.propagationStopped = true;
        this.saving=true;
        try {
            const saved=await this.save?.(point,this.status!.revision);
            if(!isValid(this,true)||!this.house||!isValid(this.house,true))return;
            if(!saved)this.house.setPosition(origin);else this.applied=this.key(point);
        } finally {this.saving=false;}
    }
    private cancel(): void {
        if (this.origin && this.house) this.house.setPosition(this.origin);
        this.touchStart = null; this.origin = null; this.dragging = false;
    }
    private key(point: Point): string { const b = this.limits(); return [point.u, point.v, b.x, b.y, b.width, b.height].join(':'); }
    private restore(): void {
        const point = this.status?.housePlacement;
        if (!point || this.touchStart || this.saving) return;
        const key = this.key(point); if (key === this.applied) return;
        const b = this.limits(); this.house!.setPosition(b.x + b.width * point.u, b.y + b.height * point.v, this.house!.position.z);
        this.applied = key;
    }
    protected lateUpdate(): void { if (this.house && this.yard) this.restore(); }
    protected onDisable(): void { this.cancel(); }
    protected onDestroy(): void {
        if (!this.house || !isValid(this.house,true)) return;
        this.house?.off(Node.EventType.TOUCH_START, this.down, this); this.house?.off(Node.EventType.TOUCH_MOVE, this.move, this);
        this.house?.off(Node.EventType.TOUCH_END, this.up, this); this.house?.off(Node.EventType.TOUCH_CANCEL, this.cancel, this);
    }
}
