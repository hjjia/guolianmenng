import type { PkOpening, PkScore, PkTool } from '../../gameplay/application/FriendPkRules';
import { FRIEND_PK_VERSION } from '../../gameplay/application/FriendPkVersion';
import { authenticateGameAccount, gameSyncStatus, refreshGameAccountAfterPk } from './GameAccountRuntime';

export type PkStatus = 'draft' | 'open' | 'playing' | 'finished' | 'expired' | 'forfeit';
export interface PkBalance {
    coins: number;
    inventory: Record<PkTool, number>;
}
export interface PkMatch {
    inviteId?: string;
    acceptedCount?: number;
    targeted?: boolean;
    otherDevice?: boolean;
    id: string;
    rules: string;
    level: string;
    role: 'host' | 'guest' | 'visitor';
    status: PkStatus;
    host: { name: string; avatar: string };
    guest?: { name: string; avatar: string };
    winner?: 'host' | 'guest' | 'draw';
    hostResult?: PkScore;
    guestResult?: PkScore;
    opening?: PkOpening;
    preview?: PkOpening;
    balance?: PkBalance;
    now: number;
    inviteUntil: number;
    playUntil: number;
}
export interface PkSource {
    level: string;
    seed?: number;
    definition?: PkOpening['definition'];
    run?: string;
    rematch?: string;
}
export async function pkRequest<T>(path: string, body?: unknown, expectedPlayer?: string): Promise<T> {
    const account = await authenticateGameAccount(),
        player = account.client.current()?.player.id;
    if (!player || (expectedPlayer && expectedPlayer !== player)) throw Error('账号已变化，请重新打开挑战');
    if (body && (path.endsWith('/actions') || !path) && gameSyncStatus().pending)
        throw Error('主线进度正在同步，请稍后重试');
    const result = await account.client.request(body === undefined ? 'GET' : 'POST', '/friend-pk' + path, body);
    if (account.client.current()?.player.id !== player) throw Error('账号已变化，请重新打开挑战');
    if (path.endsWith('/actions') && (body as { action: string }).action !== 'extra') await refreshGameAccountAfterPk();
    return result as T;
}
export function createPk(input: PkSource, key: string, owner: string): Promise<PkMatch> {
    return pkRequest('', { ...input, key, rules: FRIEND_PK_VERSION }, owner);
}
interface ShareOptions {
    query?: Record<string, string>;
}
interface WechatShare {
    getLaunchOptionsSync?(): ShareOptions;
    onShow?(cb: (options: ShareOptions) => void): void;
    shareAppMessage?(card: { title: string; query: string }): void;
}
const wx = (): WechatShare | undefined => (globalThis as unknown as { wx?: WechatShare }).wx;
let installed = false,
    pending = '',
    listener: (() => void) | undefined;
export function installPkInvitations(): void {
    if (installed) return;
    installed = true;
    const received = (options?: ShareOptions) => {
        const id = options?.query?.friendPk;
        if (id && /^pk_[a-zA-Z0-9_-]{8,90}$/.test(id)) {
            pending = id;
            listener?.();
        }
    };
    if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) {
        received({ query: { friendPk: new URL(location.href).searchParams.get('friendPk') || '' } });
    }
    received(wx()?.getLaunchOptionsSync?.());
    wx()?.onShow?.(received);
}
export function observePkInvitations(callback: () => void): () => void {
    listener = callback;
    return () => {
        if (listener === callback) listener = undefined;
    };
}
export function takePkInvitation(): string {
    const id = pending;
    pending = '';
    return id;
}
export function usesPkWechatShare(): boolean { return typeof wx()?.shareAppMessage === 'function'; }
export function pkShareCard(match: PkMatch, imageUrl: string) {
    return { title: '这盘你会怎么连？来挑战我吧', query: 'friendPk=' + encodeURIComponent(match.id), imageUrl };
}
export async function sharePk(match: PkMatch, imageUrl: string): Promise<string> {
    const host = wx();
    if (host?.shareAppMessage) {
        if (!imageUrl) throw Error('棋盘图片尚未准备好，请重试');
        host.shareAppMessage(pkShareCard(match, imageUrl));
        return '';
    }
    const url = new URL(location.href);
    url.searchParams.set('friendPk', match.id);
    try {
        await navigator.clipboard.writeText(url.href);
        return '邀请链接已复制';
    } catch {
        window.prompt('复制这场挑战的链接', url.href);
        return '';
    }
}
export function pkMessage(error: unknown): string {
    const code = (error as { code?: string })?.code;
    const messages: Record<string, string> = {
        pk_sync: '本局正在同步，请稍后重试',
        pk_version: '请更新游戏后再挑战',
        pk_opening_changed: '这盘使用旧版棋盘，可以从活动页发起新局',
        pk_profile: '请先授权微信头像和昵称',
        pk_balance: '道具或金币不足',
        pk_unavailable: '邀请未开放或已结束',
        pk_ended: '本次挑战已结束',
        pk_device: '请回到开局设备继续挑战',
        pk_writer: '请在开局设备同步游戏进度后重试',
        pk_receipts: '棋盘和道具记录尚未对齐，请在原设备继续',
        not_found: '挑战暂未开放或邀请已失效',
        forbidden: '当前账号无法接招'
    };
    return code
        ? messages[code] || '暂时无法同步，请检查网络后重试'
        : error instanceof Error
          ? error.message
          : '操作失败，请重试';
}
