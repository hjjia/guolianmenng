import { _decorator, AudioSource, Button, Canvas, Component, director, Director, game, isValid, Label, Node, Sprite, UITransform, Vec3 } from 'cc';
import { replayPk, type PkOpening } from '../../gameplay/application/FriendPkRules';
import { type ThemeId } from '../../themes/ThemeCatalog';
import { BoardView } from './BoardView';
import { boardDimensions, BOARD_EDGE_PADDING } from './BoardLayout';
import { adventureAssets } from './SceneNavigation';

const { ccclass, property } = _decorator;
type Crop = { x: number; y: number; width: number; height: number };
type NativeCanvas = HTMLCanvasElement & {
    toTempFilePath?(options: Crop & { fileType: string; success(r: { tempFilePath: string }): void; fail(e: unknown): void }): void;
};

/** The visible postcard and the exported WeChat image share this exact subtree. */
@ccclass('FriendPkInviteView')
export class FriendPkInviteView extends Component {
    @property(Node) seal: Node = null!;
    @property(Button) close: Button = null!;
    @property(Node) card: Node = null!;
    @property(Node) slot: Node = null!;
    @property(Sprite) landscape: Sprite = null!;
    @property(Label) heading: Label = null!;
    @property(Label) region: Label = null!;
    @property(Label) stake: Label = null!;
    @property(Label) nickname: Label = null!;
    @property(Label) note: Label = null!;
    @property(Button) primary: Button = null!;
    @property(Button) secondary: Button = null!;
    private board?: BoardView;
    private openingKey = '';
    private generation = 0;

    reset(): void {
        this.generation++;
        this.board?.dispose();
        this.board = undefined;
        this.openingKey = '';
        this.card.active = false;
        this.seal.active = true;
        this.primary.node.active = this.secondary.node.active = false;
        this.note.string = '';
    }

    async showBoard(opening: PkOpening, host: string, audio: AudioSource, score?: number): Promise<void> {
        const key = JSON.stringify([opening.level, opening.seed, opening.definition, opening.palette]);
        this.nickname.string = host || '我的挑战';
        this.stake.string = score ? '挑战 '+score+' 分' : '一局定胜负';
        if (this.board && key === this.openingKey) return;
        const version = ++this.generation;
        const themeId = opening.level.split('.')[0] as ThemeId;
        const [theme, common] = await Promise.all([
            adventureAssets.theme(themeId, opening.palette),
            adventureAssets.loadCommon(themeId, opening.definition.mechanic?.kind)
        ]);
        if (!isValid(this, true) || version !== this.generation) return;
        this.board?.dispose();
        this.card.active = true;
        this.seal.active = false;
        this.region.string = theme.definition.title + ' · 第 ' + Number(opening.level.split('.').pop()) + ' 关';
        this.landscape.spriteFrame = theme.background;
        const area = this.card.getComponent(UITransform)!;
        const source = theme.background.originalSize;
        const cover = Math.max(area.width / source.width, area.height / source.height);
        this.landscape.node.getComponent(UITransform)!.setContentSize(source.width * cover, source.height * cover);
        const board = new BoardView(this.slot, common.art, common.feedback, common.sounds, audio,
            () => new Vec3(), () => this.slot, {
                submit() {}, hammer() {}, swap() {}, selection() {}, mechanicHint: () => null
            });
        this.board = board;
        const slot = this.slot.getComponent(UITransform)!;
        const size = boardDimensions(opening.definition);
        const fit = Math.min(slot.width / (size.width + 2 * BOARD_EDGE_PADDING), slot.height / (size.height + 2 * BOARD_EDGE_PADDING));
        board.root.setScale(fit, fit, 1);
        board.setEnabled(false);
        await board.render(replayPk(opening, []).game.snapshot(), theme);
        if (version === this.generation) this.openingKey = key;
    }

    async snapshot(target = this.card): Promise<string> {
        // Read in the draw callback while the WebGL back buffer still contains this frame.
        return new Promise((resolve, reject) => director.once(Director.EVENT_AFTER_DRAW, () => {
            try {
                if (!isValid(this, true) || !target.activeInHierarchy) return resolve('');
                const surface = game.canvas as NativeCanvas;
                const box = target.getComponent(UITransform)!;
                let root: Node | null = this.node;
                while (root && !root.getComponent(Canvas)) root = root.parent;
                const camera = root?.getComponent(Canvas)?.cameraComponent;
                if (!camera || !surface) throw Error('邀请图片暂未生成');
                const a = camera.worldToScreen(box.convertToWorldSpaceAR(new Vec3(-box.anchorX * box.width, -box.anchorY * box.height)));
                const b = camera.worldToScreen(box.convertToWorldSpaceAR(new Vec3((1 - box.anchorX) * box.width, (1 - box.anchorY) * box.height)));
                const x = Math.max(0, Math.round(a.x)), y = Math.max(0, surface.height - Math.round(b.y));
                const crop = { x, y, width: Math.min(surface.width - x, Math.round(b.x) - x), height: Math.min(surface.height - y, surface.height - Math.round(a.y) - y) };
                if (crop.width <= 0 || crop.height <= 0) throw Error('邀请图片尺寸无效');
                const host = globalThis as unknown as { canvas?: NativeCanvas; GameGlobal?: { canvas?: NativeCanvas } };
                const native = [surface, host.canvas, host.GameGlobal?.canvas].find(c => c?.toTempFilePath);
                if (native?.toTempFilePath) {
                    native.toTempFilePath({ ...crop, fileType: 'png', success: r => resolve(r.tempFilePath), fail: reject });
                } else {
                    const canvas = document.createElement('canvas');
                    canvas.width = crop.width; canvas.height = crop.height;
                    canvas.getContext('2d')!.drawImage(surface, x, y, crop.width, crop.height, 0, 0, crop.width, crop.height);
                    resolve(canvas.toDataURL('image/png'));
                }
            } catch (error) { reject(error); }
        }));
    }
    protected onDestroy(): void { this.board?.dispose(); }
}
