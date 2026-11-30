import { forestDeviceCopy, forestHeaderText, renderForestDevice, renderForestDeviceHeader, renderForestDeviceExample } from './ForestDeviceView';
import type { ForestRescueState } from '../../../../gameplay/mechanics/forest/ForestRescueTypes';
import { rescuePath } from '../../../../gameplay/mechanics/forest/ForestRescueRules';
import type { BoardState } from '../../../../gameplay/model/BoardState';
import type { GardenMechanicPresentation } from '../GardenMechanicPresentation';
import { drawFence } from '../BoardMechanicArt';
import { color, containedPicture, text, uiNode } from '../../GameUI';
import { Graphics, instantiate, UITransform } from 'cc';
import { ForestRescueActorView } from './ForestRescueActorView';
import { forestBoardArt } from './ForestBoardArtView';
import { forestVinesRemaining } from '../../../../gameplay/mechanics/forest/ForestRescueVines';
import { hasForestEnclosure, renderForestEnclosureHeader, renderForestEnclosureExample, forestEnclosureHelp, prepareForestRescue, forestPieceVisible } from './ForestEnclosurePresentation';

function forest(board: BoardState): ForestRescueState {
    if (board.mechanic?.kind !== 'forest-rescue') throw new Error('Invalid forest presentation.');
    return board.mechanic;
}
export const forestRescuePresentation: GardenMechanicPresentation = {
    terrainUnderFixtures: true,
    pieceSize: (art, board, id) => forestBoardArt(art.forestBoardArt).pieceSize(board, id),
    instantiateTerrain: (parent, board, id, art) => forestBoardArt(art.forestBoardArt).terrain(parent, board, id),
    instantiateInactiveTerrain: (parent, board, id, art) => forestBoardArt(art.forestBoardArt).inactiveTerrain(parent, board, id),
    instantiateCover(parent, board, id, art) {
        const cover = board.cells.find(cell => cell.id === id)?.cover;
        return cover?.kind === 'bramble' ? forestBoardArt(art.forestBoardArt).net(parent, cover.hp) : undefined;
    },
    instantiateObstacle(parent, board, id, art) {
        const obstacle = board.cells.find(cell => cell.id === id)?.obstacle;
        return obstacle?.kind === 'rock' ? forestBoardArt(art.forestBoardArt).rock(parent, obstacle.hp) : undefined;
    },
    terrainFrame(board, id, art) {
        const s = forest(board);
        if (s.devices?.gates?.button === id && art.forestSwitchTile) return art.forestSwitchTile;
        if (!s.trails.includes(id)) return undefined;
        if (s.deviceProgress?.logFallen && s.devices?.log?.bridge.includes(id)) return art.forestBridgeDeck;
        return art.forestPath;
    },
    pieceScale: () => 1,
    completionPath: (board, id) => rescuePath(board, id),
    completionActor:root=>{const view=root.getComponentInChildren(ForestRescueActorView);view?.release();return view?.waitingActor||root;},
    prepareCompletion: prepareForestRescue,
    pieceVisible: forestPieceVisible,
    completionTarget: (board, id) => forest(board).animals.some(a => a.id === id) ? forest(board).camp : forest(board).devices?.log?.id === id ? forest(board).devices!.log!.bridge[0] : null,
    completionMotion: (board, id) => forest(board).devices?.log?.id === id ? 'roll' : undefined,
    goals: (board, art, theme) => [{ id: 'rescue', icon: theme?art.forestRescueActor!.data.getComponent(ForestRescueActorView)!.frameFor(theme,forest(board).animals[0].appearance):art.forestCamp||art.bridge,
        remaining: forest(board).animals.length - forest(board).rescued.length }],
    fixtureFrame: (_board, _id, art) => art.forestCamp || art.bridge,
    region: () => null,
    decorations: board => Array.from(new Set([...forest(board).trails, ...(forest(board).devices?.log?.supports || [])])),
    renderDecoration(root, board, id, art) {
        const s = forest(board);
        const v = s.devices, p = s.deviceProgress;
        if (v?.gates?.button === id && !art.forestSwitchTile) containedPicture('LeafSwitch', root, art.forestSwitch!, 46, 46, 30, -31);
        if (v?.log?.supports.includes(id) && !p!.supports.includes(id)) containedPicture('LogSupport', root, art.forestLog!, 66, 22, 0, -39);
        if (v?.mushroom?.landing === id) {
            const paw = uiNode('LandingPaw', root, 28, 28, 29, -31).addComponent(Graphics);
            paw.fillColor = color('#FDD575'); paw.ellipse(0, -3, 6, 5); paw.fill();
            for (const [x, y] of [[-7, 4], [0, 8], [7, 4]]) { paw.circle(x, y, 3); paw.fill(); }
        }
    },
    renderFixture(root, board, id, theme, art, language) {
        const s = forest(board), animal = s.animals.find(a => a.id === id), rescued = s.rescued.includes(id);
        if (animal) {
            if(!art.forestRescueActor)throw new Error('Missing ForestRescueActor.prefab.');
            const actor=instantiate(art.forestRescueActor);actor.parent=root;
            actor.getComponent(ForestRescueActorView)!.bind(theme,animal.appearance,rescued,animal.enclosure || animal.vines !== undefined
                ? {vinesRemaining: forestVinesRemaining(s,id)} : undefined,language==='en');
            return;
        }
        if (renderForestDevice(root, s, id, art)) return;
        forestBoardArt(art.forestBoardArt).campEntrance(root);
    },
    renderHeader(root, board, _theme, _art, language) {
        for (const child of [...root.children]) { child.active = false; child.removeFromParent(); child.destroy(); }
        const s = forest(board), en = language === 'en';
        if(hasForestEnclosure(board)){renderForestEnclosureHeader(root,board,_art,en);return;}
        if (s.devices) { renderForestDeviceHeader(root, s, _art, language); return; }
        forestHeaderText(root, 'RescueTitle', en ? 'Bring friends home' : '帮伙伴回家', 55, 24, 30);
        forestHeaderText(root, 'RescueProgress', `${s.rescued.length} / ${s.animals.length}`, 18, 34, 40).color = color('#376B45');
        const lesson = s.clearTrails && board.turn === 0 && s.guide;
        const rocks = board.cells.some(cell => cell.obstacle?.kind === 'rock');
        forestHeaderText(root, 'RescueHelp', rocks ? en ? 'Match beside rocks, link animals in nets' : '相邻碎石、连线破网' : lesson ? en ? 'Link the glowing animals to break nets' : '先连发光三只，破除绳网' : s.clearTrails ? en ? 'Break nets and fences to open the trail' : '破绳网、拆围栏' : en ? 'Clear fences on the trail' : '拆掉路上的围栏，接通营地', -17, 16, 22).color = color('#376B45');
        forestHeaderText(root, 'RescueTap', board.bridge.cells.length ? `${en ? 'Bridge' : '吊桥'} ${board.bridge.energy}/${board.bridge.threshold} · ${en ? 'Long links' : '长连开桥'}`
            : en ? 'Tap to see how' : '点击看清路示范', -42, 14, 20);
    },
    renderHelpExample(root, board, theme, art, language, completed) {
        if (forest(board).devices) { renderForestDeviceExample(root, forest(board), theme, art, language, completed); return; }
        if(hasForestEnclosure(board)){renderForestEnclosureExample(root,board,art,theme,completed,language==='en');return;}
        const box = root.getComponent(UITransform)!, sample = uiNode('RescueExample', root, 250, 160);
        const scale = Math.min(box.width / 250, box.height / 160); sample.setScale(scale, scale, 1);
        for (let i = 0; i < 3; i++) {
            const tile = uiNode('ExampleTile_' + i, sample, 70, 70, (i - 1) * 77, 14);
            const artView = forestBoardArt(art.forestBoardArt);
            const ground = artView.road(tile, 'straight', 90);
            const scale = 70 / ground.getComponent(UITransform)!.width;
            ground.setScale(scale, scale, 1);
            const animalSize = artView.pieceSize();
            containedPicture('Animal', tile, theme.pieces[completed ? (['green', 'yellow', 'red'] as const)[i] : 'red'].normal, animalSize.width * scale, animalSize.height * scale);
            if (!completed && forest(board).clearTrails) { const net = artView.net(tile, 1); net.setScale(scale, scale, 1); }
            else if (!completed && i === 1) { const fence = uiNode('Fence', tile, 100, 100); fence.setScale(.72, .72, 1); drawFence(fence, 1); }
        }
        const g = sample.addComponent(Graphics); g.strokeColor = color(completed ? '#E8BA62' : '#83DAF1'); g.lineWidth = 5;
        g.moveTo(-77, -26); g.lineTo(77, -26); g.stroke();
        text('ExampleCaption', sample, language === 'en' ? completed ? 'New pieces, clear ground' : 'Link three animals in the nets' : completed ? '绳网破除，路已打开' : '连起网中三只同类动物', 0, -61, 24, 248, '#694124');
        if (completed) containedPicture('Camp', sample, art.forestCamp || art.bridge, 44, 44, 96, 67);
    },
    help(art, language, board) {
        const en = language === 'en';
        if(board&&hasForestEnclosure(board)&&!forest(board).devices)return forestEnclosureHelp(art,en);
        if (board?.mechanic?.kind === 'forest-rescue' && board.mechanic.devices) {
            const copy = forestDeviceCopy(board.mechanic, art, language);
            if(hasForestEnclosure(board))copy.goal=(en?'Clear beside friends to release vines. ':'伙伴相邻格消除解除围困；')+copy.goal;
            if (board.cells.some(cell => cell.obstacle?.kind === 'rock')) copy.note = en
                ? 'Match beside rocks to break them. ' + copy.note
                : '石头靠四邻消除，每次减一层；' + copy.note.replace('\n', '；');
            return { ...copy, device: copy.icon, before: copy.icon, after: copy.icon };
        }
        if (board?.mechanic?.kind === 'forest-rescue' && !board.mechanic.clearTrails) return {
            title: en ? 'Help friends get home' : '帮小伙伴回家',
            purpose: en ? 'Match animals beside fences to open a way home' : '消除围栏旁的动物，清出回营地的路',
            note: en ? 'Open one marked route to camp for each friend' : '沿着脚印小径拆围栏，伙伴能走到营地就成功',
            goal: en ? 'Rescue all friends and finish the remaining goals' : '接回全部伙伴，并完成左侧剩余目标',
            rules: en ? ['Match beside', 'Break fences', 'Friends go home'] : ['连同类动物', '拆掉围栏', '伙伴回营地'],
            device: art.forestCamp || art.bridge, before: art.forestCamp || art.bridge, after: art.forestCamp || art.bridge };
        const rocks = board?.cells.some(cell => cell.obstacle?.kind === 'rock');
        return { title: en ? 'Help friends get home' : '帮小伙伴回家',
            purpose: rocks ? en ? 'Match beside rocks; link animals in nets to clear a way home' : '石头旁消除碎石，网中连线破网\n清通道路，接伙伴回营地' : board?.mechanic?.kind === 'forest-rescue' && !board.mechanic.clearTrails
                ? en ? 'Match beside fences to open a way home' : '消除围栏旁的动物，清出回营地的路'
                : en ? 'Link matching animals in the nets to clear a way home' : '连起绳网中的同类动物\n破网清路，接伙伴回营地',
            note: rocks ? en ? 'Rocks occupy a cell without an animal. Each move removes one layer.' : '石头占格不放动物，每次命中减一层\n网中动物可连线，网清除后恢复掉落' : board?.pinNets
                ? en ? 'Nets hold animals in place; match them to remove each layer.' : '网中动物固定在原格，仍可连线\n网清除后恢复掉落，围栏靠相邻消除'
                : en ? 'Match animals in nets to remove a layer; match beside fences to break them.' : '绳网：消除所在格的动物，减一层\n围栏：消除旁边的动物来拆',
            goal: en ? 'Open one route per friend; other branches can stay blocked' : '每位伙伴有一条路能回家就成功\n不用清掉所有岔路',
            rules: rocks ? en ? ['Match beside', 'Break nets', 'Friends go home'] : ['相邻碎石', '连线破网', '伙伴回家'] : en ? ['Link animals', 'Clear the way', 'Friends go home'] : ['连同类动物', '破绳网拆栏', '伙伴回营地'],
            device: art.forestCamp || art.bridge, before: art.forestCamp || art.bridge, after: art.forestCamp || art.bridge };
    },
    intro: (language, board) => {
        if(board&&hasForestEnclosure(board)&&!forest(board).devices)return language==='en'?'Cut vines with adjacent clears; open a way home':'相邻消除藤蔓，清路回家';
        const message = board?.mechanic?.kind === 'forest-rescue' && board.mechanic.devices ? board.mechanic.devices.mushroom ? language === 'en' ? 'Charge a mushroom, hop across the gap' : '相邻连线蓄力，让伙伴跳过断路' : board.mechanic.devices.gates ? language === 'en' ? 'Rescue one side, switch gates, rescue the other' : '先救一边，再消除叶子按钮，切门救另一边' : board.mechanic.devices.log ? language === 'en' ? 'Clear three supports to roll a log bridge' : '清掉圆木旁三个支撑格，搭桥接伙伴' : language === 'en' ? 'Clear a detour for optional treasure before rescue' : '宝箱旁连线两次开箱，救援后仍可继续寻宝' : board?.mechanic?.kind === 'forest-rescue' && !board.mechanic.clearTrails
        ? language === 'en' ? 'Break fences and open a way to camp' : '拆掉沿路围栏，接伙伴回营地'
        : language === 'en' ? 'Link animals in the nets, break fences, bring friends home' : '消除网中动物破除绳网，拆掉围栏，接伙伴回营地';
        if (!board?.cells.some(cell => cell.obstacle?.kind === 'rock')) return message;
        const v = board.mechanic?.kind === 'forest-rescue' ? board.mechanic.devices : undefined;
        const focus = v?.mushroom ? language === 'en' ? 'Charge mushrooms to hop' : '蘑菇蓄力跨断路'
            : v?.gates ? language === 'en' ? 'Match the leaf button to switch gates' : '叶子按钮切换双门'
            : v?.log ? language === 'en' ? 'Clear supports to build a log bridge' : '拆支撑，让滚木搭桥'
            : v?.treasure ? language === 'en' ? 'Match beside the chest twice' : '宝箱旁消除两次开箱'
            : language === 'en' ? 'Link animals in nets' : '连线破网，清路救援';
        return (language === 'en' ? 'Match beside rocks. ' : '相邻碎石，') + focus;
    },
};
