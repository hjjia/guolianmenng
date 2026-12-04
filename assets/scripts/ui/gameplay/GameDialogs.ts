import { BlockInputEvents, Graphics, Label, Node, UITransform, view } from 'cc';
import { appear, button, gameStyle, plaque, roundRect, text, uiNode, woodPanel } from './GameUI';
import { alignEditorUI, editorTemplate } from './EditorUI';
import { color } from './GameUI';
import { DialogRuntime } from './DialogRuntime';
import { currentScreenInsets } from './SafeAreaLayout';

export type DialogKind = 'none' | 'intro' | 'guide' | 'pause' | 'themes' | 'result' | 'restart' | 'shop' | 'chapter' | 'error' | 'profile' | 'reset' | 'locked' | 'bridge' | 'continue' | 'abandon' | 'stamina' | 'treasure' | 'garden-atlas' | 'experience-invite';
export type DialogVariant = 'settings-map' | 'settings-battle' | 'win' | 'loss' | 'restart' | 'switch' | 'load-error' | 'restore' | 'continue' | 'abandon' | 'stamina-empty' | 'stamina-restored';
const VARIANTS: Record<DialogVariant, string> = {
    'settings-map': 'Settings', 'settings-battle': 'Settings', win: 'Win', loss: 'Loss',
    restart: 'Restart', switch: 'Switch', 'load-error': 'LoadError', restore: 'Restore',
    continue: 'Continue', abandon: 'Continue', 'stamina-empty': 'Switch', 'stamina-restored': 'Restore',
};

export class GameDialogs {
    readonly root: Node;
    kind: DialogKind = 'none';
    current: DialogRuntime | null = null;
    skinOverride: string | null = null;
    get content(): DialogRuntime { if (!this.current) throw new Error('Business dialog is not loaded.'); return this.current; }
    get panel(): Node | null { return this.current?.frame.node || this.root.getChildByName('DialogPanel'); }
    actionNode(name: string): Node | null { return this.current?.actionNode(name) || this.panel?.getChildByName(name) || null; }

    constructor(private readonly canvas: Node) {
        this.root = uiNode('GameDialogs', canvas, 720, 1280);
        this.root.addComponent(BlockInputEvents); this.root.active = false;
    }

    open(kind: DialogKind, height: number, variant?: DialogVariant): Node {
        this.clear(); this.kind = kind; this.root.active = true;
        this.root.getComponent(UITransform)!.setContentSize(720, view.getVisibleSize().height);
        this.root.setSiblingIndex(this.canvas.children.length - 1);
        const key = variant ? VARIANTS[variant] : kind === 'pause' ? 'Settings' : kind === 'profile' ? 'Profile' : kind === 'guide' ? 'BattleGuide' : kind === 'intro' ? 'Intro'
            : kind === 'result' ? height >= 760 ? 'Win' : 'Loss' : kind === 'restart' ? height === 440 ? 'Switch' : 'Restart'
            : kind === 'shop' ? 'Shop' : kind === 'chapter' ? 'Chapter' : kind === 'locked' ? 'Locked' : kind === 'experience-invite' ? 'WorldExperience'
            : kind === 'garden-atlas' ? 'GardenAtlas' : kind === 'bridge' ? 'Bridge' : kind === 'reset' ? 'Reset' : kind === 'error' ? height === 360 ? 'Restore' : 'LoadError' : '';
        const business = key ? editorTemplate('Business/Dialog' + key, this.root) : null;
        if (business) {
            const skin = this.skinOverride || (gameStyle().id === 'pet' ? 'forest' : gameStyle().id);
            this.current = new DialogRuntime(business, key, skin, variant ? variant === 'settings-battle' || variant === 'abandon' : kind === 'pause' && height > 580);
            business.name = 'DialogPanel';
            this.layout();
            appear(this.current.frame.node, 0, this.current.frame.node.scale.x);
            return this.current.frame.node;
        }
        const scrim = uiNode('ModalScrim', this.root, 720, view.getVisibleSize().height);
        roundRect(scrim, 720, view.getVisibleSize().height, gameStyle().backdrop, 0, 160);
        const theme=gameStyle().id;
        const panel=editorTemplate('DialogFrame'+(theme==='fruit'?'Fruit':theme==='pet'?'Pet':'Ocean'),this.root)||woodPanel('DialogPanel',this.root,584,height);
        panel.getComponent(UITransform)!.setContentSize(584,height);
        if(!panel.getChildByName('DialogTitleSign'))plaque('DialogTitleSign', panel, 402, 180, 0, height / 2 - 1);
        const name=kind==='profile'?'DialogProfile':kind==='intro'?'DialogIntro':kind==='pause'?'DialogSettings':kind==='result'&&height>=760?'DialogResult':'';
        const content=name?editorTemplate(name,panel):null;
        if(content){for(const child of [...content.children])child.setParent(panel);content.destroy();}
        if(kind==='pause'&&height<=580)for(const name of ['RestartButton','ReturnToMap','PauseProgress']){const node=panel.getChildByName(name);if(node)node.active=false;}
        panel.getChildByName('DialogTitleSign')?.setSiblingIndex(panel.children.length-1);
        panel.getChildByName('TitleText')?.setSiblingIndex(panel.children.length-1);
        alignEditorUI(panel);
        this.layout(); appear(panel, 0, panel.scale.x); return panel;
    }

