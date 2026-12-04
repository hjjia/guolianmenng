import { _decorator, Component } from 'cc';
import { FriendPkBattle } from './FriendPkBattle';
import { takePkBattle } from './FriendPkNavigation';
import { BattleController } from './controllers/BattleController';
const { ccclass, property } = _decorator;
/** Serialized Battle scene adapter; the launch and map scenes own their own controllers. */
@ccclass('GameplayScreen')
export class GameplayScreen extends Component {
    @property
    sceneKind = 'Battle';
    controller!: BattleController;
    onLoad(): void {
        const pk = takePkBattle();
        if (pk) {
            this.node.getChildByName('PkControls')!.getComponent(FriendPkBattle)!.begin(pk.match, pk.owner, pk.delta);
            return;
        }
        this.controller = new BattleController(this.node);
        this.controller.onLoad();
        void this.controller.start();
    }
    update(dt: number): void { this.controller?.board?.advanceIdle(dt); }
    onDestroy(): void { this.controller?.onDestroy(); }
}
