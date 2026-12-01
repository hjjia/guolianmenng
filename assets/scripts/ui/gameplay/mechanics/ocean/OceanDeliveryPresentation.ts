import { prepareMechanicHeader } from '../../EditorUI';
import type { OceanDeliveryState } from '../../../../gameplay/mechanics/ocean/OceanDeliveryTypes';
import type { BoardState } from '../../../../gameplay/model/BoardState';
import { oceanRouteCells, oceanTileFlow } from '../../../../gameplay/mechanics/ocean/OceanDeliveryGuide';
import { pearlMotion, pearlRoute } from '../../../../gameplay/mechanics/ocean/OceanRoutes';
import { oceanBubbleGuide } from '../../../../gameplay/mechanics/ocean/OceanBubbleGuide';
import { boardCellPosition } from '../../BoardLayout';
import type { GardenMechanicPresentation } from '../GardenMechanicPresentation';
import { color, containedPicture, picture, text, uiNode } from '../../GameUI';
import { Graphics, UITransform, Vec3 } from 'cc';
import { OceanPearlGlow } from './OceanPearlGlow';
import { playPearlArrival } from './OceanPearlArrival';
import { OceanBubbleLift, paintOceanBubble } from './OceanBubbleLift';
import { OceanBubbleRide } from './OceanBubbleRide';
import { OceanShellPort } from './OceanShellPort';

