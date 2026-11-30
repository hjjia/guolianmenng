import { FRUIT_APPEARANCE_CATALOG } from './FruitAppearances';
import { OCEAN_APPEARANCE_CATALOG } from './OceanAppearances';
import { PET_APPEARANCE_CATALOG } from './PetAppearances';

export type ThemeId = 'fruit' | 'pet' | 'ocean';
export type PiecePalette = Record<string, string>;

export interface PieceAppearance {
    name: string;
    path: string;
}

export interface ThemeDefinition {
    id: ThemeId;
    title: string;
    bundleName: string;
    backgroundPath: string;
    tileColor: string;
    accentColor: string;
    appearances: Record<string, PieceAppearance>;
    catalog?: Record<string, PieceAppearance>;
}

/** Matching categories belong to rules. These filenames describe the actual pictured characters. */
export const THEME_CATALOG: Record<ThemeId, ThemeDefinition> = {
    fruit: {
        id: 'fruit', title: '晴风果乡', bundleName: 'theme-fruit', backgroundPath: 'ui/battle',
        tileColor: '#E9F2D4', accentColor: '#638A42',
        catalog: FRUIT_APPEARANCE_CATALOG,
        appearances: {
            red: { name: '苹果', path: 'pieces/apple' },
            yellow: { name: '梨子', path: 'pieces/pear' },
            orange: { name: '橘子', path: 'pieces/orange' },
            pink: { name: '草莓', path: 'pieces/strawberry' },
            purple: { name: '桃子', path: 'pieces/peach' },
            green: { name: '葡萄', path: 'pieces/grapes' },
        },
    },
    pet: {
        id: 'pet', title: '绒绒森境', bundleName: 'theme-pet', backgroundPath: 'ui/battle',
        tileColor: '#F5E7D7', accentColor: '#AF7351',
        catalog: PET_APPEARANCE_CATALOG,
        appearances: {
            red: PET_APPEARANCE_CATALOG.kitten,
            yellow: PET_APPEARANCE_CATALOG.puppy,
            orange: PET_APPEARANCE_CATALOG.rabbit,
            pink: PET_APPEARANCE_CATALOG.hamster,
            purple: PET_APPEARANCE_CATALOG.guinea_pig,
            green: PET_APPEARANCE_CATALOG.chinchilla,
        },
    },
    ocean: {
        id: 'ocean', title: '珊瑚幻海', bundleName: 'theme-ocean', backgroundPath: 'ui/battle',
        tileColor: '#DBF3F0', accentColor: '#3B929E',
        catalog: OCEAN_APPEARANCE_CATALOG,
        appearances: {
            red: OCEAN_APPEARANCE_CATALOG.clownfish,
            yellow: OCEAN_APPEARANCE_CATALOG.blue_tang,
            orange: OCEAN_APPEARANCE_CATALOG.sea_turtle,
            pink: OCEAN_APPEARANCE_CATALOG.pufferfish,
            purple: OCEAN_APPEARANCE_CATALOG.octopus,
            green: OCEAN_APPEARANCE_CATALOG.crab,
        },
    },
};

export const THEME_IDS: ThemeId[] = ['fruit', 'pet', 'ocean'];

export function themeForPalette(id: ThemeId, palette?: PiecePalette): ThemeDefinition {
    const theme = THEME_CATALOG[id]; if (!palette) return theme;
    const appearances = { ...theme.appearances };
    const slots = Object.keys(theme.appearances);
    if (palette.blue !== undefined) slots.push('blue');
    if (Object.keys(palette).length !== slots.length || new Set(Object.values(palette)).size !== slots.length
        || Object.keys(palette).some(kind => !slots.includes(kind))) throw new Error('Invalid piece palette.');
    for (const kind of slots) {
        const item = theme.catalog?.[palette[kind]];
        if (!item) throw new Error('Unknown piece appearance: ' + palette[kind]);
        appearances[kind] = item;
    }
    return { ...theme, appearances };
}

export function isThemeId(value: unknown): value is ThemeId {
    return typeof value === 'string' && THEME_IDS.includes(value as ThemeId);
}
