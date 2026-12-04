import { _decorator, Button, Component, game, instantiate, isValid, Label, Layout, Node, ScrollView, UITransform, Vec3, view, Widget } from 'cc';
import { GardenRankRow } from './GardenRankRow';
import { gardenRanking, rankNotice } from './GardenRankingData';
import type { GardenRankBoard, RankGarden, RankMetric } from './GardenRankingData';
import { rankingOrigin, returnToHubMap } from './SceneNavigation';
import { PLAYER_IDENTITY_CHANGED } from './GameAccountRuntime';
import { layoutSafePage } from './SafeAreaLayout';
const { ccclass, property } = _decorator;
const gardens: RankGarden[] = ['fruit', 'pet', 'ocean'];
const metrics: RankMetric[] = ['stars', 'clears'];

@ccclass('GardenRankingPage')
export class GardenRankingPage extends Component {
    @property(UITransform) screenBackdrop: UITransform = null!;
    @property(UITransform) headerFill: UITransform = null!;
    @property(UITransform) footerFill: UITransform = null!;
    @property([Button]) tabs: Button[] = [];
    @property([Node]) selectedTabs: Node[] = [];
    @property([Button]) metricTabs: Button[] = [];
    @property([Node]) selectedMetrics: Node[] = [];
    @property(Label) scoreHeader: Label = null!;
    @property(Button) back: Button = null!;
    @property(Button) retry: Button = null!;
    @property(Label) status: Label = null!;
    @property(Node) statusIcon: Node = null!;
    @property(GardenRankRow) mine: GardenRankRow = null!;
    @property(Node) podium: Node = null!;
    @property([GardenRankRow]) winners: GardenRankRow[] = [];
    @property(Node) columns: Node = null!;
    @property(GardenRankRow) template: GardenRankRow = null!;
    @property(Layout) listLayout: Layout = null!;
    @property(ScrollView) scroll: ScrollView = null!;

    private rows: GardenRankRow[] = [];
    private boundRows = new Set<number>();
    private garden: RankGarden = 'fruit';
    private metric: RankMetric = 'stars';
    private board: GardenRankBoard | null = null;
    private version = 0;
    private leaving = false;

    private readonly layout = (): void => {
        layoutSafePage(this.node, this.screenBackdrop.node.name);
        const screen = this.screenBackdrop;
        this.extendFill(this.headerFill, screen.height * (1 - screen.anchorY));
        this.extendFill(this.footerFill, -screen.height * screen.anchorY);
        this.listLayout.updateLayout(true);
        this.bindVisibleRows();
    };

    // Each solid band is anchored at the list-facing edge. The artwork stays at that edge
    // while the base colour continues under the device notch or home indicator.
    private extendFill(fill: UITransform, screenEdgeY: number): void {
        const screen = this.screenBackdrop;
        const edge = screen.convertToWorldSpaceAR(new Vec3(0, screenEdgeY));
        const withinBar = fill.node.parent!.getComponent(UITransform)!.convertToNodeSpaceAR(edge);
        const { y, z } = fill.node.position;
        fill.node.setPosition(withinBar.x, y, z);
        fill.setContentSize(screen.width, Math.abs(withinBar.y - y));
        fill.node.getComponentsInChildren(Widget).forEach(widget => widget.updateAlignment());
    }

    protected onLoad(): void {
        const origin = rankingOrigin();
        this.garden = origin.theme === 'forest' ? 'pet' : origin.theme;
        this.template.node.active = false;
        this.tabs.forEach((button, index) => button.node.on(Button.EventType.CLICK, () => { void this.open(gardens[index], this.metric); }, this));
        this.metricTabs.forEach((button, index) => button.node.on(Button.EventType.CLICK, () => { void this.open(this.garden, metrics[index]); }, this));
        this.back.node.on(Button.EventType.CLICK, this.goBack, this);
        this.retry.node.on(Button.EventType.CLICK, () => { void this.open(this.garden, this.metric); }, this);
        this.scroll.node.on(ScrollView.EventType.SCROLLING, this.bindVisibleRows, this);
        game.on(PLAYER_IDENTITY_CHANGED, this.refreshIdentity, this);
        view.on('canvas-resize', this.layout, this);
        this.layout();
        void this.open(this.garden, this.metric);
    }

