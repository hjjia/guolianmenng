import { _decorator } from 'cc';
import { GrowthHubController } from './GrowthHubController';
const {ccclass}=_decorator;
/** Home and detail scenes share data/interaction rules while each native scene owns its UI. */
@ccclass('CampController')
export class CampController extends GrowthHubController {}
