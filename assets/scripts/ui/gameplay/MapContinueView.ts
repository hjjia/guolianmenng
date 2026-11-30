import { _decorator, Button, Component, Label, isValid } from 'cc';
import { MAP_CONTINUE } from './MapUiEvents';

const { ccclass, menu, property } = _decorator;

@ccclass('MapContinueView')
@menu('UI/MapContinueView')
export class MapContinueView extends Component {
    @property(Button) button: Button | null = null;
    @property(Label) caption: Label | null = null;
    @property(Label) hint: Label | null = null;
    @property(Label) journey: Label | null = null;
    private readonly click = (): void => { if (this.button?.interactable) this.node.emit(MAP_CONTINUE); };
    protected onEnable(): void { this.button?.node.on(Button.EventType.CLICK, this.click, this); }
    protected onDisable(): void { if (this.button && isValid(this.button, true)) this.button.node.off(Button.EventType.CLICK, this.click, this); }
    render(caption: string, enabled: boolean): void {
        if (this.caption) this.caption.string = caption;
        if (this.button) this.button.interactable = enabled;
    }
    showJourney(value:string):void {if(this.journey){this.journey.string=value;this.journey.node.active=!!value&&!this.hint?.string;}}
    message(value: string): void { if (this.hint) this.hint.string = value; if(this.journey)this.journey.node.active=!value&&!!this.journey.string; }
}
