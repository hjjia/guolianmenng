import { _decorator, Button, Component, Sprite } from 'cc';
const { ccclass, executeInEditMode, property } = _decorator;
/** Optional disabled appearance; authors can turn it off without changing transaction logic. */
@ccclass('GrowthButtonState')
@executeInEditMode
export class GrowthButtonState extends Component {
    @property grayscaleWhenDisabled = true;
    private signature = '';
    private defaults = new WeakMap<Sprite,boolean>();
    protected onEnable():void {this.refresh();}
    protected update():void {this.refresh();}
    refresh():void {
        if(!this.enabled)return;
        const button=this.node.getComponent(Button);if(!button)return;
        const signature=String(button.interactable)+':'+this.grayscaleWhenDisabled;
        if(signature===this.signature)return;this.signature=signature;
        for(const sprite of this.node.getComponentsInChildren(Sprite)){
            if(!this.defaults.has(sprite))this.defaults.set(sprite,sprite.grayscale);
            sprite.grayscale=this.grayscaleWhenDisabled&&!button.interactable||this.defaults.get(sprite)!;
        }
    }
}
