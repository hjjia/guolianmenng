import type { BoardState } from '../../gameplay/model/BoardState';
import { inlineAppleLesson } from '../../gameplay/levels/fruit/OrchardOpening';
import { Label, Node, Sprite, UITransform, Vec3 } from 'cc';
import { battleLessonKey } from '../../gameplay/application/BattleLessons';
import { LocalPlayProfile, swapGloveUnlocked } from '../../gameplay/application/LocalPlaySession';
import { gardenWorld } from '../../gameplay/levels/WorldCatalog';
import { LocalLevel } from '../../gameplay/levels/LocalLevelCatalog';
import { GameplayTheme, GameplayUIArt } from './GameplayAssets';
import { GameLanguage, gameText } from './GameText';
import { card, color, containedPicture, goalToken, outlined, picture, pressable, roundRect, star, text, uiNode } from './GameUI';
import { alignEditorUI, clearGeneratedUI, isEditorUI } from './EditorUI';
import { BattleBridgeView } from './BattleBridgeView';
import { BattleBoosterView } from './BattleBoosterView';
import { BoardShape, fitBoard } from './BoardLayout';
import { boardGoals } from './BoardGoals';
import { mechanicPresentation } from './mechanics/GardenMechanicPresentation';
import { hasForestEnclosure } from './mechanics/forest/ForestEnclosurePresentation';
import { currentHudInsets, insetWidget } from './SafeAreaLayout';

/** The illustrated shell carries live goals/rating left, the growth device center and moves right. */
export class GameplayHud {
    readonly root: Node;
    device!:Sprite;
    readonly coinPosition = { x: -245, y: 0 };
    readonly energyPosition = { x: 22, y: 0 };
    readonly stepPosition = { x: 247, y: 0 };
    readonly scoreX = -219;
    scoreY = 360;
    boardScale = 1.12;
    boardX = 0;
    boardY = -50;
    private background: Sprite;
    private header!: Node;
    private frame!: Node;
    private objectives!: Node;
    private boosters!: Node;
    private footer!: Label;
    private toast!: Node;
    private coins!: Label;
    private title!: Label;
    private titleRestY:number|null=null;
    private subtitle!: Label;
    private objectiveIcons!: Node;
    private moves!: Label;
    private moveTitle!: Label;
    private scoreText!: Label;
    private stars!: Node;
    private bridgeView!: BattleBridgeView;
    private toolStocks: Label[] = [];

    private toolNodes: Node[] = [];
    private toolCenters: Vec3[] = [];
    private toolViews: BattleBoosterView[] = [];
    private toolsEnabled = true;


