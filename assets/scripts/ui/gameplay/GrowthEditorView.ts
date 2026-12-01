import { _decorator, Component, Enum, instantiate, Label, Layout, Node, Prefab, ScrollView, UITransform, Vec2, Widget, view } from 'cc';
import { EDITOR } from 'cc/env';
import { currentScreenInsets } from './SafeAreaLayout';
import { GrowthFrameFit } from './GrowthFrameFit';
import { GrowthModalFit } from './GrowthModalFit';
import { ShopCatalogView } from './ShopCatalogView';
import { GrowthViewportFit } from './GrowthViewportFit';
import { GrowthDialogShell } from './GrowthDialogShell';
import { growthPrefab } from './GrowthAssets';
const { ccclass, executeInEditMode, property } = _decorator;
enum PreviewPage { 商店补给, 合成工坊, 头像收藏, 背包, 营地, 花轮, 每日任务, 采集委托, 旅途礼物, 旅途纪念, 营地日常 }
const PREVIEW_KEYS = ['supply','workshop','collection','backpack','camp','wheel','quests','commissions','gifts','milestones','services'];

/** Authored scene hierarchy and prefab library. No business-specific positions are calculated here. */
@ccclass('GrowthEditorView')
@executeInEditMode
export class GrowthEditorView extends Component {
    @property(Node) screen: Node | null = null;
    @property(Widget) backdrop: Widget | null = null;
    @property(Widget) campBackdrop: Widget | null = null;
    @property(Label) loading: Label | null = null;
    @property([Node]) pages: Node[] = [];
    @property([String]) pageKeys: string[] = [];
    @property({ type: Node, tooltip: '覆盖页面下保留显示的原生底层页面。' }) overlayBase: Node | null = null;
    @property([String]) overlayPageKeys: string[] = [];
    @property(Node) pageNavigation: Node | null = null;
    @property(Node) pageHeader: Node | null = null;
    @property({ tooltip: '圆形返回按钮使用 Prefab 内的箭头；独立功能页可显示完整返回文案。' }) showFullBackCaption = true;
    @property([String]) navigationPageKeys: string[] = [];
    @property([Prefab]) templates: Prefab[] = [];
    @property({ type: [Prefab], editorOnly: true }) previewTemplates: Prefab[] = [];
    @property([String]) templateKeys: string[] = [];
    @property designWidth = 390;
    @property({ tooltip: '布局更新后递增：首次打开时清除旧布局的滚动偏移，随后继续保存新位置。0 沿用原有记录。' }) layoutRevision = 0;
    @property({ type: Enum(PreviewPage), tooltip: '编辑器预览页面；运行时由导航逻辑选择。' }) previewPage = PreviewPage.商店补给;
    private lastPreview = -1;
    private currentPage: Node | null = null;
    private loadedTemplates = new Map<string, Prefab>();
    protected onLoad(): void { this.fit(); if (EDITOR) this.preview(); }
    protected update(): void { if (EDITOR) { this.fit(); this.preview(); } }
    private preview(): void {
        if (this.lastPreview === this.previewPage) return;
        this.lastPreview = this.previewPage;
        this.setLoading(false);
        this.show(this.pageKeys.includes(PREVIEW_KEYS[this.previewPage]) ? PREVIEW_KEYS[this.previewPage] : this.pageKeys[0]);
    }
    setLoading(loading: boolean, message?: string): void {
        if (this.screen) this.screen.active = !loading;
        if (this.loading) { this.loading.node.active = loading; if (message) this.loading.string = message; }
    }
    fit(): void {
        if(!this.enabled)return;
        const parent = this.node.parent?.getComponent(UITransform);
        const visible = EDITOR && parent ? parent.contentSize : view.getVisibleSize();
        const insets = EDITOR ? { left: 0, right: 0, top: 0, bottom: 0 } : currentScreenInsets();
        const scale = (visible.width - insets.left - insets.right) / this.designWidth;
        this.node.setScale(scale, scale, 1);
        this.node.getComponent(UITransform)!.setContentSize(this.designWidth, (visible.height-insets.top-insets.bottom)/scale);
        this.node.setPosition(-visible.width/2+insets.left, visible.height/2-insets.top);
        // The canvas owns the background bounds while the content uses the safe-area root.
        if (!EDITOR) for (const backdrop of [this.backdrop, this.campBackdrop]) if (backdrop) backdrop.target = this.node.parent;
        this.node.getComponentsInChildren(Widget).forEach(widget => {if(widget.enabled&&widget.node.activeInHierarchy)widget.updateAlignment();});
    }
    show(key: string): Node {
        const index = this.pageKeys.indexOf(key);
        if (index < 0 || !this.pages[index]) throw new Error('未配置Cocos页面：' + key);
        const overlay = !!this.overlayBase && this.overlayPageKeys.includes(key);
        this.pages.forEach((node, i) => node.active = i === index || overlay && node === this.overlayBase);
        if (this.campBackdrop) {
            this.campBackdrop.node.active = key === 'camp' || overlay;
            if (this.backdrop) this.backdrop.node.active = !this.campBackdrop.node.active;
        }
        if (this.pageNavigation) this.pageNavigation.active = this.navigationPageKeys.includes(key);
        this.currentPage = this.pages[index];
        return this.currentPage;
    }
    templateReady(key: string): boolean {
        return !!this.templates[this.templateKeys.indexOf(key)] || this.loadedTemplates.has(key);
    }
    async prepareTemplate(key: string): Promise<void> {
        if (this.templateReady(key)) return;
        if (!this.templateKeys.includes(key)) throw Error('未配置Cocos模板：' + key);
        const prefab = await growthPrefab(key);
        this.loadedTemplates.set(key, prefab);
    }
    get scroll(): ScrollView | null { return (this.currentPage?.getComponent(ShopCatalogView)||this.currentPage?.getComponentInChildren(ShopCatalogView))?.productScroll || this.currentPage?.getComponentInChildren(ScrollView) || null; }
    /** Restore UI preferences within the current authored viewport and native content bounds. */
    restoreScroll(scroll: ScrollView, offset: number): number {
        const maximum = Math.max(0, scroll.getMaxScrollOffset().y);
        const restored = Math.max(0, Math.min(offset, maximum));
        scroll.stopAutoScroll();
        scroll.scrollToOffset(new Vec2(0, restored), 0);
        return restored;
    }
    template(key: string): Prefab {
        const index = this.templateKeys.indexOf(key);
        const prefab = this.templates[index] || this.loadedTemplates.get(key) || (EDITOR ? this.previewTemplates[index] : null);
        if (!prefab) throw new Error('未配置Cocos物品或弹框Prefab：' + key);
        return prefab;
    }
    create(key: string, parent: Node = this.node): Node {
        const node = instantiate(this.template(key));
        node.parent = parent;
        const dim = node.getChildByName('Dim')?.getComponent(Widget);
        if (dim) {
            dim.target = this.node.parent;
            dim.updateAlignment();
        }
        return node;
    }
    flush(): void {
        // Nested Layouts, frame wrappers and Widgets settle from children to their parents.
        for (let pass = 0; pass < 3; pass++) {
            this.node.getComponentsInChildren(Layout).reverse().forEach(layout => { if (layout.enabled&&layout.node.activeInHierarchy) layout.updateLayout(); });
            this.node.getComponentsInChildren(GrowthFrameFit).reverse().forEach(frame => { if (frame.node.activeInHierarchy) frame.refresh(); });
            this.node.getComponentsInChildren(GrowthModalFit).forEach(modal => modal.refresh());
            this.node.getComponentsInChildren(GrowthViewportFit).forEach(fit => fit.refresh());
            this.node.getComponentsInChildren(GrowthDialogShell).forEach(shell => shell.refresh());
            this.node.getComponentsInChildren(Widget).forEach(widget => {if(widget.enabled&&widget.node.activeInHierarchy)widget.updateAlignment();});
        }
    }
}
