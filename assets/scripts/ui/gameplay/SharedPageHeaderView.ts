import { _decorator, Button, Component, Label } from 'cc';
const { ccclass, property } = _decorator;

/** Native header bindings shared by maps and commerce; each page keeps its navigation rules. */
@ccclass('SharedPageHeaderView')
export class SharedPageHeaderView extends Component {
    @property(Label) title: Label | null = null;
    @property(Label) coins: Label | null = null;
    @property(Label) staminaCount: Label | null = null;
    @property(Button) returnButton: Button | null = null;
    @property(Button) staminaButton: Button | null = null;

    render(title: string, coins: number, lives: number, maximum: number): void {
        if (!this.title || !this.coins || !this.staminaCount) throw Error('公共头部缺少原生文字绑定。');
        this.title.string = title;
        this.coins.string = String(coins);
        this.staminaCount.string = `${lives}/${maximum}`;
    }
}
