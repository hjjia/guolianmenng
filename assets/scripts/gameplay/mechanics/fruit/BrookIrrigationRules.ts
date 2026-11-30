import { cellId } from '../../model/BoardState';
import type { GardenMechanicRules } from '../MechanicTypes';
import { brookIrrigationHint } from './BrookIrrigationHints';
import type { BrookIrrigationDefinition, BrookIrrigationState } from './BrookIrrigationTypes';
import { brookNeighbors, brookWater, wateredTrees } from './BrookWater';

const watered = (state: BrookIrrigationState) => wateredTrees(state, brookWater(state.source, state.opened));

export const brookIrrigationRules: GardenMechanicRules<BrookIrrigationDefinition, BrookIrrigationState> = {
    hint: brookIrrigationHint,
    validateDefinition(level) {
        const definition = level.mechanic as BrookIrrigationDefinition;
        const validCells = new Set(Array.from({ length: level.rows * level.cols }, (_, i) =>
            cellId(Math.floor(i / level.cols), i % level.cols)));
        const inactive = new Set(level.inactiveCells);
        if (!Array.isArray(definition.channels) || !definition.channels.length || !Array.isArray(definition.trees)
            || !definition.trees.length || definition.trees.length > 2
            || definition.rocks !== undefined && !Array.isArray(definition.rocks)
            || level.rulesVersion !== 'local-v7' || level.freezeIce !== true || level.bridgeCells.length
            || level.covers?.some(c => c.kind && c.kind !== 'ice')) throw new Error('Invalid Blossom Brook terrain.');
        const fixtures = [definition.source, ...definition.trees, ...(definition.rocks || [])];
        const all = [...fixtures, ...definition.channels];
        if (new Set(all).size !== all.length || all.some(id => !validCells.has(id) || inactive.has(id))
            || fixtures.some(id => level.covers?.some(c => c.cell === id) || level.obstacles?.some(c => c.cell === id)
                || level.openingPieces?.some(c => c.cell === id))) throw new Error('Invalid Blossom Brook fixture or channel.');
        const wet = brookWater(definition.source, definition.channels);
        if (wet.size !== definition.channels.length + 1 || wateredTrees(definition, wet).length !== definition.trees.length
            || definition.trees.some(id => brookNeighbors(id).includes(definition.source)))
            throw new Error('Blossom Brook requires channels from the spring to every tree.');
    },
    create: definition => ({ ...definition, channels: [...definition.channels], trees: [...definition.trees],
        ...(definition.rocks ? { rocks: [...definition.rocks] } : {}), opened: [] }),
    validateState(value, definition): value is BrookIrrigationState {
        const state = value as BrookIrrigationState;
        return !!state && state.kind === definition.kind && state.source === definition.source
            && JSON.stringify(state.channels) === JSON.stringify(definition.channels)
            && JSON.stringify(state.trees) === JSON.stringify(definition.trees)
            && JSON.stringify(state.rocks) === JSON.stringify(definition.rocks)
            && Array.isArray(state.opened) && JSON.stringify(state.opened) === JSON.stringify(definition.channels.filter(id => state.opened.includes(id)));
    },
    validateBoard: board => board.mechanic?.kind === 'brook-irrigation' && board.mechanic.opened.every(id =>
        board.cells.some(cell => cell.id === id && cell.active && !cell.obstacle && !cell.cover && !cell.fixture)),
    placements: definition => [definition.source, ...definition.trees, ...(definition.rocks || [])].map(cell => ({ id: cell, cell })),
    openedCells: () => [], // Channel terrain was already active fruit terrain before opening.
    advance(board, cleared) {
        const state = board.mechanic;
        if (state?.kind !== 'brook-irrigation') throw new Error('Invalid Blossom Brook state.');
        const opened = new Set([...state.opened, ...cleared.filter(cell => cell.piece && !cell.cover).map(cell => cell.id)]);
        const next = state.channels.filter(id => opened.has(id));
        if (next.length === state.opened.length) return [];
        const before = new Set(watered(state));
        state.opened = next;
        return watered(state).filter(id => !before.has(id)).map(id => ({ id, from: 0, to: 1, required: 1, completed: true }));
    },
    complete: state => watered(state).length === state.trees.length,
};
