import { _decorator, Component, Mat4, Sprite } from 'cc';
const { ccclass, executeInEditMode, property } = _decorator;

/** Keep hidden eyelid quads aligned when an ancestor moves or breathes in Creator 3.8.0. */
@ccclass('CampFoxEyeView')
@executeInEditMode
export class CampFoxEyeView extends Component {
    @property([Sprite]) eyelids: Sprite[] = [];
    private matrices = new Map<Sprite, Mat4>();

    protected lateUpdate(): void {
        for (const sprite of this.eyelids) {
            const matrix = sprite.node.worldMatrix, previous = this.matrices.get(sprite);
            // 3.8.0's sprite assembler checks local transform flags before resolving its world
            // matrix. An eyelid hidden during an ancestor change can retain stale vertices.
            if (!previous || !Mat4.strictEquals(previous, matrix)) {
                sprite.markForUpdateRenderData();
                this.matrices.set(sprite, matrix.clone());
            }
        }
    }
    protected onDisable(): void { this.matrices.clear(); }
}