    constructor(canvas: Node, private art: GameplayUIArt,
        private readonly actions: { pause: () => void; swap: () => void; hammer: () => void; shuffle: () => void; bridge: () => void; finish: () => void }) {
        this.root = uiNode('GameplayHUD', canvas, 720, 1280);
        this.background = picture('GardenBackground', this.root, null, 720, 1280);
        this.background.node.setSiblingIndex(0);
        this.build();
    }
    private build():void{
        const art=this.art,actions=this.actions;
        this.frame=containedPicture('BattleFrame',this.root,art.battleHeader,710,340).node;
        this.frame.setSiblingIndex(1);
        this.header = uiNode('Header', this.root, 664, 156);
        const sign = uiNode('LevelSign', this.header, 210, 64, 0, 4);
        const oldSign=sign.getChildByName('WoodSign');if(oldSign)oldSign.active=false;
        this.title = text('ParkTitle', sign, '', 0, 0, 34, 198, '#6C3414');
        if(this.titleRestY===null)this.titleRestY=this.title.node.position.y;
        // The shell crest sits lower than the oak crest; align text to its blank inset.
        this.title.node.setPosition(this.title.node.position.x,this.titleRestY-(art.presentation.id==='ocean'?14:0));
        this.subtitle = outlined(text('ChapterTitle', this.header, '', 0, -50, 24, 214, '#FFF9E6'), art.presentation.shadow, 1);
        const wallet = card('CoinWallet', this.header, 154, 48, -245, 39, '#FFF0BA', 24);
        picture('Coin', wallet, art.coin, 42, 42, -51, 0);
        this.coins = text('CoinValue', wallet, '0', 13, 1, 26, 96, '#82420E');
        pressable(this.header.getChildByName('PauseButton')!, actions.pause);

        this.objectives = uiNode('GoalCard', this.root, 688, 184);
        text('MechanicGoalCaption', this.objectives, '', -219, 80, 16, 186, '#694124').node.active = false;
        this.objectiveIcons = uiNode('GoalItems', this.objectives, 186, 78, -219, 30);
        const scoreShelf=uiNode('ScoreShelf',this.objectives,150,30,-219,-47);
        const oldFace=scoreShelf.getChildByName('ScoreFace');if(oldFace)oldFace.active=false;
        this.scoreText = text('ScoreValue', scoreShelf, '', 0, 0, 24, 158, '#6C3414');
        this.stars = uiNode('ScoreStars', this.objectives, 140, 32, -219, -14);
        const bridgeNode=uiNode('BridgeDevice',this.objectives,236,184,22,0);
        const artwork=uiNode('BridgeArtwork',bridgeNode,218,88,0,28);
        picture('BridgePlan',artwork,art.bridge,196,76);
        this.device=picture('GrowingBridge',artwork,art.bridge,196,76);
        this.bridgeView=bridgeNode.getComponent(BattleBridgeView)||bridgeNode.addComponent(BattleBridgeView);
        this.bridgeView.configure(art.bridge,art.presentation.id);
        const crateGuide = uiNode('CrateGuide', bridgeNode, 218, 142);
        containedPicture('SingleCrate', crateGuide, art.crate, 60, 60, -36, 22);
        containedPicture('DoubleCrate', crateGuide, art.crateReinforced, 60, 60, 36, 22);
        text('CrateTitle', crateGuide, '', 0, 66, 22, 218, '#694124');
        text('CrateRule', crateGuide, '', 0, -28, 16, 218, '#694124');
        text('CrateHelp', crateGuide, '', 0, -51, 15, 218, '#376B24');
        crateGuide.active = false;
        uiNode('MechanicGuide', bridgeNode, 218, 142).active = false;
        pressable(bridgeNode,actions.bridge);
        const moveCard=uiNode('MovesCard',this.objectives,132,142,247,0);
        for(const name of ['SoftShadow','CreamFace','PetalRim']){const old=moveCard.getChildByName(name);if(old)old.active=false;}
        this.moveTitle=text('MoveTitle',moveCard,'',0,57,20,130,'#6C3414');
        this.moves=text('MoveValue',moveCard,'',0,-2,66,130,'#6C3414');
        const goalsCaption=this.objectives.getChildByName('GoalsCaption');if(goalsCaption)goalsCaption.active=false;
        this.boosters = uiNode('BoosterTray', this.root, 664, 138);
        containedPicture('TrayArtwork',this.boosters,art.battleTray,664,138).node.setSiblingIndex(0);
        ['SwapTool', 'HammerTool', 'ShuffleTool'].forEach((name, index) => {
            const node = uiNode(name, this.boosters, 120, 112, (index - 1) * (580 / 3), 0);
            const glow=uiNode('SelectionGlow',node,114,108);glow.active=false;
            const icon=containedPicture('ToolIcon', node, [art.hint, art.hammer, art.shuffle][index], 99).node;
            this.toolNodes.push(node);
            this.toolCenters.push(node.position.clone());
            const badge = uiNode('StockBadge', node, 32, 32, 35, 33);
            const label = text('ToolStock', badge, '', 0, 1, 19, 30, '#FFF5D6');
            this.toolStocks.push(label);
            const view = node.getComponent(BattleBoosterView) || node.addComponent(BattleBoosterView);
            view.configure(icon, badge, label, glow, art.presentation.id);
            this.toolViews.push(view);
            pressable(node, () => { if(!this.toolsEnabled)return; this.toolFeedback(index); [actions.swap, actions.hammer, actions.shuffle][index](); });
        });
        this.layoutTools();
        this.toast = uiNode('TransientMessage', this.root, 610, 42); this.toast.active = false;
        roundRect(this.toast,610,42,art.presentation.face,21,245,art.presentation.rim);
        this.footer = text('GameplayMessage', this.toast, '', 0, 1, 17, 584, '#79522B');
        const legacyCancel = this.root.getChildByName('CancelHammer');
        if (legacyCancel) legacyCancel.active = false;
    }
    /** Center the two early tools between their editor-authored slots. */
    private layoutTools(): void {
        this.toolNodes.forEach((node, index) => {
            const slot = this.toolCenters[index], previous = this.toolCenters[index - 1];
            const x = !this.toolNodes[0].active && previous ? (slot.x + previous.x) / 2 : slot.x;
            node.setPosition(x, slot.y, slot.z);
        });
    }
    setArt(art:GameplayUIArt):void{
        if(this.art===art)return;
        this.toolNodes.forEach((node, index) => node.setPosition(this.toolCenters[index]));
        this.dispose();clearGeneratedUI(this.root);
        this.toolNodes=[];this.toolCenters=[];this.toolViews=[];this.toolStocks=[];
        this.art=art;this.build();
    }

