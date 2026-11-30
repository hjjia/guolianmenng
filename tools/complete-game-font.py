#!/usr/bin/env python3
"""Subset the upstream Ma Shan Zheng font from current runtime text, including shop data.

Requires fontTools. Does not run during ordinary Cocos builds or recreate any UI.
"""
import argparse
import hashlib
import json
from pathlib import Path

from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser()
parser.add_argument('--source', type=Path, required=True)
parser.add_argument('--baseline', type=Path)
args = parser.parse_args()
target = ROOT / 'assets/bundles/gameplay-ui/fonts/title.ttf'
before = TTFont(args.baseline or target)
font = TTFont(args.source, recalcTimestamp=False)
original = before.getBestCmap()
source_cmap = font.getBestCmap().copy()
def derived_symbol(char, name, parts, advance):
    glyphs = font.getGlyphSet()
    pen = TTGlyphPen(glyphs)
    for source, transform in parts:
        glyphs[source_cmap[ord(source)]].draw(TransformPen(pen, transform))
    glyph = pen.glyph()
    font['glyf'][name] = glyph
    order = font.getGlyphOrder()
    if name not in order:
        font.setGlyphOrder(order + [name])
    glyph.recalcBounds(font['glyf'])
    font['hmtx'][name] = (advance, glyph.xMin)
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[ord(char)] = name

# Reuse the same font's strokes for UI symbols absent from its upstream cmap.
derived_symbol('→', 'gameRightArrow', [('−', (2, 0, 0, 1, 0, 0)), ('>', (1, 0, 0, 1, 400, 0))], 840)
derived_symbol('∞', 'gameInfinity', [('8', (0, -.9, .9, 0, 20, 550))], 800)
aliases = {'·': '•', '‹': '<', '›': '>'}
for char, source in aliases.items():
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[ord(char)] = source_cmap[ord(source)]
available = font.getBestCmap()
text, visible, shop = '', '', ''
for path in (ROOT / 'assets').rglob('*'):
    if path.suffix in ('.prefab', '.scene'):
        for item in json.loads(path.read_text()):
            if item.get('__type__') == 'cc.Label':
                visible += item.get('_string', '')
    elif path.suffix in ('.ts', '.json'):
        content = path.read_text()
        text += content
        if path.name == 'shop-catalog.json':
            shop += content
text += visible
requested = {ord(char) for char in text} | set(range(32, 127)) | set(original)
supported = requested & set(available)
missing_shop = sorted(cp for cp in {ord(c) for c in shop} if 0x3400 <= cp <= 0x9FFF and cp not in available)
missing_labels = sorted(cp for cp in {ord(c) for c in visible} if 0x3400 <= cp <= 0x9FFF and cp not in available)
if missing_shop or missing_labels:
    raise ValueError('Upstream font lacks visible Chinese characters: ' + ''.join(chr(cp) for cp in set(missing_shop + missing_labels)))
options = subset.Options()
options.recalc_timestamp = False
options.hinting = True
options.notdef_glyph = True
options.notdef_outline = True
options.name_IDs = ['*']
subsetter = subset.Subsetter(options=options)
subsetter.populate(unicodes=supported)
subsetter.subset(font)
old_glyphs, new_glyphs = before.getGlyphSet(), font.getGlyphSet()
kept = set(original) & supported
for cp in kept:
    old_pen, new_pen = DecomposingRecordingPen(old_glyphs), DecomposingRecordingPen(new_glyphs)
    old_glyphs[original[cp]].draw(old_pen)
    new_glyphs[font.getBestCmap()[cp]].draw(new_pen)
    assert old_pen.value == new_pen.value, 'Changed outline: ' + chr(cp)
    assert before['hmtx'][original[cp]] == font['hmtx'][font.getBestCmap()[cp]], 'Changed metrics: ' + chr(cp)
font.save(target)
result = TTFont(target)
report = {
    'result': 'passed',
    'source': 'https://github.com/google/fonts/blob/main/ofl/mashanzheng/MaShanZheng-Regular.ttf',
    'sourceSha256': hashlib.sha256(args.source.read_bytes()).hexdigest(),
    'target': str(target.relative_to(ROOT)),
    'targetSha256': hashlib.sha256(target.read_bytes()).hexdigest(),
    'beforeCodepoints': len(original),
    'afterCodepoints': len(result.getBestCmap()),
    'preservedUsedOutlinesAndMetrics': len(kept),
    'addedCharacters': ''.join(chr(cp) for cp in sorted(supported - set(original))),
    'symbolAliasesFromSameFont': aliases,
    'derivedSymbolsFromSameFontStrokes': {'→': 'minus + greater', '∞': 'rotated eight'},
    'missingShopChineseCharacters': [],
    'missingAuthoredLabelChineseCharacters': [],
    'upstreamUnavailableCharactersInSource': ''.join(chr(cp) for cp in sorted(requested - set(available)) if cp > 127),
    'bytes': target.stat().st_size,
    'license': 'assets/bundles/gameplay-ui/fonts/OFL-MaShanZheng.txt',
}
out = ROOT / 'docs/game-renewal/inventory/game-font-coverage-v3.json'
out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({key: report[key] for key in ('result', 'beforeCodepoints', 'afterCodepoints', 'preservedUsedOutlinesAndMetrics', 'bytes')}, ensure_ascii=False))
