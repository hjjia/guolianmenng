import { _decorator, Component, JsonAsset, Label, Node, Prefab, ScrollView, SpriteFrame } from 'cc';
import { StaminaMeterView } from './StaminaMeterView';
import { EDITOR } from 'cc/env';
import { GrowthList } from './GrowthList';
import { GrowthBindings } from './GrowthBindings';
import { ShopProductItem } from './ShopProductItem';
import type { ShopProductData } from './ShopProductItem';
const { ccclass, executeInEditMode, property } = _decorator;
export interface ShopCategory { id: string; name: string; heading: string; icon: string; }
export interface ShopProduct extends ShopProductData { categoryId: string; kind: string; description: string; world?: string; action: string; }
export interface ShopCatalog { categories: ShopCategory[]; products: ShopProduct[]; }

/** One shared viewport for every tab. This component only binds authored controls. */
@ccclass('ShopCatalogView')
@executeInEditMode
export class ShopCatalogView extends Component {
    @property(JsonAsset) catalog: JsonAsset | null = null;
    @property(GrowthList) categoryList: GrowthList | null = null;
    @property(GrowthList) productList: GrowthList | null = null;
    @property(Prefab) avatarItemTemplate: Prefab | null = null;
    @property(Prefab) staminaItemTemplate: Prefab | null = null;
    @property(Prefab) cosmeticItemTemplate: Prefab | null = null;
    @property(Label) heading: Label | null = null;
    @property(Label) productCount: Label | null = null;
    @property(Node) staminaStatus: Node | null = null;
    @property(StaminaMeterView) staminaMeter: StaminaMeterView | null = null;
    @property(Label) staminaCount: Label | null = null;
    @property(ScrollView) productScroll: ScrollView | null = null;
    @property(Node) worldFilters: Node | null = null;
    @property(Node) emptyState: Node | null = null;
    @property({ tooltip: '编辑器切换分类预览：tools / stamina / avatars / frames / backgrounds。所有分类共用当前区域。' }) previewCategory = 'tools';
    @property({ type: [String], editorOnly: true }) previewIconKeys: string[] = [];
    @property({ type: [SpriteFrame], editorOnly: true }) previewIcons: SpriteFrame[] = [];
    private previewSignature = '';
    get data(): ShopCatalog { return this.catalog?.json as ShopCatalog; }
    renderStamina(lives:number,maximum:number,recoveryMs:number):void {
        this.staminaMeter?.render(lives,recoveryMs);
        if(this.staminaCount)this.staminaCount.string=lives+'/'+maximum;
    }
    protected update(): void {
        if (!EDITOR || !this.catalog || !this.productList?.itemTemplate || !this.categoryList?.itemTemplate) return;
        const signature = this.previewCategory + ':' + this.catalog.uuid;
        if (signature === this.previewSignature) return;
        this.previewSignature = signature;
        const frames = new Map(this.previewIconKeys.map((key, i) => [key, this.previewIcons[i]]));
        const category = this.data.categories.find(c => c.id === this.previewCategory) || this.data.categories[0];
        this.bind(new GrowthBindings(frames), category.id, 'all', this.data.products.filter(p => p.categoryId === category.id), () => {}, () => {}, () => {});
    }
    bind(b: GrowthBindings, categoryId: string, world: string, rows: ShopProductData[], select: (id: string) => void, selectWorld: (id: string) => void, open: (id: string) => void): void {
        const category = this.data.categories.find(c => c.id === categoryId) || this.data.categories[0];
        if(this.staminaStatus)this.staminaStatus.active=category.id==='stamina';
        if(this.heading)this.heading.string=category.heading;
        if(this.productCount)this.productCount.string=rows.length+'件';
        this.categoryList?.setRows(this.data.categories, (node, c) => {
            if (!c) return;
            b.text(node, 'Caption', c.name); b.image(node, 'Icon', c.icon);
            b.active(node, 'Normal', c.id !== category.id);
            b.active(node, 'Selected', c.id === category.id);
            b.selected(node, node.name, c.id === category.id);
            b.button(node, node.name, undefined, () => select(c.id), true, 'Category_' + c.id);
        });
        if (this.worldFilters) {
            this.worldFilters.active = category.id === 'avatars';
            for (const [id, caption] of [['all', '全部'], ['world.fruit', '果园'], ['world.pet', '森林'], ['world.ocean', '海洋']]) {
                b.button(this.worldFilters, 'Filter_' + id, caption, () => selectWorld(id));
                b.selected(this.worldFilters, 'Filter_' + id, world === id);
            }
        }
        if (this.emptyState) this.emptyState.active = rows.length === 0;
        this.productList?.setRows(rows, (node, row) => { if (row) node.getComponent(ShopProductItem)!.bind(row, b, () => open(row.id)); }, row => row?.kind === 'avatar' ? this.avatarItemTemplate : row?.kind==='stamina'?this.staminaItemTemplate:row?.permanent?this.cosmeticItemTemplate:null);
    }
}
