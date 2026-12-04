import { preparePkNotice, pkLaunchTarget, type NoticeWechat } from '../../gameplay/platform/gameapi/subscriptions';
import type { PkOpening, PkScore, PkTool } from '../../gameplay/application/FriendPkRules';
import { FRIEND_PK_VERSION } from '../../gameplay/application/FriendPkVersion';
import { authenticateGameAccount, gameSyncStatus, refreshGameAccountAfterPk } from './GameAccountRuntime';

export type PkStatus = 'draft' | 'uncleared' | 'open' | 'playing' | 'finished' | 'expired' | 'forfeit';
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
interface WechatShare extends NoticeWechat {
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
        const id = pkLaunchTarget(options);
        if (id) {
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
export function pendingPkInvitation(): string {
    return pending;
}

// During a scene switch a newer onShow may already have replaced the invitation.
export function keepPkInvitation(id: string): void {
    pending ||= id;
}

export function takePkInvitation(): string {
    const id = pending;
    pending = '';
    return id;
}
export function usesPkWechatShare(): boolean { return typeof wx()?.shareAppMessage === 'function'; }
export async function pkNotice(match: PkMatch, owner: string) {
    if (!wx()?.requestSubscribeMessage || match.role !== 'host') return undefined;
    const {client} = await authenticateGameAccount();
    if (client.current()?.player.id !== owner) return undefined;
    return preparePkNotice(wx(), client, match.id);
}
function publicInvite(match: PkMatch): string {
    if (!match.inviteId) return match.id;
    return match.targeted || match.now >= match.inviteUntil ? '' : match.inviteId;
}
export function pkShareCard(match: PkMatch, imageUrl: string) {
    const level = Number(match.level.split('.').pop());
    const target = publicInvite(match);
    const points = match.hostResult?.score;
    const title = match.inviteId ? '第'+level+'关同盘对决，'+(match.winner === 'draw' ? '这次打成了平手！' : (match.winner === 'host' ? match.host.name : match.guest?.name || '好友')+'胜出！')
        : points ? '第'+level+'关我拿了'+points+'分，同一盘你能超我吗？' : '第'+level+'关，同一盘棋，你能赢我吗？';
    return { title, query: target ? 'friendPk=' + encodeURIComponent(target) : '', imageUrl };
}
function browserInvitation(match: PkMatch) {
    const url = new URL(location.href);
    const target = publicInvite(match);
    if (target) url.searchParams.set('friendPk', target);
    else url.searchParams.delete('friendPk');
    return { title: pkShareCard(match, '').title, url: url.href };
}
export function canSendPk(match: PkMatch): boolean {
    if (usesPkWechatShare()) return true;
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare(browserInvitation(match)));
}
export function sendPkToWechat(match: PkMatch, imageUrl: string): void {
    const host = wx();
    if (!host?.shareAppMessage || !imageUrl) throw Error('棋盘邀请尚未就绪，请重试');
    host.shareAppMessage(pkShareCard(match, imageUrl));
}
export async function sharePk(match: PkMatch, imageUrl: string): Promise<void> {
    const host = wx();
    if (host?.shareAppMessage) {
        sendPkToWechat(match, imageUrl);
        return;
    }
    try {
        await navigator.share(browserInvitation(match));
    } catch (error) {
        if ((error as { name?: string })?.name !== 'AbortError') throw Error('分享面板暂时无法打开，请重试');
    }
}
export function pkMessage(error: unknown): string {
    const code = (error as { code?: string })?.code;
    const messages: Record<string, string> = {
        pk_sync: '本局正在同步，请稍后重试',
        pk_win_required: '通关后可邀请好友挑战这盘',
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
