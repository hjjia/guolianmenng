import { PET_APPEARANCES } from '../../../themes/PetAppearances';
import type { PieceKind } from '../../model/BoardState';
import { GARDEN_APPEARANCE_RULES, initialAppearanceVariety, selectAppearanceVariety, validAppearanceVariety, validAppearanceVarietySelection } from '../AppearanceVariety';
import type { AppearanceVarietySelection, AppearanceVarietyState } from '../AppearanceVariety';

export const FOREST_PALETTE_SLOTS: PieceKind[] = ['red', 'yellow', 'orange', 'pink', 'purple', 'green'];
export const FOREST_VARIETY = GARDEN_APPEARANCE_RULES;
export type ForestVarietyState = AppearanceVarietyState;
export type ForestVarietySelection = AppearanceVarietySelection;

export function initialForestVariety(): ForestVarietyState {
    return initialAppearanceVariety(PET_APPEARANCES, FOREST_PALETTE_SLOTS, FOREST_VARIETY);
}
export function validForestVariety(state: ForestVarietyState | undefined): boolean {
    return validAppearanceVariety(state, PET_APPEARANCES, FOREST_PALETTE_SLOTS, FOREST_VARIETY);
}
export function validForestVarietySelection(selection: ForestVarietySelection | undefined, ordinal: number): boolean {
    return validAppearanceVarietySelection(selection, ordinal, PET_APPEARANCES, FOREST_PALETTE_SLOTS, FOREST_VARIETY);
}
export function selectForestVariety(previous: ForestVarietyState | undefined, ordinal: number,
    familiar: boolean): ForestVarietySelection {
    return selectAppearanceVariety(previous, ordinal, PET_APPEARANCES, FOREST_PALETTE_SLOTS, FOREST_VARIETY, { familiar });
}
