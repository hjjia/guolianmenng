import { drawFence, drawShell } from './mechanics/BoardMechanicArt';
import { AudioSource, Color, EventTouch, Graphics, Input, instantiate, isValid, Node, Sprite, UIOpacity, UITransform, Vec3 } from 'cc';
import { BoardState, CellId, CellState, MoveResult, VictoryBonusPlan } from '../../gameplay/model/BoardState';
import { canAppendLink, idleConnection, isGravityPinned, getCell, gravitySegments, isFrozen } from '../../gameplay/systems/BoardTopology';
import { AuthoredFeedback, BoardFeedback, FeedbackSound } from './BoardFeedback';
import { GameplayTheme, GameplayUIArt } from './GameplayAssets';
import { color, containedPicture, displayText, outlined, picture, roundRect, text, uiNode } from './GameUI';
import { AudioClip } from 'cc';
import { specialLinkIndices } from '../../gameplay/systems/SpecialPieces';
import { MoveRatingView } from './MoveRatingView';
import { HandGuide } from './HandGuide';
import { boardCellAtPoint, boardCellPosition, boardDimensions } from './BoardLayout';
import { mechanicPresentation } from './mechanics/GardenMechanicPresentation';
import type { GameLanguage } from './GameText';
import { instantiateIceCover } from './IceCoverView';
import { RouteGuidanceView } from './RouteGuidanceView';
import { boardRouteGuides } from '../../gameplay/mechanics/BoardRouteGuides';
import { BoardLayersView } from './BoardLayersView';
import { AutoReshuffleNoticeView } from './AutoReshuffleNoticeView';

// Preserve the original normal/selected pixel ratio and authored animation; only enlarge the display slot.
const PIECE_DISPLAY_SCALE = 1.3;

/** Owns Cocos nodes/input/animation. The application owns all mutable board and inventory data. */
export class BoardView {
    readonly root: Node;
    readonly feedback: BoardFeedback;
    readonly guide: HandGuide;
    readonly routeGuidance: RouteGuidanceView;
    private tileLayer: Node;
    private trailLayer: Node;
    private pieces: Node;
    private screenEffects: Node;
    private readonly autoReshuffleNotice: AutoReshuffleNoticeView;
    private boardLayers:Node[];
    private state: BoardState | null = null;
    private theme: GameplayTheme | null = null;
    private selected: CellId[] = [];
    private hintPath: CellId[] = [];
    readonly rating: MoveRatingView;
    private readonly timing: BoardLayersView;
    private idleSeconds = 0;
    private idlePath: CellId[] = [];
    private touchId: number | null = null;
    private swapMode = false;
    private swapFirst: CellId | null = null;
    private tapStart: CellId | null = null;
    private nodes = new Map<CellId, Node>();
    private obstacleLayer: Node;
    private obstacleNodes = new Map<CellId, Node>();
    private mechanicLayer: Node;
    private mechanicNodes = new Map<string, Node>();
    private hammerMode = false;
    private hammerTarget: CellId | null = null;
    private enabled = false;
    private disposed = false;
    private readonly routeGuidanceEnabled: boolean;
    private tileSignature='';
    private tileArt:GameplayUIArt|null=null;