    layout(height: number): void {
        this.root.getComponent(UITransform)!.setContentSize(720, height);
        const insets = currentHudInsets();
        const contentHeight = Math.min(height, 1280);
        if(!isEditorUI(this.header))this.header.setPosition(0, height / 2 - insets.top - 90);
        if(!isEditorUI(this.frame))this.frame.setPosition(0,height/2-insets.top-182);
        if(!isEditorUI(this.objectives))this.objectives.setPosition(0, height / 2 - insets.top - 255);
        alignEditorUI(this.root);
        for (const node of [this.header, this.frame, this.objectives, this.boosters, this.toast]) insetWidget(node, insets);
        this.scoreY = this.objectives.position.y - 47;
        this.energyPosition.y = this.objectives.position.y + 28;
        this.stepPosition.y = this.objectives.position.y - 2;
        if(!isEditorUI(this.boosters))this.boosters.setPosition(0, -height / 2 + insets.bottom + 81);
        if(!isEditorUI(this.toast))this.toast.setPosition(0, -contentHeight / 2 + insets.bottom + 199);
        this.coinPosition.y = this.header.position.y + 39;
        const original = this.background.spriteFrame?.originalSize;
        if (original) {
            const scale = Math.max(720 / original.width, height / original.height);
            this.background.node.getComponent(UITransform)!.setContentSize(original.width * scale, original.height * scale);
        }
    }

    private fitBoard(shape:BoardShape):void{
        const rootBox=this.root.getComponent(UITransform)!;
        const bounds=(node:Node)=>{
            const box=node.getComponent(UITransform)!;
            const low=rootBox.convertToNodeSpaceAR(box.convertToWorldSpaceAR(new Vec3(-box.width/2,-box.height/2)));
            const high=rootBox.convertToNodeSpaceAR(box.convertToWorldSpaceAR(new Vec3(box.width/2,box.height/2)));
            return {left:low.x,right:high.x,bottom:low.y,top:high.y};
        };
        const header=bounds(this.frame),footer=bounds(this.boosters),anchor=this.root.getChildByName('BoardAnchor');
        const preferred=anchor?bounds(anchor):{left:-330,right:330,bottom:-450,top:210};
        const layout=fitBoard(shape,{
            left:-rootBox.width/2+24,right:rootBox.width/2-24,
            top:header.bottom-24,bottom:footer.top+24,
        },{x:(preferred.left+preferred.right)/2,y:(preferred.bottom+preferred.top)/2,width:preferred.right-preferred.left,height:preferred.top-preferred.bottom});
        this.boardX=layout.x;this.boardY=layout.y;this.boardScale=layout.scale;
    }

    update(profile: LocalPlayProfile, level: LocalLevel, theme: GameplayTheme, language: GameLanguage, height: number): void {
        const run = profile.activeRun!;
        this.renderBoard(run.board, level, theme, language, height, profile.wallet.coins, profile.inventory,
            run.context.runId, run.context.starScores, swapGloveUnlocked(profile), !!battleLessonKey(level, profile));
    }

