// 由 npm run select:<主题> 根据 game-themes/<主题>/theme.json 更新。
export type GameBrandLanguage = 'zh' | 'en';
export type GameBrandLocale = { displayName: string; shareTitle: string; pieceName: string };
export const gameBrand: { id: string; displayName: string; shareTitle: string; pieceCount: number; pieceName: string; locales: Record<GameBrandLanguage, GameBrandLocale> } = {
    id: "fruit",
    displayName: "果连萌",
    shareTitle: "果连萌 - 一起来消除吧！",
    pieceCount: 32,
    pieceName: "水果",
    locales: {
        zh: {"displayName":"果连萌","pieceName":"水果","shareTitle":"果连萌 - 一起来消除吧！"},
        en: {"displayName":"Fruit Crash","pieceName":"fruit","shareTitle":"Fruit Crash — Connect, match, and have fun!"},
    },
};

export function getGameBrandLocale(language: string): GameBrandLocale {
    return gameBrand.locales[language.toLowerCase().startsWith('zh') ? 'zh' : 'en'];
}
