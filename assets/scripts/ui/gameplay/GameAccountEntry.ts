import { _decorator, Button, Component, isValid, Label, Node } from 'cc';
import { openGameAccount } from './GameAccountDialog';
const { ccclass, property } = _decorator;
@ccclass('GameAccountEntry')
export class GameAccountEntry extends Component {
    @property(Button) button: Button | null = null;
    @property(Label) statusLabel: Label | null = null;
    @property(Node) overlayRoot: Node | null = null;
    private opening = false;
    protected onEnable(): void { this.button!.node.on(Button.EventType.CLICK, this.open, this); }
    private async open(): Promise<void> {
        if (this.opening || !this.overlayRoot?.parent) return;
        this.opening = true;
        const profile = this.overlayRoot;
        try {
            await openGameAccount(profile.parent!, () => {
                this.opening = false;
                if (isValid(profile, true)) profile.active = true;
            });
            if (isValid(profile, true)) profile.active = false;
        }
        catch { this.opening = false; if (this.statusLabel && isValid(this.statusLabel, true)) this.statusLabel.string = '暂未打开，请重试'; }
    }
    protected onDisable(): void { if (this.button && isValid(this.button, true)) this.button.node.off(Button.EventType.CLICK, this.open, this); }
}
