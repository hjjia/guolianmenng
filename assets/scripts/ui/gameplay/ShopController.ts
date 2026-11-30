import { _decorator } from 'cc';
import { GrowthHubController } from './GrowthHubController';
const {ccclass}=_decorator;
/** Existing scene identity retained; presentation and transactions share the growth hub. */
@ccclass('ShopController')
export class ShopController extends GrowthHubController {}
