/** Ocean species art follows the supplied piece-index order for later discovery unlocks. */
const oceanRows: Array<[string, string, string]> = [
    ['clownfish', '小丑鱼', 'Clownfish'], ['blue_tang', '蓝吊鱼', 'Blue Tang'],
    ['sea_turtle', '海龟', 'Sea Turtle'], ['pufferfish', '河豚', 'Pufferfish'],
    ['octopus', '章鱼', 'Octopus'], ['crab', '螃蟹', 'Crab'],
    ['scallop', '扇贝', 'Scallop'], ['beluga_whale', '白鲸', 'Beluga Whale'],
    ['orca', '虎鲸', 'Orca'], ['dolphin', '海豚', 'Dolphin'],
    ['shark', '鲨鱼', 'Shark'], ['walrus', '海象', 'Walrus'],
    ['seal', '海豹', 'Seal'], ['unicornfish', '麒麟鱼', 'Unicornfish'],
    ['penguin', '企鹅', 'Penguin'], ['nautilus', '鹦鹉螺', 'Nautilus'],
    ['sea_slug', '海兔', 'Sea Slug'], ['seahorse', '海马', 'Seahorse'],
    ['moon_jellyfish', '月亮水母', 'Moon Jellyfish'], ['moray_eel', '海鳝', 'Moray Eel'],
    ['manta_ray', '蝠鲼', 'Manta Ray'], ['lobster', '龙虾', 'Lobster'],
    ['sea_urchin', '海胆', 'Sea Urchin'], ['pearl_oyster', '珍珠牡蛎', 'Pearl Oyster'],
    ['boxfish', '箱鲀', 'Boxfish'], ['butterflyfish', '蝴蝶鱼', 'Butterflyfish'],
    ['anglerfish', '鮟鱇鱼', 'Anglerfish'], ['sea_anemone', '海葵', 'Sea Anemone'],
    ['narwhal', '独角鲸', 'Narwhal'], ['parrotfish', '鹦嘴鱼', 'Parrotfish'],
    ['horseshoe_crab', '鲎', 'Horseshoe Crab'], ['coral_polyp', '珊瑚虫', 'Coral Polyp'],
];

export const OCEAN_APPEARANCES = oceanRows.map(([id, name, english]) => ({ id, name, english, path: 'pieces/' + id }));
export const OCEAN_APPEARANCE_CATALOG = Object.fromEntries(OCEAN_APPEARANCES.map(item => [item.id, item]));
