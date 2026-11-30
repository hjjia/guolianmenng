import type { LocalPlayProfile } from './LocalPlaySession';

export interface CampHomeState {
    version: 1;
    revision: number;
    baselineClears: number;
    invited: boolean;
    houseLevel: number;
    housePlacement?: { u: number; v: number };
}
export const CAMP_UNLOCK_LEVEL = 'fruit.intro.001';

/** Cumulative new main-level first clears after the camp opens; no inventory currency is spent. */
export const CAMP_HOME_LEVELS = [
    { name: '树下落脚处', clears: 0 },
    { name: '软草小窝', clears: 1 },
    { name: '藤叶小棚', clears: 3 },
    { name: '暖木小屋', clears: 7 },
] as const;

const mainLevel = /^(fruit|pet|ocean)\.(intro|advanced|master)\.\d+$/;
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
export const campMainClearCount = (p: Pick<LocalPlayProfile, 'levels'>): number =>
    Object.entries(p.levels).filter(([id, record]) => mainLevel.test(id) && record?.clears > 0).length;
const unlocked = (p: Pick<LocalPlayProfile, 'levels'>): boolean => (p.levels?.[CAMP_UNLOCK_LEVEL]?.clears || 0) > 0;

/** Old archives keep their rewards and begin construction at their existing frontier. */
export function prepareCampHome(p: LocalPlayProfile): void {
    if (p.campHome === undefined && unlocked(p)) p.campHome = {
        version: 1, revision: 1, baselineClears: campMainClearCount(p), invited: false, houseLevel: 0,
    };
}

export function campHomeStatus(p: LocalPlayProfile) {
    const state = p.campHome, open = unlocked(p), level = state?.houseLevel || 0;
    const earned = state ? campMainClearCount(p) - state.baselineClears : 0;
    const next = CAMP_HOME_LEVELS[level + 1], current = CAMP_HOME_LEVELS[level];
    return {
        unlocked: open, invited: !!state?.invited, level, revision: state?.revision || 0, housePlacement: state?.housePlacement,
        earned, name: current.name, next: next?.name,
        required: next ? next.clears - current.clears : 0,
        progress: next ? Math.min(next.clears - current.clears, Math.max(0, earned - current.clears)) : 0,
        remaining: next ? Math.max(0, next.clears - earned) : 0,
        ready: !!state?.invited && !!next && earned >= next.clears,
        completed: level === CAMP_HOME_LEVELS.length - 1,
    };
}
export type CampHomeStatus = ReturnType<typeof campHomeStatus>;

export function inviteCampFox(p: LocalPlayProfile, revision: number): boolean {
    const state = p.campHome;
    if (!unlocked(p) || !state || state.revision !== revision || state.invited || !count(revision + 1)) return false;
    state.invited = true; state.revision++;
    return true;
}

export function buildCampHome(p: LocalPlayProfile, revision: number): boolean {
    const state = p.campHome;
    if (!state || state.revision !== revision || !count(revision + 1) || !campHomeStatus(p).ready) return false;
    state.houseLevel++; state.revision++;
    return true;
}

export function validCampHome(p: LocalPlayProfile): boolean {
    const state = p.campHome;
    if (state === undefined) return true;
    if (!state || state.version !== 1 || !count(state.revision) || state.revision < 1
        || !count(state.baselineClears) || typeof state.invited !== 'boolean' || !count(state.houseLevel)
        || state.houseLevel >= CAMP_HOME_LEVELS.length || !unlocked(p)) return false;
    if (!state.invited && state.houseLevel !== 0) return false;
    if (state.housePlacement !== undefined && (!state.invited || state.houseLevel < 1 || !validHousePlacement(state.housePlacement))) return false;
    return campMainClearCount(p) - state.baselineClears >= CAMP_HOME_LEVELS[state.houseLevel].clears;
}

function validHousePlacement(point: CampHomeState['housePlacement']): boolean {
    return !!point && [point.u, point.v].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
}

/** Only the house moves; decoration inventory and fox placement remain retired. */
export function placeCampHouse(p: LocalPlayProfile, point: NonNullable<CampHomeState['housePlacement']>, revision: number): boolean {
    const state = p.campHome;
    if (!state?.invited || state.houseLevel < 1 || state.revision !== revision || !count(revision + 1) || !validHousePlacement(point)) return false;
    state.housePlacement = { u: point.u, v: point.v }; state.revision++;
    return true;
}