function ocean(board: BoardState): OceanDeliveryState {
    if (board.mechanic?.kind !== 'ocean-delivery') throw new Error('Invalid ocean presentation.');
    return board.mechanic;
}
export const oceanDeliveryPresentation: GardenMechanicPresentation = {
    obstacleFrame: (board, id, art) => {
        const hp = board.cells.find(c => c.id === id)?.obstacle?.hp;
        return hp === 3 ? art.oceanReefThree : hp === 2 ? art.oceanReefTwo : art.oceanReefOne;
    },
    coverFrame: (board, id, art) => board.cells.find(c => c.id === id)?.cover?.hp === 2 ? art.oceanShellTwo : art.oceanShellOne,
    completionTarget: (board, id) => pearlRoute(ocean(board), id).slice(-1)[0] || null,
    cargoPath: (board, id, from, to) => ocean(board).routes ? pearlMotion(ocean(board), id, from, to) : [],
    playCargoMotion(actor, board, cells, points) {
        const lifts = cells.map((id, i) => i > 0 && ocean(board).bubbles?.some(b => b.cell === cells[i-1] && b.landing === id) ? i : 0).filter(i => i > 0);
        return lifts.length ? actor.addComponent(OceanBubbleRide).play(points, lifts) : undefined;
    },
    decorationProgressNode(root, board, id) {
        const lift = ocean(board).bubbles?.find(b => b.cell === id), node = root.getChildByName('BubbleLiftDevice');
        return lift && node ? { id:lift.id, node } : undefined;
    },
    playProgress(node, _before, next, change, sources) {
        const device = node.getComponent(OceanBubbleLift), guide = device && oceanBubbleGuide(next, change.id);
        return device && guide ? device.receive(guide, sources) : undefined;
    },
    goals: (board, art) => [{ id: 'delivery', icon: art.oceanPearl!, remaining: ocean(board).pearls.length - ocean(board).delivered.length },
        ...(ocean(board).corals ? [{ id: 'coral', icon: art.oceanCoralBloom!,
            remaining: ocean(board).corals!.filter(c => ocean(board).coralProgress![c.id] < c.opens.length).length }] : [])],
    fixtureFrame: (board, id, art) => ocean(board).corals?.some(c => c.id === id) ? art.oceanCoralBloom! : art.oceanPearl!,
    terrainFrame: (board, id, art) => oceanRouteCells(board).includes(id) ? art.oceanRoute : undefined,
    terrainMaterial: (board, id, art) => oceanRouteCells(board).includes(id) ? oceanTileFlow(board, id).curve ? art.oceanCurve : art.oceanFlow : undefined,
    terrainTransform: oceanTileFlow,
    region(board, id, _theme, art) {
        const s = ocean(board), tide = s.tides.find(t => t.cells.includes(id));
        return tide && s.elapsed < tide.turn ? { color: '#C5EAE3', icon: art.oceanTideClosed! } : null;
    },
    decorations: board => Array.from(new Set([...oceanRouteCells(board), ...ocean(board).exits, ...ocean(board).tides.flatMap(t => t.cells)])),
    renderDecoration(root, board, id, art, language = 'zh') {
        const s = ocean(board), tide = s.tides.find(t => t.cells.includes(id));
        const closed = !!tide && s.elapsed < tide.turn;
        if (tide) {
            containedPicture(closed ? 'TideGateClosed' : 'TideGateOpen', root,
                closed ? art.oceanTideClosed! : art.oceanTideOpen!, 97, 97);
            if (closed) {
                const tag = uiNode('TideCounter', root, 64, 42, 0, -19);
                containedPicture('TideMedallion', tag, art.oceanTideCounter!, 64, 42);
                const value = text('TideCountdown', tag, String(tide.turn - s.elapsed), 0, 0, 26, 46, '#164D66');
                value.isBold = true;
            }
        }
        if (s.exits.includes(id)) {
            const awaiting = s.pearls.some(p => !s.delivered.includes(p.id) && pearlRoute(s, p.id).slice(-1)[0] === id);
            uiNode('PearlPort', root, 88, 74, 0, -31).addComponent(OceanShellPort).initialize(art.oceanPort!, awaiting);
        }
        const dormant = s.corals?.find(c => c.opens.includes(id) && c.opens.indexOf(id) >= s.coralProgress![c.id]);
        if (dormant) {
            const transform = oceanTileFlow(board, id), bed = picture('DormantWaterway', root, art.oceanRoute!, 100, 100);
            bed.customMaterial = (transform.curve ? art.oceanDryCurve : art.oceanDryFlow) || null;
            bed.node.angle = transform.angle; bed.node.setScale(transform.mirrorX ? -1 : 1, 1, 1);
            const cracks = root.addComponent(Graphics); cracks.lineWidth = 2; cracks.strokeColor = color('#A1759C', 210);
            cracks.moveTo(-21,-10); cracks.lineTo(-7,-5); cracks.lineTo(4,-14); cracks.lineTo(20,-8); cracks.stroke();
        }
        const lift = s.bubbles?.find(b => b.cell === id);
        if (lift) {
            const from = board.cells.find(c => c.id === id)!, to = board.cells.find(c => c.id === lift.landing)!;
            const start = boardCellPosition(board,from.row,from.col), end = boardCellPosition(board,to.row,to.col);
            uiNode('BubbleLiftDevice', root, 100, 100).addComponent(OceanBubbleLift).initialize(oceanBubbleGuide(board,lift.id)!,
                new Vec3(start.x,start.y), new Vec3(end.x-start.x,end.y-start.y), art.oceanBubbleConch!, language);
        }
    },
    renderCargo(root, art) {
        const visual = containedPicture('Pearl', root, art.oceanPearl!, 90, 90);
        root.addComponent(OceanPearlGlow).initialize(visual.node);
    },
    playCargoArrival: async (actor, parent, _art, port) => {
        await Promise.all([playPearlArrival(actor, parent), port?.getComponent(OceanShellPort)?.receive()]);
    },
    renderFixture(root, board, id, theme, art) {
        const s = ocean(board), coral = s.corals?.find(c => c.id === id); if (!coral) return;
        const progress = s.coralProgress![id], frame = progress === 0 ? art.oceanCoralDormant! : progress < coral.opens.length ? art.oceanCoralGrowing! : art.oceanCoralBloom!;
        const ground=uiNode('CoralGardenBed',root,100,100).addComponent(Graphics);
        ground.fillColor=color('#28768B',220);ground.strokeColor=color('#EDD0E0');ground.lineWidth=2.5;
        ground.ellipse(0,-33,42,14);ground.fill();ground.stroke();
        containedPicture('LivingCoral', root, frame, 101, 101, 0, 2);
        const buds = root.addComponent(Graphics);
        for (let i=0;i<coral.opens.length;i++) {
            buds.fillColor=color(i<progress?'#FFE6AF':'#39657C'); buds.circle(-(coral.opens.length-1)*7+i*14,-39,4.5); buds.fill();
            buds.lineWidth=1; buds.strokeColor=color('#F7D9EA'); buds.stroke();
        }
        if (progress < coral.opens.length) {
            const badge=uiNode('CoralNutrientMedallion',root,36,36,29,-17).addComponent(Graphics);
            badge.fillColor=color('#FFF1D7');badge.strokeColor=color('#DBB171');badge.lineWidth=1.5;badge.circle(0,0,17);badge.fill();badge.stroke();
            containedPicture('CoralNutrient', root, theme.pieces[coral.nutrient].normal, 35, 35, 29, -17);
        }
    },
    renderHeader(root, board, _theme, art, language) {
        prepareMechanicHeader(root);
        const s = ocean(board), en = language === 'en';
        containedPicture('PearlGoalIcon', root, art.oceanPearl!, 31, 31, -80, 55);
        text('DeliveryTitle', root, en ? 'Pearl delivery' : '珍珠归航', 17, 55, 24, 180, '#345979');
        text('DeliveryProgress', root, `${s.delivered.length} / ${s.pearls.length}`, 0, 15, 35, 210, '#276F89');
        const pending = s.tides.filter(t => t.turn > s.elapsed).sort((a, b) => a.turn - b.turn)[0];
        const guide = oceanBubbleGuide(board), lift = guide?.phase !== 'spent' ? guide : undefined;
        const coral = s.corals?.find(c => s.coralProgress![c.id] < c.opens.length);
        containedPicture('OceanDevice', root, coral ? art.oceanCoralGrowing! : lift ? art.oceanBubbleConch! : pending ? art.oceanTideCounter! : art.oceanPearl!, 104, 68, 0, 1);
        const status = coral ? en ? `Coral revives ${s.coralProgress![coral.id]}/${coral.opens.length}` : `珊瑚复苏 ${s.coralProgress![coral.id]}/${coral.opens.length} 段水道`
            : lift ? lift.phase === 'charging' ? en ? `Conch charge ${lift.charge}/${lift.required}` : `海螺蓄气 ${lift.charge} / ${lift.required}`
                : lift.phase === 'bring-pearl' ? en ? 'Charged · bring the pearl' : '气泡已满 · 先送珠入泡'
                : lift.phase === 'clear-fish' ? en ? 'Clear fish in the upper glow' : '消除上方亮圈里的鱼'
                : lift.phase === 'clear-barrier' ? en ? 'Clear the upper landing' : '清开上方亮圈落点'
                : lift.phase === 'wait-gate' ? en ? 'Wait for the upper gate' : '等待上方潮门开启'
                : en ? 'Pearl aboard · ready to rise' : '珍珠入泡 · 准备向上托起'
            : pending ? en ? `Gate opens in ${pending.turn - s.elapsed} links` : `再连线 ${pending.turn - s.elapsed} 次开门`
            : s.tides.length ? en ? 'Gates stay open' : '潮门已开 · 清通水道'
            : s.bubbles?.length ? en ? 'Lift crossed · follow the current' : '海螺已托珠 · 继续送达'
            : en ? 'Clear the next waterway cell' : '清开珍珠前方的水道';
        text('TideForecast', root, status, 0, -24, 17, 218, '#345979');
        text('DeliveryHelp', root, coral ? en ? 'Match its fish beside the coral · tap' : '消除珊瑚四周目标鱼 · 点击示范'
            : lift ? en ? lift.phase === 'charging' ? 'Clear 4+ anywhere · tap for demo' : 'Follow the glowing landing · tap' : lift.phase === 'charging' ? '任意位置消除4只 · 点击示范' : '跟随亮圈送珠 · 点击示范'
            : en ? 'Follow the current · tap for help' : '沿水流送珠 · 点击查看玩法', 0, -52, 15, 218, '#345979');
    },
    renderHelpExample(root, board, theme, art, language, completed) {
        const box = root.getComponent(UITransform)!, sample = uiNode('PearlDeliveryExample', root, 240, 210);
        const scale = Math.min(box.width / 240, box.height / 210); sample.setScale(scale, scale, 1);
        const s = ocean(board);
        if (s.bubbles?.length && !s.corals?.length) {
            const en = language === 'en', bubble = uiNode('ExampleLiftBubble',sample,90,90,30,completed?39:-22);
            paintOceanBubble(bubble.addComponent(Graphics),34);
            containedPicture('ExampleConch',sample,art.oceanBubbleConch!,62,62,-56,-26);
            containedPicture('ExampleLiftPearl',bubble,art.oceanPearl!,53,53);
            const g = sample.addComponent(Graphics); g.lineWidth=2; g.strokeColor=color('#77BDB8');
            for(const y of [-33,-10,12]){g.circle(31,y,3.5);g.stroke();}
            if(!completed){
                for(const x of [-78,-26,26,78])containedPicture('ChargeFish_'+x,sample,theme.pieces.red.normal,45,45,x,48);
                g.strokeColor=color('#68BFA9');g.lineWidth=3;g.moveTo(-78,43);g.lineTo(78,43);g.stroke();
            }else{g.strokeColor=color('#E6C777');g.roundRect(-7,2,74,74,15);g.stroke();}
            text('ExampleCaption',sample,en?completed?'Clear above · pearl rises':'Clear 4+ fish · fill the conch'
                :completed?'清开上方落点，气泡托珠上升':'任意位置消除4只，海螺蓄气',0,-85,17,238,'#345979');
            return;
        }
        if (s.routes) {
            const route = s.routes[0], position = (id: string) => {
                const [row, col] = id.slice(1).split('c').map(Number); return { x: (col - 3) * 27, y: (row - 3) * 27 + 8 };
            };
            for (const id of route.cells) {
                const p = position(id), transform = oceanTileFlow(board, id);
                const tile = picture('ExampleChannel_' + id, sample, art.oceanRoute!, 28, 28, p.x, p.y);
                tile.customMaterial = (transform.curve ? art.oceanCurve : art.oceanFlow) || null;
                tile.node.angle = transform.angle; tile.node.setScale(transform.mirrorX ? -1 : 1, 1, 1);
                if (!completed && s.corals?.some(c => c.opens.includes(id))) tile.customMaterial = (transform.curve ? art.oceanDryCurve : art.oceanDryFlow) || null;
            }
            const endpoint = route.cells[route.cells.length - 1], exit = position(endpoint);
            containedPicture('ExamplePort', sample, art.oceanPort!, 29, 23, exit.x, exit.y - 6);
            const pearl = position(completed ? endpoint : route.cells[0]);
            containedPicture('ExamplePearl', sample, art.oceanPearl!, 28, 28, pearl.x, pearl.y);
            if (!completed) {
                const target = position(route.cells[1]);
                for (const offset of [-1, 0, 1]) containedPicture('ExampleFish_' + offset, sample, theme.pieces.red.normal, 27, 27, target.x + offset * 27, target.y);
            }
            for (const lift of s.bubbles || []) {
                const p = position(lift.cell); containedPicture('ExampleConch', sample, art.oceanBubbleConch!, 25, 25, p.x - 7, p.y - 9);
                const g = sample.addComponent(Graphics); g.lineWidth = 1.5; g.strokeColor = color('#81C8D9');
                for (let y = p.y + 15; y < p.y + 54; y += 13) { g.circle(p.x + 8, y, 3); g.stroke(); }
            }
            for (const coral of s.corals || []) {
                const p = position(coral.cell);
                containedPicture('ExampleCoral', sample, completed ? art.oceanCoralBloom! : art.oceanCoralDormant!, 39, 39, p.x, p.y + 4);
                if (!completed) for (const [dx,dy] of [[-1,0],[-1,-1],[0,-1]])
                    containedPicture('CoralFeed_'+dx+'_'+dy, sample, theme.pieces[coral.nutrient].normal, 27, 27, p.x+dx*27, p.y+dy*27);
            }
            text('ExampleCaption', sample, language === 'en' ? completed ? 'Follow the current into the shell' : s.bubbles?.length ? 'Match 4+ to charge the lift' : 'Clear the next waterway cell'
                : completed ? '沿海流转弯，送入贝壳' : s.corals?.length ? '消除四周目标鱼，逐段复苏水道' : s.bubbles?.length ? '连消至少4个，点亮气泡灯' : '清开前方的鱼，珍珠沿水流拐弯', 0, -92, 15, 238, '#345979');
            return;
        }
        for (const y of [58, 5, -48]) picture('Channel_' + y, sample, art.oceanRoute!, 61, 54, 0, y).customMaterial = art.oceanFlow || null;
        containedPicture('ExamplePort', sample, art.oceanPort!, 60, 43, 0, -54);
        containedPicture('ExamplePearl', sample, art.oceanPearl!, 40, 40, 0, completed ? -45 : 59);
        if (!completed) {
            for (const x of [-56, 0, 56]) containedPicture('Match_' + x, sample, theme.pieces.red.normal, 61, 61, x, 5);
            const line = sample.addComponent(Graphics); line.lineWidth = 4; line.strokeColor = color('#44BCD3');
            line.moveTo(-56, 1); line.lineTo(56, 1); line.stroke();
        }
        text('ExampleCaption', sample, language === 'en' ? completed ? 'Pearl falls into the shell' : 'Link fish below the pearl'
            : completed ? '水道清通，珍珠落入贝壳' : '连起珍珠下方的同类鱼', 0, -88, 18, 238, '#345979');
    },
    help(art, language, board) {
        const en = language === 'en', s = board?.mechanic?.kind === 'ocean-delivery' ? board.mechanic : undefined;
        const tides = s?.tides.length, bubble = s?.bubbles?.length;
        if (bubble && !s?.corals?.length) return {
            title:en?'Conch bubble lift':'海螺气泡，托珠上升',
            purpose:en?'Clear 4+ fish in one link, anywhere.\nEach qualifying link fills one light.':'任意位置一次消除4只以上的鱼\n海螺蓄一格气，点亮全部气泡灯',
            note:en?'Bring the pearl into the charged bubble, then clear the upper glow. Special chains count; hammers do not charge.':'先送珠入泡，再消除上方亮圈内的鱼\n连锁消除也蓄气，锤子不蓄气',
            goal:en?'The bubble lifts the pearl over the gap.\nContinue along the current to the shell.':'气泡把珍珠托过断流\n之后继续清路，送入贝壳出口',
            rules:en?['Clear 4+','Bring pearl','Clear above']:['消4蓄气','送珠入泡','清落点托珠'],
            device:art.oceanBubbleConch!,before:art.oceanBubbleConch!,after:art.oceanPearl!,
        };
        if (s?.corals?.length) return {title:en?'Revive the living current':'培育珊瑚，复苏水道',
            purpose:en?'Match the indicated fish beside living coral. Each feeding reconnects one waterway segment.':'消除珊瑚四周指定种类的鱼\n每次喂养复苏一段水道，逐步接通航线',
            note:en?'Only orthogonal neighboring fish feed it, once per link. Hammers do not feed coral.':'只计算上下左右相邻的目标鱼\n每次有效连线长一段，锤子不能培育',
            goal:en?'Revive all corals, then deliver every pearl to its shell.':'让全部珊瑚盛开，并把珍珠送进贝壳',
            rules:en?['Match its fish nearby','Revive segments','Send pearls home']:['消除四周目标鱼','逐段复苏水道','送珠入港'],
            device:art.oceanCoralBloom!,before:art.oceanCoralDormant!,after:art.oceanCoralBloom!};
        return { title: en ? 'Send pearls home' : '清通水道，送珍珠回家',
            purpose: s?.routes ? en ? 'Clear the next waterway cell. Pearls follow every bend in the current.' : '消除挡在珍珠前方的同类鱼\n珍珠沿水流拐弯，直到贝壳出口'
                : en ? 'Link fish below a pearl. It falls straight down the pale waterway.' : '连起珍珠下方的同类鱼\n珍珠沿浅色水道向下落',
            note: bubble ? en ? 'Match at least 4 fish to charge one light. Fill all lights, then clear the upper landing. Hammers do not charge it.' : '连消至少4个点灯，锤子不充能\n灯全亮后清开上方落点，气泡向上送珠'
                : tides ? en ? 'One valid link counts once. Gates open permanently when the countdown ends.' : '每次有效连线倒数1次\n倒数结束，潮门永久开启'
                : board?.cells.some(c => c.obstacle) ? en ? 'Clear fish beside a reef to remove one ledge per action.' : '消除上下左右相邻的鱼，每次破一层\n珊瑚礁逐层变薄，清空后才能前进'
                : board?.iceObjective ? en ? 'Match fish inside a shell. Thick shells become thin, then disappear.' : '消除贝壳里的鱼，每次破一层\n厚壳先变薄壳，再破除'
                : en ? 'Pearls cannot link or be hammered. Clear what is below them.' : '珍珠不能连线，也不能锤掉\n要清除挡在它下方的棋子',
            goal: en ? 'Deliver all pearls and complete every shell or reef clearing goal.' : '把全部珍珠送入底部贝壳出口\n同时完成目标区的贝壳、珊瑚礁清理',
            rules: en ? ['Clear the route', bubble ? 'Charge the lift' : tides ? 'Open tide gates' : 'Follow the current', 'Pearls arrive'] : ['清开前方同类鱼', bubble ? '连消4个充气泡' : tides ? '连线倒数开门' : '沿海流转弯', '珍珠落入贝壳'],
            device: art.oceanPearl!, before: art.oceanTideClosed!, after: art.oceanPort! };
    },
    intro: (language, board) => board?.mechanic?.kind === 'ocean-delivery' && board.mechanic.corals?.length
        ? language === 'en' ? 'Match the indicated fish beside coral; each feeding restores one waterway segment' : '消除珊瑚四周指定鱼，每次连线复苏一段水道，再送珍珠入港'
        : board?.mechanic?.kind === 'ocean-delivery' && board.mechanic.bubbles?.length
        ? language === 'en' ? 'Clear 4+ anywhere to charge. Bring the pearl into the bubble, then clear above to lift it.' : '任意位置消除4只蓄气；送珠入泡后，清上方落点向上托珠'
        : board?.mechanic?.kind === 'ocean-delivery' && board.mechanic.routes
        ? language === 'en' ? 'Clear fish ahead of the pearl; it follows every turn in the waterway' : '清开珍珠前方的鱼，珍珠会沿海流拐弯前进'
        : board?.mechanic?.kind === 'ocean-delivery' && board.mechanic.tides.length
        ? language === 'en' ? 'Valid links count down the gates; clear a path below the pearls' : '连线倒数开潮门，再清通珍珠下方的水道'
        : language === 'en' ? 'Clear fish below the pearls; drop them into shell exits' : '清除珍珠下方的鱼，让珍珠落入贝壳出口',
};
