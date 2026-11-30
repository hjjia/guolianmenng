import { _decorator, Animation, AnimationClip, Button, Component, isValid, Label, Node, Sprite } from 'cc';
import type { CampHomeStatus } from '../../gameplay/application/CampHome';
const { ccclass, property } = _decorator;

export type CampHomeAction = 'primary' | 'fox' | 'workshop' | 'collection' | 'services' | 'gifts' | 'tasks'
    | 'wheel' | 'commissions' | 'milestones' | 'orchard' | 'back' | 'stamina';
export interface CampHomeIndicators { orchardAvailable: boolean; dailyReady: boolean; giftsReady: boolean; }

/** Saved scene states own the art, geometry and animation. This view binds data and interactions. */
@ccclass('CampHomeView')
export class CampHomeView extends Component {
    @property(Label) coins: Label | null = null;
    @property(Label) stamina: Label | null = null;
    @property(Label) backCaption: Label | null = null;
    @property(Label) title: Label | null = null;
    @property(Label) note: Label | null = null;
    @property(Label) progress: Label | null = null;
    @property(Label) primaryCaption: Label | null = null;
    @property(Sprite) progressFill: Sprite | null = null;
    @property(Node) progressGroup: Node | null = null;
    @property(Node) actor: Node | null = null;
    @property(Node) invitation: Node | null = null;
    @property(Node) houseDragHint: Node | null = null;
    @property(Node) dailyDot: Node | null = null;
    @property(Node) giftDot: Node | null = null;
    @property([Node]) dwellings: Node[] = [];
    @property([Button]) controls: Button[] = [];
    @property([String]) controlKeys: CampHomeAction[] = [];
    @property(Animation) foxAnimation: Animation | null = null;
    @property(AnimationClip) reaction: AnimationClip | null = null;
    @property(Animation) expression: Animation | null = null;
    @property(AnimationClip) happyExpression: AnimationClip | null = null;
    @property responseDuration = 3.5;
    @property([String]) greetings: string[] = [];
    private handlers = new Map<Button, () => void>();
    private goalTitle = '';
    private responding = false;
    private greetingIndex = 0;

    bind(actions: Record<CampHomeAction, () => void>): void {
        if (this.controls.length !== this.controlKeys.length) throw Error('CampHomePage 缺少交互绑定。');
        this.controls.forEach((button, index) => {
            const action = actions[this.controlKeys[index]];
            if (!action) throw Error('未知营地动作：' + this.controlKeys[index]);
            this.bindButton(button, action);
        });
    }
    private bindButton(button: Button, action: () => void): void {
        const previous = this.handlers.get(button);
        if (previous) button.node.off(Button.EventType.CLICK, previous);
        button.node.on(Button.EventType.CLICK, action); this.handlers.set(button, action);
    }

    render(status: CampHomeStatus, coins: number, lives: string, busy: boolean, indicators: CampHomeIndicators, backCaption?: string): void {
        if (!this.coins || !this.stamina || !this.title || !this.note || !this.progress || !this.primaryCaption
            || !this.actor || !this.invitation || !this.houseDragHint || !this.progressGroup || !this.progressFill || !this.dwellings[status.level])
            throw Error('CampHomePage 缺少场景或文字绑定。');
        this.coins.string = String(coins); this.stamina.string = lives;
        if (this.backCaption && backCaption) this.backCaption.string = backCaption;
        this.actor.active = status.invited;
        this.invitation.active = true;
        this.dwellings.forEach((node, level) => { node.active = status.invited && level === status.level; });
        this.houseDragHint.active = status.invited && status.level > 0;
        this.progressGroup.active = status.invited && !status.completed;
        this.progress.string = status.progress + ' / ' + status.required;
        this.progressFill.fillRange = status.required ? status.progress / status.required : 0;
        if (!status.unlocked) {
            this.goalTitle = '前面有片小天地，等你来看看。';
            this.note.string = '先完成果园第1关';
            this.primaryCaption.string = '去闯关';
        } else if (!status.invited) {
            this.goalTitle = '邀小灵狐一起，在这里安家吧。';
            this.note.string = '第一位伙伴，正在等你';
            this.primaryCaption.string = '免费邀请';
        } else if (status.completed) {
            this.goalTitle = '一起种花，把这里变成家。';
            this.note.string = '按住小屋可拖放 · 闯关收集花种';
            this.primaryCaption.string = '去闯关';
        } else {
            this.goalTitle = status.ready ? '终于可以布置新家啦！' : [
                '我想有个家，你能帮帮我吗？', '想搭个小棚，帮小窝挡挡雨。', '想和你住进暖暖的小屋。',
            ][status.level];
            this.note.string = status.ready ? status.next + '已可布置' : '再过' + status.remaining + '关，就能布置' + status.next;
            this.primaryCaption.string = status.ready ? '立即布置' : '去闯关';
        }
        if (!this.responding) this.title.string = this.goalTitle;
        if (this.dailyDot) this.dailyDot.active = indicators.dailyReady || indicators.giftsReady;
        if (this.giftDot) this.giftDot.active = indicators.giftsReady;
        this.controls.forEach((button, index) => {
            button.interactable = !busy && (this.controlKeys[index] !== 'orchard' || indicators.orchardAvailable);
        });
    }

    speak(message: string): void {
        if (!this.title) return;
        this.unschedule(this.restoreGoal); this.responding = true; this.title.string = message;
        this.scheduleOnce(this.restoreGoal, this.responseDuration);
    }
    private restoreGoal = (): void => {
        this.responding = false; if (this.title) this.title.string = this.goalTitle;
    };
    playReaction(message?: string): void {
        this.speak(message || this.greetings[this.greetingIndex++ % this.greetings.length] || '有你在，这里就像家一样。');
        if (this.expression && this.happyExpression) {
            this.expression.off(Animation.EventType.FINISHED, this.resumeExpression, this);
            this.expression.once(Animation.EventType.FINISHED, this.resumeExpression, this);
            this.expression.play(this.happyExpression.name);
        }
        const animation = this.foxAnimation;
        if (!this.actor?.activeInHierarchy || !animation || !this.reaction) return;
        animation.off(Animation.EventType.FINISHED, this.resumeIdle, this);
        animation.once(Animation.EventType.FINISHED, this.resumeIdle, this);
        animation.play(this.reaction.name);
    }
    private resumeExpression(): void {
        if (this.expression?.defaultClip && isValid(this.expression, true)) this.expression.play(this.expression.defaultClip.name);
    }
    private resumeIdle(): void {
        if (this.foxAnimation?.defaultClip && isValid(this.foxAnimation, true))
            this.foxAnimation.play(this.foxAnimation.defaultClip.name);
    }
    protected onDestroy(): void {
        this.handlers.forEach((action, button) => { if (isValid(button, true)) button.node.off(Button.EventType.CLICK, action); });
        this.handlers.clear();
        if (this.foxAnimation && isValid(this.foxAnimation, true)) this.foxAnimation.off(Animation.EventType.FINISHED, this.resumeIdle, this);
        if (this.expression && isValid(this.expression, true)) this.expression.off(Animation.EventType.FINISHED, this.resumeExpression, this);
        this.unschedule(this.restoreGoal);
    }
}