    title(parent: Node, name: string, value: string, size = 30): Label {
        if (this.current?.frame.titleLabel) { this.current.frame.titleLabel.string = value; return this.current.frame.titleLabel; }
        const authored=parent.getChildByName('TitleText')?.getComponent(Label);
        if(authored){authored.node.name=name;authored.string=value;authored.color=color(gameStyle().id==='ocean'?'#753E35':'#FFF0C5');return authored;}
        const y = parent.getComponent(UITransform)!.height / 2 - 7;
        const label = text(name, parent, value, 0, y, size, 304, '#6D3415');
        return label;
    }

    dismiss(parent: Node, action: () => void): void {
        if (this.current) { this.current.close(action); return; }
        button('DialogClose', parent, '×', 271, parent.getComponent(UITransform)!.height / 2 - 16,
            48, 48, action, { aqua: true, fontSize: 34 });
    }

    paragraph(parent: Node, name: string, value: string, y: number, size = 20, height = 80): Label {
        const label = text(name, parent, value, 0, y, size, 484, '#977044');
        label.node.getComponent(UITransform)!.setContentSize(484, height); return label;
    }

    close(): void { this.clear(); this.root.active = false; this.kind = 'none'; }

    layout(): void {
        const height = view.getVisibleSize().height;
        const insets = currentScreenInsets();
        const fitPanel = (panel: Node, authoredY = 0): void => {
            const box = panel.getComponent(UITransform)!;
            const availableHeight = height - insets.top - insets.bottom - 48;
            const scale = Math.min(1, (720 - insets.left - insets.right - 20) / box.width, availableHeight / box.height);
            const spareY = Math.max(0, (availableHeight - box.height * scale) / 2);
            const offsetY = Math.max(-spareY, Math.min(spareY, authoredY * scale));
            panel.setScale(scale, scale, 1);
            panel.setPosition((insets.left - insets.right) / 2, (insets.bottom - insets.top) / 2 + offsetY);
        };
        this.root.getComponent(UITransform)!.setContentSize(720, height);
        if (this.current) {
            this.current.root.getComponent(UITransform)!.setContentSize(720, height);
            fitPanel(this.current.frame.node, this.current.authoredPanelY);
            const backdrop = this.current.frame.backdrop;
            backdrop?.getComponent(UITransform)?.setContentSize(720, height);
            if (backdrop) {
                const graphics = backdrop.getComponent(Graphics) || backdrop.addComponent(Graphics);
                graphics.clear(); graphics.fillColor = color('#101D28', 175);
                graphics.rect(-360, -height / 2, 720, height); graphics.fill();
            }
        }
        const scrim = this.root.getChildByName('ModalScrim');
        const fallback = this.root.getChildByName('DialogPanel');
        if (!this.current && fallback) fitPanel(fallback);
        if (scrim) {
            scrim.getComponent(UITransform)!.setContentSize(720, height);
            const graphics = scrim.getComponent(Graphics)!; graphics.clear();
            graphics.rect(-360, -height / 2, 720, height); graphics.fill();
        }
    }

    private clear(): void {
        this.current = null;
        // Destruction is deferred. Detach now so a new dialog cannot reuse controls awaiting destruction.
        for (const child of [...this.root.children]) { child.active = false; child.removeFromParent(); child.destroy(); }
    }
}
