export type LaunchLoginMethod = 'wechat' | 'phone' | 'development';
export interface LaunchAccountIdentity { id: string; displayName: string; }
/** The platform owns authorization, tokens and restoring its session. No simulated login is installed. */
export interface LaunchAccountProvider {
    readonly methods: readonly LaunchLoginMethod[];
    signIn(method: LaunchLoginMethod): Promise<LaunchAccountIdentity>;
    currentAccount?(): LaunchAccountIdentity | null;
}
let provider: LaunchAccountProvider | null = null;
export function installLaunchAccountProvider(value: LaunchAccountProvider | null): void { provider = value; }
export function launchAccountProvider(): LaunchAccountProvider | null { return provider; }
export function validLaunchIdentity(value: LaunchAccountIdentity): boolean {
    return !!value && typeof value.id === 'string' && !!value.id.trim()
        && typeof value.displayName === 'string' && !!value.displayName.trim();
}