    constructor(canvas: Node, private art: GameplayUIArt, assets: AuthoredFeedback,
        sounds: Record<FeedbackSound, AudioClip>, audio: AudioSource, destination: () => Vec3,
        private readonly device: () => Node,
        private readonly callbacks: { submit: (path: CellId[]) => void; hammer: (id: CellId) => void; swap: (first: CellId, second: CellId) => void; mechanicHint: () => CellId[] | null; selection: (count: number) => void; touchPiece?: () => void },
        private readonly scoreDestination: () => Vec3 = destination, private readonly language: () => GameLanguage = () => 'zh') {
        this.root = instantiate(art.boardLayers); canvas.addChild(this.root);
        const authored = this.root.getComponent(BoardLayersView);
        if (!authored) throw Error('GameBoardLayers.prefab 缺少 BoardLayersView。');
        this.timing = authored;
        const layers = authored.required();
        this.routeGuidanceEnabled = authored.routeGuidanceEnabled;
        this.tileLayer = layers.tiles;
        const connections = layers.connections;
        this.pieces = layers.pieces;
        this.trailLayer = layers.trails;
        this.obstacleLayer = layers.obstacles;
        this.mechanicLayer = layers.mechanics;
        const routeGuidance=instantiate(art.routeGuidance);layers.routeSlot.addChild(routeGuidance);
        const view=routeGuidance.getComponent(RouteGuidanceView);
        if(!view)throw Error('RouteGuidance.prefab 缺少 RouteGuidanceView。');
        this.routeGuidance=view;
        const effects = layers.effects;
        this.boardLayers=[this.root,...Object.values(layers)];
        this.screenEffects = uiNode('CollectionEffects', canvas, 720, 1280);
        const notice = instantiate(art.autoReshuffleNotice);
        this.screenEffects.addChild(notice);
        const noticeView = notice.getComponent(AutoReshuffleNoticeView);
        if (!noticeView) throw Error('AutoReshuffleNotice.prefab 缺少 AutoReshuffleNoticeView。');
        this.autoReshuffleNotice = noticeView;
        this.feedback = new BoardFeedback(connections, effects, this.screenEffects, audio, destination);
        this.feedback.configure(assets, sounds);
        const rating = instantiate(assets.rating);
        this.screenEffects.addChild(rating);
        this.rating = rating.getComponent(MoveRatingView)!;
        if (!this.rating) throw Error('MoveRating.prefab 缺少评级组件。');
        this.guide = new HandGuide(this.root, assets.special?.hand || null);
        this.root.on(Node.EventType.TOUCH_START, this.startTouch, this);
        this.root.on(Node.EventType.TOUCH_MOVE, this.moveTouch, this);
        this.root.on(Node.EventType.TOUCH_END, this.endTouch, this);
        this.root.on(Node.EventType.TOUCH_CANCEL, this.cancelTouch, this);
    }

    setArt(art:GameplayUIArt):void{this.art=art;this.feedback.setTheme(art.presentation.effect);}

    setEnabled(enabled: boolean, clearSelection = true): void { if (enabled !== this.enabled) this.resetIdle(); this.enabled = enabled; if (!enabled) this.stopGuide(); if (!enabled && clearSelection) this.cancel(); }
    setSwap(enabled: boolean): void { this.swapMode = enabled; this.cancel(); }
    get waitingForSwapNeighbor(): boolean { return this.swapFirst !== null; }
    setHammer(enabled: boolean): void { this.cancel(); this.hammerMode = enabled; }
    setVisible(visible: boolean): void {
        if (!visible) this.setEnabled(false);
        this.root.active = visible; this.screenEffects.active = visible;
        // Hidden initialization precedes Animation.onLoad, which rebuilds and stops preloaded states.
        if (visible) for (const cell of this.state?.cells || []) if (cell.piece?.effect) {
            const node = this.nodes.get(cell.id); if (node) this.feedback.resumeSpecial(node);
        }
    }
    position(cell: CellState): Vec3 {
        const point=boardCellPosition(this.state||{rows:6,cols:6},cell.row,cell.col);
        return new Vec3(point.x,point.y,0);
    }

