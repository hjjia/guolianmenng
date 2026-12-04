import type { AccountClient } from './client';

export interface NoticeWechat {
    requestSubscribeMessage?(options: { tmplIds: string[]; success(result: Record<string, string>): void; fail(): void }): void;
    login(options: { timeout: number; success(result: {code: string}): void; fail(): void }): void;
    getAccountInfoSync?(): { miniProgram?: { envVersion?: string } };
}

// Prepare before rendering the share action so the WeChat permission request
// runs inside its touch callback. Delivery identity comes from a fresh login code.
export async function preparePkNotice(wx: NoticeWechat | undefined, client: AccountClient, invite: string) {
    if (!wx?.requestSubscribeMessage) return undefined;
    const player = client.current()?.player.id;
    const path = '/friend-pk/' + encodeURIComponent(invite) + '/result-notification';
    const info = await client.request('GET', path) as { templateId?: string; registered: boolean };
    const id = info.templateId;
    if (!id || !player || info.registered) return undefined;
    let accepted = false, registered = false;
    return async function shareWithNotice(share: () => void): Promise<'shared' | 'registered' | 'retry'> {
        if (client.current()?.player.id !== player) throw Error('账号已变化，请重新打开挑战');
        if (!accepted && !registered) {
            accepted = await new Promise<boolean>(resolve => {
                try {
                    wx.requestSubscribeMessage!({ tmplIds: [id], success: result => resolve(result[id] === 'accept'), fail: () => resolve(false) });
                } catch { resolve(false); }
            });
        }
        if (client.current()?.player.id !== player) throw Error('账号已变化，请重新打开挑战');
        if (!accepted || registered) {
            share();
            return registered ? 'registered' : 'shared';
        }
        // Opening the share sheet can suspend the game immediately. Register
        // before handing control to WeChat so the host can leave after sharing.
        try {
            const code = await new Promise<string>((resolve, reject) => wx.login({
                timeout: 8000, success: r => r.code ? resolve(r.code) : reject(Error('missing_code')), fail: () => reject(Error('wechat_login_failed'))
            }));
            if (client.current()?.player.id === player) {
                const version = wx.getAccountInfoSync?.().miniProgram?.envVersion;
                const edition = version === 'trial' ? 'trial' : version === 'develop' ? 'developer' : 'formal';
                await client.request('POST', path, { code, edition, templateId: id });
                registered = true;
            }
        } catch {
            // Keep the accepted choice on this invitation so a retry only repeats registration.
        }
        if (client.current()?.player.id !== player) throw Error('账号已变化，请重新打开挑战');
        share();
        return registered ? 'registered' : 'retry';
    };
}

// The same launch field is used by invitation shares and subscription cards.
// GET /friend-pk/:id still determines whether the signed-in player can see the report.
export function pkLaunchTarget(options?: { query?: Record<string, string> }): string {
    const id = options?.query?.friendPk;
    return typeof id === 'string' && /^(?:pk|duel)_[a-zA-Z0-9_-]{8,90}$/.test(id) ? id : '';
}
