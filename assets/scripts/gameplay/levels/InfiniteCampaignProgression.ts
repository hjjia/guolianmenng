/** Shared pacing contract for infinite gardens. Theme generators own the actual board content. */
export const INFINITE_CAMPAIGN_PACING = {
    staircaseLevels: 20,
    rhythmLevels: 10,
    reliefBeats: [1, 6] as const,
    trialBeat: 10,
    pressureCap: 8,
} as const;

export interface InfiniteCampaignProgression {
    ordinal: number;
    staircase: number;
    levelInStaircase: number;
    rhythmBeat: number;
    relief: boolean;
    trial: boolean;
    hard: boolean;
    pressure: number;
}

/**
 * Resolve a world's cleared-level ordinal into the shared 20-level ladder and
 * 10-level rhythm. The ordinal is global to that world, so changing districts
 * never resets its difficulty.
 */
export function infiniteCampaignProgression(ordinal: number): InfiniteCampaignProgression {
    if (!Number.isSafeInteger(ordinal) || ordinal < 1) throw new Error('Invalid infinite campaign ordinal.');
    const staircase = Math.floor((ordinal - 1) / INFINITE_CAMPAIGN_PACING.staircaseLevels);
    const levelInStaircase = ((ordinal - 1) % INFINITE_CAMPAIGN_PACING.staircaseLevels) + 1;
    const rhythmBeat = ((ordinal - 1) % INFINITE_CAMPAIGN_PACING.rhythmLevels) + 1;
    const relief = (INFINITE_CAMPAIGN_PACING.reliefBeats as readonly number[]).includes(rhythmBeat);
    const trial = rhythmBeat === INFINITE_CAMPAIGN_PACING.trialBeat;
    return {
        ordinal,
        staircase,
        levelInStaircase,
        rhythmBeat,
        relief,
        trial,
        hard: !relief && (trial || rhythmBeat === 4 || rhythmBeat === 8),
        pressure: Math.min(staircase, INFINITE_CAMPAIGN_PACING.pressureCap),
    };
}

/** Forest mechanic count per 20-level stair; this includes the growing bridge and caps at four. */
export function forestMechanicTarget(progress: InfiniteCampaignProgression): number {
    if (progress.staircase === 0) return progress.rhythmBeat >= 6 ? 2 : 1;
    if (progress.staircase === 1) return progress.trial ? 4 : progress.rhythmBeat >= 5 ? 3 : 2;
    return progress.trial ? 4 : 3;
}
