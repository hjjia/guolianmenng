import { LocalPlaySession, LocalStoragePort } from './LocalPlaySession';
import { PLAYTEST_CAMPAIGN, FOREST_RESCUE_PREVIEW_CAMPAIGN } from '../levels/LocalLevelCatalog';
import { readStoredProfile } from './ProfileRepository';
import { validateSnapshot } from '../LevelSession';
import { chooseChallengeCandidate, candidateOceanPlan } from '../levels/ChallengeCandidates';
import { selectForestVariety } from '../levels/forest/ForestVariety';
import { selectOceanVariety } from '../levels/ocean/OceanVariety';
import type { ForestStagePlan, ForestMechanic } from '../levels/forest/ForestStagePlanner';

const entries: Record<string, string> = {
    forest: 'pet.intro.001', 'forest-choice': 'pet.intro.002', 'forest-dual': 'pet.intro.003', 'forest-bridge': 'pet.advanced.009', 'forest-bridge-lesson': 'pet.intro.004', 'forest-bridge-rescue': 'pet.intro.005',
    'forest-mushroom': 'pet.intro.006', 'forest-gates': 'pet.intro.007', 'forest-log': 'pet.intro.008', 'forest-treasure': 'pet.intro.009',
    ocean: 'ocean.intro.001', 'ocean-obstacle': 'ocean.intro.002', 'ocean-tide': 'ocean.intro.003', 'ocean-shell': 'ocean.advanced.009',
    'ocean-turns': 'ocean.intro.004', 'ocean-bubble': 'ocean.intro.006', 'ocean-reef': 'ocean.intro.008',
    'ocean-coral': 'ocean.intro.010', 'ocean-coral-relay': 'ocean.advanced.049',
};
/** Browser debug entry only; the caller gates this behind DEBUG and uses the isolated test archive. */
export function openOtherGardenPlaytest(storage: LocalStoragePort, name: string): boolean {
    const rescue = /^forest-rescue(?:-([123]))?$/.exec(name);
    if (rescue) {
        const source = FOREST_RESCUE_PREVIEW_CAMPAIGN, app = new LocalPlaySession(storage, source);
        const id = 'pet.intro.00' + (rescue[1] || '1');
        if (readStoredProfile(storage, source.saveKey!) === null) {
            const profile = app.snapshot(); profile.inventory = { hint: 9, hammer: 9, shuffle: 9 };
            profile.tutorial = { firstConnectionComplete: true }; storage.setItem(source.saveKey!, JSON.stringify(profile));
        }
        const current = new LocalPlaySession(storage, source);
        const active = current.snapshot().activeRun;
        const completedOldRules = active?.board.status !== 'ready' && active?.board.mechanic?.kind === 'forest-rescue'
            && active.board.mechanic.vines === undefined;
        if (active?.context.levelId !== id || completedOldRules) current.start(id);
        return true;
    }
    const challenge = /^(forest|ocean)-(normal|hard|trial)$/.exec(name);
    if (challenge) {
        const world = challenge[1] === 'forest' ? 'pet' : 'ocean', difficulty = challenge[2] as 'normal' | 'hard' | 'trial';
        const id = world + '.intro.201', app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN), p = app.snapshot();
        const current = p.otherGardens?.recipes[id];
        if (p.activeRun?.context.levelId === id && current?.candidate && (current.forestPlan || current.oceanPlan)?.difficulty === difficulty) return true;
        const family = world === 'pet' ? difficulty === 'normal' ? 'bridge-mushroom' : 'mushroom-gates-log'
            : difficulty === 'normal' ? 'reef-shell' : difficulty === 'hard' ? 'reef-shell-coral' : 'reef-tide-bubble';
        const c = chooseChallengeCandidate(world, difficulty, family, world === 'pet' ? 31 : 0, 201, []);
        if (!c) throw new Error('缺少乐园试玩验证关卡。');
        p.otherGardens ||= { version: 1, recipes: {} };
        for (let n = 1; n <= 200; n++) p.levels[`${world}.intro.${String(n).padStart(3, '0')}`] ||= { clears: 1, bestScore: 3000, bestStars: 2 };
        if (world === 'pet') {
            p.otherGardens.forestBridgeLearned = true; p.otherGardens.forestBridgePracticed = true; p.otherGardens.forestDevicesLearned = 15;
        }
        p.otherGardens.recipes[id] = { version: world === 'pet' ? 10 : 9, ordinal: 200, layout: 0, candidate: c.id, colorSeed: (201 ^ 0x51EED) >>> 0,
            ...(world === 'pet' ? { bridgeReady: true, featureReady: 15,
                forestPlan: { difficulty, route: c.route as ForestStagePlan['route'], symmetry: c.symmetry, pressure: c.pressure,
                    mechanics: c.family.split('-') as ForestMechanic[], ...(c.rescues ? { rescues: c.rescues } : {}) },
                variety: { state: selectForestVariety(undefined, 200, false).state } }
                : { oceanPlan: candidateOceanPlan(c), variety: { state: selectOceanVariety(undefined, 200, false).state } }) };
        p.activeRun = null; p.suspendedRuns = {}; delete p.initialBoard;
        p.wallet.coins = Math.max(1500, p.wallet.coins); p.inventory = { hint: 9, hammer: 9, shuffle: 9 };
        storage.setItem(PLAYTEST_CAMPAIGN.saveKey!, JSON.stringify(p));
        new LocalPlaySession(storage, PLAYTEST_CAMPAIGN).start(id); return true;
    }
    const id = Object.prototype.hasOwnProperty.call(entries, name) ? entries[name] : undefined;
    if (!id) return false;
    let app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN);
    if (readStoredProfile(storage, PLAYTEST_CAMPAIGN.saveKey!) === null) {
        const p = app.snapshot(); p.wallet.coins = 1500; p.inventory = { hint: 9, hammer: 9, shuffle: 9 };
        p.tutorial = { firstConnectionComplete: true };
        storage.setItem(PLAYTEST_CAMPAIGN.saveKey!, JSON.stringify(p)); app = new LocalPlaySession(storage, PLAYTEST_CAMPAIGN);
    }
    const active = app.snapshot().activeRun;
    const currentDefinition = PLAYTEST_CAMPAIGN.resolve(id, app.snapshot())!;
    if (active?.context.levelId !== id || !validateSnapshot(active.board, currentDefinition.board)) app.start(id);
    return true;
}
