import { _decorator, Component } from 'cc';
import { BattleController } from './controllers/BattleController';
const { ccclass, property } = _decorator;
/** Serialized Battle scene adapter; the launch and map scenes own their own controllers. */
@ccclass('GameplayScreen')
export class GameplayScreen extends Component {
    @property
    sceneKind = 'Battle';
    controller!: BattleController;
    onLoad(): void {
        this.controller = new BattleController(this.node);
        this.controller.onLoad();
        void this.controller.start();
    }
    update(dt: number): void { this.controller?.board?.advanceIdle(dt); }
    onDestroy(): void { this.controller?.onDestroy(); }
}
