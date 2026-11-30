import { Animation, instantiate, isValid, Label, Sprite, UITransform } from 'cc';
import type { BoardState, CellId } from '../../../../gameplay/model/BoardState';
import { brookTileDirections, brookTreeInlets, brookWaterRoutes } from '../../../../gameplay/mechanics/fruit/BrookWater';
import type { GameplayUIArt } from '../../GameplayAssets';
import type { GardenMechanicPresentation, MechanicTerrainPlayback } from '../GardenMechanicPresentation';

function brook(board: BoardState) {
    if (board.mechanic?.kind !== 'brook-irrigation') throw new Error('Invalid Blossom Brook presentation.');
    return board.mechanic;
}

function makeFlow(board: BoardState) {
    const state = brook(board);
    const routes = brookWaterRoutes(state.source, state.opened);
    const inlets = brookTreeInlets(state, routes);
    return { routes, inlets, directions: brookTileDirections(routes, inlets) };
}

const cachedFlow = new WeakMap<BoardState, ReturnType<typeof makeFlow>>();
function flow(board: BoardState) {
    let result = cachedFlow.get(board);
    if (!result) {
        result = makeFlow(board);
        cachedFlow.set(board, result);
    }
    return result;
}

async function animateWater(before: BoardState, next: BoardState, target: MechanicTerrainPlayback, art: GameplayUIArt): Promise<void> {
    const state = brook(next), previous = brook(before);
    if (previous.opened.length === state.opened.length) return;
    const old = flow(before), current = flow(next);
    const arrivals = Array.from(current.inlets).filter(([tree]) => !old.inlets.has(tree));
    const tiles = new Map(state.opened.map(id => [id, target.tiles.getChildByName('Tile_' + id)?.getComponent(Sprite)]));
    const wasOpen = new Set(previous.opened);
    for (const [id, tile] of tiles) {
        if (tile && !wasOpen.has(id)) tile.spriteFrame = art.brook!.channel_dry;
    }

    const showWater = (id: CellId): void => {
        const tile = tiles.get(id), direction = current.directions.get(id);
        if (!tile || !direction || !isValid(tile, true)) return;
        tile.spriteFrame = art.brook!.channel_wet;
        tile.customMaterial = art.brookWater![direction.shape];
        tile.node.angle = direction.angle;
        tile.node.setScale(direction.mirrorX ? -1 : 1, 1, 1);
    };

    // Advance from every wet frontier. Branches can travel together in breadth-first order.
    const distances = new Map<CellId, number>();
    for (const [id, route] of current.routes) {
        const previousDirection = old.directions.get(id), direction = current.directions.get(id);
        if (previousDirection && direction && (previousDirection.shape !== direction.shape
            || previousDirection.angle !== direction.angle || previousDirection.mirrorX !== direction.mirrorX)) showWater(id);
        if (route.from && !old.routes.has(id)) distances.set(id, (distances.get(route.from) || 0) + 1);
    }
    if (!distances.size && !arrivals.length) return;
    const longest = Math.max(...Array.from(distances.values()), ...arrivals.map(([, inlet]) => (distances.get(inlet) || 0) + 1));
    const prefab = art.brookView!.waterFront;
    const waterFront = async (from: CellId, to: CellId, parent?: Promise<void>): Promise<void> => {
        await parent;
        if (!isValid(target.effects, true) || !target.effects.activeInHierarchy) return;
        const start = target.position(from), end = target.position(to);
        const node = instantiate(prefab);
        const dx = end.x - start.x, dy = end.y - start.y;
        node.setPosition(start);
        node.angle = Math.atan2(dy, dx) * 180 / Math.PI;
        node.setScale(Math.hypot(dx, dy) / node.getComponent(UITransform)!.width, 1, 1);
        target.effects.addChild(node);
        const clip = node.getComponent(Animation)!.defaultClip!;
        // Keep the advancing front close to the refill duration, including longer routes.
        const speed = Math.max(clip.speed, longest * clip.duration / .42);
        try { await target.feedback.play(node, clip.name, speed); }
        finally { if (isValid(node, true)) { node.active = false; node.destroy(); } }
    };

    const steps = new Map<CellId, Promise<void>>();
    for (const [id, { from }] of current.routes) {
        if (from && distances.has(id)) steps.set(id, waterFront(from, id, steps.get(from)).then(() => showWater(id)));
    }
    const harvests = arrivals.map(async ([id, from]) => {
        await waterFront(from, id, steps.get(from));
        const tree = target.fixtures.get(id)?.getChildByName('BrookTree');
        if (!tree || !isValid(tree, true) || !tree.activeInHierarchy) return;
        tree.getChildByName('WateredRoots')!.active = true;
        const animation = target.feedback.play(tree);
        if (next.status !== 'ready') await animation;
        else void animation.catch(error => console.error('[Brook] 采收动画播放失败。', error));
    });
    await Promise.all([...Array.from(steps.values()), ...harvests]);
}

