import { _decorator, Component, Node } from 'cc';
const { ccclass, property } = _decorator;

/** The board's authored stacking order lives in GameBoardLayers.prefab. */
@ccclass('BoardLayersView')
export class BoardLayersView extends Component {
    @property(Node) tiles: Node | null = null;
    @property(Node) routeSlot: Node | null = null;
    @property(Node) connections: Node | null = null;
    @property(Node) pieces: Node | null = null;
    @property(Node) trails: Node | null = null;
    @property(Node) obstacles: Node | null = null;
    @property(Node) mechanics: Node | null = null;
    @property(Node) effects: Node | null = null;
    @property({ tooltip: '显示额外的道路流光；森林默认关闭。' }) routeGuidanceEnabled = true;

    @property({ min: 1 }) idleHintDelay = 5;
    @property({ min: 0.05 }) idleHintStep = 0.19;

    required(): { tiles: Node; routeSlot: Node; connections: Node; pieces: Node; trails: Node; obstacles: Node; mechanics: Node; effects: Node } {
        const { tiles, routeSlot, connections, pieces, trails, obstacles, mechanics, effects } = this;
        if (!tiles || !routeSlot || !connections || !pieces || !trails || !obstacles || !mechanics || !effects)
            throw Error('GameBoardLayers.prefab 缺少棋盘层绑定。');
        return { tiles, routeSlot, connections, pieces, trails, obstacles, mechanics, effects };
    }
}
