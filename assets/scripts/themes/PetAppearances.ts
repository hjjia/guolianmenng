/** Forest animal art in discovery order. Keep these IDs stable for saved palettes. */
const petRows: Array<[string, string, string, string]> = [
    ['kitten', '小猫', 'Cat', 'kitten'], ['puppy', '小狗', 'Dog', 'puppy'],
    ['rabbit', '兔子', 'Rabbit', 'rabbit'], ['hamster', '仓鼠', 'Hamster', 'hamster'],
    ['guinea_pig', '豚鼠', 'Guinea Pig', 'guinea_pig'], ['chinchilla', '龙猫', 'Chinchilla', 'chinchilla'],
    ['hedgehog', '刺猬', 'Hedgehog', 'hedgehog'], ['ferret', '雪貂', 'Ferret', 'ferret'],
    ['parrot', '鹦鹉', 'Parrot', 'parrot'], ['turtle', '乌龟', 'Turtle', 'turtle'],
    ['goldfish', '金鱼', 'Goldfish', 'goldfish'], ['gecko', '壁虎', 'Gecko', 'gecko'],
    ['red_panda', '小熊猫', 'Red Panda', 'red_panda'], ['koala', '考拉', 'Koala', 'koala'],
    ['panda', '熊猫', 'Panda', 'panda'], ['fox', '狐狸', 'Fox', 'fox'],
    ['otter', '水獭', 'Otter', 'otter'], ['squirrel', '松鼠', 'Squirrel', 'squirrel'],
    ['raccoon', '浣熊', 'Raccoon', 'raccoon'], ['capybara', '水豚', 'Capybara', 'capybara'],
    ['penguin', '企鹅', 'Penguin', 'penguin'], ['chick', '小鸡', 'Chick', 'chick'],
    ['sheep', '绵羊', 'Sheep', 'sheep'], ['pig', '小猪', 'Pig', 'pig'],
    ['axolotl', '六角恐龙', 'Axolotl', 'axolotl'], ['budgie', '虎皮鹦鹉', 'Budgie', 'budgie'],
    ['octopus', '章鱼', 'Octopus', 'octopus'], ['frog', '青蛙', 'Frog', 'frog'],
    ['crab', '螃蟹', 'Crab', 'crab'], ['clownfish', '小丑鱼', 'Clownfish', 'clownfish'],
    ['snake', '蛇', 'Snake', 'snake'], ['butterfly', '蝴蝶', 'Butterfly', 'butterfly'],
];

export const PET_APPEARANCES = petRows.map(([id, name, english, file]) => ({ id, name, english, path: 'pieces/' + file }));
export const PET_APPEARANCE_CATALOG = Object.fromEntries(PET_APPEARANCES.map(item => [item.id, item]));
