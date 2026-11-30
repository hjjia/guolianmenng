/** Collection and material configuration; never changes boards or campaign difficulty. */
export type GrowthWorld = 'world.fruit' | 'world.pet' | 'world.ocean';
export type RegionalMaterialId = 'gardenFruitDew' | 'flowerHoney' | 'goldenLeaf' | 'pinecone' | 'treeResin' | 'moonEssence' | 'pearlSand' | 'coralEssence' | 'starTideCrystal';
export const REGIONAL_CRAFT_COINS = 300;
export const REGIONAL_RECIPE_UNITS = [0, 10, 4, 2] as const;
export type CollectionAvatarId = 'portrait.herbalist' | 'portrait.pastry' | 'portrait.druid' | 'portrait.swordsman' | 'portrait.diver' | 'portrait.dragon' | 'portrait.ink' | 'portrait.opera' | 'portrait.cyber' | 'portrait.engineer' | 'portrait.fox' | 'portrait.robot' | 'portrait.healer' | 'portrait.scarlet' | 'portrait.frost' | 'portrait.warrior' | 'portrait.musician' | 'portrait.peach' | 'portrait.sun' | 'portrait.night';
export interface CollectionAvatar { id: CollectionAvatarId; art: string; world: GrowthWorld; name: string; style: string; cost: number; }
export const COLLECTION_AVATARS: readonly CollectionAvatar[] = [
 ['herbalist','AV-01','world.fruit','花灵药师','草木 · 温暖',4],['pastry','AV-02','world.fruit','莓莓甜点师','甜点 · 活泼',10],['druid','AV-03','world.pet','森语德鲁伊','自然 · 沉稳',4],['swordsman','AV-04','world.pet','月华剑修','仙侠 · 清冷',10],['diver','AV-05','world.ocean','复古潜航员','复古 · 探索',4],['dragon','AV-06','world.ocean','星海龙姬','幻海 · 华美',10],['ink','AV-07','world.pet','水墨侠客','水墨 · 豪迈',10],['opera','AV-08','world.fruit','国风戏伶','戏曲 · 精致',10],['cyber','AV-09','world.ocean','赛博少女','赛博 · 灵动',10],['engineer','AV-10','world.pet','蒸汽机械师','蒸汽 · 率真',10],['fox','AV-11','world.fruit','绒绒狐仙','狐仙 · 可爱',10],['robot','AV-12','world.ocean','星际机器人','星际 · 童趣',10],
 ['healer','XF-01','world.fruit','听雨医仙','仙侠 · 温柔',4],['scarlet','XF-02','world.fruit','绯月灵姬','仙侠 · 妩媚',10],['frost','XF-03','world.pet','霜华剑仙','仙侠 · 冷酷',10],['warrior','XF-04','world.pet','逐风女侠','仙侠 · 英气',10],['musician','XF-05','world.pet','竹音琴仙','仙侠 · 清雅',10],['peach','XF-06','world.fruit','桃铃花仙','仙侠 · 灵动',10],['sun','XF-07','world.ocean','曦曜天女','仙侠 · 高贵',10],['night','XF-08','world.ocean','夜澜巫女','仙侠 · 神秘',10],
].map(row=>({id:('portrait.'+row[0]) as CollectionAvatarId,art:row[1] as string,world:row[2] as GrowthWorld,name:row[3] as string,style:row[4] as string,cost:row[5] as number}));
export const REGIONAL_MATERIALS: readonly { id: RegionalMaterialId; name: string; art: string; world: GrowthWorld; garden: string; gardenName: string }[] = [
 ['gardenFruitDew','果露','MT-01','world.fruit','fruit.intro','晨露果园'],['flowerHoney','花蜜','MT-02','world.fruit','fruit.advanced','花溪庄园'],['goldenLeaf','金叶','MT-03','world.fruit','fruit.master','金叶秘园'],
 ['pinecone','松果','MT-04','world.pet','pet.intro','松果营地'],['treeResin','树脂','MT-05','world.pet','pet.advanced','树屋聚落'],['moonEssence','月华','MT-06','world.pet','pet.master','月光秘林'],
 ['pearlSand','珠砂','MT-07','world.ocean','ocean.intro','珍珠花园'],['coralEssence','珊瑚精华','MT-08','world.ocean','ocean.advanced','珊瑚回廊'],['starTideCrystal','星潮晶','MT-09','world.ocean','ocean.master','星潮海渊'],
].map(row=>({id:row[0] as RegionalMaterialId,name:row[1],art:row[2],world:row[3] as GrowthWorld,garden:'chapter.'+row[4],gardenName:row[5]}));
export const GROWTH_WORLDS: readonly GrowthWorld[] = ['world.fruit','world.pet','world.ocean'];
export const JOURNEY_STAMP_STEPS = [10, 20, 30, 50, 100, 200] as const;
export const JOURNEY_STAMPS: Record<GrowthWorld, readonly { name: string; art: string }[]> = {
    'world.fruit': [{ name: '晨露初遇', art: 'STAMP-01' }, { name: '花径漫步', art: 'STAMP-02' }, { name: '金叶之旅', art: 'STAMP-03' }, { name: '丰收同行', art: 'STAMP-01' }, { name: '百果拾光', art: 'STAMP-02' }, { name: '果乡知己', art: 'STAMP-03' }],
    'world.pet': [{ name: '松林来客', art: 'STAMP-04' }, { name: '密林足迹', art: 'STAMP-05' }, { name: '月下归途', art: 'STAMP-06' }, { name: '林间同行', art: 'STAMP-04' }, { name: '百径寻踪', art: 'STAMP-05' }, { name: '森境知己', art: 'STAMP-06' }],
    'world.ocean': [{ name: '贝湾初航', art: 'STAMP-07' }, { name: '珊瑚漫游', art: 'STAMP-08' }, { name: '星潮远行', art: 'STAMP-09' }, { name: '逐浪同行', art: 'STAMP-07' }, { name: '百潮拾光', art: 'STAMP-08' }, { name: '幻海知己', art: 'STAMP-09' }],
};
export const growthWorldName=(id:string):string=>id==='world.pet'?'森林':id==='world.ocean'?'海洋':'果园';
export const craftedForWorld=(id:string):'harvestBadge'|'forestSeal'|'tideBadge'=>id==='world.pet'?'forestSeal':id==='world.ocean'?'tideBadge':'harvestBadge';
export const growthCosmetics = [
 {id:'frame.laurel',name:'月桂肖像框',kind:'frame' as const,art:'UI-08',coins:1800},
 {id:'background.garden',name:'花庭风景',kind:'background' as const,art:'IC-08',coins:2400},
 {id:'background.fruit',name:'果园旅途纪念',kind:'background' as const,art:'POST-fruit',coins:0},
 {id:'background.pet',name:'森林旅途纪念',kind:'background' as const,art:'POST-pet',coins:0},
 {id:'background.ocean',name:'海洋旅途纪念',kind:'background' as const,art:'POST-ocean',coins:0},
] as const;
export type GrowthCosmeticId = typeof growthCosmetics[number]['id'];
export const isCollectionAvatar=(id:unknown):id is CollectionAvatarId=>COLLECTION_AVATARS.some(a=>a.id===id);