export const brookIrrigationPresentation: GardenMechanicPresentation = {
    stableFixtures: true,
    terrainFrame(board, id, art) {
        const state = brook(board), frames = art.brook!;
        if (id === state.source) return frames.spring_ground;
        if (state.trees.includes(id)) return frames.tree_ground;
        if (!state.channels.includes(id)) return undefined;
        if (!state.opened.includes(id)) return frames.channel_ready;
        return flow(board).routes.has(id) ? frames.channel_wet : frames.channel_dry;
    },
    terrainMaterial(board, id, art) {
        const direction = flow(board).directions.get(id);
        return direction ? art.brookWater![direction.shape] : undefined;
    },
    terrainTransform: (board, id) => flow(board).directions.get(id),
    playTerrainChange: animateWater,
    goals(board, art) {
        const state = brook(board), finished = flow(board).inlets.size;
        return [{ id: 'brook', icon: art.brook!.tree, remaining: state.trees.length - finished, progressText: `${finished}/${state.trees.length}` }];
    },
    fixtureFrame(board, id, art) {
        const state = brook(board);
        return id === state.source ? art.brook!.spring : state.trees.includes(id) ? art.brook!.tree : art.brook!.rock;
    },
    region: () => null,
    renderFixture(root, board, id, _theme, art) {
        const state = brook(board), view = art.brookView!;
        const isTree = state.trees.includes(id);
        const fixture = instantiate(id === state.source ? view.spring : isTree ? view.tree : view.rock);
        if (isTree) fixture.getChildByName('WateredRoots')!.active = flow(board).inlets.has(id);
        root.addChild(fixture);
    },
    renderHeader(root, board, _theme, art, language) {
        const prefab = art.brookView!.guide;
        let guide = root.getChildByName(prefab.name);
        if (!guide) {
            for (const child of [...root.children]) { child.active = false; child.removeFromParent(); child.destroy(); }
            guide = instantiate(prefab);
            root.addChild(guide);
        }
        const en = language === 'en', done = flow(board).inlets.size === brook(board).trees.length;
        guide.getChildByName('BrookTitle')!.getComponent(Label)!.string = en ? 'Water the orchard' : '灌溉采收';
        guide.getChildByName('BrookRule')!.getComponent(Label)!.string = done ? en ? 'Every tree watered' : '桃树已全部灌溉'
            : en ? 'Clear fruit on purple tiles' : '消除紫框格上的水果';
        const collecting=board.objectives.some(goal=>goal.remaining>0);
        guide.getChildByName('BrookNote')!.getComponent(Label)!.string = done ? collecting ? en ? 'Finish the harvest goals' : '继续完成水果采收' : en ? 'Irrigation complete' : '灌溉完成'
            : en ? 'Lead water to each tree' : '让溪水流到桃树';
    },
    help(art, language) {
        const en = language === 'en';
        return {
            title: en ? 'Open the Brook' : '连线开渠',
            purpose: en ? 'Clear fruit on purple tiles to open channels' : '消除紫框格上的水果，打开水渠',
            note: en ? 'Water flows between open channels that share a side' : '水沿上下左右相接的渠格流动',
            goal: en ? 'Water every tree and complete the harvest goals' : '灌溉全部桃树，并完成本关采收目标',
            rules: en ? ['Purple: closed', 'Sand: open', 'Water: fed'] : ['紫框待开', '砂石干渠', '水纹通水'],
            device: art.brook!.spring, before: art.brook!.channel_ready, after: art.brook!.channel_wet,
        };
    },
    intro: (language,board) => language === 'en' ? board?.objectives.length ? 'Complete the harvest goals and lead spring water to every tree' : 'Clear fruit on purple tiles to lead water to the peach trees'
        : board?.objectives.length ? '完成采收目标，并打通渠道灌溉全部桃树' : '消除紫框格上的水果开渠 · 把泉水引到桃树',
};