    private async open(garden: RankGarden, metric: RankMetric): Promise<void> {
        const version = ++this.version;
        this.garden = garden;
        this.metric = metric;
        this.board = null;
        this.scroll.stopAutoScroll();
        this.tabs.forEach((button, i) => {
            const selected = gardens[i] === garden;
            button.interactable = !selected;
            this.selectedTabs[i].active = selected;
        });
        this.metricTabs.forEach((button, i) => {
            const selected = metrics[i] === metric;
            button.interactable = !selected;
            this.selectedMetrics[i].active = selected;
        });
        this.scoreHeader.string = metric === 'stars' ? '累计星数' : '已通关数';
        this.setStatus('正在读取排名…');
        this.presentBoard();
        try {
            const board = await gardenRanking(garden, metric);
            if (version !== this.version || !isValid(this, true)) return;
            this.board = board;
            this.setStatus(board.entries.length ? '' : '本园还没有通关成绩');
            this.presentBoard();
            if (metric === 'stars') void rankNotice(garden, 'viewed').catch(() => {});
        } catch {
            if (version === this.version && isValid(this, true)) this.setStatus('暂时无法获取排名', true);
        }
    }

    private setStatus(message: string, retry = false): void {
        this.status.string = message;
        this.status.node.active = this.statusIcon.active = !!message;
        this.retry.node.active = retry;
    }

    private presentBoard(): void {
        const count = this.board?.entries.length || 0;
        this.scroll.node.active = count > 0;
        this.podium.active = count > 0;
        const listCount = Math.max(0, count - this.winners.length);
        this.columns.active = listCount > 0;
        while (this.rows.length < listCount) {
            const node = instantiate(this.template.node);
            node.parent = this.listLayout.node;
            this.rows.push(node.getComponent(GardenRankRow)!);
        }
        this.rows.forEach((row, i) => { row.node.active = i < listCount; });
        if (count) {
            this.listLayout.updateLayout(true);
            this.scroll.scrollToTop(0);
        }
        this.refreshIdentity();
    }

    private refreshIdentity(): void {
        this.boundRows.clear();
        this.winners.forEach((seat, index) => {
            const entry = this.board?.entries[index];
            seat.node.active = !!entry;
            if (entry) seat.show(entry, this.metric);
        });
        this.mine.show(this.board?.mine || null, this.metric, !!this.board);
        this.bindVisibleRows();
    }

    // Row slots establish the full scroll height. Download portraits as their rows approach the viewport.
    private bindVisibleRows(): void {
        if (!this.board || !this.scroll.node.activeInHierarchy) return;
        const offset = this.scroll.getScrollOffset().y;
        const height = this.scroll.node.getComponent(UITransform)!.height;
        const rowHeight = this.template.node.getComponent(UITransform)!.height;
        this.rows.forEach((row, i) => {
            if (!row.node.active || this.boundRows.has(i)) return;
            const center = -row.node.position.y;
            if (center < offset - rowHeight || center > offset + height + rowHeight) return;
            row.show(this.board!.entries[this.winners.length + i], this.metric);
            this.boundRows.add(i);
        });
    }

    private async goBack(): Promise<void> {
        if (this.leaving) return;
        this.leaving = true;
        try { await returnToHubMap(rankingOrigin()); }
        catch { this.leaving = false; this.setStatus('返回地图失败，请重试'); }
    }
    protected onDestroy(): void {
        this.version++;
        view.off('canvas-resize', this.layout, this);
        game.off(PLAYER_IDENTITY_CHANGED, this.refreshIdentity, this);
    }
}
