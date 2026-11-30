import { OCEAN_APPEARANCES } from '../../../themes/OceanAppearances';
import type { LocalLevel } from '../LocalLevelCatalog';
import type { OtherGardenRecipe } from '../OtherGardenCampaign';
import { oceanLevelV3 } from './OceanCampaignV3';

export function oceanLevelV4(base: LocalLevel, ref: OtherGardenRecipe): LocalLevel {
    const level = oceanLevelV3(base, { ...ref, version: 3 });
    const discovery = ref.variety?.discovery;
    const species = discovery && OCEAN_APPEARANCES.find(item => item.id === discovery.id);
    return {
        ...level,
        ...(ref.variety ? { piecePalette: { ...ref.variety.state.palette } } : {}),
        ...(species ? { title: { zh: species.name + '初见', en: 'Meet ' + species.english } } : {}),
    };
}