    async render(state: BoardState, theme: GameplayTheme, animate = false, activated: CellId[] = [], deferredSpecials: number[] = []): Promise<void> {
        if (this.disposed) return;
        if (this.idlePath.length && (state.status !== 'ready' || state.levelId !== this.state?.levelId
            || !this.idlePath.every((id, i) => canAppendLink(state, this.idlePath.slice(0, i), id)))) this.resetIdle();
        this.feedback.clearSelection();
        const previous = new Map<number, Vec3>();
        const previousCargo = new Map<string, { cell: CellId; point: Vec3 }>();
        for (const cell of this.state?.cells || []) if (cell.cargo) previousCargo.set(cell.cargo, { cell: cell.id, point: this.position(cell) });
        const retained=new Map<number,Node>();
        const reuse=animate&&this.theme===theme;
        if (this.state) for (const cell of this.state.cells) if (cell.piece) {
            previous.set(cell.piece.id, this.position(cell));
            const node=this.nodes.get(cell.id);
            if(reuse&&node&&isValid(node,true))retained.set(cell.piece.id,node);
        }
        const presentation = mechanicPresentation(state.mechanic?.kind);
        const keepFixtures = reuse && presentation?.stableFixtures && this.state?.levelId === state.levelId && this.tileArt === this.art;
        const fixtures = keepFixtures ? new Map(Array.from(this.mechanicNodes).filter(([id, node]) =>
            isValid(node, true) && node.name === 'Fixture_' + id)) : new Map<string, Node>();
        const signature=`${state.levelId}:${state.mechanic?.kind || ''}:${state.rows}:${state.cols}:${state.cells.map(cell=>cell.id+':'+Number(cell.active)+':'+(cell.fixture || '')+':'+(cell.cover?.kind === 'bramble' ? cell.cover.hp : 0)).join(',')}:${state.bridge.cells.join(',')}`;
        const rebuildTiles=!reuse||this.tileArt!==this.art||signature!==this.tileSignature;
        this.tileSignature=signature;this.tileArt=this.art;
        this.state = state; this.theme = theme;
        const size=boardDimensions(state);
        this.boardLayers.forEach(layer=>layer.getComponent(UITransform)!.setContentSize(size.width,size.height));
        if(rebuildTiles)this.tileLayer.destroyAllChildren();
        const liveIds=new Set(state.cells.filter(cell=>cell.active&&cell.piece).map(cell=>cell.piece!.id));
        // Creator's loose build transform treats spread as an array; explicitly convert Map entries.
        const liveNodes=new Set(Array.from(retained.entries()).filter(([id])=>liveIds.has(id)).map(([,node])=>node));
        for(const node of [...this.pieces.children])if(!liveNodes.has(node)){
            node.active=false;node.removeFromParent();node.destroy();
        }
        this.nodes.clear();
        this.obstacleLayer.children.forEach(node => node.active = false);
        this.obstacleLayer.destroyAllChildren(); this.obstacleNodes.clear();
        const kept = new Set(fixtures.values());
        for (const node of [...this.mechanicLayer.children]) {
            if (!kept.has(node)) { node.active = false; node.removeFromParent(); node.destroy(); }
        }
        this.mechanicNodes.clear();
        this.trailLayer.destroyAllChildren();
        for (const id of presentation?.decorations?.(state) || []) {
            const point = this.position(getCell(state, id)!);
            const marker = uiNode('Trail_' + id, this.trailLayer, 100, 100, point.x, point.y);
            presentation!.renderDecoration?.(marker, state, id, this.art, this.language());
            const progress = presentation!.decorationProgressNode?.(marker, state, id);
            if (progress) this.mechanicNodes.set(progress.id, progress.node);
        }
        const born = new Map<CellId, Vec3>();
        if (animate) for (const segment of gravitySegments(state)) {
            const top = this.position(segment[segment.length - 1]).y + 100;
            segment.filter(cell => cell.piece && !previous.has(cell.piece.id)).forEach((cell, index) =>
                born.set(cell.id, new Vec3(this.position(cell).x, top + index * 100, 0)));
        }
        const jobs: Promise<void>[] = [], revealed: Node[] = [];
        for (const cell of state.cells) {
            const point = this.position(cell);
            if (!cell.active) {
                if(!rebuildTiles)continue;
                const authored = presentation?.instantiateInactiveTerrain?.(this.tileLayer, state, cell.id, this.art);
                if (authored) { authored.name = 'ForestGap_' + cell.id; authored.setPosition(point); continue; }
                const region = presentation?.region(state, cell.id, theme, this.art);
                if (region) {
                    const node = uiNode('GrowthPreview_' + cell.id, this.tileLayer, 88, 88, point.x, point.y);
                    roundRect(node, 86, 86, this.art.presentation.future, 16, 205, region.color);
                    picture('RequiredFruit', node, region.icon, 38, 38, 0, 0);
                } else if (state.bridge.cells.includes(cell.id)) {
                    const node = uiNode('BridgePreview_' + cell.id, this.tileLayer, 88, 88, point.x, point.y);
                    const graphics = roundRect(node, 86, 86, this.art.presentation.future, 16, 185);
                    graphics.strokeColor = color(this.art.presentation.energy, 210); graphics.lineWidth = 2;
                    // A broken edge and the local device glyph mark terrain that has not opened.
                    for (const edge of [-1, 1]) for (let offset = -25; offset <= 25; offset += 25) {
                        graphics.moveTo(offset - 6, edge * 40); graphics.lineTo(offset + 6, edge * 40);
                        graphics.moveTo(edge * 40, offset - 6); graphics.lineTo(edge * 40, offset + 6);
                    }
                    graphics.stroke();
                    picture('DormantDevice',node,this.art.energy,36,36,0,2);
                } else {
                    const water = uiNode('WaterGap_' + cell.id, this.tileLayer, 86, 86, point.x, point.y).addComponent(Graphics);
                    water.strokeColor = color(this.art.presentation.gap,90); water.lineWidth = 1.5;
                    water.ellipse(0, -5, 19, 5); water.stroke();
                }
                continue;
            }
            if(rebuildTiles && (presentation?.terrainUnderFixtures || !(cell.fixture && (state.mechanic?.kind === 'forest-rescue' || state.mechanic?.kind === 'ocean-delivery')))){
                const authored = presentation?.instantiateTerrain?.(this.tileLayer, state, cell.id, this.art);
                if (authored) {
                    authored.name = 'Tile_' + cell.id; authored.setPosition(point);
                    if (activated.includes(cell.id)) revealed.push(authored);
                } else {
                    const frame = presentation?.terrainFrame?.(state, cell.id, this.art) || this.art.cell;
                    const tile = picture('Tile_' + cell.id, this.tileLayer, frame, 100, 100, point.x, point.y);
                    tile.customMaterial = presentation?.terrainMaterial?.(state, cell.id, this.art) || null;
                    const transform = presentation?.terrainTransform?.(state, cell.id);
                    if (transform) { tile.node.angle = transform.angle; tile.node.setScale(transform.mirrorX ? -1 : 1, 1, 1); }
                    if (activated.includes(cell.id)) revealed.push(tile.node);
                }
            }
            if (cell.obstacle) {
                const authored = presentation?.instantiateObstacle?.(this.obstacleLayer, state, cell.id, this.art);
                const obstacle = authored || uiNode('Crate_' + cell.id, this.obstacleLayer, 100, 100, point.x, point.y);
                if (authored) { obstacle.name = 'Rock_' + cell.id; obstacle.setPosition(point); }
                else {
                    const frame = presentation?.obstacleFrame?.(state, cell.id, this.art);
                    if (frame) picture('ReefVisual', obstacle, frame, 96, 96);
                    else if (cell.obstacle.kind === 'fence' && this.art.forestFenceOne) picture('FenceVisual', obstacle, cell.obstacle.hp === 2 ? this.art.forestFenceTwo! : this.art.forestFenceOne, 98);
                    else if (cell.obstacle.kind === 'fence') drawFence(obstacle, cell.obstacle.hp);
                    else picture('CrateVisual', obstacle, cell.obstacle.hp === 2 ? this.art.crateReinforced : this.art.crate, 96, 96);
                }
                this.obstacleNodes.set(cell.id, obstacle);
            }
            if (cell.cover) {
                const authored = presentation?.instantiateCover?.(this.obstacleLayer, state, cell.id, this.art);
                const frame = presentation?.coverFrame?.(state, cell.id, this.art);
                let cover: Node;
                if (authored) {
                    cover = authored; cover.name = 'Cover_' + cell.id; cover.setPosition(point);
                } else if (!frame && cell.cover.kind !== 'shell' && cell.cover.kind !== 'bramble') {
                    cover = instantiateIceCover(this.art.iceCover,this.obstacleLayer,cell.cover.hp);
                    cover.name = 'Ice_' + cell.id; cover.setPosition(point);
                } else {
                    cover = uiNode('Ice_' + cell.id, this.obstacleLayer, 100, 100, point.x, point.y);
                    if (frame) picture('ShellVisual', cover, frame, 102, 102);
                    else if (cell.cover.kind === 'shell') drawShell(cover, cell.cover.hp);
                }
                this.obstacleNodes.set(cell.id, cover);
            }
            if (cell.fixture && presentation) {
                let fixture = fixtures.get(cell.fixture);
                if (!fixture) {
                    fixture = uiNode('Fixture_' + cell.fixture, this.mechanicLayer, 100, 100, point.x, point.y);
                    presentation.renderFixture(fixture, state, cell.fixture, theme, this.art, this.language());
                }
                this.mechanicNodes.set(cell.fixture, fixture);
            }
            if (cell.cargo && presentation?.renderCargo) {
                const cargo = uiNode('Cargo_' + cell.cargo, this.mechanicLayer, 100, 100, point.x, point.y);
                presentation.renderCargo(cargo, this.art); this.mechanicNodes.set(cell.cargo, cargo);
                const from = previousCargo.get(cell.cargo);
                if (animate && from && !from.point.equals(point)) {
                    const path = presentation.cargoPath?.(state, cell.cargo, from.cell, cell.id);
                    const points = path?.map(id => this.position(getCell(state, id)!)) || [];
                    jobs.push(path?.length ? presentation.playCargoMotion?.(cargo, state, path, points)
                        || this.feedback.moveFixtureAlong(cargo, points, false) : this.feedback.moveFixture(cargo, from.point, point));
                }
            }
            if (!cell.piece) continue;
            const { width: pieceWidth, height: pieceHeight } = this.pieceSize(state, cell.id);
            let root=retained.get(cell.piece.id);
            if(root){
                const visual=root.getChildByName('PieceVisual')!;
                visual.getComponent(Sprite)!.spriteFrame=theme.pieces[cell.piece.kind].normal;
                visual.getComponent(UITransform)!.setContentSize(pieceWidth,pieceHeight);
                root.setPosition(point);
            }else{
                root=uiNode('Piece_' + cell.piece.id, this.pieces, 100, 100, point.x, point.y);
                picture('PieceVisual', root, theme.pieces[cell.piece.kind].normal, pieceWidth, pieceHeight);
                this.feedback.preparePiece(root);
            }
            this.nodes.set(cell.id, root);
            root.active=presentation?.pieceVisible?.(state,cell.id)!==false;
            if (cell.piece.effect && !deferredSpecials.includes(cell.piece.id)) this.feedback.decorateSpecial(root, cell.piece.effect);
            if (animate) {
                const from = previous.get(cell.piece.id) || born.get(cell.id) || point;
                if (!from.equals(point)) jobs.push(this.feedback.fall(root, from, point));
            }
        }
        this.routeGuidance.render(this.routeGuidanceEnabled ? boardRouteGuides(state) : [],id=>this.position(getCell(state,id)!));
        if (this.idlePath.length) this.selection();
        if (activated.length) jobs.push(this.feedback.reveal(activated.map(id => this.position(getCell(state, id)!)),
            revealed, color(theme.definition.accentColor), this.device()));
        await Promise.all(jobs);
    }

