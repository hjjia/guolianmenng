/** Existing source artwork, in discovery order. Source numbers are stable import identities. */
const fruitRows: Array<[string, string, string, number]> = [
    ['apple', '苹果', 'Apple', 1], ['strawberry', '草莓', 'Strawberry', 4],
    ['pear', '梨子', 'Pear', 2], ['grapes', '葡萄', 'Grapes', 6],
    ['peach', '桃子', 'Peach', 5], ['orange', '橘子', 'Orange', 3],
    ['banana', '香蕉', 'Banana', 7], ['watermelon', '西瓜', 'Watermelon', 8],
    ['pineapple', '菠萝', 'Pineapple', 9], ['kiwi', '猕猴桃', 'Kiwi', 10],
    ['cherry', '樱桃', 'Cherry', 11], ['dragon_fruit', '火龙果', 'Dragon Fruit', 12],
    ['blueberry', '蓝莓', 'Blueberry', 13], ['lemon', '柠檬', 'Lemon', 14],
    ['lime', '青柠', 'Lime', 15], ['mango', '芒果', 'Mango', 16],
    ['mangosteen', '山竹', 'Mangosteen', 17], ['coconut', '椰子', 'Coconut', 18],
    ['starfruit', '杨桃', 'Starfruit', 19], ['persimmon', '柿子', 'Persimmon', 20],
    ['raspberry', '树莓', 'Raspberry', 21], ['blackberry', '黑莓', 'Blackberry', 22],
    ['lychee', '荔枝', 'Lychee', 23], ['pomegranate', '石榴', 'Pomegranate', 24],
    ['cantaloupe', '哈密瓜', 'Cantaloupe', 25], ['durian', '榴莲', 'Durian', 26],
    ['fig', '无花果', 'Fig', 27], ['passion_fruit', '百香果', 'Passion Fruit', 28],
    ['sugar_apple', '释迦', 'Sugar Apple', 29], ['longan', '龙眼', 'Longan', 30],
    ['loquat', '枇杷', 'Loquat', 31], ['guava', '番石榴', 'Guava', 32],
];
export const FRUIT_APPEARANCES = fruitRows.map(([id, name, english, source]) => ({ id, name, english, source, path: 'pieces/' + id }));
export const FRUIT_APPEARANCE_CATALOG = Object.fromEntries(FRUIT_APPEARANCES.map(item => [item.id, item]));
