import { _decorator, Button, Component, Label, isValid, input, Input } from 'cc';
import { MAP_CONTINUE } from './MapUiEvents';

const { ccclass, menu, property } = _decorator;

@ccclass('MapContinueView')
@menu('UI/MapContinueView')
export class MapContinueView extends Component {
    @property(Button) button: Button | null = null;
    @property(Label) caption: Label | null = null;
    @property(Label) hint: Label | null = null;
    @property(Label) journey: Label | null = null;
    @property(Label) routeHeading: Label | null = null;
    @property(Button) rankButton: Button | null = null;
    @property(Button) rankBubble: Button | null = null;
    @property(Label) rankMessage: Label | null = null;
    private readonly rankClick = (): void => { this.clearRankHint(); this.node.emit('open-garden-ranking'); };
    private readonly touchEnd = (): void => { this.scheduleOnce(this.clearRankHint, 0); };
    private readonly clearRankHint = (): void => {
        if (this.rankBubble?.node) this.rankBubble.node.active = false;
        input.off(Input.EventType.TOUCH_END, this.touchEnd, this);
    };
    showRankHint(text: string): void {
        if (!this.rankBubble || !this.rankMessage) return;
        this.rankMessage.string = text; this.rankBubble.node.active = true;
        input.once(Input.EventType.TOUCH_END, this.touchEnd, this);
    }
    private readonly click = (): void => { if (this.button?.interactable) this.node.emit(MAP_CONTINUE); };
    protected onEnable(): void {
        this.rankButton?.node.on(Button.EventType.CLICK, this.rankClick, this);
        this.rankBubble?.node.on(Button.EventType.CLICK, this.rankClick, this);
        this.button?.node.on(Button.EventType.CLICK, this.click, this);
    }
    protected onDisable(): void {
        this.clearRankHint();
        this.rankButton?.node?.off(Button.EventType.CLICK, this.rankClick, this);
        this.rankBubble?.node?.off(Button.EventType.CLICK, this.rankClick, this);
        if (this.button && isValid(this.button, true)) this.button.node.off(Button.EventType.CLICK, this.click, this);
    }
    render(caption: string, enabled: boolean): void {
        if (this.caption) this.caption.string = caption;
        if (this.button) this.button.interactable = enabled;
    }
    renderRoute(world: string, stage: number, resume: boolean, english: boolean, enabled: boolean): void {
        if (this.routeHeading) this.routeHeading.string = english ? (resume ? 'Last played' : 'Current journey') : (resume ? '上次停在' : '当前旅程');
        if (this.journey) this.journey.string = world;
        this.render(english ? (resume ? 'Resume' : 'Start level ' + stage) : (resume ? '继续本局' : '开始第' + stage + '关'), enabled);
    }
    message(value: string): void { if (this.hint) this.hint.string = value; }
}
