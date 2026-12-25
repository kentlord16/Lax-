# The arrows, ticks and stars in the game's words, as a font of their own (src/marks.woff2).
#
#   python3 -m venv v && v/bin/pip install fonttools brotli && v/bin/python tools/marks.py
#
# Left to the phone they come out as whatever it's got: an iPhone turns the arrow on every button into a blue emoji. These are cut to
# stand next to Anton: same size of letter, same line. Add one here, and to the unicode-range in styles.css.
import math
import os

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

EM, CAP, ASC, DESC = 2048, 1760, 2409, -674
MID = CAP / 2
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'marks.woff2')


def area(c):
    p = [q[-1] if isinstance(q[0], tuple) else q for q in c]
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) / 2


def turned(c):
    """The same outline the other way round (corners only)."""
    return c[::-1]


def solid(c):
    return turned(c) if area(c) > 0 else c


def hole(c):
    return c if area(c) > 0 else turned(c)


def star(n, r, k, cx, cy, up=math.pi / 2):
    return [(cx + math.cos(up + i * math.pi / n) * (r if i % 2 == 0 else r * k), cy + math.sin(up + i * math.pi / n) * (r if i % 2 == 0 else r * k)) for i in range(n * 2)]


def line(p, w):
    """A stroke round some corners, `w` thick, square at the ends."""
    w /= 2
    n = [((b[1] - a[1]) / math.dist(a, b), (a[0] - b[0]) / math.dist(a, b)) for a, b in zip(p, p[1:])]
    side = []
    for i, q in enumerate(p):
        a, b = n[max(0, i - 1)], n[min(len(n) - 1, i)]
        m = (a[0] + b[0], a[1] + b[1])
        k = 2 / (m[0] ** 2 + m[1] ** 2)
        side.append((q[0], q[1], m[0] * k * w, m[1] * k * w))
    return [(x + u, y + v) for x, y, u, v in side] + [(x - u, y - v) for x, y, u, v in reversed(side)]


def spin(c, a, cx, cy):
    s, k = math.sin(a), math.cos(a)
    return [(cx + (x - cx) * k - (y - cy) * s, cy + (x - cx) * s + (y - cy) * k) for x, y in c]


def arc(cx, cy, r, a, b, n=8):
    """Round from a to b: [(corner), ((control), (corner)), ...]"""
    d = (b - a) / n
    k = r / math.cos(d / 2)
    at = lambda t, q: (cx + math.cos(t) * q, cy + math.sin(t) * q)
    return [at(a, r)] + [(at(a + d * (i + 0.5), k), at(a + d * (i + 1), r)) for i in range(n)]


def again():
    """Once more round: a ring with a bite out of it and a point on the end."""
    cx, cy, r, w = 800, MID - 20, 600, 260
    a, b = math.radians(2), math.radians(2 - 292)
    out = arc(cx, cy, r + w / 2, a, b, 10)
    back = arc(cx, cy, r - w / 2, b, a, 10)
    # the point: it goes on the way the ring was going, clockwise
    hx, hy = cx + math.cos(b) * r, cy + math.sin(b) * r
    tx, ty = math.sin(b), -math.cos(b)
    nx, ny = math.cos(b), math.sin(b)
    head = [(hx - nx * 390 - tx * 40, hy - ny * 390 - ty * 40), (hx + nx * 390 - tx * 40, hy + ny * 390 - ty * 40), (hx + tx * 540, hy + ty * 540)]
    return [out + back, solid(head)]


def ball(cx, cy, r):
    return arc(cx, cy, r, math.pi * 2, 0, 8)


def pencil():
    # (lying flat with its point to the right, then tipped down)
    w, y = 190, MID
    body = [(330, y + w), (1230, y + w), (1560, y), (1230, y - w), (330, y - w)]
    end = [(60, y + w), (240, y + w), (240, y - w), (60, y - w)]
    return [solid(spin(c, math.radians(-45), 810, MID)) for c in (body, end)]


