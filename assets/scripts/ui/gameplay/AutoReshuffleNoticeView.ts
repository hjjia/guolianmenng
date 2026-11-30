import { _decorator, Animation, Component, isValid, Label } from 'cc';
import type { BoardFeedback } from './BoardFeedback';
import type { GameLanguage } from './GameText';

const { ccclass, property } = _decorator;

/** Layout and reading time belong to AutoReshuffleNotice.prefab and its clip. */
@ccclass('AutoReshuffleNoticeView')
export class AutoReshuffleNoticeView extends Component {
    @property(Label) message: Label | null = null;
    @property(Animation) animation: Animation | null = null;

    async show(feedback: Pick<BoardFeedback, 'play'>, language: GameLanguage): Promise<void> {
        if (!this.message || !this.animation?.defaultClip)
            throw Error('AutoReshuffleNotice.prefab 缺少文字或动画绑定。');
        this.message.string = language === 'en' ? 'No matches · reshuffling…' : '暂无可连，自动重排中…';
        this.node.active = true;
        this.node.setSiblingIndex(this.node.parent!.children.length - 1);
        try { await feedback.play(this.node, this.animation.defaultClip.name); }
        finally { if (isValid(this.node, true)) this.node.active = false; }
    }
}
