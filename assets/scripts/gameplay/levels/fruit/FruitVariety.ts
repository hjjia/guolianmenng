import { FRUIT_APPEARANCES } from '../../../themes/FruitAppearances';
import type { PieceKind } from '../../model/BoardState';
import { GARDEN_APPEARANCE_RULES, initialAppearanceVariety, selectAppearanceVariety, validAppearanceVariety, validAppearanceVarietySelection } from '../AppearanceVariety';
import type { AppearanceVarietySelection, AppearanceVarietyState } from '../AppearanceVariety';

export const FRUIT_PALETTE_SLOTS: PieceKind[] = ['red', 'pink', 'yellow', 'green', 'purple', 'orange'];
export const FRUIT_VARIETY = GARDEN_APPEARANCE_RULES;
const FRUIT_VARIETY_RULES = GARDEN_APPEARANCE_RULES;
export type FruitVarietyState = AppearanceVarietyState;
export type FruitVarietySelection = AppearanceVarietySelection;

export function initialFruitVariety(): FruitVarietyState {
    return initialAppearanceVariety(FRUIT_APPEARANCES, FRUIT_PALETTE_SLOTS, FRUIT_VARIETY_RULES);
}
export function validFruitVariety(state: FruitVarietyState | undefined): boolean {
    return validAppearanceVariety(state, FRUIT_APPEARANCES, FRUIT_PALETTE_SLOTS, FRUIT_VARIETY_RULES);
}
export function validFruitVarietySelection(selection: FruitVarietySelection | undefined, ordinal: number): boolean {
    return validAppearanceVarietySelection(selection, ordinal, FRUIT_APPEARANCES, FRUIT_PALETTE_SLOTS, FRUIT_VARIETY_RULES);
}
/** Orchard policy is theme-specific; the appearance rotation mechanics are shared with forest. */
export function selectFruitVariety(previous: FruitVarietyState | undefined, ordinal: number,
    options: { familiar: boolean; plant: boolean }): FruitVarietySelection {
    return selectAppearanceVariety(previous, ordinal, FRUIT_APPEARANCES, FRUIT_PALETTE_SLOTS, FRUIT_VARIETY_RULES,
        { familiar: options.familiar, excludedSlots: options.plant ? ['red', 'pink'] : [] });
}
