import { _decorator, Component, Label, Node } from 'cc';
import type { PkScore } from '../../gameplay/application/FriendPkRules';

const { ccclass, property } = _decorator;

@ccclass('PkDuelUsage')
export class PkDuelUsage extends Component {
    @property(Label) steps: Label = null!;
    @property(Label) extra: Label = null!;
    @property(Node) toolRow: Node = null!;
    @property(Label) hammer: Label = null!;
    @property(Label) shuffle: Label = null!;
    @property(Label) hint: Label = null!;

    show(score?: PkScore): void {
        this.steps.string = score ? score.steps + ' 步' : '—';
        this.extra.node.parent!.active = !!score?.extra;
        if (score?.extra) {
            this.extra.string = score.extraUsed === score.extra
                ? '含加步 ' + score.extraUsed
                : '加步 ' + score.extraUsed + '/' + score.extra;
        }

        const tools = score?.tools;
        this.showCount(this.hammer, tools?.hammer || 0);
        this.showCount(this.shuffle, tools?.shuffle || 0);
        this.showCount(this.hint, tools?.hint || 0);
        this.toolRow.active = !!(tools?.hammer || tools?.shuffle || tools?.hint);
    }

    private showCount(label: Label, count: number): void {
        label.node.parent!.active = count > 0;
        label.string = count > 0 ? '×' + count : '';
    }
}
