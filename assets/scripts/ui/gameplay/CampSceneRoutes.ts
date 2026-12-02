/** Physical scenes share one camp preference/history namespace. */
export const CAMP_SCENE_PAGES = {
    CampWorkshop: 'workshop', CampCollection: 'collection',
    CampGifts: 'gifts', CampMilestones: 'milestones', CampServices: 'services',
} as const;
export type CampScene = keyof typeof CAMP_SCENE_PAGES;
export type CampScenePage = typeof CAMP_SCENE_PAGES[CampScene];
export const CAMP_SCENE_BUNDLE = 'camp-scenes';
export function campPageForScene(scene: string): CampScenePage | undefined {
    return Object.prototype.hasOwnProperty.call(CAMP_SCENE_PAGES, scene) ? CAMP_SCENE_PAGES[scene as CampScene] : undefined;
}
export function campSceneForPage(page?: string): CampScene {
    if (!page || page === 'camp') return 'CampCollection';
    return (Object.keys(CAMP_SCENE_PAGES) as CampScene[]).find(scene => CAMP_SCENE_PAGES[scene] === page) || 'CampServices';
}
