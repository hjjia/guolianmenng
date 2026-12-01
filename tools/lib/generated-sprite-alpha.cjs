/** Alpha-preserving runtime export cleanup for generated sprite masters. */
const sharp = require(process.env.SHARP_MODULE || '/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
/** Remove detached generation speckles without replacing the generated antialiased edges. */
async function clean(pipeline) {
    const { data, info } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width, height } = info, seen = new Uint8Array(width * height);
    for (let i = 0; i < seen.length; i++) if (data[i * 4 + 3] < 40) data[i * 4 + 3] = 0;
    for (let start = 0; start < seen.length; start++) {
        if (seen[start] || !data[start * 4 + 3]) continue;
        const pending = [start], component = []; seen[start] = 1;
        for (let cursor = 0; cursor < pending.length; cursor++) {
            const i = pending[cursor], x = i % width, y = Math.floor(i / width); component.push(i);
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy, n = ny * width + nx;
                if (nx < 0 || ny < 0 || nx >= width || ny >= height || seen[n] || !data[n * 4 + 3]) continue;
                seen[n] = 1; pending.push(n);
            }
        }
        if (component.length < 60) for (const i of component) data[i * 4 + 3] = 0;
    }
    return sharp(data, { raw: { width, height, channels: 4 } }).trim({ threshold: 10 }).png().toBuffer();
}

module.exports = { clean };
