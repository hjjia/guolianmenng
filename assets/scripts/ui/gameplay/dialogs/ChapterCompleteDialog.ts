import { recommendedLevel } from '../../../gameplay/levels/LocalLevelCatalog';
import { gardenWorld, gardenDistrict, districtClears } from '../../../gameplay/levels/WorldCatalog';
import type { BattleDialogContext } from './DialogContext';
export class ChapterCompleteDialog {
    constructor(private readonly host: BattleDialogContext) { }
    show(): void {
        const panel = this.host.openDialog('chapter', 740), ui = this.host.dialogs.content;
        const profile = this.host.app.snapshot(), district = gardenDistrict(this.host.level.chapterId);
        this.host.dialogs.title(panel, 'ChapterDoneTitle', this.host.t('districtComplete'));
        const stars = district.levelIds.reduce((n, id) => n + (profile.levels[id]?.bestStars || 0), 0);
        ui.text('DistrictName', district.name[this.host.preferences.language]);
        ui.text('DistrictProgress', this.host.t('gardenProgress', { n: districtClears(district, profile.levels), stars, total: district.levelIds.length, maxStars: district.levelIds.length * 3 }));
        const next = recommendedLevel(profile.levels, id => this.host.app.canEnter(id),undefined,false,profile);
        const world = gardenWorld(next.worldId), nextDistrict = gardenDistrict(next.chapterId);
        ui.text('DestinationHeading', this.host.t('newDestination'));
        ui.text('DestinationName', `${world.name[this.host.preferences.language]} · ${nextDistrict.name[this.host.preferences.language]}`);
        ui.button('NextGarden', this.host.t('exploreGarden', { name: world.name[this.host.preferences.language] }), () => { void this.host.returnToMap(world.id); }, 'ExploreNextGarden');
        ui.button('WorldMap', this.host.t('worldAtlas'), () => { void this.host.returnToMap(null); }, 'ReviewChapter');
    }
}
