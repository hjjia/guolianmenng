import type { GardenMechanicDefinition, GardenMechanicRules, GardenMechanicState } from './MechanicTypes';
import { forestRescueRules } from './forest/ForestRescueRules';
import { oceanDeliveryRules } from './ocean/OceanDeliveryRules';
import { fruitGrowthRules } from './fruit/FruitGrowthRules';
import { brookIrrigationRules } from './fruit/BrookIrrigationRules';

type Registry = { [Kind in GardenMechanicDefinition['kind']]: GardenMechanicRules<
    Extract<GardenMechanicDefinition, { kind: Kind }>, Extract<GardenMechanicState, { kind: Kind }>> };
const rules: Registry = { 'fruit-growth': fruitGrowthRules, 'brook-irrigation': brookIrrigationRules, 'forest-rescue': forestRescueRules, 'ocean-delivery': oceanDeliveryRules };

/** Explicit dispatch keeps garden algorithms out of the shared turn state machine. */
export function gardenMechanic(kind: unknown): GardenMechanicRules | undefined {
    return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(rules, kind)
        // The registry enforces each definition/state pair. Dispatch and snapshot validation check the same kind.
        ? rules[kind as GardenMechanicDefinition['kind']] as GardenMechanicRules : undefined;
}