    async resolve(result: MoveResult, next: BoardState, theme: GameplayTheme, showReshuffleNotice = result.reshuffled): Promise<void> {
        const before = this.state!;
        const presentation = mechanicPresentation(next.mechanic?.kind);
        const scores = new Map(result.pieceScores?.map(item => [item.cell, item.value]));
        const cleared = result.cleared.map(id => ({ point: this.position(getCell(before, id)!), node: this.nodes.get(id)!, score: scores.get(id),
            destination: result.energySources && !result.energySources.includes(id) ? this.scoreDestination() : undefined }));
        this.enabled = false; this.selected = []; this.hintPath = [];
        this.stopGuide();
        const flying = (result.generated || []).map(item => this.feedback.flySpecial(this.position(getCell(before, item.source)!),
            this.position(getCell(next, item.target)!), () => {
                const root = this.nodes.get(item.target);
                if (!this.disposed && root) this.feedback.decorateSpecial(root, item.effect);
            }));
        this.feedback.triggerSpecials((result.triggered || []).map(item => ({ point: this.position(getCell(before, item.cell)!), effect: item.effect })));
        const completions: Array<() => Promise<void>> = [];
        await Promise.all([cleared.length ? this.feedback.clear(cleared) : Promise.resolve(),
            ...(presentation?.playTerrainChange ? [] : result.mechanicProgress || []).map(change => {
                const node = this.mechanicNodes.get(change.id);
                if (!node) return change.id === 'gate.switch' ? Promise.all(['gate.0', 'gate.1'].map(id => this.mechanicNodes.get(id)).filter((n): n is Node => !!n).map(n => this.feedback.growFixture(n, false))).then(() => {}) : Promise.resolve();
                const progress = mechanicPresentation(next.mechanic?.kind)?.playProgress?.(node, before, next, change, cleared.map(c => c.point));
                if (progress) return progress;
                const path = change.completed ? mechanicPresentation(next.mechanic?.kind)?.completionPath?.(next, change.id) : null;
                if (path) {
                    completions.push(async () => {
                        await presentation?.prepareCompletion?.(next,change.id,{
                            pieces:this.nodes,effects:this.mechanicLayer,feedback:this.feedback,
                            position:id=>this.position(getCell(next,id)!),
                        },this.art);
                        if(this.disposed||!isValid(node,true))return;
                        const actor = presentation?.completionActor?.(node,before,change.id) || node.getChildByName('WaitingAnimal') || node;
                        if (actor !== node) actor.setParent(this.mechanicLayer,true);
                        try {
                            await this.feedback.moveFixtureAlong(actor, path.map(id => this.position(getCell(next, id)!)));
                            if(!this.disposed&&isValid(actor,true))await this.feedback.growFixture(actor, true);
                        } finally { if (actor !== node&&isValid(actor,true)) actor.destroy(); }
                    });
                    return Promise.resolve();
                }
                const target = change.completed ? mechanicPresentation(before.mechanic?.kind)?.completionTarget?.(before, change.id) : null;
                if (!target) return this.feedback.growFixture(node, change.completed);
                const rolling = mechanicPresentation(before.mechanic?.kind)?.completionMotion?.(before, change.id) === 'roll';
                const actor = rolling ? node.getChildByName('RoundLog') || node : node;
                // The wooden log moves; its new ground plate remains anchored on the board.
                if (actor !== node) { actor.removeFromParent(); this.mechanicLayer.addChild(actor); actor.setPosition(node.position); }
                const from = before.cells.find(c => c.cargo === change.id)?.id;
                const cargoPath = from ? mechanicPresentation(before.mechanic?.kind)?.cargoPath?.(before, change.id, from, target) : null;
                const points = cargoPath?.map(id => this.position(getCell(before, id)!)) || [];
                return (cargoPath?.length ? mechanicPresentation(before.mechanic?.kind)?.playCargoMotion?.(actor, before, cargoPath, points)
                    || this.feedback.moveFixtureAlong(actor, points, false)
                    : this.feedback.moveFixture(actor, actor.position.clone(), this.position(getCell(before, target)!), rolling))
                    .then(() => {
                        if (this.disposed || !isValid(actor, true)) return;
                        const arrival = mechanicPresentation(before.mechanic?.kind)?.playCargoArrival;
                        const port = this.trailLayer.getChildByName('Trail_' + target)?.getChildByName('PearlPort') || undefined;
                        return arrival ? arrival(actor, this.root.getChildByName('BoardEffects')!, this.art, port) : this.feedback.growFixture(actor, true);
                    }).then(() => { if (actor !== node && isValid(actor, true)) actor.destroy(); });
            }),
            ...[...(result.damagedObstacles || []), ...(result.damagedCovers || [])].map(hit => {
                const node = this.obstacleNodes.get(hit.cell);
                return node ? this.feedback.hitObstacle(node, hit.remaining === 0) : Promise.resolve();
            })]);
        for(const complete of completions){if(this.disposed)return;await complete();}
        if (this.disposed) return;
        if (result.reshuffled && showReshuffleNotice) {
            await this.autoReshuffleNotice.show(this.feedback, this.language());
            if (this.disposed) return;
        }
        const terrain = presentation?.playTerrainChange?.(before, next, {
            tiles: this.tileLayer, effects: this.root.getChildByName('BoardEffects')!, fixtures: this.mechanicNodes,
            feedback: this.feedback,
            position: id => this.position(getCell(next, id)!),
        }, this.art);
        const refill = this.render(next, theme, true, result.activated, result.generated?.map(item => item.pieceId));
        if (terrain) await Promise.all([refill, terrain]).catch(async error => {
            // Wait for both tracks before recovery replaces their nodes.
            await Promise.all([refill.catch(() => {}), terrain.catch(() => {})]);
            throw error;
        });
        else await refill;
        await Promise.all(flying);
        if (this.disposed) return;
        for (const item of result.generated || []) {
            const root = this.nodes.get(item.target); if (root) this.feedback.decorateSpecial(root, item.effect);
        }
        await this.feedback.settle();
    }