    renderBoard(board: BoardState,
        level: LocalLevel, theme: GameplayTheme, language: GameLanguage, height: number,
        coins: number, inventory: Pick<LocalPlayProfile['inventory'], 'hammer' | 'shuffle' | 'hint'>,
        runId: string, starScores: readonly number[], gloveVisible: boolean, lesson: boolean, challenge?: string): void {
        const t = (key: Parameters<typeof gameText>[1], values?: Record<string, string | number>) => gameText(language, key, values);
        this.background.spriteFrame = theme.background;
        this.title.string = level.side ? level.title[language] : t('level', { n: level.order }); this.subtitle.string = gardenWorld(level.worldId).name[language];
        if (level.fruit && !level.side) {
            const labels = language === 'en' ? { teaching: 'Learn', rest: 'Relaxed', normal: 'Normal', hard: 'Hard', trial: 'Trial' }
                : { teaching: '教学', rest: '轻松', normal: '普通', hard: '困难', trial: '试炼' };
            const difficulty=level.fruit.difficulty==='teaching'&&!lesson?'normal':level.fruit.difficulty;
            this.subtitle.string += ' · ' + labels[difficulty];
        }
        if(level.companion){const labels=language==='en'?{normal:'Normal',hard:'Hard',trial:'Trial'}:{normal:'普通',hard:'困难',trial:'试炼'};
            this.subtitle.string+=' · '+labels[level.companion.difficulty];}
        const goalsCaption=this.objectives.getChildByName('GoalsCaption')?.getComponent(Label);if(goalsCaption)goalsCaption.string=board.objectives.length ? language==='en'?'Collect':'收集目标' : language==='en'?'Rescue / Deliver':'救援／投递';
        const mechanicCaption = this.objectives.getChildByName('MechanicGoalCaption')!;
        mechanicCaption.active = board.mechanic?.kind !== 'brook-irrigation' && (board.objectives.length === 0 || board.bridge.energyMode === 'target-pieces');
        mechanicCaption.getComponent(Label)!.string = board.mechanic?.kind === 'forest-rescue' ? language === 'en' ? 'Collection / rescue' : board.objectives.length ? '收集目标／救回伙伴' : '救回伙伴' : board.mechanic?.kind === 'ocean-delivery' ? language === 'en' ? 'Pearls to deliver' : '送出珍珠' : language === 'en' ? 'Grow the bridge' : '生长目标';
        if (challenge) this.subtitle.string = challenge;
        this.coins.string = String(coins);
        this.moveTitle.string = t('moves'); this.moves.string = String(board.steps);
        this.moves.color = color(board.status === 'won' ? '#477E28' : board.steps <= 3 ? '#BB4027' : '#6C3414');
        // Serialized children are editor layout previews; hide them before rendering real goals.
        for (const child of this.objectiveIcons.children) child.active = false;
        this.objectiveIcons.destroyAllChildren();
        const goals = boardGoals(board, theme, this.art).filter(goal => !(board.freezeIce && board.objectives.length
            && (goal.id === 'growth' || goal.id === 'bridge')));
        goals.forEach((goal, index) => {
            const three=goals.length>2,x=(index-(goals.length-1)/2)*(three?62:94);
            goalToken('Goal_' + goal.id,this.objectiveIcons,goal.icon,goal.remaining,x,0,three?60:78,goal.progressText);
        });
        this.scoreText.string = String(board.score);
        for (const child of this.stars.children) child.active = false;
        this.stars.destroyAllChildren();
        const earned = board.score > 0 ? 1 + Number(board.score >= starScores[0]) + Number(board.score >= starScores[1]) : 0;
        for (let index = 0; index < 3; index++) star('ScoreStar_' + index, this.stars, (index - 1) * 43, 0, 16, index < earned);
        this.bridgeView.render(board.bridge.energy,board.bridge.threshold,runId,!!board.bridgeRequired,language);
        const presentation = mechanicPresentation(board.mechanic?.kind);
        const forestBridge = theme.definition.id === 'pet' && board.bridge.cells.length > 0 && !hasForestEnclosure(board);
        const mechanicMode = !!presentation && !forestBridge;
        const optional = board.mechanic?.kind === 'forest-rescue' && board.mechanic.devices?.treasure?.mode === 'adjacent' && board.mechanic.rescued.length === board.mechanic.animals.length && board.status === 'ready' && board.objectives.every(o => o.remaining === 0) && (!board.bridgeRequired || board.bridge.activated) && (!board.crateObjective || board.crateObjective.remaining === 0) && (!board.iceObjective || board.iceObjective.remaining === 0);
        const crateMode = !presentation && (!!board.crateObjective || !!board.iceObjective) && board.bridge.cells.length === 0;
        const device = this.bridgeView.node, guide = device.getChildByName('CrateGuide')!;
        const mechanicGuide = device.getChildByName('MechanicGuide')!;
        mechanicGuide.active = mechanicMode;
        if (mechanicMode) presentation!.renderHeader(mechanicGuide, board, theme, this.art, language);
        if (optional) {
            mechanicGuide.children.forEach(n => n.active=false);
            text('OptionalTitle',mechanicGuide,language==='en'?'Friends are safe':'伙伴已全部救回',0,47,23,218,'#376B45');
            text('OptionalNote',mechanicGuide,language==='en'?'Keep exploring for treasure':`可继续寻宝 ${board.mechanic?.kind==='forest-rescue'?board.mechanic.deviceProgress!.treasureHits:0}/2`,0,10,19,218,'#694124');
            const finish=uiNode('FinishExploration',mechanicGuide,194,46,0,-35);roundRect(finish,194,46,'#1F7561',17,255,'#DDAA45');
            text('FinishText',finish,language==='en'?'Finish level':'完成本关',0,0,24,188,'#FFF4CF');pressable(finish,this.actions.finish);
        }
        const collectMode = !presentation && !crateMode && board.bridge.cells.length === 0 && board.objectives.length > 0;
        const collection = device.getChildByName('CollectionGuide')!; collection.active = collectMode;
        if (collectMode) {
            const target = board.objectives.find(goal => goal.remaining > 0) || board.objectives[0];
            for (const sprite of collection.getChildByName('Pieces')!.getComponentsInChildren(Sprite))
                sprite.spriteFrame = theme.pieces[target.kind].normal;
            const opening = inlineAppleLesson(level);
            const title = collection.getChildByName('OpeningGoal')!;
            title.active = opening;
            collection.getChildByName('Pieces')!.active = !opening;
            collection.getChildByName('Link')!.active = !opening;
            const rule = collection.getChildByName('CollectionRule')!.getComponent(Label)!;
            if (opening) {
                const first = board.turn === 0;
                const key = first ? 'openingAppleGoal' : 'openingApplesLeft';
                title.getComponent(Label)!.string = t(key, { n: target.remaining });
                rule.string = t(first ? 'openingAppleDrag' : 'openingAppleBend');
            } else rule.string = t('collectionLinkHint');
        }
        pressable(device, this.actions.bridge, !collectMode && !optional);
        guide.active = crateMode;
        for (const name of ['BridgeArtwork', 'BridgeMeter', 'BridgeEnergy']) device.getChildByName(name)!.active = forestBridge || !crateMode && !presentation && !collectMode;
        device.getChildByName('BridgeCaption')!.active = false;
        if (crateMode) {
            const ice = !!board.iceObjective;
            guide.getChildByName('SingleCrate')!.getComponent(Sprite)!.spriteFrame = ice ? this.art.frost : this.art.crate;
            guide.getChildByName('DoubleCrate')!.getComponent(Sprite)!.spriteFrame = ice ? this.art.frostReinforced || this.art.frost : this.art.crateReinforced;
            guide.getChildByName('CrateTitle')!.getComponent(Label)!.string = ice ? language === 'en' ? 'Break the ice' : '清除冰层' : language === 'en' ? 'Clear crates' : '清除木箱';
            guide.getChildByName('CrateRule')!.getComponent(Label)!.string = ice && !board.freezeIce ? language === 'en' ? 'Clear fruit on ice / specials' : '消除本格水果或特效命中' : language === 'en' ? 'Adjacent clears / specials' : '相邻消除或特效命中';
            guide.getChildByName('CrateHelp')!.getComponent(Label)!.string = language === 'en' ? 'One layer per move · Tap' : '每步最多一层 · 点击说明';
        }
        if (this.toolNodes[0].active !== gloveVisible) {
            this.toolNodes[0].active = gloveVisible;
            this.layoutTools();
        }
        this.toolStocks[0].string = inventory.hint > 0 ? String(inventory.hint) : '+'; this.toolStocks[1].string = String(inventory.hammer); this.toolStocks[2].string = String(inventory.shuffle);
        this.layout(height);
        this.fitBoard(board);
    }

    setChallengeCaption(value: string): void { this.subtitle.string = value; }
    message(value: string): void { this.footer.string = value; this.toast.active = value.length > 0; }
    swapMode(enabled: boolean): void { this.toolViews[0]?.setSelected(enabled); }
    hammerMode(enabled: boolean): void {
        this.toolViews[1]?.setSelected(enabled);
    }
    setToolAvailability(enabled:boolean):void{this.toolsEnabled=enabled;}
    private toolFeedback(index:number):void{
        if(index!==2)return;
        this.toolViews[index]?.flash();
    }
    get bridgeEffectTarget():Node {return this.bridgeView.artwork;}
    setCoins(value: number): void { this.coins.string = String(Math.round(value)); }
    dispose(): void {

        this.toolViews.forEach(view=>view.reset());
    }
}
