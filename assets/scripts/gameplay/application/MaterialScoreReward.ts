/** Shared score tiers for garden materials. Attempts freeze thresholds before play begins. */
export function materialScoreReward(scores: readonly [number, number], amounts: readonly [number, number, number], score: number): number {
    return amounts[Number(score >= scores[0]) + Number(score >= scores[1])];
}
