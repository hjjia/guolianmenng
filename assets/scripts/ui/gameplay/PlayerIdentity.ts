import { game, sys } from 'cc';
import { portraitChoiceKey } from './controllers/AdventurePreferences';
import type { DisplayProfile } from '../../gameplay/platform/gameapi/types';
import { gameAccount, PLAYER_IDENTITY_CHANGED } from './GameAccountRuntime';

export function playerDisplayProfile(): DisplayProfile | undefined {
    return gameAccount()?.client.current()?.profile;
}

export function wechatDisplayProfile(): DisplayProfile | undefined {
    const profile = playerDisplayProfile();
    return profile?.source === 'wechat' ? profile : undefined;
}

export function usesWechatPortrait(profile = wechatDisplayProfile()): boolean {
    return !!profile && sys.localStorage.getItem(portraitChoiceKey(profile)) !== 'costume';
}

/** The display choice belongs to this account. The earned equipment stays in its normal inventory. */
export function choosePortraitSource(source: 'wechat' | 'costume', profile = wechatDisplayProfile()): void {
    if (!profile) return;
    const current = wechatDisplayProfile();
    if (current?.player_id !== profile.player_id || current.game_id !== profile.game_id) return;
    sys.localStorage.setItem(portraitChoiceKey(profile), source);
    game.emit(PLAYER_IDENTITY_CHANGED);
}

/** Fit the small map badge without splitting emoji sequences. The journey page shows the original name. */
export function mapPlayerName(name: string): string {
    const glyphs = Array.from(name);
    const limit = 6;
    if (glyphs.length <= limit) return name;
    type Segmenter = new () => { segment(value: string): Iterable<{ segment: string }> };
    const segments = typeof Intl !== 'undefined' && (Intl as unknown as { Segmenter?: Segmenter }).Segmenter;
    if (segments) {
        const parts = Array.from(new segments().segment(name), s => s.segment);
        return parts.length > limit ? parts.slice(0, limit - 1).join('') + '…' : name;
    }
    const parts: string[] = [];
    for (const glyph of glyphs) {
        const tail = parts.length - 1, code = glyph.codePointAt(0)!;
        const modifier = /[\u0300-\u036f\u200d\ufe00-\ufe0f\u20e3]/.test(glyph) || (code >= 0x1f3fb && code <= 0x1f3ff);
        const flagPair = code >= 0x1f1e6 && code <= 0x1f1ff && tail >= 0 && Array.from(parts[tail]).length === 1
            && parts[tail].codePointAt(0)! >= 0x1f1e6 && parts[tail].codePointAt(0)! <= 0x1f1ff;
        if (tail >= 0 && (modifier || parts[tail].endsWith('\u200d') || flagPair)) parts[tail] += glyph;
        else parts.push(glyph);
    }
    return parts.length > limit ? parts.slice(0, limit - 1).join('') + '…' : name;
}