    /** The app has already saved the final score/reward. This sequence only presents the recorded plan. */
    async playHarvest(plan: VictoryBonusPlan, final: BoardState, theme: GameplayTheme, source: Vec3,
        labels: { title: string; note: string }, progress: (steps: number, score: number) => void): Promise<void> {
        if (plan.conversions.length) {
            const intro = uiNode('HarvestCelebration', this.screenEffects, 600, 480);
            const halo = picture('HarvestHalo', intro, this.art.star, 300, 300, 0, 74).node;
            halo.addComponent(UIOpacity); halo.getComponent(Sprite)!.color = color('#FFE692', 120);
            const mascot = picture('HarvestMascot', intro, theme.pieces.red.normal, 126, 126, 0, 151).node;
            mascot.addComponent(UIOpacity); mascot.setScale(1.5, 1.5, 1);
            const heading = containedPicture('HarvestHeading', intro, this.art.plaque, 440, 200, 0, 10).node;
            const height=heading.getComponent(UITransform)!.height;
            // Optical center of each plaque's writing area, below its flowers/shell crest.
            const writingCenter={fruit:-.14,pet:.02,ocean:-.1}[theme.definition.id]*height;
            displayText(text('Title', heading, labels.title, 0, writingCenter, 38, 300, this.art.presentation.ink));
            outlined(displayText(text('Note', heading, labels.note, 0, -height/2-32, 24, 500, '#FFF5D7')), '#244B3C', 1.5);
            await this.feedback.harvestIntro(intro);
        }
        if (this.disposed) return;
        let displayedScore = plan.opening.score;
        await Promise.all(plan.conversions.map(async (item, index) => {
            if (index) await this.feedback.delay(index * 0.2);
            if (this.disposed) return;
            progress(item.remaining, displayedScore);
            if (!item.target) return;
            const target = getCell(this.state!, item.target)!;
            await this.feedback.flyVictoryStar(source, this.position(target), () => {
                if (this.disposed) return;
                target.piece!.effect = item.effect;
                const node = this.nodes.get(item.target!); if (node) this.feedback.decorateSpecial(node, item.effect);
            });
        }));
        if (this.disposed) return;
        // Chain reactions already consumed empty scheduled targets. Replay only real waves,
        // then refill immediately; the recorded score/rewards remain entirely app-owned.
        const waves=plan.waves.filter(wave=>wave.cleared.length>0);
        await Promise.all(waves.map(async (wave,index) => {
            if (index) await this.feedback.delay(index*.14);
            if (this.disposed) return;
            this.feedback.stats.harvestWaves++;
            displayedScore += wave.score; progress(0, displayedScore);
            this.feedback.triggerSpecials(wave.triggered.map(item => ({ point: this.position(getCell(this.state!, item.cell)!), effect: item.effect })));
            const scores = new Map(wave.pieceScores.map(item => [item.cell, item.value]));
            const pieces = wave.cleared.map(id => ({ point: this.position(getCell(this.state!, id)!), node: this.nodes.get(id)!,
                score: scores.get(id), destination: this.scoreDestination() }));
            for (const id of wave.cleared) { getCell(this.state!, id)!.piece = null; this.nodes.delete(id); }
            await this.feedback.clear(pieces);
        }));
        if (this.disposed) return;
        await this.render(final, theme, true);
        await this.feedback.settle();
    }

