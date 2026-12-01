import { _decorator, Color, Component, Label } from 'cc';
const { ccclass, property } = _decorator;
@ccclass('BattleMovesView')
export class BattleMovesView extends Component {
    @property(Label) value: Label | null = null;
    @property(Color) normal = new Color();
    @property(Color) low = new Color();
    @property(Color) won = new Color();
    @property lowThreshold = 3;
    render(steps: number, won: boolean): void {
        if (!this.value) return;
        this.value.string = String(steps);
        this.value.color = won ? this.won : steps <= this.lowThreshold ? this.low : this.normal;
    }
}
