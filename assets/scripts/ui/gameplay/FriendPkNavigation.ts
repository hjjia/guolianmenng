import { Node, sys } from 'cc';
import { LocalPlaySession } from '../../gameplay/application/LocalPlaySession';
import { activeCampaign } from '../../gameplay/levels/LocalLevelCatalog';
import { worldRouteFrontier, worldRouteLevelId } from '../../gameplay/levels/WorldRoutes';
import { enterBattle } from './BattleEntry';
import { loadPreferences } from './controllers/AdventurePreferences';
import { gameStorage } from './GameAccountRuntime';
import { returningGarden } from './MapPageModel';
import type { PkOpening } from '../../gameplay/application/FriendPkRules';
import { keepPkInvitation } from './FriendPkData';
import type { PkMatch, PkSource } from './FriendPkData';
import { loadAdventureScene, selectGardenMap, type AdventureScene } from './SceneNavigation';
import type { GardenMapController } from './GardenMapController';

export interface PkEntry {
    level: string;
    invite?: string;
    preview?: PkOpening;
    source?: PkSource;
    result?: PkMatch;
    owner?: string;
}
let origin: AdventureScene = 'GardenMap';
let garden = '';
let entry: PkEntry = { level: 'fruit.intro.001' };
let battle: { match: PkMatch; owner: string; delta: number } | undefined;

function rememberOrigin(parent: Node): void {
    const scene = parent.scene.name;
    garden = (parent.getComponent('GardenMapController') as GardenMapController | null)?.gardenId || '';
    origin = scene === 'Launch' || scene === 'Battle' ? scene : scene === 'AtlasMapV4' ? 'AtlasMap' : 'GardenMap';
}

export function openFriendPk(parent: Node, next: PkEntry): Promise<void> {
    return loadAdventureScene('FriendPk', () => {
        rememberOrigin(parent);
        entry = next;
    });
}

export function openPkInvitationMap(invite: string): Promise<void> {
    if (garden && origin === 'GardenMap') selectGardenMap(garden);
    return loadAdventureScene('GardenMap', () => keepPkInvitation(invite));
}

export function currentPkEntry(): PkEntry {
    return entry;
}
export function playCurrentGardenLevel(isCurrent: () => boolean): Promise<void> {
    const app = LocalPlaySession.browse(gameStorage(), activeCampaign());
    const profile = app.snapshot(), preferences = loadPreferences(sys.localStorage);
    const currentGarden = garden || returningGarden(preferences, profile);
    const level = worldRouteLevelId(currentGarden, worldRouteFrontier(currentGarden, profile));
    return enterBattle(app, preferences, level, true, isCurrent);
}
export function enterPkBattle(match: PkMatch, owner: string, delta: number, map?: Node): Promise<void> {
    return loadAdventureScene('Battle', () => {
        if (map) rememberOrigin(map);
        battle = { match, owner, delta };
    });
}
export function takePkBattle() {
    const next = battle;
    battle = undefined;
    return next;
}
export function returnToPk(level: string, result?: PkMatch, owner?: string): Promise<void> {
    return loadAdventureScene('FriendPk', () => {
        entry = { level, result, owner };
    });
}
export function leavePk(): Promise<void> {
    if (garden && origin === 'GardenMap') selectGardenMap(garden);
    return loadAdventureScene(origin);
}