    private resetIdle(): void {
        this.idleSeconds = 0;
        if (!this.idlePath.length) return;
        this.idlePath = [];
        this.hintPath = [];
        this.selection();
    }

    showMoveRating(score: number): boolean {
        return this.rating.show(score, clip => this.feedback.playRatingSound(clip));
    }

    advanceIdle(dt: number): void {
        if (!this.enabled || !this.state || this.state.status !== 'ready' || this.disposed || this.guide.active
            || this.hammerMode || this.swapMode || this.touchId !== null) return;
        if (this.idlePath.length && this.hintPath.length === this.idlePath.length) return;
        this.idleSeconds += dt;
        if (!this.idlePath.length) {
            if (this.idleSeconds < this.timing.idleHintDelay) return;
            const path = idleConnection(this.state, this.state.mechanic ? this.callbacks.mechanicHint() || [] : []);
            this.idleSeconds = 0;
            if (!path) return;
            this.idlePath = path;
        }
        const step = Math.max(.05, this.timing.idleHintStep);
        const count = Math.min(this.idlePath.length, 1 + Math.floor(this.idleSeconds / step));
        if (this.hintPath.length !== count) { this.hintPath = this.idlePath.slice(0, count); this.selection(); }
    }

    showGuide(path: CellId[]): void {
        if (!this.enabled || this.guide.active || this.hammerMode || this.swapMode || this.touchId !== null || !this.state) return;
        this.resetIdle();
        this.guide.start(path.map(id => this.position(getCell(this.state!, id)!)), index => {
            if (!this.enabled || this.disposed) return;
            this.hintPath = path.slice(0, index + 1); this.selection();
        });
    }

