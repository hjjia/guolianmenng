import { director, find, Label, Node, RichText, sys } from 'cc';
import '../../../assets/resources/i18n/zh';
import '../../../assets/resources/i18n/en';

export type SupportedLanguage = 'zh' | 'en';

const DEFAULT_LANGUAGE: SupportedLanguage = 'en';
const LANGUAGE_STORAGE_KEY = 'game-language';

export let _language: SupportedLanguage = DEFAULT_LANGUAGE;

export let ready: boolean = false;

/**
 * 初始化
 * @param language 
 */
export function normalizeLanguage(language?: string | null): SupportedLanguage {
    return language && language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

function getSavedLanguage(): SupportedLanguage | null {
    try {
        const language = sys.localStorage.getItem(LANGUAGE_STORAGE_KEY);
        return language ? normalizeLanguage(language) : null;
    } catch (error) {
        return null;
    }
}

function getLaunchLanguage(): SupportedLanguage | null {
    const globalScope = window as any;
    try {
        const requested = globalScope.wx?.getLaunchOptionsSync?.().query?.lang
            || new URLSearchParams(globalScope.location?.search || '').get('lang');
        if (requested && /^(zh|en)([-_].*)?$/i.test(requested)) return normalizeLanguage(requested);
    } catch (error) {
        // Launch options are unavailable on some platforms and in editor mode.
    }
    return null;
}

function getSystemLanguage(): SupportedLanguage {
    const globalScope = window as any;
    try {
        const platformLanguage = globalScope.wx?.getSystemInfoSync?.().language;
        if (platformLanguage) return normalizeLanguage(platformLanguage);
    } catch (error) {
        // Fall back to the Cocos/browser language below.
    }

    return normalizeLanguage((sys as any).language || globalScope.navigator?.language);
}

/** Initialize the locale. Saved user preference wins over the system locale. */
export function init(language?: string | null) {
    ready = true;
    _language = language
        ? normalizeLanguage(language)
        : (getLaunchLanguage() || getSavedLanguage() || getSystemLanguage());
    return _language;
}

export function getLanguage(): SupportedLanguage {
    return _language;
}

export function setLanguage(language: string, persist: boolean = true) {
    _language = normalizeLanguage(language);
    ready = true;
    if (persist) {
        try {
            sys.localStorage.setItem(LANGUAGE_STORAGE_KEY, _language);
        } catch (error) {
            // Storage may be unavailable in editor preview or privacy-restricted browsers.
        }
    }
    updateSceneRenderers();
    return _language;
}

/**
 * 翻译数据
 * @param key 
 * @param changeData 
 * @returns 
 */
export function t(key: string, changeData?: any) {
    const win: any = window;

    if (!key || !win.languages) {
        return key;
    }
    const searcher = key.split('.');

    const lookup = (language: SupportedLanguage) => {
        let data = win.languages[language];
        for (let i = 0; i < searcher.length; i++) {
            if (!data || typeof data !== 'object') return undefined;
            data = data[searcher[i]];
        }
        return data;
    };

    let data = lookup(_language);
    if (data === undefined || data === null) data = lookup(DEFAULT_LANGUAGE);
    if (data === undefined || data === null) data = lookup('zh');
    if (data === undefined || data === null) return key;
    if (changeData) {
        for (let j in changeData) {
            data = String(data).split('%{' + j + '}').join(changeData[j]);
        }
    }
    return String(data);
}

export function setLabel(root: Node, path: string, key: string, changeData?: any) {
    const label = find(path, root)?.getComponent(Label);
    if (label) label.string = t(key, changeData);
}

export function setRichText(root: Node, path: string, key: string, changeData?: any) {
    const richText = find(path, root)?.getComponent(RichText);
    if (richText) richText.string = `<color=#ffffff><u>${t(key, changeData)}</u></color>`;
}

export function updateSceneRenderers() { // very costly iterations
    const scene = director.getScene();
    if (!scene) return;
    const rootNodes = scene.children;
    // walk all nodes with localize label and update
    const allLocalizedLabels: any[] = [];
    const allLocalizedSprites: any[] = [];
    const allLocalizedMaterial: any[] = [];

    for (let i = 0; i < rootNodes.length; ++i) {
        let labels = rootNodes[i].getComponentsInChildren('LocalizedLabel');
        Array.prototype.push.apply(allLocalizedLabels, labels);

        let sprites = rootNodes[i].getComponentsInChildren('LocalizedSprite');
        Array.prototype.push.apply(allLocalizedSprites, sprites);

        let meshs = rootNodes[i].getComponentsInChildren('LocalizedMaterial');
        Array.prototype.push.apply(allLocalizedMaterial, meshs);
    }

    for (let i = 0; i < allLocalizedLabels.length; ++i) {
        let label = allLocalizedLabels[i];
        if (!label.node.active) continue;
        label.updateLabel();
    }
    // walk all nodes with localize sprite and update

    for (let i = 0; i < allLocalizedSprites.length; ++i) {
        let sprite = allLocalizedSprites[i];
        if (!sprite.node.active) continue;
        sprite.updateSprite();
    }

    for (let i = 0; i < allLocalizedMaterial.length; ++i) {
        let mesh = allLocalizedMaterial[i];
        if (!mesh.node.active) continue;
        mesh.updateMat();
    }
}

// 供插件查询当前语言使用
const win = window as any;
win._languageData = {
    get language() {
        return _language;
    },
    init(lang: string) {
        setLanguage(lang);
    },
    updateSceneRenderers() {
        updateSceneRenderers();
    },
};
