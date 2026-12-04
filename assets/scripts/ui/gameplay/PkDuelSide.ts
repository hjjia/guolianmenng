import { _decorator, Component, Node, Sprite } from 'cc';

const { ccclass, property } = _decorator;

@ccclass('PkDuelSide')
export class PkDuelSide extends Component {
    @property(Node) content: Node = null!;
    @property(Node) winningSlot: Node = null!;
    @property(Node) trailingSlot: Node = null!;
    @property(Node) evenSlot: Node = null!;
    @property(Node) crown: Node = null!;
    @property([Sprite]) portraitSurfaces: Sprite[] = [];

    show(winner: 'host' | 'guest' | 'draw' | undefined, side: 'host' | 'guest'): void {
        const won = winner === side;
        const lost = !!winner && winner !== 'draw' && !won;
        this.content.setParent(won ? this.winningSlot : lost ? this.trailingSlot : this.evenSlot);
        this.crown.active = won;
        for (const sprite of this.portraitSurfaces) sprite.grayscale = lost;
    }
}
