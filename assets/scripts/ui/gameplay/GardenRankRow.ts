import { _decorator, Component, Label, Node, sys } from 'cc';
import { isAvatarId } from '../../gameplay/application/GardenWorkshop';
import type { GardenRankEntry, RankMetric } from './GardenRankingData';
import { playerDisplayProfile } from './PlayerIdentity';
import { PlayerPortraitView } from './PlayerPortraitView';
import { loadPreferences } from './controllers/AdventurePreferences';
const { ccclass, property } = _decorator;

@ccclass('GardenRankRow')
export class GardenRankRow extends Component {
    @property(Label) place: Label = null!;
    @property(Label) nickname: Label = null!;
    @property([Node]) medals: Node[] = [];
    @property(Label) score: Label = null!;
    @property(PlayerPortraitView) photo: PlayerPortraitView = null!;
    @property(Node) highlight: Node = null!;

    show(entry: GardenRankEntry | null, metric: RankMetric, loaded = true): void {
        const own = !entry || entry.self;
        this.highlight.active = own;
        this.place.string = entry ? String(entry.rank) : loaded ? '未上榜' : '—';
        this.medals.forEach((medal, index) => { medal.active = entry?.rank === index + 1; });
        this.score.string = entry ? (metric === 'stars' ? entry.stars + ' 星' : entry.cleared_levels + ' 关') : '—';
        if (own) {
            const prefs = loadPreferences(sys.localStorage);
            this.nickname.string = playerDisplayProfile()?.display_name || entry?.name || (prefs.language === 'en' ? 'Explorer' : '果园旅人');
            this.photo.show(prefs.avatar, prefs.avatarFrame);
        } else {
            this.nickname.string = entry.name;
            this.photo.showPublic(isAvatarId(entry.costume) ? entry.costume : 'boy', entry.avatar_url);
        }
    }
}
