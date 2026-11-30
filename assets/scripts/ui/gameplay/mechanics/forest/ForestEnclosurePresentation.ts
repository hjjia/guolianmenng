import { Animation, instantiate, isValid, Label, Node, Sprite, UITransform } from 'cc';
import type { BoardState } from '../../../../gameplay/model/BoardState';
import { rescuePath } from '../../../../gameplay/mechanics/forest/ForestTrailGraph';
import { forestVinesRemaining } from '../../../../gameplay/mechanics/forest/ForestRescueVines';
import type { GameplayTheme, GameplayUIArt } from '../../GameplayAssets';
import type { MechanicCompletionPlayback, MechanicHelp } from '../GardenMechanicPresentation';
import { ForestRescueActorView } from './ForestRescueActorView';
import { forestDeviceCopy } from './ForestDeviceView';

export function hasForestEnclosure(board: BoardState): boolean {
    return board.mechanic?.kind === 'forest-rescue' && board.mechanic.animals.some(animal => !!animal.enclosure || animal.vines !== undefined);
}
function actorTemplate(art: GameplayUIArt): ForestRescueActorView {
    const template = art.forestRescueActor?.data.getComponent(ForestRescueActorView);
    if (!template) throw Error('Missing ForestRescueActor.prefab.');
    return template;
}
/** All typography and placement belong to the native header template. */
export function renderForestEnclosureHeader(root: Node, board: BoardState, art: GameplayUIArt, english: boolean): void {
    if (board.mechanic?.kind !== 'forest-rescue') throw Error('Invalid enclosure board.');
    const template = actorTemplate(art).enclosureHeader;
    if (!template) throw Error('ForestRescueActor.prefab 缺少 EnclosureHeader。');
    const header = instantiate(template); header.parent = root; header.active = true;
    const set = (name: string, value: string) => {
        const label = header.getChildByName(name)?.getComponent(Label);
        if (!label) throw Error('Missing enclosure header label: ' + name);
        label.string = value;
    };
    const state = board.mechanic, remaining = state.animals.filter(animal => !state.rescued.includes(animal.id));
    const bound = remaining.some(animal => forestVinesRemaining(state, animal.id) > 0);
    set('Title', english ? 'Bring friends home' : '帮伙伴回家');
    set('Progress', `${state.rescued.length} / ${state.animals.length}`);
    const device = state.devices ? forestDeviceCopy(state,art,english?'en':'zh') : undefined;
    const status = !remaining.length ? english ? 'All friends home' : '伙伴已回家'
        : board.bridge.cells.length && !board.bridge.activated
            ? english ? `Bridge ${board.bridge.energy}/${board.bridge.threshold}` : `搭桥 ${board.bridge.energy}/${board.bridge.threshold}`
        : device?.compact || (bound ? english ? 'Clear adjacent vines' : '相邻消除藤蔓' : english ? 'Clear a way home' : '清通回家路');
    set('Status', status);
}
export function forestEnclosureHelp(art: GameplayUIArt, english: boolean): MechanicHelp {
    return { title: english ? 'Free friends and clear a way home' : '解开围困，清路回家',
        purpose: english ? 'Clear a cell beside the friend to remove a vine layer.' : '在伙伴上下左右的格子消除\n解除伙伴身上的围困',
        note: english ? 'Opening the exit does not cut vines. Free the friend and clear its route, in either order.' : '拆掉出口围栏不会自动解除围困\n解除后，伙伴不带围困等路通',
        goal: english ? 'Remove the vines and open one home route. Other fences can stay.' : '伙伴解困，并有一条路回营地\n其他围栏和岔路可以保留',
        rules: english ? ['Open exit', 'Clear beside', 'Go home'] : ['拆出口', '相邻解困', '清路回家'],
        device: art.forestFenceOne!, before: art.forestFenceOne!, after: art.forestCamp! };
}
export function renderForestEnclosureExample(root: Node, board: BoardState, art: GameplayUIArt, theme: GameplayTheme, completed: boolean, english: boolean): void {
    const template = actorTemplate(art).enclosureExample;
    if (!template || board.mechanic?.kind !== 'forest-rescue') throw Error('Missing native enclosure example.');
    const sample = instantiate(template); sample.parent = root; sample.active = true;
    const space = root.getComponent(UITransform)!, authored = sample.getComponent(UITransform)!;
    const scale = Math.min(space.width / authored.width, space.height / authored.height);
    sample.setScale(sample.scale.x * scale, sample.scale.y * scale, sample.scale.z);
    for (const name of ['AnchorRight', 'CaptureNet', 'Roadblock', 'RoadAnimal', 'WaitingFriend'])
        sample.getChildByName(name)!.active = !completed;
    for (const name of ['AnchorUp', 'AnchorLeft', 'AnchorDown']) sample.getChildByName(name)!.active = true;
    sample.getChildByName('RescuedStar')!.active = completed;
    sample.getChildByName('WaitingFriend')!.getComponent(Sprite)!.spriteFrame = actorTemplate(art).frameFor(theme, board.mechanic.animals[0].appearance);
    sample.getChildByName('RoadAnimal')!.getComponent(Sprite)!.spriteFrame = theme.pieces.red.normal;
    sample.getChildByName('Caption')!.getComponent(Label)!.string = english
        ? completed ? 'Other fences stay; friend goes home' : 'Clear beside to cut the vines'
        : completed ? '围栏可留，伙伴回家' : '相邻消除，解除围困';
}
/** Native local motion, one copy per visible road piece. The archive stays intact. */
export async function prepareForestRescue(board: BoardState, id: string, target: MechanicCompletionPlayback, art: GameplayUIArt): Promise<void> {
    if (board.mechanic?.kind !== 'forest-rescue') return;
    const animal = board.mechanic.animals.find(animal=>animal.id===id);
    if (!animal || !animal.enclosure && animal.vines === undefined) return;
    const path = rescuePath(board, id), template = actorTemplate(art).roadYieldTemplate;
    if (!path) return;
    if (!template) throw Error('ForestRescueActor.prefab 缺少 RoadYieldTemplate。');
    const copies: Node[] = [];
    try {
        const jobs: Promise<void>[] = [];
        for (const cell of path) {
            const piece = target.pieces.get(cell), source = piece?.getChildByName('PieceVisual');
            if (!piece || !source || !isValid(piece, true) || !piece.activeInHierarchy) continue;
            const copy = instantiate(template); copy.name = 'RoadYield_' + cell; copy.parent = target.effects;
            copy.setPosition(target.position(cell)); copy.active = true; copies.push(copy);
            const portrait = copy.getChildByPath('Motion/Portrait')!;
            portrait.getComponent(Sprite)!.spriteFrame = source.getComponent(Sprite)!.spriteFrame;
            portrait.getComponent(UITransform)!.setContentSize(source.getComponent(UITransform)!.contentSize);
            portrait.setPosition(portrait.position.clone().add(source.position));
            piece.active = false;
            const animation = copy.getComponent(Animation);
            if (!animation?.defaultClip) throw Error('RoadYieldTemplate 缺少原生让路动画。');
            jobs.push(target.feedback.play(copy, animation.defaultClip.name));
        }
        await Promise.all(jobs);
    } finally {
        for (const copy of copies) if (isValid(copy, true)) { copy.active = false; copy.destroy(); }
    }
}
export function forestPieceVisible(board: BoardState, cell: string): boolean {
    if (board.status !== 'won' || board.mechanic?.kind !== 'forest-rescue') return true;
    const state = board.mechanic;
    return !state.animals.some(animal => (animal.enclosure || animal.vines !== undefined) && state.rescued.includes(animal.id) && rescuePath(board, animal.id)?.includes(cell));
}
