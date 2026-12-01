#!/usr/bin/env python3
"""Offline OFL font subset for the shared native UI; original masters remain outside assets."""
import hashlib
import json
import math
from pathlib import Path
from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / 'art-handoff/current-park-font-2026-12-01'
TARGET = ROOT / 'assets/bundles/gameplay-ui/fonts/title.ttf'
REPORT = BASE / 'font-manifest.json'
if REPORT.exists():
    raise RuntimeError('Font already exported; preserve editor changes.')

originals = BASE / 'originals'
font = TTFont(originals / 'ZCOOLKuaiLe-Regular.ttf', recalcTimestamp=False)
symbols = [TTFont(originals / file) for file in ['NotoSansSymbols-Variable.ttf', 'NotoSansSymbols2-Regular.ttf']]
visible = ''
for file in (ROOT / 'assets').rglob('*'):
    if file.suffix in ('.prefab', '.scene'):
        visible += ''.join(o.get('_string', '') for o in json.loads(file.read_text()) if o.get('__type__') == 'cc.Label')
source_text = ''.join(file.read_text() for file in (ROOT / 'assets/scripts').rglob('*.ts'))
for file in (ROOT / 'assets/bundles').rglob('*.json'):
    source_text += file.read_text()
baseline = TTFont(BASE / 'before/assets/bundles/gameplay-ui/fonts/title.ttf')
wanted = {ord(c) for c in visible + source_text} | set(baseline.getBestCmap()) | set(range(32, 127))
added = {}

def add(char, pen, advance, source):
    name = 'uiSymbol' + format(ord(char), 'X')
    glyph = pen.glyph()
    font['glyf'][name] = glyph
    order = font.getGlyphOrder()
    if name not in order:
        font.setGlyphOrder(order + [name])
    glyph.recalcBounds(font['glyf'])
    font['hmtx'][name] = (advance, getattr(glyph, 'xMin', 0))
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[ord(char)] = name
    added[char] = source

for cp in sorted(wanted - set(font.getBestCmap())):
    donor = next((candidate for candidate in symbols if cp in candidate.getBestCmap()), None)
    if donor is None:
        continue
    name = donor.getBestCmap()[cp]
    recording = DecomposingRecordingPen(donor.getGlyphSet())
    donor.getGlyphSet()[name].draw(recording)
    scale = font['head'].unitsPerEm / donor['head'].unitsPerEm
    pen = TTGlyphPen(None)
    recording.replay(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
    add(chr(cp), pen, round(donor['hmtx'][name][0] * scale), donor['name'].getDebugName(1))

def compose(char, parts, advance):
    pen = TTGlyphPen(None)
    for source, transform in parts:
        glyphs = font.getGlyphSet()
        recording = DecomposingRecordingPen(glyphs)
        glyphs[font.getBestCmap()[ord(source)]].draw(recording)
        recording.replay(TransformPen(pen, transform))
    add(char, pen, advance, 'derived from the same font strokes')

compose('∞', [('8', (0, -.9, .9, 0, 80, 650))], 900)
compose('⇄', [('→', (.85, 0, 0, .65, 40, 240)), ('←', (.85, 0, 0, .65, 40, -60))], 900)
# A closed outline for the refresh symbol absent from the upstream faces.
pen = TTGlyphPen(None)
points = []
for radius, angles in [(300, range(50, 331, 5)), (235, range(330, 49, -5))]:
    points += [(round(400 + radius * math.cos(math.radians(a))), round(350 + radius * math.sin(math.radians(a)))) for a in angles]
pen.moveTo(points[0])
for point in points[1:]:
    pen.lineTo(point)
pen.closePath()
pen.moveTo((672, 560)); pen.lineTo((500, 560)); pen.lineTo((672, 390)); pen.closePath()
add('↻', pen, 800, 'native outline for the UI refresh symbol')

ui_text = ''.join(file.read_text() for file in (ROOT / 'assets/scripts/ui/gameplay').rglob('*.ts'))
ui_text += (ROOT / 'assets/bundles/growth-ui/shop-catalog.json').read_text()
required = {ord(c) for c in visible if not c.isspace()} | {ord(c) for c in ui_text if '\u3400' <= c <= '\u9fff'}
required |= {ord(c) for c in '‹ › ← → ↻ ⇄ ✓ ✦ ∞ − ＋ × （）' if not c.isspace()}
missing = sorted(required - set(font.getBestCmap()))
if missing:
    raise RuntimeError('Missing required UI glyphs: ' + ''.join(chr(cp) for cp in missing))

options = subset.Options()
options.recalc_timestamp = False
options.hinting = True
options.notdef_glyph = True
options.notdef_outline = True
options.name_IDs = ['*']
subsetter = subset.Subsetter(options=options)
subsetter.populate(unicodes=wanted & set(font.getBestCmap()))
subsetter.subset(font)
family = 'GuolianmengPlayfulUI'
copyrights = 'Copyright 2018 The ZCOOL KuaiLe Project Authors. Copyright 2022 The Noto Project Authors.'
for record in font['name'].names:
    if record.nameID in [1, 3, 4, 6, 16]:
        record.string = (family if record.nameID != 3 else family + '-1.0').encode(record.getEncoding())
    elif record.nameID == 0:
        record.string = copyrights.encode(record.getEncoding())
font.save(TARGET)
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
report = {'family': family, 'primary': 'ZCOOL KuaiLe', 'target': str(TARGET.relative_to(ROOT)),
          'bytes': TARGET.stat().st_size, 'sha256': sha(TARGET), 'glyphs': len(TTFont(TARGET).getBestCmap()),
          'requiredGlyphs': len(required), 'missingRequiredGlyphs': [], 'addedSymbols': added,
          'originals': [{'file': f.name, 'bytes': f.stat().st_size, 'sha256': sha(f)} for f in originals.iterdir() if f.suffix in ['.ttf', '.txt']],
          'licenses': ['OFL.txt', 'OFL-NotoSansSymbols.txt', 'OFL-NotoSansSymbols2.txt'],
          'license': 'SIL OFL 1.1; original notices retained, derivative family renamed', 'sourceAssetUuidPreserved': True}
REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({key: report[key] for key in ['family', 'bytes', 'glyphs', 'requiredGlyphs', 'missingRequiredGlyphs']}, ensure_ascii=False))
