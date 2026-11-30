interface PreviewStorage {
    readonly length: number;
    key(index: number): string | null;
    removeItem(key: string): void;
}

export function resetLocalPreview(storage: PreviewStorage, href: string): { href: string; removed: number; ticket: string; report?: string } | null {
    const url = new URL(href);
    if (url.searchParams.get('resetLocal') !== '1') return null;
    const ticket = url.searchParams.get('resetTicket') || '';
    let report: string | undefined;
    try {
        const target = new URL(url.searchParams.get('resetReport') || '');
        if (target.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(target.hostname)
            && target.pathname === '/reset-receipt') report = target.href;
    } catch {}
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (key?.startsWith('guolianmeng.')) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
    for (const key of ['resetLocal', 'resetTicket', 'resetReport', 'orchardTest', 'gardenTest']) url.searchParams.delete(key);
    return { href: url.href, removed: keys.length, ticket, ...(report ? { report } : {}) };
}
