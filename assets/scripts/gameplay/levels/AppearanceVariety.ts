import type { PiecePalette } from '../../themes/ThemeCatalog';
import type { PieceKind } from '../model/BoardState';

export interface AppearanceCatalogItem { id: string; }
export interface AppearanceVarietyRules {
    firstAt: number;
    earlyGap: number;
    laterGap: number;
    earlyCount: number;
    hold: number;
    initialCount: number;
    rotatingSlots: number;
}
/** All three worlds share the same discovery, hold and familiar-species rotation schedule. */
export const GARDEN_APPEARANCE_RULES = { firstAt: 27, earlyGap: 25, laterGap: 50, earlyCount: 12, hold: 8, initialCount: 6, rotatingSlots: 5 } as const;
export interface AppearanceVarietyState {
    version: 1; unlocked: number; nextAt: number; lastChangedAt: number; rotation: number; palette: PiecePalette;
}
export interface AppearanceVarietySelection {
    state: AppearanceVarietyState;
    discovery?: { id: string; slot: PieceKind };
}

export function initialAppearanceVariety(catalog: readonly AppearanceCatalogItem[], slots: readonly PieceKind[], rules: AppearanceVarietyRules): AppearanceVarietyState {
    if (catalog.length < rules.initialCount || slots.length !== rules.initialCount) throw new Error('Invalid appearance catalog.');
    return { version: 1, unlocked: rules.initialCount, nextAt: rules.firstAt, lastChangedAt: 0, rotation: 0,
        palette: Object.fromEntries(slots.map((slot, i) => [slot, catalog[i].id])) as PiecePalette };
}

export function validAppearanceVariety(state: AppearanceVarietyState | undefined, catalog: readonly AppearanceCatalogItem[],
    slots: readonly PieceKind[], rules: AppearanceVarietyRules): boolean {
    if (!state || state.version !== 1 || !Number.isSafeInteger(state.unlocked) || state.unlocked < rules.initialCount || state.unlocked > catalog.length
        || !Number.isSafeInteger(state.nextAt) || state.nextAt < rules.firstAt || !Number.isSafeInteger(state.lastChangedAt)
        || state.lastChangedAt < 0 || state.nextAt <= state.lastChangedAt || !Number.isSafeInteger(state.rotation) || state.rotation < 0
        || !state.palette || Object.keys(state.palette).length !== rules.initialCount) return false;
    const unlocked = new Set(catalog.slice(0, state.unlocked).map(item => item.id));
    return slots.every(slot => unlocked.has(state.palette[slot])) && new Set(Object.values(state.palette)).size === rules.initialCount;
}

export function validAppearanceVarietySelection(selection: AppearanceVarietySelection | undefined, ordinal: number,
    catalog: readonly AppearanceCatalogItem[], slots: readonly PieceKind[], rules: AppearanceVarietyRules): boolean {
    if (!selection || !validAppearanceVariety(selection.state, catalog, slots, rules) || selection.state.lastChangedAt > ordinal) return false;
    const { discovery, state } = selection;
    return !discovery || ordinal >= rules.firstAt && state.lastChangedAt === ordinal
        && slots.slice(0, rules.rotatingSlots).includes(discovery.slot) && state.palette[discovery.slot] === discovery.id
        && catalog[state.unlocked - 1]?.id === discovery.id
        && state.nextAt - ordinal === (state.unlocked < rules.earlyCount ? rules.earlyGap : rules.laterGap);
}

/** Move only scheduling coordinates when an old multi-garden clock exceeds its retained route. */
export function rebaseAppearanceVarietyClock(state: AppearanceVarietyState, ordinal: number, rules: AppearanceVarietyRules): boolean {
    if (!Number.isSafeInteger(ordinal) || ordinal < 0 || state.lastChangedAt <= ordinal) return false;
    const remaining = state.nextAt - state.lastChangedAt;
    if (!Number.isSafeInteger(remaining) || remaining <= 0) return false;
    state.lastChangedAt = ordinal;
    state.nextAt = Math.max(rules.firstAt, ordinal + remaining);
    return true;
}

/** One appearance change per hold interval at most; only a first clear advances discovery. */
export function selectAppearanceVariety(previous: AppearanceVarietyState | undefined, ordinal: number,
    catalog: readonly AppearanceCatalogItem[], slots: readonly PieceKind[], rules: AppearanceVarietyRules,
    options: { familiar: boolean; excludedSlots?: readonly PieceKind[] }): AppearanceVarietySelection {
    const state = previous ? { ...previous, palette: { ...previous.palette } } : initialAppearanceVariety(catalog, slots, rules);
    // A custom/legacy campaign may resolve a fresh recipe before its profile migration runs.
    rebaseAppearanceVarietyClock(state, ordinal, rules);
    const selection: AppearanceVarietySelection = { state };
    if (!options.familiar || ordinal - state.lastChangedAt < rules.hold) return selection;
    const excluded = new Set(options.excludedSlots || []);
    const eligible = slots.slice(0, rules.rotatingSlots).filter(slot => !excluded.has(slot));
    if (!eligible.length) return selection;
    if (ordinal >= state.nextAt && state.unlocked < catalog.length) {
        const id = catalog[state.unlocked].id, slot = eligible[(state.unlocked - rules.initialCount) % eligible.length];
        state.palette[slot] = id; state.unlocked++; state.lastChangedAt = ordinal;
        state.nextAt = ordinal + (state.unlocked < rules.earlyCount ? rules.earlyGap : rules.laterGap);
        selection.discovery = { id, slot };
        return selection;
    }
    // Keep familiar levels between discoveries; after the catalog is known, rotate old art.
    if (state.unlocked < catalog.length && state.nextAt - ordinal < rules.hold) return selection;
    const used = new Set(Object.values(state.palette));
    const absent = catalog.slice(0, state.unlocked).filter(item => !used.has(item.id));
    if (absent.length) {
        state.palette[eligible[state.rotation % eligible.length]] = absent[state.rotation % absent.length].id;
        state.rotation++; state.lastChangedAt = ordinal;
        if (state.unlocked === catalog.length) state.nextAt = ordinal + rules.laterGap;
    }
    return selection;
}