    stopGuide(): void {
        if (!this.guide.active) return;
        this.guide.stop(); this.hintPath = []; this.selection();
    }

    cancel(): void {
        this.touchId = null; this.swapFirst = null; this.tapStart = null; this.resetIdle();
        this.selected = []; this.hintPath = []; this.hammerTarget = null; this.feedback.clearSelection();
        this.selection(); this.callbacks.selection(0);
    }

    private hit(event: EventTouch): CellId | null {
        if (!this.state) return null;
        const point = event.getUILocation();
        const local = this.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(point.x, point.y));
        const coordinate=boardCellAtPoint(this.state,local.x,local.y);
        if(!coordinate)return null;
        const cell = this.state.cells.find(value => value.row === coordinate.row && value.col === coordinate.col);
        if (!cell?.active || (!cell.piece && !(this.hammerMode && cell.obstacle))) return null;
        if (this.swapMode && (!cell.piece || cell.obstacle || cell.fixture || cell.cargo || isGravityPinned(this.state, cell))) return null;
        if (!this.hammerMode && isFrozen(this.state, cell)) return null;
        const center = this.position(cell);
        return Math.abs(local.x - center.x) <= 37.5 && Math.abs(local.y - center.y) <= 37.5 ? cell.id : null;
    }

    private startTouch(event: EventTouch): void {
        if (!this.enabled || this.state?.status !== 'ready' || this.touchId !== null) return;
        this.touchId = event.getID() ?? 0; this.resetIdle();
        this.stopGuide();
        this.hintPath = [];
        const id = this.hit(event);
        if (this.swapMode) { this.tapStart = id; return; }
        if (this.hammerMode) {
            this.hammerTarget = id; this.selected = id ? [id] : []; this.selection(); return;
        }
        this.selected = id ? [id] : []; this.selection();
        const cell = id ? getCell(this.state!, id) : null;
        if (cell?.piece && !cell.obstacle && !cell.fixture && !cell.cargo) this.callbacks.touchPiece?.();
    }

    private moveTouch(event: EventTouch): void {
        if (!this.enabled || this.touchId !== (event.getID() ?? 0) || this.swapMode) return;
        if (this.hammerMode) {
            const target = this.hit(event); this.hammerTarget = target; this.selected = target ? [target] : []; this.selection(); return;
        }
        if (!this.selected.length) return;
        const id = this.hit(event), last = this.selected[this.selected.length - 1];
        if (!id || id === last) return;
        if (id === this.selected[this.selected.length - 2]) this.selected.pop();
        else if (canAppendLink(this.state!, this.selected, id)) {
            this.selected.push(id); this.callbacks.touchPiece?.();
        }
        this.selection();
    }

    private endTouch(event: EventTouch): void {
        if (!this.enabled || this.touchId !== (event.getID() ?? 0)) return;
        this.touchId = null;
        if (this.swapMode) {
            const id = this.hit(event);
            if (!id || id !== this.tapStart || id === this.swapFirst) { this.cancel(); return; }
            if (this.swapFirst) {
                const first = this.swapFirst;
                this.cancel();
                this.callbacks.swap(first, id);
            } else {
                this.swapFirst = id; this.selected = [id]; this.selection();
            }
            return;
        }
        if (this.hammerMode) { if (this.hammerTarget) this.callbacks.hammer(this.hammerTarget); else this.cancel(); return; }
        if (this.selected.length >= 3) this.callbacks.submit([...this.selected]); else this.cancel();
    }

    private cancelTouch(event: EventTouch): void {
        // Cocos 3.8 rewrites .type to TOUCH_CANCEL when a normal release is outside this
        // node's bounds. getEventCode() deliberately reads the original input phase.
        // Real OS cancellations and an out-of-board hammer drop must never spend a move/tool.
        if (this.touchId !== (event.getID() ?? 0)) return;
        if (!this.hammerMode && !this.swapMode && event.getEventCode() === Input.EventType.TOUCH_END) this.endTouch(event);
        else this.cancel();
    }

    private pieceSize(state: BoardState, id: CellId): { width: number; height: number } {
        const presentation = mechanicPresentation(state.mechanic?.kind);
        const authored = presentation?.pieceSize?.(this.art, state, id);
        if (authored) return authored;
        const size = 86 * PIECE_DISPLAY_SCALE * (presentation?.pieceScale?.(state, id) || 1);
        return { width: size, height: size };
    }

    private selection(): void {
        if (!this.state || !this.theme || this.disposed) return;
        const path = this.selected.length ? this.selected : this.hintPath;
        for (const cell of this.state.cells) {
            const node = this.nodes.get(cell.id); if (!node || !cell.piece) continue;
            const selected = path.includes(cell.id), visual = node.getChildByName('PieceVisual')!;
            visual.getComponent(Sprite)!.spriteFrame = selected ? this.theme.pieces[cell.piece.kind].selected : this.theme.pieces[cell.piece.kind].normal;
            const size = this.pieceSize(this.state, cell.id), scale = selected ? 100 / 86 : 1;
            visual.getComponent(UITransform)!.setContentSize(size.width * scale, size.height * scale);
        }
        this.feedback.select(path.filter(id => this.nodes.has(id)).map(id => ({ id, node: this.nodes.get(id)!, point: this.position(getCell(this.state!, id)!) })), Color.WHITE, !this.selected.length);
        this.feedback.previewSpecials(specialLinkIndices(this.selected.length).map(index => this.nodes.get(this.selected[index])!));
        this.callbacks.selection(this.selected.length);
    }

    dispose(): void {
        this.disposed = true; this.enabled = false; this.guide.stop(); this.feedback.dispose();
        if (isValid(this.root, true)) {
            this.root.off(Node.EventType.TOUCH_START, this.startTouch, this); this.root.off(Node.EventType.TOUCH_MOVE, this.moveTouch, this);
            this.root.off(Node.EventType.TOUCH_END, this.endTouch, this); this.root.off(Node.EventType.TOUCH_CANCEL, this.cancelTouch, this);
            this.root.destroy();
        }
        if (isValid(this.screenEffects, true)) this.screenEffects.destroy();
    }
}