TICK = [(150, 860), (640, 370), (1470, 1400)]
STAR = star(5, 830, 0.43, 800, MID - 60)
GLYPHS = {
    '▶': (1230, [[(120, MID + 690), (1130, MID), (120, MID - 690)]]),
    '◀': (1230, [[(1110, MID + 690), (1110, MID - 690), (100, MID)]]),
    '▲': (1340, [[(70, MID - 480), (670, MID + 520), (1270, MID - 480)]]),
    '▼': (1340, [[(70, MID + 480), (1270, MID + 480), (670, MID - 520)]]),
    '▸': (860, [[(110, MID + 420), (740, MID), (110, MID - 420)]]),
    '★': (1600, [STAR]),
    '☆': (1600, [STAR, hole(star(5, 830 * 0.6, 0.43, 800, MID - 60))]),
    '✶': (1440, [star(6, 700, 0.4, 720, MID)]),
    '✔': (1620, [line(TICK, 370)]),
    '✓': (1620, [line(TICK, 260)]),
    '✕': (1420, [spin([(560, 1520), (860, 1520), (860, 1030), (1350, 1030), (1350, 730), (860, 730), (860, 240), (560, 240), (560, 730), (70, 730), (70, 1030), (560, 1030)], math.pi / 4, 710, MID)]),
    '→': (1760, [[(110, MID + 140), (980, MID + 140), (980, MID + 520), (1650, MID), (980, MID - 520), (980, MID - 140), (110, MID - 140)]]),
    '←': (1760, [[(1650, MID + 140), (780, MID + 140), (780, MID + 520), (110, MID), (780, MID - 520), (780, MID - 140), (1650, MID - 140)]]),
    '↻': (1700, again()),
    '⟳': (1700, again()),
    '♛': (1760, [[(230, 230), (1530, 230), (1530, 450), (230, 450)], [(230, 560), (110, 1290), (500, 960), (880, 1500), (1260, 960), (1650, 1290), (1530, 560)], ball(110, 1360, 105), ball(880, 1590, 115), ball(1650, 1360, 105)]),
    '✎': (1620, pencil()),
}
# (the one glyph every font has to have)
GLYPHS = {'': (600, []), **GLYPHS}


def draw(contours):
    pen = TTGlyphPen(None)
    for c in contours:
        if not any(isinstance(q[0], tuple) for q in c) and not (len(contours) > 1 and c is contours[1] and area(c) > 0):
            c = solid(c)
        pts = [q if not isinstance(q[0], tuple) else q for q in c]
        first = pts[0] if not isinstance(pts[0][0], tuple) else pts[0][-1]
        pen.moveTo(tuple(round(v) for v in first))
        for q in pts[1:]:
            if isinstance(q[0], tuple):
                pen.qCurveTo(*[tuple(round(v) for v in z) for z in q])
            else:
                pen.lineTo(tuple(round(v) for v in q))
        pen.closePath()
    return pen.glyph()


names = ['.notdef' if not c else f'uni{ord(c):04X}' for c in GLYPHS]
fb = FontBuilder(EM, isTTF=True)
fb.setupGlyphOrder(names)
fb.setupCharacterMap({ord(c): n for c, n in zip(GLYPHS, names) if c})
fb.setupGlyf({n: draw(g[1]) for n, g in zip(names, GLYPHS.values())})
fb.setupHorizontalMetrics({n: (g[0], 0) for n, g in zip(names, GLYPHS.values())})
fb.setupHorizontalHeader(ascent=ASC, descent=DESC)
fb.setupNameTable({'familyName': 'Lax Marks', 'styleName': 'Regular'})
fb.setupOS2(version=4, sTypoAscender=ASC, sTypoDescender=DESC, sTypoLineGap=0, usWinAscent=2876, usWinDescent=674, sCapHeight=CAP, sxHeight=1500, fsSelection=0x40 | 0x80)
fb.setupPost(keepGlyphNames=False)
# (left bearings the way the outlines are)
glyf, hmtx = fb.font['glyf'], fb.font['hmtx']
for n in names:
    g = glyf[n]
    hmtx[n] = (hmtx[n][0], getattr(g, 'xMin', 0) if g.numberOfContours else 0)
fb.font.flavor = 'woff2'
fb.save(OUT)
print(os.path.normpath(OUT), os.path.getsize(OUT), 'bytes,', len(names) - 1, 'marks:', ''.join(GLYPHS))
print('unicode-range:', ', '.join(f'U+{ord(c):04X}' for c in sorted(GLYPHS) if c))
