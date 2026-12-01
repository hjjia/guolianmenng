import { _decorator, Button, Color, Component, Enum, Graphics, Label, LabelShadow, Mask, Node, Sprite, SpriteFrame, UITransform, Vec2 } from 'cc';
import { DialogSkinFrame } from './DialogSkinFrame';

const { ccclass, executeInEditMode, property } = _decorator;
export enum DialogContentState { Default, Alternate }
const color = (hex: string, alpha = 255): Color => {
    const n = parseInt(hex.replace('#', ''), 16);
    return new Color(n >> 16 & 255, n >> 8 & 255, n & 255, alpha);
};

/** Editable body nodes mounted into the shared DialogShell. No save, reward or navigation writes. */
@ccclass('DialogContentView')
@executeInEditMode
export class DialogContentView extends Component {
    @property({tooltip:'公共原生皮肤：更新状态、图标与进度，不重新绘制或覆盖文字样式。'}) useAuthoredStyle = false;
    @property({ type: Enum(DialogContentState), tooltip: '设置：地图/对战；兑换：充足/不足；清除：确认/失败。其他内容保持Default。' })
    state = DialogContentState.Default;
    @property([Node]) sections: Node[] = [];
    @property([Number]) sectionStates: number[] = [];
    @property([Number]) sectionSkinMasks: number[] = [];
    @property([Number]) sectionHeights: number[] = [];
    @property([String]) sectionTitles: string[] = [];
    @property([String]) sectionKeys: string[] = [];
    @property([Boolean]) sectionClosable: boolean[] = [];
    @property([Sprite]) primaryButtons: Sprite[] = [];
    @property([Sprite]) secondaryButtons: Sprite[] = [];
    @property([SpriteFrame]) secondaryPlates: SpriteFrame[] = [];
    @property([Sprite]) valueButtons: Sprite[] = [];
    @property([Sprite]) fixedButtons: Sprite[] = [];
    @property([Sprite]) cardBackgrounds: Sprite[] = [];
    @property([Sprite]) dividers: Sprite[] = [];
    @property([Sprite]) stars: Sprite[] = [];
    @property([Label]) bodyLabels: Label[] = [];
    @property([Label]) mutedLabels: Label[] = [];
    @property([Label]) warningLabels: Label[] = [];
    @property([Label]) accentLabels: Label[] = [];
    @property({ type: [Label], tooltip: '按主题accent颜色显示的进度数字。' }) progressValueLabels: Label[] = [];
    @property([Label]) lightLabels: Label[] = [];
    @property([Node]) toggleRoots: Node[] = [];
    @property([Node]) offToggleRoots: Node[] = [];
    @property([Sprite]) artTargets: Sprite[] = [];
    @property([SpriteFrame]) themeArt: SpriteFrame[] = [];
    @property([Label]) themeTextTargets: Label[] = [];
    @property({ type: [String], tooltip: '每个文字目标依次填写世界、果乡、森林、海洋四条文案。' }) themeTexts: string[] = [];
    @property([SpriteFrame]) closeArt: SpriteFrame[] = [];
    @property([Vec2]) artBounds: Vec2[] = [];
    @property([Number]) artFitModes: number[] = [];
    @property([Sprite]) grayscaleArt: Sprite[] = [];
    @property([Node]) symbols: Node[] = [];
    @property([String]) symbolKinds: string[] = [];
    @property([Node]) progressRoots: Node[] = [];
    @property([Node]) previewFrames: Node[] = [];
    @property([Sprite]) progressFills: Sprite[] = [];
    @property([Node]) roundedMasks: Node[] = [];
    @property([Number]) maskRadii: number[] = [];
    @property({ min: 0, tooltip: '个人旅程使用相同面板高度和正文坐标，仅更换皮肤。0沿用其他业务原有尺寸。' }) uniformPanelHeight = 0;
    @property uniformContentY = -45;
    @property({ range: [0, 1, .01] }) progress = .5;
    @property([Sprite]) disabledInAlternate: Sprite[] = [];
    @property({ type: [Sprite], tooltip: '与Disabled In Alternate对应的彩色边框副本，放在反向圆角Mask内以保留禁用按钮的金边。' }) disabledColorRims: Sprite[] = [];
    @property({ type: [Node], tooltip: '仅在Alternate显示，预留布局位置；例如补充道具的金币不足提示。' }) alternateOnlyRoots: Node[] = [];
    private frame: DialogSkinFrame | null = null;
    private signature = '';
    private section = -1;

    protected onEnable(): void { this.signature = ''; this.refresh(); }
    protected onValidate(): void { this.signature = ''; }
    protected update(): void {
        const frame = this.getComponentInChildren(DialogSkinFrame);
        const next = [frame?.uuid, frame?.skin, this.state, this.progress].join('|');
        if (next !== this.signature) this.refresh();
    }

