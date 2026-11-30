import { _decorator, Component, Node, UITransform, Widget } from 'cc';
const { ccclass, executeInEditMode, property } = _decorator;

/** Generic fixed-header/scroll-viewport sizing; all spacing is authored in the Inspector. */
@ccclass('GrowthViewportFit')
@executeInEditMode
export class GrowthViewportFit extends Component {
    @property(Node) viewport: Node | null = null;
    @property([Node]) headers: Node[] = [];
    @property gap = 12;
    @property topPadding = 0;
    @property manageTop = true;
    @property(Node) footer: Node | null = null;
    @property bottomGap = 12;
    protected update(): void { this.refresh(); }
    refresh(): void {
        if (!this.enabled || !this.viewport) return;
        const widget = this.viewport.getComponent(Widget);
        if (!widget?.enabled) return;
        const heights = this.headers.filter(n => n.activeInHierarchy).map(n => n.getComponent(UITransform)?.height || 0);
        const top = this.topPadding + heights.reduce((sum, height) => sum + height + this.gap, 0);
        let changed=false;
        if (this.manageTop&&Math.abs(widget.top - top) > .01) { widget.top = top;changed=true; }
        const footerBox=this.footer?.activeInHierarchy?this.footer.getComponent(UITransform):null;
        const footerWidget=this.footer?.getComponent(Widget);
        if(footerBox&&footerWidget){const bottom=footerBox.height+footerWidget.bottom+this.bottomGap;if(Math.abs(widget.bottom-bottom)>.01){widget.bottom=bottom;changed=true;}}
        if(changed)widget.updateAlignment();
    }
}
