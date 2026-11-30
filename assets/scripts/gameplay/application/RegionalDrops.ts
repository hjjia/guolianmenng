import { REGIONAL_MATERIALS } from './GrowthCatalog';
import type { GrowthWorld, RegionalMaterialId } from './GrowthCatalog';

/** First sixty route positions introduce each material; later positions cycle without retry randomness. */
export function regionalDrop(world: GrowthWorld, number: number) {
    if (!Number.isSafeInteger(number) || number < 1) throw new Error('无效的物资关号。');
    const materials = REGIONAL_MATERIALS.filter(material => material.world === world);
    const index = number <= 60 ? Math.floor((number - 1) / 20) : (number - 61) % 3;
    return materials[index];
}
export function nextRegionalDrop(world: GrowthWorld, material: RegionalMaterialId, from: number): number {
    if (!REGIONAL_MATERIALS.some(item => item.world === world && item.id === material)) throw new Error('物资不属于这个大园。');
    let number = from;
    while (regionalDrop(world, number).id !== material) number++;
    return number;
}
