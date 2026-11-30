import type { FruitPlantState, FruitGrowthState } from '../../../../gameplay/mechanics/fruit/FruitGrowthTypes';
import type { BoardState } from '../../../../gameplay/model/BoardState';
import type { GameplayUIArt } from '../../GameplayAssets';
import type { GardenMechanicPresentation } from '../GardenMechanicPresentation';
import { containedPicture, outlined, roundRect, text, uiNode } from '../../GameUI';

const colors = { red: '#E99743', pink: '#F19DC0', yellow: '#F5D45E', orange: '#F7B15D', purple: '#C6A0EF', green: '#B0D978', blue: '#8DC9EC' };
const plantFrame = (plant: FruitPlantState, art: GameplayUIArt) => plant.mature ? art.plantMature : plant.progress ? art.plantGrowing : art.plantSeedling;
function growthState(board: BoardState): FruitGrowthState {
    if (board.mechanic?.kind !== 'fruit-growth') throw new Error('Fruit presentation received a different garden state.');
    return board.mechanic;
}

export const fruitGrowthPresentation: GardenMechanicPresentation = {
    goals: (board, art) => [{ id: 'growth', icon: art.plantMature, remaining: growthState(board).plants.filter(plant => !plant.mature).length }],
    fixtureFrame: (board, id, art) => plantFrame(growthState(board).plants.find(plant => plant.id === id)!, art),
    region(board, id, theme) {
        const plant = growthState(board).plants.find(plant => plant.opens.includes(id));
        return plant ? { color: colors[plant.nutrient], icon: theme.pieces[plant.nutrient].normal } : null;
    },
    renderFixture(root, board, id, theme, art) {
        const plant = growthState(board).plants.find(item => item.id === id)!;
        const rim = uiNode('PlantRim', root, 94, 94);
        roundRect(rim, 92, 92, '#214D32', 18, 180, colors[plant.nutrient]);
        containedPicture('PlantVisual', root, plantFrame(plant, art), 87, 87, -3, 3);
        const nutrient = uiNode('Nutrient', root, 30, 30, 32, 30);
        roundRect(nutrient, 30, 30, '#FFF2C8', 12, 255, colors[plant.nutrient]);
        containedPicture('NutrientIcon', nutrient, theme.pieces[plant.nutrient].normal, 29);
        const progress = uiNode('PlantProgress', root, 80, 25, 0, -37);
        roundRect(progress, 80, 25, plant.mature ? '#286E39' : '#604023', 10, 250, colors[plant.nutrient]);
        outlined(text('Progress', progress, `${plant.progress}/${plant.required}`, 0, 1, 21, 78, '#FFF7D7'), '#244831', 1);
    },
    renderHeader(root, board, theme, art, language) {
        for (const child of [...root.children]) { child.active = false; child.removeFromParent(); child.destroy(); }
        const en = language === 'en', plants = growthState(board).plants;
        const withBridge = !!board.bridgeRequired;
        text('GrowthTitle', root, withBridge ? en ? 'Plants + bridge' : '培育植物 · 连桥' : en ? 'Grow plants' : '培育植物', 0, 65, 22, 218, '#694124');
        for (let index = 0; index < 2; index++) {
            const row = uiNode('PlantRow_' + index, root, 218, 39, 0, plants.length === 1 ? withBridge ? 22 : 15 : (withBridge ? 30 : 20) - index * (withBridge ? 35 : 39));
            row.active = index < plants.length;
            if (!row.active) continue;
            const plant = plants[index];
            containedPicture('Plant', row, plantFrame(plant, art), 36, 36, -78, 0);
            containedPicture('Nutrient', row, theme.pieces[plant.nutrient].normal, 29, 29, -32, 0);
            text('Progress', row, `${plant.progress} / ${plant.required}`, 38, 0, 24, 100, plant.mature ? '#286E39' : '#694124');
        }
        if (withBridge) text('CombinedBridgeProgress', root, en ? `Bridge ${board.bridge.energy}/${board.bridge.threshold}`
            : `连桥 ${board.bridge.energy}/${board.bridge.threshold}${board.bridge.activated ? ' · 已连通' : ''}`, 0, -43, 19, 218, '#376B24');
        text('GrowthHelp', root, growthState(board).feeding === 'per-move' ? en ? 'Each feeding: +1 · Tap' : '每次有效供养 +1 · 点击说明'
            : en ? 'Match beside plants · Tap' : '相邻消除指定水果 · 点击说明', 0, withBridge ? -72 : -55, 15, 218, '#376B24');
    },
    help(art, language, board) {
        const en = language === 'en', perMove = board?.mechanic?.kind === 'fruit-growth' && board.mechanic.feeding === 'per-move';
        return { title: en ? 'Grow the orchard' : '果园生长',
            purpose: en ? 'Clear the shown fruit beside each plant' : '消除植物上下左右指定种类的水果',
            note: board?.bridgeRequired ? en ? 'At most +1 per plant per link; hammers do not feed. Links also charge the bridge.' : '每株每次连线最多 +1，锤子不供养；连线同时积攒桥梁能量'
                : perMove ? en ? 'At most +1 per plant per link, including specials. Hammers do not feed.' : '每株每次连线最多 +1，特效链不重复；锤子不供养'
                : en ? 'Each plant grows independently and opens its own land' : '每株分别积攒养分，成熟后开放对应地块',
            goal: en ? 'Mature every plant to finish the growth goal' : '所有植物成熟，才算完成生长目标',
            rules: en ? [perMove ? '1 feeding: +1' : '1 fruit: +1', 'Own progress', 'Mature: open'] : [perMove ? '每次加一' : '每颗加一', '独立培育', '成熟开地'],
            device: art.plantGrowing, before: art.plantSeedling, after: art.plantMature };
    },
    intro: language => language === 'en' ? 'Match the shown fruit beside each plant' : '相邻消除指定水果 · 培育全部植物',
};
