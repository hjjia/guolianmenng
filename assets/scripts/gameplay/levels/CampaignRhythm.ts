import { SeededRandom } from '../../shared/random/SeededRandom';

export type CampaignDifficulty = 'teaching' | 'rest' | 'normal' | 'hard' | 'trial';

/** Shared ten-stage pacing. Keep the seed and search order stable for saved fruit recipes. */
export function campaignRhythm(block: number): CampaignDifficulty[] {
    const random = new SeededRandom((20261116 ^ Math.imul(block + 1, 7919)) >>> 0);
    const remaining = { normal: 5, rest: 2, hard: 2, trial: 1 };
    const path: CampaignDifficulty[] = [];
    const high = (difficulty?: CampaignDifficulty): boolean => difficulty === 'hard' || difficulty === 'trial';
    let budget = 1000;
    const search = (): boolean => {
        if (budget-- <= 0) return false;
        if (path.length === 10) return true;
        const choices = Object.keys(remaining) as Array<keyof typeof remaining>;
        random.shuffle(choices);
        for (const difficulty of choices) {
            const previous = path[path.length - 1];
            if (!remaining[difficulty] || !path.length && difficulty !== 'normal'
                || high(previous) && high(difficulty) || previous === 'rest' && difficulty === 'rest'
                || previous === 'trial' && difficulty !== 'rest' || path.length === 9 && difficulty === 'trial'
                || difficulty === 'normal' && path.slice(-3).length === 3 && path.slice(-3).every(item => item === 'normal')) continue;
            path.push(difficulty); remaining[difficulty]--;
            if (search()) return true;
            remaining[difficulty]++; path.pop();
        }
        return false;
    };
    return search() ? path : ['normal', 'hard', 'normal', 'rest', 'normal', 'hard', 'normal', 'normal', 'trial', 'rest'];
}

/** New content only: 6 normal, 3 hard, 1 trial. Normal block edges also protect transitions. */
export function challengeRhythm(block: number): Array<'normal' | 'hard' | 'trial'> {
    const random = new SeededRandom((20261119 ^ Math.imul(block + 1, 7919)) >>> 0);
    const remaining = { normal: 6, hard: 3, trial: 1 };
    const path: Array<'normal' | 'hard' | 'trial'> = [];
    const search = (): boolean => {
        if (path.length === 10) return true;
        const choices = Object.keys(remaining) as Array<keyof typeof remaining>;
        random.shuffle(choices);
        for (const next of choices) {
            if (!remaining[next] || (path.length === 0 || path.length === 9) && next !== 'normal'
                || next !== 'normal' && path.length > 0 && path[path.length - 1] !== 'normal') continue;
            path.push(next); remaining[next]--;
            if (search()) return true;
            remaining[next]++; path.pop();
        }
        return false;
    };
    if (!search()) throw new Error('Challenge rhythm could not be constructed.');
    return path;
}

export function challengeDifficulty(stage: number): 'normal' | 'hard' | 'trial' {
    return challengeRhythm(Math.floor((stage - 1) / 10))[(stage - 1) % 10];
}
