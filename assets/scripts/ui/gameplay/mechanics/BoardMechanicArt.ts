import { Graphics, Node } from 'cc';
import { color, roundRect, uiNode } from '../GameUI';

/** Small board fixtures use Cocos geometry, matching the theme palette without extra texture loads. */
export function drawFence(root: Node, hp: number): void {
    for (const x of [-30, 0, 30]) roundRect(uiNode('Post' + x, root, 18, 80, x, 0), 18, 80, '#BF8B54', 6, 255, '#FFE1A2');
    for (const y of [-16, 18]) roundRect(uiNode('Rail' + y, root, 94, 16, 0, y), 94, 16, '#885B3B', 4, 255, '#F2C579');
    if (hp === 2) for (const x of [-29, 29]) roundRect(uiNode('Band' + x, root, 22, 25, x, 2), 22, 25, '#77958F', 4, 255, '#DAE8C4');
}
export function drawShell(root: Node, hp: number): void {
    const g = root.addComponent(Graphics);
    g.fillColor = color('#D6B6DD', hp === 2 ? 225 : 175); g.ellipse(0, -3, 44, 36); g.fill();
    g.strokeColor = color('#FFF1E9', 240); g.lineWidth = 3;
    for (const x of [-32, -16, 0, 16, 32]) { g.moveTo(0, -32); g.lineTo(x, 24 - Math.abs(x) * .2); }
    g.stroke();
}

/** Ground cover leaves the animal recognizable while making blocked trail tiles distinct. */
export function drawBramble(root: Node, hp: number): void {
    const g = root.addComponent(Graphics);
    g.strokeColor = color('#294D2A'); g.lineWidth = hp === 2 ? 8 : 6;
    g.moveTo(-41, -23); g.bezierCurveTo(-10, -45, 12, -17, 41, -37); g.stroke();
    g.moveTo(-40, 30); g.bezierCurveTo(-29, 3, -48, -11, -34, -38); g.stroke();
    for (const [x, y] of [[-38, 24], [-34, -8], [-16, -31], [10, -29], [33, -34]]) {
        g.fillColor = color(hp === 2 ? '#32622F' : '#4E8D3B'); g.ellipse(x, y, 11, 6); g.fill();
        g.strokeColor = color('#A3C663'); g.lineWidth = 1.5; g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.stroke();
    }
}
