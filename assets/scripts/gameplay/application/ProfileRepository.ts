import type { LocalStoragePort } from './LocalPlaySession';
import type { LocalPlayProfile } from './LocalPlaySession';

export interface ProfileIssue { code: string; section: string; levelId?: string; }
export class ProfileReadError extends Error {
    constructor(readonly issue: ProfileIssue, readonly cause?: unknown) {
        super(`本地游玩档案无效，请保留原档案后处理。 [${issue.code}]`);
        this.name = 'ProfileReadError';
    }
}

/** A user may copy this small report; balances, inventory and full archive bytes are excluded. */
export function profileReadDiagnostic(error: unknown, raw: string | null): string {
    let profile: LocalPlayProfile | undefined;
    try { profile = raw === null ? undefined : JSON.parse(raw); } catch { /* Keep malformed bytes untouched. */ }
    const issue = error instanceof ProfileReadError ? error.issue : { code: 'S99', section: 'unexpected' };
    const text = (value: unknown): string | undefined => typeof value === 'string' ? value.slice(0, 100) : undefined;
    const cause = error instanceof ProfileReadError ? error.cause as { name?: unknown; message?: unknown; errMsg?: unknown } | undefined : undefined;
    const run = profile?.activeRun, id = typeof run?.context?.levelId === 'string' ? run.context.levelId.slice(0, 100) : undefined;
    const ref = id && (profile?.fruitCampaign?.recipes?.[id] || profile?.otherGardens?.recipes?.[id]);
    return JSON.stringify({ format: 'save-diagnostic-v1', code: text(issue.code), section: text(issue.section), levelId: text(issue.levelId), characters: raw?.length ?? null,
        schema: typeof profile?.schemaVersion === 'number' ? profile.schemaVersion : undefined,
        activeLevel: id, status: text(run?.board?.status), rules: text(run?.board?.rulesVersion),
        recipeVersion: ref && typeof ref.version === 'number' ? ref.version : undefined, candidate: ref && text(ref.candidate),
        hasFrozenOpening: !!profile?.initialBoard, hasSuspendedRuns: !!profile?.suspendedRuns,
        causeName: text(cause?.name), causeMessage: issue.section === 'json' ? undefined : text(cause?.errMsg || cause?.message),
        levelRecords: profile?.levels && typeof profile.levels === 'object' ? Object.keys(profile.levels).length : 0,
        stack: error instanceof Error ? error.stack?.slice(0, 1600) : typeof error });
}

/** WeChat's storage adapter returns an empty string for a missing key. */
export function readStoredProfile(storage: Pick<LocalStoragePort, 'getItem'>, key: string): string | null {
    let raw: string | null;
    try { raw = storage.getItem(key); }
    catch (error) { throw new ProfileReadError({ code: 'S01', section: 'storage-read' }, error); }
    if (raw !== null && typeof raw !== 'string') throw new ProfileReadError({ code: 'S01', section: 'storage-type' });
    return raw === '' ? null : raw;
}

/** The only writer of the local-play archive. Commands use the latest observed bytes. */
export class ProfileRepository {
    private staging = false;
    private staged: string | null = null;
    constructor(private readonly storage: LocalStoragePort, private readonly key: string) { }
    read(): string | null { return this.staging ? this.staged : readStoredProfile(this.storage, this.key); }
    stage<T>(action: () => T): { result: T; raw: string | null } {
        if (this.staging) throw new Error('已有正在提交的操作。');
        this.staged = this.read(); this.staging = true;
        try { const result = action(); return { result, raw: this.staged }; }
        finally { this.staging = false; this.staged = null; }
    }
    backupLegacy(raw: string): void {
        const key = this.key + '.before-features';
        if (readStoredProfile(this.storage, key) === null) this.storage.setItem(key, raw);
    }
    save(expected: string | null, value: unknown, backupSuffix?: string): string {
        const body = JSON.stringify(value);
        if (this.read() !== expected) throw new Error('档案已更新，请重新读取后重试。');
        if (expected !== null && backupSuffix) {
            const backupKey = this.key + '.' + backupSuffix;
            if (readStoredProfile(this.storage, backupKey) === null) this.storage.setItem(backupKey, expected);
        }
        if (this.staging) this.staged = body; else this.storage.setItem(this.key, body);
        return body;
    }
}
