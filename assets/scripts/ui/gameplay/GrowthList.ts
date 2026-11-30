import { _decorator, Component, instantiate, Node, Prefab } from 'cc';
const { ccclass, property } = _decorator;

/** Only data-driven instances are created at runtime; their appearance and Layout live in assets. */
@ccclass('GrowthList')
export class GrowthList extends Component {
    @property(Prefab) itemTemplate: Prefab | null = null;
    @property minimumItems = 0;
    setRows<T>(rows: readonly T[], bind: (node: Node, row: T | undefined, index: number) => void, templateForRow?: (row: T | undefined, index: number) => Prefab | null): void {
        if (!this.itemTemplate) throw new Error('未绑定列表物品Prefab：' + this.node.name);
        for (const child of [...this.node.children]) { child.active = false; child.removeFromParent(); child.destroy(); }
        for (let index = 0; index < Math.max(rows.length, this.minimumItems); index++) {
            const node = instantiate(templateForRow?.(rows[index], index) || this.itemTemplate);
            node.parent = this.node;
            bind(node, rows[index], index);
        }
    }
}