    refresh(): void {
        const frame = this.getComponentInChildren(DialogSkinFrame);
        if (!frame?.titleLabel) return;
        if (frame !== this.frame) {
            this.frame = frame;
            frame.primaryButtons = this.primaryButtons; frame.secondaryButtons = this.secondaryButtons;
            if (this.secondaryPlates.length===4) frame.secondaryFrames=this.secondaryPlates;
            frame.valueButtons = this.valueButtons; frame.rowBackgrounds = this.cardBackgrounds;
            frame.dividers = this.dividers; frame.stars = this.stars;
            frame.bodyLabels = this.bodyLabels; frame.mutedLabels = this.mutedLabels; frame.toggleRoots = this.toggleRoots; frame.offToggleRoots = this.offToggleRoots;
        }
        let selected = this.sections.findIndex((_, i) => this.sectionStates[i] === this.state && (this.sectionSkinMasks[i] & (1 << frame.skin)) !== 0);
        if (selected < 0) selected = this.sections.findIndex((_, i) => (this.sectionSkinMasks[i] & (1 << frame.skin)) !== 0);
        if (selected < 0) selected = 0;
        this.sections.forEach((node, i) => { node.active = i === selected; });
        this.alternateOnlyRoots.forEach(node => { node.active = this.state === DialogContentState.Alternate; });
        frame.stars=this.stars.filter(sprite=>sprite.node.activeInHierarchy);
        if (this.section !== selected || !this.signature) {
            frame.bodyHeight = this.sectionHeights[selected] ?? 520;
            frame.titleLabel.string = this.sectionTitles[selected] ?? '';
            frame.showClose = this.sectionClosable[selected] ?? true;
            this.section = selected;
        }
        frame.fixedPanelHeight = this.uniformPanelHeight;
        frame.fixedContentOriginY = this.uniformContentY;
        if (this.closeArt.length===4) frame.closeFrames = this.closeArt;
        frame.rebuild();
        this.fixedButtons.forEach(sprite => {
            if(this.useAuthoredStyle)return;
            const image=sprite.spriteFrame, box=sprite.node.parent?.getComponent(UITransform);
            if (!image || !box) return;
            const scale=box.height/image.originalSize.height;
            sprite.type=Sprite.Type.SLICED;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
            sprite.node.setScale(scale,scale,1);
            sprite.node.getComponent(UITransform)!.setContentSize(box.width/scale,image.originalSize.height);
        });
        const catalog = frame.skinCatalog?.json as { skins: { palette: { ink: string; muted: string; accent: string; rim: string } }[] } | undefined;
        const palette = catalog?.skins[frame.skin]?.palette;
        if (!palette) return;
        this.themeTextTargets.forEach((label,i) => {
            const text=this.themeTexts[i*4+frame.skin];
            if (text!==undefined) label.string=text;
        });
        if(!this.useAuthoredStyle){this.warningLabels.forEach(label => { label.color = color(frame.skin === 3 ? '#A54849' : '#B45536'); });
        this.accentLabels.forEach(label => { label.color = color(palette.ink); });
        this.progressValueLabels.forEach(label => { label.color = color(palette.accent); });
        this.lightLabels.forEach(label => {
            label.color = color('#FFF3CF');
            const shadow=(label.getComponent(LabelShadow)||label.addComponent(LabelShadow))!;
            shadow.color=color('#543115',160);shadow.offset=new Vec2(0,-1);shadow.blur=2;
        });
        }
        this.artTargets.forEach((sprite, i) => {
            const image = this.themeArt[i * 4 + frame.skin], box = this.artBounds[i];
            if (!image || !box) return;
            sprite.spriteFrame = image; sprite.sizeMode = Sprite.SizeMode.CUSTOM; sprite.trim = false;
            const cover = this.artFitModes[i] === 1;
            if (this.artFitModes[i]===2) {
                const scale=box.y/image.originalSize.height;
                sprite.type=Sprite.Type.SLICED;sprite.node.getComponent(UITransform)!.setContentSize(box.x/scale,image.originalSize.height);
                sprite.node.setScale(scale,scale,1);return;
            }
            if (this.artFitModes[i]===3) {
                sprite.node.getComponent(UITransform)!.setContentSize(box.x,box.y);
                sprite.node.setScale(1,1,1);return;
            }
            if (this.artFitModes[i]===4) {
                const scale=box.x/image.originalSize.width;
                sprite.node.getComponent(UITransform)!.setContentSize(box.x,image.originalSize.height*scale);
                sprite.node.setScale(1,1,1);return;
            }
            const scale = (cover ? Math.max : Math.min)(box.x / image.originalSize.width, box.y / image.originalSize.height);
            sprite.node.getComponent(UITransform)!.setContentSize(image.originalSize.width * scale, image.originalSize.height * scale);
            sprite.node.setScale(1, 1, 1);
        });
        this.grayscaleArt.forEach(sprite => { sprite.grayscale = true; });
        this.disabledInAlternate.forEach((sprite, i) => {
            sprite.grayscale = this.state === DialogContentState.Alternate;
            const button = sprite.node.parent?.getComponent(Button); if (button) button.interactable = !sprite.grayscale;
            const rim = this.disabledColorRims[i], box = sprite.node.getComponent(UITransform);
            if (rim && box) {
                rim.spriteFrame = sprite.spriteFrame; rim.type = Sprite.Type.SLICED; rim.sizeMode = Sprite.SizeMode.CUSTOM; rim.trim = false;
                rim.node.getComponent(UITransform)?.setContentSize(box.width, box.height);
                rim.node.setScale(sprite.node.scale); rim.node.setPosition(sprite.node.position);
            }
        });
        if(!this.useAuthoredStyle){this.symbols.forEach((node, i) => this.paintSymbol(node, this.symbolKinds[i], palette.accent));
        this.progressRoots.forEach(node => this.paintProgress(node, palette.accent));}
        this.roundedMasks.forEach((node,i) => {
            const mask=node.getComponent(Mask),box=node.getComponent(UITransform);
            if (!mask || !box) return;
            mask.type=Mask.Type.GRAPHICS_STENCIL;
            const g=mask.subComp as Graphics;
            if (!g) return;
            g.clear();g.fillColor=Color.WHITE;
            g.roundRect(-box.width/2,-box.height/2,box.width,box.height,this.maskRadii[i]??12);g.fill();
        });
        this.progressFills.forEach(sprite => {
            sprite.type=Sprite.Type.FILLED;sprite.fillType=Sprite.FillType.HORIZONTAL;
            sprite.fillStart=0;sprite.fillRange=Math.max(0,Math.min(1,this.progress));
        });
        this.previewFrames.forEach(node => {
            if(this.useAuthoredStyle)return;
            const g=node.getComponent(Graphics)||node.addComponent(Graphics),box=node.getComponent(UITransform)!;
            g.clear();g.fillColor=color('#FFF1CE');g.roundRect(-box.width/2,-box.height/2,box.width,box.height,14);g.fill();
            g.strokeColor=color('#D3A24D');g.lineWidth=3;g.roundRect(-box.width/2,-box.height/2,box.width,box.height,14);g.stroke();
        });
        this.signature = [frame.uuid, frame.skin, this.state, this.progress].join('|');
    }

