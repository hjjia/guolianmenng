import { _decorator, Component, Game, game, UITransform, view } from 'cc';
import { EDITOR } from 'cc/env';
import { launchLayout } from './LaunchLayout';
import { currentScreenInsets } from './SafeAreaLayout';

const { ccclass, executeInEditMode, property } = _decorator;

/** Own only viewport fitting. Children retain every position and style authored in Creator. */
@ccclass('LaunchViewport')
@executeInEditMode
export class LaunchViewport extends Component {
    @property(UITransform) landscape: UITransform | null = null;
    @property(UITransform) content: UITransform | null = null;
    @property(UITransform) modalBlocker: UITransform | null = null;
    @property({ min: 0.1, tooltip: '界面整体的最大缩放；背景始终等比铺满。' }) maximumContentScale = 1;

    protected onEnable(): void {
        view.on('canvas-resize', this.fit, this);
        if (!EDITOR) game.on(Game.EVENT_SHOW, this.fit, this);
        this.fit();
    }
    protected onDisable(): void {
        view.off('canvas-resize', this.fit, this);
        if (!EDITOR) game.off(Game.EVENT_SHOW, this.fit, this);
    }
    fit(): void {
        if (!this.landscape || !this.content) throw new Error('LaunchViewport: bind the authored landscape and content stages.');
        const root = this.node.getComponent(UITransform)!;
        const viewport = EDITOR ? root.contentSize : view.getVisibleSize();
        const insets = EDITOR ? { top: 0, bottom: 0 } : currentScreenInsets();
        const model = launchLayout(viewport, this.landscape.contentSize, this.content.contentSize, insets, this.maximumContentScale);
        root.setContentSize(viewport);
        this.landscape.node.setScale(model.landscapeScale, model.landscapeScale, 1);
        this.content.node.setScale(model.contentScale, model.contentScale, 1);
        this.content.node.setPosition(model.contentX, model.contentY);
        if (this.modalBlocker) {
            this.modalBlocker.setContentSize(viewport.width / model.contentScale, viewport.height / model.contentScale);
            this.modalBlocker.node.setPosition(-model.contentX / model.contentScale, -model.contentY / model.contentScale);
        }
    }
}
