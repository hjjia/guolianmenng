import { Button, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { DialogContentState, DialogContentView } from './DialogContentView';
import { DialogSkinFrame } from './DialogSkinFrame';
import type { GameplayTheme, GameplayUIArt } from './GameplayAssets';
import { boardGoals } from './BoardGoals';
import type { BoardState } from '../../gameplay/model/BoardState';
import { DialogRetryVisual } from './DialogRetryVisual';
import { goalToken, uiNode } from './GameUI';
import { BattleGoalListView } from './BattleGoalListView';

/** Binds live values/actions to approved Prefabs without rebuilding their authored layout. */
export class DialogRuntime {
    readonly body: DialogContentView;
    readonly frame: DialogSkinFrame;
    private readonly actions = new Map<string, Node>();
    constructor(readonly root: Node, readonly key: string, skin: string, alternate = false) {
        this.body = root.getComponent(DialogContentView)!;
        this.frame = root.getComponentInChildren(DialogSkinFrame)!;
        if (!this.body || !this.frame) throw new Error('Invalid business dialog: ' + key);
        this.frame.setSkin(skin);
        this.prepare({ alternate });
        // The review components own editor samples; a live dialog updates them explicitly.
        this.body.enabled = false; this.frame.enabled = false;
    }
    get section(): Node { return this.body.sections.find(node => node.active)!; }
    prepare(options: { alternate?: boolean; rating?: number; progress?: number; sound?: boolean }): void {
        if (options.alternate !== undefined) this.body.state = options.alternate ? DialogContentState.Alternate : DialogContentState.Default;
        if (options.rating !== undefined) this.frame.rating = options.rating;
        if (options.progress !== undefined) this.body.progress = options.progress;
        if (options.sound !== undefined) this.frame.toggleOn = options.sound;
        this.body.refresh();
    }
    find(name: string): Node {
        const walk = (node: Node): Node | null => {
            if (node.name === name) return node;
            for (const child of node.children) { const found = walk(child); if (found) return found; }
            return null;
        };
        const node = name.includes('/') ? this.section.getChildByPath(name) : walk(this.section);
        if (!node) throw new Error(`Missing ${name} in ${this.key}`);
        return node;
    }
    text(name: string, value: string | number): void { this.find(name).getComponent(Label)!.string = String(value); }
    toggle(name: string, enabled: boolean): void { this.frame.setToggle(this.find(name), enabled); }
    visible(name: string, value: boolean): void { this.find(name).active = value; }
    image(name: string, image: SpriteFrame): void {
        const sprite = this.find(name).getComponent(Sprite)!;
        const index = this.body.artTargets.indexOf(sprite);
        const bounds = this.body.artBounds[index], box = sprite.node.getComponent(UITransform)!;
        const width = bounds?.x ?? box.width, height = bounds?.y ?? box.height;
        const scale = Math.min(width / image.originalSize.width, height / image.originalSize.height);
        sprite.spriteFrame = image;
        sprite.node.getComponent(UITransform)!.setContentSize(image.originalSize.width * scale, image.originalSize.height * scale);
    }
    artTheme(name: string, skin: number): void {
        const index = this.body.artTargets.indexOf(this.find(name).getComponent(Sprite)!);
        const image = this.body.themeArt[index * 4 + skin];
        if (image) this.image(name, image);
    }
    on(name: string, action: () => void, alias = name): void {
        const node = this.find(name), button = node.getComponent(Button);
        node.on(button ? Button.EventType.CLICK : Node.EventType.TOUCH_END, action);
        this.actions.set(alias, node);
    }
    button(name: string, caption: string, action: () => void, alias = name): void {
        const label = this.find(name).getComponentInChildren(Label);
        if (label) label.string = caption;
        this.on(name, action, alias);
    }
    close(action: () => void): void {
        if (!this.frame.closeRoot) return;
        this.frame.closeRoot.on(Node.EventType.TOUCH_END, action);
        this.actions.set('DialogClose', this.frame.closeRoot);
    }
    actionNode(alias: string): Node | null { return this.actions.get(alias) || null; }
    goals(board: BoardState, theme: GameplayTheme, art: GameplayUIArt): void {
        const goals = boardGoals(board, theme, art).filter(goal => this.key !== 'Continue' || goal.remaining > 0);
        const slots = ['RedGoal', 'PurpleGoal', 'ThirdGoal'];
        const retry = this.section.getComponent(DialogRetryVisual);
        const native=this.section.getComponentInChildren(BattleGoalListView);
        if(native){slots.forEach(name=>this.visible(name,false));native.render(goals);goals.slice(0,2).forEach((goal,i)=>retry?.setGoal(i,goal.icon,goal.remaining));return;}
        const first = this.find(slots[0]), previous = first.parent!.getChildByName('LiveGoals');
        if (previous) { previous.active = false; previous.removeFromParent(); previous.destroy(); }
        if (goals.length > slots.length) {
            slots.forEach(name => this.visible(name, false));
            const intro = this.key === 'Intro', width = intro ? 340 : 480, spacing = width / goals.length;
            const group = uiNode('LiveGoals', first.parent!, width, 110, intro ? -80 : 0, first.position.y);
            goals.forEach((goal, i) => {
                goalToken('Goal_' + goal.id, group, goal.icon, goal.remaining, (i - (goals.length - 1) / 2) * spacing, 0, Math.min(80, spacing - 6));
                if (i < 2) retry?.setGoal(i, goal.icon, goal.remaining);
            });
            if (intro) {
                const separator = this.find('GoalSeparator'), moves = this.find('Moves');
                separator.setPosition(126, separator.position.y); moves.setPosition(202, moves.position.y);
            }
            return;
        }
        const three = goals.length === 3;
        slots.forEach((name, index) => {
            const node = this.find(name);
            const x = this.key === 'Continue' && goals.length === 1 ? [0, 110, 170] : this.key === 'Intro' ? (three ? [-196, -70, 56] : [-154, 0, 56])
                : (three ? [-170, 0, 170] : [-110, 110, 170]);
            node.setPosition(x[index], node.position.y);node.setScale(three ? .78 : 1, three ? .78 : 1, 1);
        });
        if (this.key === 'Intro') {
            const separator = this.find('GoalSeparator'), moves = this.find('Moves');
            separator.setPosition(three ? 126 : 84, separator.position.y);
            moves.setPosition(three ? 202 : 160, moves.position.y);
        }
        goals.forEach((goal, index) => {
            if (index >= slots.length) throw new Error('Dialog goal slots need extending for this level.');
            this.visible(slots[index], true);
            if (retry) retry.setGoal(index, goal.icon, goal.remaining);
            else {
                this.image(slots[index] + 'Icon', goal.icon);
                this.text(slots[index] + 'Value', goal.remaining);
            }
        });
        slots.slice(goals.length).forEach(name => this.visible(name, false));
    }
}