    private paintSymbol(node: Node, kind: string, accent: string): void {
        const g = node.getComponent(Graphics) || node.addComponent(Graphics), box = node.getComponent(UITransform)!;
        const r = Math.min(box.width, box.height) * .36; g.clear();
        g.strokeColor = color('#D2A34B'); g.fillColor = color(accent); g.lineWidth = Math.max(3, r * .19);
        if (kind==='sparkle') {
            const w=box.width,h=box.height;g.fillColor=color('#FFF9CE');
            g.moveTo(0,h/2);g.lineTo(w*.12,h*.12);g.lineTo(w/2,0);g.lineTo(w*.12,-h*.12);
            g.lineTo(0,-h/2);g.lineTo(-w*.12,-h*.12);g.lineTo(-w/2,0);g.lineTo(-w*.12,h*.12);g.close();g.fill();return;
        }
        if (kind==='vertical-rule') {
            g.fillColor=color('#D2A34B');g.rect(-.8,-box.height/2,1.6,box.height);g.fill();return;
        }
        if (kind==='rule') { g.fillColor=color('#D2A34B');g.rect(-box.width/2,-.7,box.width,1.4);g.fill();return; }
        if (kind === 'retry' || kind === 'reset') {
            const radius=kind==='reset'?r*.98:r*.82;
            g.lineWidth=r*.28;g.arc(0,0,radius,-.12,Math.PI*1.67,false);g.stroke();
            g.strokeColor=color(kind==='reset'?'#BD7954':accent);g.lineWidth=r*.18;
            g.arc(0,0,radius,-.12,Math.PI*1.67,false);g.stroke();
            g.fillColor=color(kind==='reset'?'#BD7954':accent);
            g.moveTo(radius+r*.16,r*.3);g.lineTo(radius-r*.34,r*.27);g.lineTo(radius-r*.05,-r*.18);g.close();g.fill();
        } else {
            for (const direction of kind === 'swap' ? [-1, 1] : [1]) {
                const y = kind === 'swap' ? direction * r * .28 : 0;
                g.moveTo(-r * direction, y); g.lineTo(r * direction, y); g.stroke();
                g.moveTo(r * direction, y); g.lineTo(r * .4 * direction, y + r * .4); g.lineTo(r * .4 * direction, y - r * .4); g.close(); g.fill();
            }
        }
    }

    private paintProgress(node: Node, accent: string): void {
        const g = node.getComponent(Graphics) || node.addComponent(Graphics), box = node.getComponent(UITransform)!;
        const w = box.width, h = Math.min(box.height, 38); g.clear();
        g.fillColor = color('#A66E27'); g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fill();
        g.fillColor = color('#F9D98A'); g.roundRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, h / 2 - 2); g.fill();
        g.fillColor = color('#B6AA92'); g.roundRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, h / 2 - 4); g.fill();
        const fill = (w - 8) * Math.max(0, Math.min(1, this.progress));
        if (fill > 0) { g.fillColor = color(accent); g.roundRect(-w / 2 + 4, -h / 2 + 4, fill, h - 8, Math.min((h - 8) / 2, fill / 2)); g.fill(); }
        g.fillColor = color('#FFFFFF', 30); g.roundRect(-w / 2 + 8, 2, w - 16, h / 2 - 7, 6); g.fill();
    }
}
