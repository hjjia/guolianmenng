import { EXCLUSIVE_AVATARS, MATERIALS } from './GardenWorkshop';
import type { AvatarId, MaterialId } from './GardenWorkshop';
import type { LocalPlayProfile } from './LocalPlaySession';
import type { InventoryId } from './FeatureEconomy';
import { COLLECTION_AVATARS } from './GrowthCatalog';

export type BackpackCategory = 'avatars' | 'tools' | 'materials';
export type StarterAvatar = 'boy' | 'girl';
interface ItemInfo { id: string; name: { zh: string; en: string }; description: { zh: string; en: string }; }
export interface AvatarItem extends ItemInfo { category: 'avatars'; avatar: AvatarId; quantity: 1; equipped: boolean; source: 'starter' | 'orchard' | 'forest' | 'ocean'; }
export interface ToolItem extends ItemInfo { category: 'tools'; tool: InventoryId; quantity: number; equipped: false; }
export interface MaterialItem extends ItemInfo { category: 'materials'; material: MaterialId; quantity: number; equipped: false; }
export type BackpackItem = AvatarItem | ToolItem | MaterialItem;

const avatars: readonly (ItemInfo & { avatar: StarterAvatar })[] = [
    { id: 'avatar.boy', avatar: 'boy', name: { zh: '男孩', en: 'Boy' }, description: { zh: '陪伴你探索三园的旅人头像。', en: 'A companion for your adventures across the gardens.' } },
    { id: 'avatar.girl', avatar: 'girl', name: { zh: '女孩', en: 'Girl' }, description: { zh: '陪伴你探索三园的旅人头像。', en: 'A companion for your adventures across the gardens.' } },
];
const tools: readonly (ItemInfo & { tool: InventoryId })[] = [
    { id: 'tool.hint', tool: 'hint', name: { zh: '换位手套', en: 'Swap Glove' }, description: { zh: '通关三个主线关后，可交换两颗相邻棋子，不消耗步数。', en: 'After three main clears, swap two neighboring pieces without spending a move.' } },
    { id: 'tool.hammer', tool: 'hammer', name: { zh: '探索锤子', en: 'Hammer' }, description: { zh: '在关卡中选择一格，敲除其中的棋子。', en: 'Removes a piece from a cell you choose during a level.' } },
    { id: 'tool.shuffle', tool: 'shuffle', name: { zh: '重新排列', en: 'Shuffle' }, description: { zh: '在关卡中重新排列棋子，寻找新的连线。', en: 'Rearranges the pieces to create new connections during a level.' } },
];

/** A read-only collection. Ownership and quantities come from their existing sources. */
export function backpackItems(profile: LocalPlayProfile, avatar: AvatarId): BackpackItem[] {
    return [
        ...MATERIALS.filter(m => profile.materials && (m.id === 'fruitDew' || profile.materials[m.id] !== undefined))
            .map(m => ({ ...m, id: 'material.' + m.id, category: 'materials' as const, material: m.id,
                quantity: profile.materials![m.id] || 0, equipped: false as const })),
        ...avatars.map(item => ({ ...item, category: 'avatars' as const, quantity: 1 as const, equipped: item.avatar === avatar, source: 'starter' as const })),
        ...EXCLUSIVE_AVATARS.filter(item => profile.workshop?.ownedAvatars.includes(item.id)).map(item => ({ ...item, id: 'avatar.' + item.id,
            category: 'avatars' as const, avatar: item.id, quantity: 1 as const, equipped: item.id === avatar, source: (COLLECTION_AVATARS.find(a=>a.id===item.id)?.world==='world.ocean'||item.id.startsWith('ocean-'))?'ocean' as const:(COLLECTION_AVATARS.find(a=>a.id===item.id)?.world==='world.pet'||item.id.startsWith('forest-')) ? 'forest' as const : 'orchard' as const })),
        ...tools.filter(item => profile.inventory[item.tool] > 0)
            .map(item => ({ ...item, category: 'tools' as const, quantity: profile.inventory[item.tool], equipped: false as const })),
    ];
}
