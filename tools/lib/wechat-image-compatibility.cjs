const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const isPng = bytes => bytes.subarray(0, pngSignature.length).equals(pngSignature);
const isWebp = bytes => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';

function compressPng(encoder, bytes) {
    let output;
    try {
        output = execFileSync(encoder, ['-quiet', '-lossless', '-m', '6', '-q', '100', '-exact',
            '-metadata', 'icc', '-o', '-', '--', '-'], { input: bytes, maxBuffer: 2 * bytes.length + 65536 });
    } catch (error) {
        if (error.code === 'ENOENT') throw Error('安装 cwebp（macOS 可用 brew install webp）后再构建微信资源包。', { cause: error });
        throw error;
    }
    if (!isWebp(output)) throw Error('cwebp did not produce a WebP image');
    return output;
}

// WeChat accepts .png native filenames and decodes WebP bytes by signature.
// Adapt Cocos' format index (4 = WebP, 0 = PNG) and compress exported PNG textures
// under the same filename. Boot branding and other non-Cocos images keep their format.
function prepareWechatImages(directory, encoder = 'cwebp') {
    const webps = [], pngs = [];
    function walk(folder) {
        for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
            const file = path.join(folder, entry.name);
            if (entry.isDirectory()) walk(file);
            else if (entry.name.endsWith('.webp')) webps.push(file);
            else if (entry.name.endsWith('.png') && file.includes(path.sep + 'native' + path.sep)) pngs.push(file);
        }
    }
    walk(directory);
    const changes = webps.map(file => {
        if (!file.includes(path.sep + 'native' + path.sep)) throw Error('Unexpected WeChat image path: ' + file);
        const target = file.replace(/\.webp$/, '.png');
        if (fs.existsSync(target)) throw Error('WeChat image filename collision: ' + target);
        const assetFile = file.replace(path.sep + 'native' + path.sep, path.sep + 'import' + path.sep).replace(/\.webp$/, '.json');
        const asset = JSON.parse(fs.readFileSync(assetFile, 'utf8'));
        if (asset[3]?.length !== 1 || asset[3][0] !== 'cc.ImageAsset' || asset[5]?.[0]?.fmt !== '4') {
            throw Error('Unsupported Cocos ImageAsset layout: ' + assetFile);
        }
        const bytes = fs.readFileSync(file);
        // The texture importer can emit PNG bytes while retaining the .webp source suffix.
        if (!isWebp(bytes) && !isPng(bytes)) {
            throw Error('Unsupported image data: ' + file);
        }
        return { file, target, assetFile, asset };
    });
    const targets = new Map(changes.map(change => [change.file, change.target]));
    const compressed = [];
    for (const file of [...pngs, ...webps]) {
        const bytes = fs.readFileSync(file);
        if (!isPng(bytes)) continue;
        const output = compressPng(encoder, bytes);
        if (output.length < bytes.length) {
            compressed.push({ target: targets.get(file) || file, output, saved: bytes.length - output.length });
        }
    }
    // Validate the complete plan before changing any exported assets.
    for (const change of changes) {
        change.asset[5][0].fmt = '0';
        fs.writeFileSync(change.assetFile, JSON.stringify(change.asset) + '\n');
        fs.renameSync(change.file, change.target);
    }
    for (const change of compressed) fs.writeFileSync(change.target, change.output);
    return {
        adaptedImages: changes.length,
        compressedImages: compressed.length,
        savedBytes: compressed.reduce((sum, change) => sum + change.saved, 0),
    };
}

module.exports = { prepareWechatImages };
