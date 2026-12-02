import { AccountClient } from './client';
import { AccountError } from './types';

export interface StateSnapshot<Profile, Run> {
    exists: boolean; game_id: string; player_id: string; profile: Profile | null;
    runs: Record<string, Run>; current_run: string; version: number; rules_version: string; command_contract?: string;
    write_generation: number; device_id: string; result?: unknown; updated_at: string | null;
}
export interface StateOperation {
    operation_id: string; expected_version: number; write_generation: number; rules_version: string;
    command: { name: string; args: unknown[]; summary?: unknown; before?: unknown; attemptId?: string; beforeAttemptId?: string };
}
export interface StateOpen {
    device_id: string; expected_generation: number; take_over: boolean;
    migration: { operation_id: string; source_version: string; checksum: string; profile?: unknown; runs?: Record<string, unknown>; current_run?: string };
}

/** Games own projections and commands; credentials and session rotation remain in AccountClient. */
export class GameStateClient<Profile, Run> {
    constructor(readonly account: AccountClient) { }
    private validate(value: StateSnapshot<Profile, Run>): StateSnapshot<Profile, Run> {
        const player = this.account.current()?.player;
        if (!value || !player || value.game_id !== player.game_id || value.player_id !== player.id || typeof value.exists !== 'boolean'
            || !Number.isSafeInteger(value.version) || value.version < 0 || !Number.isSafeInteger(value.write_generation) || value.write_generation < 0
            || typeof value.rules_version !== 'string' || !/^[a-f0-9]{64}$/.test(value.rules_version)
            || value.exists && (!value.profile || !value.runs || value.version < 1 || value.write_generation < 1)) throw new AccountError('invalid_state_response');
        return value;
    }
    async read(): Promise<StateSnapshot<Profile, Run>> { return this.validate(await this.account.request('GET', '/state') as StateSnapshot<Profile, Run>); }
    async open(input: StateOpen): Promise<StateSnapshot<Profile, Run>> { return this.validate(await this.account.request('POST', '/state/open', input) as StateSnapshot<Profile, Run>); }
    async execute(input: StateOperation): Promise<StateSnapshot<Profile, Run>> { return this.validate(await this.account.request('POST', '/state/commands', input) as StateSnapshot<Profile, Run>); }
    async operation(id: string): Promise<StateSnapshot<Profile, Run>> {
        if (!/^[A-Za-z0-9_-]{12,96}$/.test(id)) throw new AccountError('invalid_operation_id');
        return this.validate(await this.account.request('GET', '/state/operations/' + id) as StateSnapshot<Profile, Run>);
    }
}

/** IDs provide uniqueness; authentication always uses the server-issued session. */
export function operationID(): string {
    const bytes = new Uint8Array(16);
    const crypto = (globalThis as unknown as { crypto?: { getRandomValues?(value: Uint8Array): Uint8Array } }).crypto;
    if (crypto?.getRandomValues) crypto.getRandomValues(bytes); else for (let i=0;i<bytes.length;i++) bytes[i]=Math.floor(Math.random()*256);
    return Array.from(bytes, byte => byte.toString(16).padStart(2,'0')).join('');
}
