import { assetManager } from 'cc';
import type { AssetManager } from 'cc';

const imports = new Map<string, Promise<AssetManager.Bundle>>();
const preparing = new Map<string, Promise<AssetManager.Bundle>>();

/** Cocos registers bundle metadata before importing its scripts, and does not load its deps. */
function importBundle(name: string): Promise<AssetManager.Bundle> {
    const pending = imports.get(name);
    if (pending) return pending;
    const existing = assetManager.getBundle(name);
    if (existing) return Promise.resolve(existing);
    const ready = new Promise<AssetManager.Bundle>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Resource bundle timed out: ' + name)), 40000);
        assetManager.loadBundle(name, (error, bundle) => {
            clearTimeout(timeout);
            if (error || !bundle) reject(error || new Error('Resource bundle unavailable: ' + name));
            else resolve(bundle);
        });
    }).finally(() => imports.delete(name));
    imports.set(name, ready);
    return ready;
}

async function prepareBundle(name: string, parents: readonly string[]): Promise<AssetManager.Bundle> {
    if (parents.includes(name)) throw new Error('Circular resource bundle dependency: ' + [...parents, name].join(' → '));
    const bundle = await importBundle(name);
    await Promise.all(bundle.deps.map(dependency => prepareBundle(dependency, [...parents, name])));
    return bundle;
}

/** A failed dependency stays retryable even when Cocos has already registered the parent bundle. */
export function loadAssetBundle(name: string): Promise<AssetManager.Bundle> {
    let ready = preparing.get(name);
    if (!ready) {
        ready = prepareBundle(name, []).finally(() => preparing.delete(name));
        preparing.set(name, ready);
    }
    return ready;
}
