import { _decorator, Component, Label, Layout, Node, Sprite } from 'cc';
import type { MechanicGoal } from './mechanics/GardenMechanicPresentation';
const { ccclass, property } = _decorator;

/** Native slots keep every independent goal visible without recreating HUD typography. */
@ccclass('BattleGoalListView')
export class BattleGoalListView extends Component {
    @property([Node]) slots: Node[] = [];
    @property([Sprite]) icons: Sprite[] = [];
    @property([Label]) counts: Label[] = [];
    @property([Node]) completed: Node[] = [];
    render(goals: readonly MechanicGoal[]): void {
        if (goals.length > this.slots.length) throw Error('战斗目标超过原生槽位容量。');
        this.slots.forEach((slot, index) => {
            const goal = goals[index]; slot.active = !!goal;
            if (!goal) return;
            this.icons[index].spriteFrame = goal.icon;
            this.counts[index].string = goal.progressText ?? (goal.remaining === 0 ? '✓' : String(goal.remaining));
            if (this.completed[index]) this.completed[index].active = goal.remaining === 0;
        });
        this.getComponent(Layout)?.updateLayout();
    }
}
