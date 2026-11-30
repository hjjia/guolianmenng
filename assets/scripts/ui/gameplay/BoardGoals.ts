import { BoardState } from '../../gameplay/model/BoardState';
import { GameplayTheme, GameplayUIArt } from './GameplayAssets';
import { mechanicPresentation } from './mechanics/GardenMechanicPresentation';
import type { MechanicGoal } from './mechanics/GardenMechanicPresentation';

/** Every battle surface presents the same independent collection and blocker goals. */
export function boardGoals(board: BoardState, theme: GameplayTheme, art: GameplayUIArt): MechanicGoal[] {
    const goals: MechanicGoal[] = board.objectives.map(goal =>
        ({ id: goal.kind, icon: theme.pieces[goal.kind].normal, remaining: goal.remaining }));
    if (board.crateObjective) goals.push({ id: 'crate', icon: board.mechanic?.kind === 'ocean-delivery' ? art.oceanReefOne! : art.crate, remaining: board.crateObjective.remaining });
    if (board.iceObjective) goals.push({ id: board.mechanic?.kind === 'ocean-delivery' ? 'shell' : 'ice', icon: board.mechanic?.kind === 'ocean-delivery' ? art.oceanShellOne! : art.frostReinforced || art.frost, remaining: board.iceObjective.remaining });
    const presentation = mechanicPresentation(board.mechanic?.kind);
    if (presentation) goals.push(...presentation.goals(board, art, theme));
    if (theme.definition.id === 'fruit' && board.bridgeRequired && (board.objectives.length === 0 || board.freezeIce))
        goals.push({ id: 'bridge', icon: art.bridge, remaining: Number(!board.bridge.activated) });
    if (!presentation && !goals.length && board.bridgeRequired) goals.push({ id: 'bridge', icon: art.bridge, remaining: Number(!board.bridge.activated) });
    return goals;
}
