import { OCEAN_APPEARANCES } from '../../../themes/OceanAppearances';
import type { PieceKind } from '../../model/BoardState';
import { GARDEN_APPEARANCE_RULES, initialAppearanceVariety, selectAppearanceVariety, validAppearanceVariety, validAppearanceVarietySelection } from '../AppearanceVariety';
import type { AppearanceVarietySelection, AppearanceVarietyState } from '../AppearanceVariety';

export const OCEAN_PALETTE_SLOTS: PieceKind[] = ['red', 'yellow', 'orange', 'pink', 'purple', 'green'];
export const OCEAN_VARIETY = GARDEN_APPEARANCE_RULES;
export type OceanVarietyState = AppearanceVarietyState;
export type OceanVarietySelection = AppearanceVarietySelection;

export function initialOceanVariety(): OceanVarietyState {
    return initialAppearanceVariety(OCEAN_APPEARANCES, OCEAN_PALETTE_SLOTS, OCEAN_VARIETY);
}
export function validOceanVariety(state: OceanVarietyState | undefined): boolean {
    return validAppearanceVariety(state, OCEAN_APPEARANCES, OCEAN_PALETTE_SLOTS, OCEAN_VARIETY);
}
export function validOceanVarietySelection(selection: OceanVarietySelection | undefined, ordinal: number): boolean {
    return validAppearanceVarietySelection(selection, ordinal, OCEAN_APPEARANCES, OCEAN_PALETTE_SLOTS, OCEAN_VARIETY);
}
export function selectOceanVariety(previous: OceanVarietyState | undefined, ordinal: number, familiar: boolean): OceanVarietySelection {
    return selectAppearanceVariety(previous, ordinal, OCEAN_APPEARANCES, OCEAN_PALETTE_SLOTS, OCEAN_VARIETY, { familiar });
}
