#!/usr/bin/env node
/** One-time eye-only migration. Existing source pixels are sliced; the body is never regenerated. */
const fs = require('node:fs'), crypto = require('node:crypto');
const sharp = require('/Users/jia/Documents/workplaces/kiwi/aice-fe-admin/node_modules/sharp');
const { imageMeta } = require('./lib/map-feature-authoring.cjs');
const { Pavilion, read, write, file, component, child, ref, asset, metaUuid, animation, script } = require('./lib/pavilion-visual-authoring.cjs');
const archive = 'art-handoff/camp-fox-eyes-2026-11-26';
const folder = 'assets/bundles/growth-ui/camp-fox';
const sha = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
const specs = [
    { name: 'LeftEye', output: 'eye-left-closed', crop: { left: 688, top: 332, width: 205, height: 122 } },
    { name: 'RightEye', output: 'eye-right-closed', crop: { left: 930, top: 275, width: 140, height: 125 } },
];


(async () => {
    const manifest = archive + '/assets.json';
    if (fs.existsSync(manifest)) throw Error('Eye layers already authored; retain subsequent Creator edits.');
    const source = archive + '/masters/blink.png', master = fs.readFileSync(source), size = await sharp(master).metadata();
    const p = new Pavilion('CampHomePage'), u = p.u;
    u.d = read(file('CampHomePage')); const data = u.d, initial = data.length;
    const body = data.findIndex(n => n.__type__ === 'cc.Node' && n._name === 'Body');
    const visual = data[body]._parent.__id__, blink = child(p, visual, 'Blink');
    const sprite = data[component(p, blink, 'cc.Sprite').__id__];
    data[blink]._components = data[blink]._components.filter(r => data[r.__id__] !== sprite);
    // Remove the obsolete full-body texture dependency as well as its renderer.
    sprite._spriteFrame = null; sprite._enabled = false;
    data[component(p, body, 'cc.UIOpacity').__id__]._opacity = 255;
    data[component(p, blink, 'cc.UIOpacity').__id__]._opacity = 255;
    const transform = p.box(body), scale = transform._contentSize.width / size.width;
    const rows = [];
    for (const spec of specs) {
        const target = folder + '/' + spec.output + '.webp';
        if (fs.existsSync(target)) throw Error('Retain existing eye import: ' + target);
        const bytes = await sharp(master).extract(spec.crop).resize({ width: 96 }).webp({ lossless: true, effort: 6 }).toBuffer();
        const info = await sharp(bytes).metadata(); fs.writeFileSync(target, bytes); imageMeta(target, info.width, info.height);
        const { left, top, width, height } = spec.crop;
        const mask = u.node(spec.name, blink, width * scale, height * scale,
            (left + width / 2 - size.width / 2) * scale, (size.height / 2 - top - height / 2) * scale);
        const lid = u.image('ClosedLid', mask, target, width * scale, height * scale, 0, 0);
        u.comp(lid.n, 'cc.UIOpacity', { _opacity: 0 });
        data[lid.c]._customMaterial = asset(metaUuid(folder + '/EyeLidBlend.mtl'), 'cc.Material');
        rows.push({ source, sourceWidth: size.width, sourceHeight: size.height, sourceBytes: master.length,
            sourceSha256: sha(master), crop: spec.crop, target, width: info.width, height: info.height,
            bytes: bytes.length, sha256: sha(bytes), encoding: 'WebP lossless', resizeWidth: 96,
            nativeMask: 'Soft ellipse in EyeLidBlend.mtl; no runtime stencil or baked image edits.' });
    }
    u.comp(visual, script('CampFoxEyeView'), { eyelids: data.filter(n => n.__type__ === 'cc.Node' && n._name === 'ClosedLid')
        .map(node => node._components.find(r => data[r.__id__].__type__ === 'cc.Sprite')) });
    for (let i = initial, length = data.length; i < length; i++) {
        const value = data[i], id = sha(Buffer.from('camp-fox-eyes:' + i)).slice(0, 22);
        if (value.__type__ === 'cc.Node') value._prefab = ref(data.push({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId: id, instance: null, targetOverrides: null, nestedPrefabInstanceRoots: null }) - 1);
        else if (value.node) value.__prefab = ref(data.push({ __type__: 'cc.CompPrefabInfo', fileId: id }) - 1);
    }
    write(file('CampHomePage'), data);
    for (const name of ['CampFoxLife', 'CampFoxHappy']) {
        const target = 'assets/bundles/growth-ui/animations/' + name + '.anim', clip = read(target);
        const decoded = clip[0]._tracks.map(reference => {
            const track = clip[reference.__id__], paths = clip[track._binding.path.__id__]._paths;
            const curves = (track._channels || [track._channel]).map(r => clip[clip[r.__id__]._curve.__id__]);
            return { path: clip[paths[0].__id__].path, property: paths[paths.length - 1], times: curves[0]._times,
                values: curves.map(curve => curve._values.map(value => value.value)), ease: curves[0]._values.map(value => value.easingMethod) };
        });
        const tail = decoded.find(track => track.path === 'TailPivot'), lids = decoded.find(track => track.path === 'Blink');
        animation(name, clip[0]._duration, [tail, ...specs.map(eye => ({ ...lids,
            path: 'Blink/' + eye.name + '/ClosedLid', component: 'cc.UIOpacity' }))], clip[0].wrapMode === 2);
    }
    // The old closed-body import is backed up, and no live native asset references it now.
    const retired = folder + '/blink.webp';
    fs.renameSync(retired, archive + '/retired-blink.webp'); fs.renameSync(retired + '.meta', archive + '/retired-blink.webp.meta');
    write(manifest, { bodyUnchanged: true, fullBodyCrossfadeRemoved: true, images: rows, retiredBytes: fs.statSync(archive + '/retired-blink.webp').size, runtimeEyeBytes: rows.reduce((sum, row) => sum + row.bytes, 0) });
    console.log(JSON.stringify({ status: 'authored', eyeBytes: rows.reduce((sum, row) => sum + row.bytes, 0), eyes: rows.length }));
})().catch(error => { console.error(error); process.exitCode = 1; });
