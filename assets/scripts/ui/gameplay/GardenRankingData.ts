import { gameAccount, authenticateGameAccount } from './GameAccountRuntime';
import type { ThemeId } from '../../themes/ThemeCatalog';

export type RankGarden = Extract<ThemeId, 'fruit' | 'pet' | 'ocean'>;
export type RankMetric = 'stars' | 'clears';
export interface GardenRankEntry { rank: number; stars: number; cleared_levels: number; name: string; avatar_url: string; costume: string; self: boolean; }
export interface GardenRankBoard { metric: RankMetric; entries: GardenRankEntry[]; mine: GardenRankEntry | null; }

async function rankRequest(garden: RankGarden, request: { metric: RankMetric } | { action: 'viewed' | 'return' }): Promise<unknown> {
    const account = await authenticateGameAccount().catch(error => {
        const cached = gameAccount();
        if (cached?.client.hasCredentials()) return cached;
        throw error;
    });
    const player = account.client.current()?.player.id;
    const path = '/garden-rankings/' + garden;
    const result = 'action' in request ? await account.client.request('POST', path + '/reminder', request)
        : await account.client.request('GET', path + '/boards/' + request.metric);
    if (!player || player !== account.client.current()?.player.id) throw new Error('账号已变化');
    return result;
}
export async function gardenRanking(garden: RankGarden, metric: RankMetric): Promise<GardenRankBoard> {
    const board = await rankRequest(garden, { metric }) as GardenRankBoard;
    if (!Array.isArray(board?.entries) || board.mine === undefined || board.metric !== metric) throw new Error('排行榜数据暂不可用');
    return board;
}
export async function rankNotice(garden: RankGarden, action: 'viewed' | 'return') {
    return await rankRequest(garden, { action }) as { kind: '' | 'rise' | 'first'; rank: number; gain: number };
}
