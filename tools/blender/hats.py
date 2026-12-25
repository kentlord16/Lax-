# THE RINGER's hats: one from each crew, for whoever they've come to trust. Lofted from rings and bars laid on the same
# sculpted head everything else is worn on (heads.py), so they stay clean at a few hundred triangles.
#   $PY $B/hats.py -- build work/mesh_h4.npz          then crew.py -- pack as usual
import math
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from heads import AX, CAGE, FACES, LENS, S0, WEAR1, WEAR2, field, hoop, join_rows, out_to, row, sculpt, sheet, wide_grid

HELM, PAD = 8, 10


def lathe(prof, n, tilt=.05, lift=None, zs=.85, cap=False, r=None):
    """Rings round his head: [(radius, height)]. lift(x, z, rad): extra height; r(th, rad): how far out each point really is."""
    th = 2 * np.pi * np.arange(n) / n
    R = []
    for rad, y in prof:
        q = np.full(n, float(rad)) if r is None else r(th, rad)
        x, z = AX + np.cos(th) * q, np.sin(th) * q * zs
        R.append(np.stack([x, y + tilt * x + (lift(x, z, rad) if lift else 0), z], 1))
    return sheet(np.stack(R), cap=cap)


def loft(path, wid, thk, n, side=(1, 0, 0), ends=True):
    """A bar bent along `path`: half `wid` across (along `side`, more or less) and half `thk` through."""
    P = np.array(path, float)
    k = len(P)
    t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True)
    s = np.array(side, float) - t * (t @ np.array(side, float))[:, None]; s /= np.linalg.norm(s, axis=1, keepdims=True)
    u = np.cross(t, s)
    a = 2 * np.pi * (np.arange(n) + .5) / n
    w, h = np.broadcast_to(wid, k), np.broadcast_to(thk, k)
    # (squarish when there's room for it)
    c, sn = np.cos(a), np.sin(a)
    f = 1 / np.maximum(np.abs(c), np.abs(sn)) ** (.45 if n >= 6 else 0)
    R = np.stack([P[j] + np.outer(c * f * w[j], s[j]) + np.outer(sn * f * h[j], u[j]) for j in range(k)])
    V = R.reshape(-1, 3); F = []
    for j in range(k - 1):
        for i in range(n):
            q = [j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i]
            F += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    C = np.repeat(P, n, 0)
    if ends:
        for j in (0, k - 1):
            V = np.concatenate([V, P[j:j + 1] + t[j] * (.3 * max(h[j], .004)) * (1 if j else -1)]); C = np.concatenate([C, P[j:j + 1] - t[j] * .05 * (1 if j else -1)])
            for i in range(n): F.append((j * n + i, j * n + (i + 1) % n, len(V) - 1))
    F = np.array(F)
    # every face looking away from the bar's own middle
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    out = (fn * (V[F].mean(1) - C[F].mean(1))).sum(1) < 0
    F[out] = F[out][:, ::-1]
    fn[out] *= -1
    N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:, i], fn)
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))
    return V, N, F


def puck(c, axis, prof, n):
    """Something turned: [(radius, along the axis)] round `c`, closed at both ends."""
    c, ax = np.array(c, float), np.array(axis, float)
    s = np.cross(ax, (0, 1, 0)) if abs(ax[1]) < .9 else np.array((1., 0, 0)); s /= np.linalg.norm(s); u = np.cross(ax, s)
    th = 2 * np.pi * np.arange(n) / n
    R = np.stack([c + ax * d + np.outer(np.cos(th) * r, s) + np.outer(np.sin(th) * r, u) for r, d in prof])
    k = len(prof)
    V = np.concatenate([R.reshape(-1, 3), [c + ax * prof[0][1], c + ax * prof[-1][1]]]); F = []
    for j in range(k - 1):
        for i in range(n):
            q = [j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i]
            F += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    for i in range(n): F += [(i, (i + 1) % n, k * n), ((k - 1) * n + i, (k - 1) * n + (i + 1) % n, k * n + 1)]
    F = np.array(F)
    mid = c + ax * np.mean([d for _, d in prof])
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    out = (fn * (V[F].mean(1) - mid)).sum(1) < 0
    F[out] = F[out][:, ::-1]; fn[out] *= -1
    N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:, i], fn)
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))
    return V, N, F


def curve(pts, n):
    """A smooth line through a few points."""
    P = np.array(pts, float); k = len(P)
    Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for t in np.linspace(0, k - 1 - 1e-6, n):
        i = int(t); f = t - i
        a, b, c, d = Q[i:i + 4]
        out.append(.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out)


def flip(m):
    """The same on his other side."""
    P, N, F = m
    return P * [1, 1, -1], N * [1, 1, -1], F[:, ::-1]


def both(m): return [m, flip(m)]


# ------------------------------------------------------------------ the hats: (near or far) -> [(points, normals, faces), palette slot]

def binlid(at, lv):
    """The Alley Rats: a dustbin lid, tied on with string."""
    n = 40 if lv else 16
    prof = [(.610, .200), (.632, .200), (.636, .218), (.622, .230), (.618, .336), (.596, .378), (.520, .398), (.498, .428), (.462, .434), (.285, .496), (.264, .522), (.090, .552)]
    if not lv: prof = [prof[0], prof[1], prof[5], prof[8], prof[11]]
    # (it's been about a bit)
    bash = lambda x, z, r: .010 * np.sin(np.arctan2(z, x) * 3 + 1) * (r > .5) - .035 * np.exp(-((x - .30) ** 2 + (z - .28) ** 2) / .012)
    out = [(lathe(prof, n, .10, bash, .98, cap=True), CAGE)]
    out.append((loft(curve([(AX - .16, .515, 0), (AX - .145, .605, 0), (AX, .655, 0), (AX + .145, .625, 0), (AX + .16, .540, 0)], 9 if lv else 5), .024, .024, 6 if lv else 4, (0, 0, 1)), CAGE))
    for m in both(loft(curve([(-.03, .315, .43), (.02, .10, .392), (.07, -.16, .336), (.135, -.37, .215), (.165, -.452, .02)], 10 if lv else 5), .011, .011, 5 if lv else 3)): out.append((m, WEAR2))
    return out


def dogears(at, lv):
    """The Stray Dogs: ears, on a band. They flop."""
    n, k = (8, 9) if lv else (5, 5)
    a = np.linspace(-1, 1, 15 if lv else 7) * 1.42
    top = [out_to_up(at, -.035, q, .030) for q in a]
    out = [(loft(top, .030, .022, 6 if lv else 4), WEAR2)]
    L = curve([(-.035, .425, .215), (-.045, .560, .310), (-.030, .575, .455), (.005, .440, .565), (.035, .230, .605), (.045, .050, .570)], k)
    w = np.interp(np.linspace(0, 1, k), [0, .16, .5, .8, .93, 1], [.080, .125, .165, .165, .125, .060])
    ear = loft(L, w, np.interp(np.linspace(0, 1, k), [0, .3, 1], [.034, .026, .016]), n)
    for m in both(ear): out.append((m, WEAR1))
    if lv:
        # what's inside them, on the side that hangs against his head
        t = np.gradient(L, axis=0); nrm = np.stack([0 * t[:, 0], t[:, 2], -t[:, 1]], 1); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
        s = 1 if (nrm[4] * (np.array([0, .2, 0]) - L[4])).sum() > 0 else -1
        for m in both(loft((L + nrm * s * .016)[1:-1], w[1:-1] * .62, .012, 6)): out.append((m, PAD))
    return out


def out_to_up(at, x, a, o):
    """The point off the skull straight out from its middle, `a` round from the top toward his ear, in the slice at x."""
    c = np.array([x, .02, 0]); d = np.array([0, math.cos(a), math.sin(a)])
    lo, hi = .1, .8
    for _ in range(20):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if at((c + d * m)[None])[0] < o else (lo, m)
    return c + d * lo


def hardhat(at, lv):
    """The Wreckers: site rules."""
    n = 40 if lv else 16
    dome = [(.478, .150), (.482, .215), (.466, .320), (.425, .420), (.350, .505), (.235, .560), (.10, .585)]
    if not lv: dome = [dome[0], dome[2], dome[4], dome[6]]
    out = [(lathe(dome, n, .06, None, .86, cap=True), HELM)]
    # a peak at the front, a lip all the way round
    rim = lambda th, r: r + (r > .5) * .135 * np.maximum(0, np.cos(th)) ** 1.6
    out.append((lathe([(.476, .168), (.530, .150), (.545, .138), (.520, .132)] if lv else [(.476, .16), (.545, .138)], n, .06, lambda x, z, r: -.10 * np.maximum(0, x - .42) * (r > .5), .86, r=rim), HELM))
    # three ribs over the top
    for z, w, h in ((0, .040, .030), (.150, .022, .022), (-.150, .022, .022)) if lv else ((0, .045, .03),):
        pts = []
        for t in np.linspace(-1.12, 1.12, 11 if lv else 5):
            r = np.interp(abs(t), [0, .5, .9, 1.2], [.592, .575, .515, .478]) - .5 * z * z
            pts.append((AX + math.sin(t) * r * .84, math.cos(t) * r * .84 + .095 + .06 * math.sin(t) * r, z))
        out.append((loft(pts, w, h * .55, 6 if lv else 4, (0, 0, 1)), HELM))
    # the band inside it, and somebody's badge on the front
    if lv:
        out.append((hoop(at, lambda x: .115 + .06 * x, [(-.03, .012), (-.02, .035), (.03, .035)], 26), WEAR2))
        g = []
        for y in np.linspace(.262, .392, 4):
            rr = np.interp(y, [.215, .32, .42], [.482, .466, .425]) + .010
            g.append([(AX + math.cos(q) * rr, y + .06 * (AX + math.cos(q) * rr), math.sin(q) * rr * .86) for q in np.linspace(-.20, .20, 5) * (1 - .25 * (y < .3))])
        out.append((sheet(np.array(g), shut=False), WEAR1))
    return out


def horns(at, lv):
    """The Boiler Bulls: only a bit hot."""
    k, n = (10, 9) if lv else (5, 5)
    f = lambda x: np.interp(x, [-.5, -.3, 0, .2, .36], [.080, .115, .185, .230, .260])
    prof = [(-.052, .004), (-.046, .030), (0, .036), (.046, .030), (.052, .004)] if lv else [(-.05, .004), (0, .036), (.05, .004)]
    out = [(hoop(at, f, prof, 32 if lv else 14), WEAR1)]
    L = curve([(-.030, .225, .330), (-.030, .262, .470), (.000, .360, .600), (.050, .520, .655), (.095, .700, .610)], k)
    r = np.interp(np.linspace(0, 1, k), [0, .12, .35, .7, .92, 1], [.098, .092, .078, .048, .018, .004])
    for m in both(loft(L, r, r, n)): out.append((m, HELM))
    for m in both(puck((-.030, .222, .345), (0, .26, .966), [(.125, -.03), (.130, .02), (.112, .045)], 14 if lv else 7)): out.append((m, WEAR1))
    if lv:
        # studs
        for q in (.42, 0, -.42, .84, -.84):
            y = f(AX + math.cos(q) * .42)
            c = out_to(at, np.array([y]), np.array([q]), .034)[0]
            d = np.array([math.cos(q), 0, math.sin(q)])
            out.append((puck(c, d, [(.021, -.004), (.019, .012), (.009, .019)], 7), CAGE))
    return out


def fedora(at, lv):
    """The Vipers: tilt it. No, the other way."""
    n = 44 if lv else 16
    tip = .115                                             # over his left eye
    def crown(x, z, r):
        a = np.exp(-(z / .115) ** 2)
        hi = np.clip((.47 - r) / .12, 0, 1)
        return tip * z + .016 - .080 * a * np.clip((.392 - r) / .08, 0, 1) * (x > -.33) + .018 * hi * x
    # pinched in at the front
    pin = lambda th, r: r * (1 - .10 * np.exp(-((np.abs(th if True else th) - .62) / .34) ** 2) * (r < .45) - .10 * np.exp(-((np.abs(th - 2 * np.pi) - .62) / .34) ** 2) * (r < .45))
    side = [(.462, .060), (.466, .148), (.452, .230), (.436, .330), (.415, .430), (.392, .505)]
    lid = [(.392, .505), (.365, .540), (.285, .548), (.15, .540)]
    if not lv: side, lid = [side[0], side[3], side[5]], [lid[0], lid[1], lid[3]]
    out = [(lathe(side, n, .10, crown, .85, r=pin), WEAR1), (lathe(lid, n, .10, crown, .85, cap=True, r=pin), WEAR1)]
    # down at the front, up behind and at the sides
    brim = lambda x, z, r: tip * z + .016 + np.clip((r - .47) / .22, 0, 1) * (.085 * (z / .5) ** 2 - .060 * np.clip(x / .5, 0, 1) + .075 * np.clip(-x / .5, 0, 1))
    out.append((lathe([(.466, .156), (.560, .142), (.650, .134), (.690, .140)] if lv else [(.466, .156), (.69, .138)], n, .10, brim, .86), WEAR1))
    out.append((lathe([(.470, .160), (.479, .166), (.464, .246), (.450, .250)] if lv else [(.480, .164), (.464, .248)], n, .10, lambda x, z, r: tip * z + .016, .85, r=pin), WEAR2))
    return out


def headlamp(at, lv):
    """The Midnight Shift: for the tunnels. Don't shine it at me."""
    f = lambda x: np.interp(x, [-.5, -.3, 0, .2, .36], [.085, .115, .165, .205, .235])
    prof = [(-.042, .004), (-.036, .046), (.036, .046), (.042, .004)] if lv else [(-.04, .004), (0, .050), (.04, .004)]
    out = [(hoop(at, f, prof, 32 if lv else 14), WEAR1)]
    # over the top
    pts = []
    for t in np.linspace(-1.02, 1.12, 13 if lv else 6):
        c, d = np.array([AX, .10, 0]), np.array([math.sin(t), math.cos(t), 0])
        lo, hi = .1, .8
        for _ in range(20):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if at((c + d * m)[None])[0] < .034 else (lo, m)
        pts.append(c + d * lo)
    out.append((loft(pts, .034, .016, 6 if lv else 4, (0, 0, 1)), WEAR1))
    n = 18 if lv else 9
    up = np.array([.985, .17, 0])
    c = np.array([.418, .262, 0])
    out.append((puck(c, up, [(.098, -.030), (.104, .020), (.098, .062), (.082, .070)], n), CAGE))
    out.append((puck(c + up * .066, up, [(.080, .0), (.072, .012), (.040, .022)], n), LENS))
    if lv:
        for sg in (1, -1): out.append((loft([(.385, .262, sg * .10), (.375, .262, sg * .135)], .045, .022, 6, (0, 1, 0)), CAGE))
        # the battery, round the back
        out.append((loft([(-.520, .100, -.085), (-.530, .100, 0), (-.520, .100, .085)], .055, .036, 6, (0, 1, 0)), CAGE))
    return out


def cans(at, lv):
    """The Rooftop Kings: real gold. Gold-coloured. Gold."""
    n = 22 if lv else 11
    out = []
    a = np.linspace(-1, 1, 19 if lv else 9) * 1.50
    arc = [np.array([-.03, .015 + math.cos(q) * .548, math.sin(q) * .412]) for q in a]
    out.append((loft(arc, np.interp(np.abs(a), [0, 1.0, 1.5], [.050, .040, .028]), .015, 6 if lv else 4), CAGE))
    if lv: out.append((loft([p - np.array([0, .018, 0]) * (math.cos(q)) for p, q in zip(arc[4:-4], a[4:-4])], .042, .018, 6), WEAR1))
    for sg in (1, -1):
        c = np.array([-.03, -.010, sg * .372]); ax = np.array([0, .06, sg * .998])
        out.append((puck(c, ax, [(.118, -.045), (.140, -.020), (.140, .012), (.118, .030)] if lv else [(.13, -.04), (.13, .03)], n), WEAR1))
        out.append((puck(c + ax * .024, ax, [(.128, .0), (.134, .024), (.122, .060), (.072, .068), (.060, .058)] if lv else [(.13, .0), (.12, .062)], n), CAGE))
    return out


def straw(at, lv):
    """The Old Barn: there's luck in it. And hay."""
    n = 48 if lv else 16
    crown = [(.468, .150), (.460, .250), (.442, .360), (.408, .450), (.350, .512)]
    lid = [(.350, .512), (.260, .545), (.120, .556)]
    if not lv: crown, lid = [crown[0], crown[2], crown[4]], [lid[0], lid[2]]
    out = [(lathe(crown, n, .05), WEAR1), (lathe(lid, n, .05, lambda x, z, r: -.030 * np.exp(-(z / .10) ** 2) * (r < .3), cap=True), WEAR1)]
    rng = np.random.default_rng(4)
    jag = rng.random(n)
    # wide, droopy, and coming apart at the edge
    fray = lambda th, r: r + (r > .72) * (jag * .034 - .010 if lv else 0)
    wave = lambda x, z, r: np.clip((r - .47) / .27, 0, 1) * (.080 * (z / .6) ** 2 - .035 * np.cos(np.arctan2(z, x) * 1) + .014 * np.sin(np.arctan2(z, x) * 5 + 1))
    out.append((lathe([(.466, .158), (.560, .150), (.655, .138), (.745, .118)] if lv else [(.466, .158), (.745, .12)], n, .05, wave, .90, r=fray), WEAR1))
    out.append((lathe([(.470, .164), (.482, .170), (.474, .236), (.460, .240)] if lv else [(.482, .168), (.472, .238)], n, .05), WEAR2))
    if lv:
        # a bit of the field, stuck in the band
        out.append((loft(curve([(-.02, .200, .415), (.02, .36, .452), (.00, .54, .500), (-.06, .66, .560)], 6), .007, .007, 4), WEAR1))
        out.append((loft(curve([(-.075, .57, .515), (-.062, .655, .558), (-.070, .755, .600)], 5), [.004, .020, .026, .020, .003], [.004, .016, .020, .016, .003], 5), WEAR1))
    return out


def topper(at, lv):
    """The Syndicate: dress properly."""
    n = 40 if lv else 16
    side = [(.468, .150), (.446, .240), (.434, .390), (.436, .560), (.450, .690), (.464, .740)]
    lid = [(.464, .740), (.453, .760), (.418, .766), (.18, .760)]
    if not lv: side, lid = [side[0], side[2], side[5]], [lid[0], lid[3]]
    out = [(lathe(side, n, .06), HELM), (lathe(lid, n, .06, cap=True), HELM)]
    curl = lambda x, z, r: np.clip((r - .47) / .19, 0, 1) ** 1.5 * (.115 * (z / .5) ** 2 - .030 * (x / .5) ** 2)
    out.append((lathe([(.466, .160), (.560, .142), (.640, .144), (.664, .162), (.650, .168)] if lv else [(.466, .16), (.664, .155)], n, .06, curl, .87), HELM))
    out.append((lathe([(.470, .166), (.476, .172), (.452, .290), (.441, .294)] if lv else [(.478, .168), (.454, .29)], n, .06), WEAR2))
    return out


def hood(at, lv):
    """The Ghosts: you'll be harder to find. Rings round his face, from the edge of the opening back to the nape."""
    k, n = (12, 34) if lv else (6, 14)
    th = 2 * np.pi * np.arange(n) / n                    # 0 over the top, then down his right side and up the other
    c, s = np.cos(th), np.sin(th)
    up, dn = np.maximum(c, 0), np.maximum(-c, 0)
    R = []
    for j in range(k):
        t = j / (k - 1)
        at_ = lambda *v: np.interp(t, [0, .12, .40, .70, .90, 1], v)
        cx, hi, lo, w = at_(.225, .10, -.14, -.36, -.52, -.565), at_(.545, .600, .625, .555, .390, .160), at_(-.500, -.560, -.640, -.660, -.620, -.340), at_(.352, .400, .425, .375, .230, .070)
        mid = -.02
        y = mid + (hi - mid) * up ** .88 + (lo - mid) * dn ** .80
        # wide at his ears, drawn in round his neck
        z = w * np.sign(s) * np.abs(s) ** .84 * (1 - .30 * np.clip((mid - .12 - y) / .42, 0, 1) ** 1.2)
        # forward over his brow and under his chin, back at the cheeks; it slumps in folds down his neck
        x = cx + (1 - t) ** 2 * (.075 * up ** 2 + .060 * dn ** 2) - .05 * t * dn
        f = np.clip((.10 - y) / .5, 0, 1) * (t > .08)
        x = x + .018 * f * np.sin(y * 21 + j * .9)
        z = z * (1 + .040 * f * np.sin(y * 19 + j * 1.7 + np.sign(s)))
        R.append(np.stack([x, y, z], 1))
    R = np.array(R)
    # the hem: a roll of cloth round the opening, and the inside of it going back into the dark
    e = R[0]; m = np.array([.0, -.0, 0])
    q = lambda d, g: np.stack([e[:, 0] + d, m[1] + (e[:, 1] - m[1]) * g, e[:, 2] * g], 1)
    out = [(sheet(R[:, ::-1], cap=True), WEAR1)]
    out.append((sheet(np.array([q(-.012, 1.012), q(.022, .995), q(.030, .955), q(.012, .925), q(-.10, .945), q(-.24, .99)] if lv else [q(-.012, 1.01), q(.028, .96), q(-.16, .96)])), WEAR2))
    if lv:
        # the cord, hanging loose
        for m2 in both(loft(curve([(.252, -.405, .105), (.292, -.500, .095), (.300, -.640, .105), (.290, -.760, .100)], 7), [.011] * 6 + [.017], [.011] * 6 + [.017], 5)): out.append((m2, PAD))
    return out


HATS = {'binlid': binlid, 'dogears': dogears, 'hardhat': hardhat, 'hood': hood, 'horns': horns, 'fedora': fedora, 'headlamp': headlamp, 'cans': cans, 'straw': straw, 'topper': topper}


def openness(bvh, P, N, rays=56, far=.55):
    """How much sky a point sees, past the hat and the head it's on."""
    i = np.arange(rays) + .5
    ph = np.arccos(np.sqrt(1 - i / rays)); th = np.pi * (1 + 5 ** .5) * i
    d = np.stack([np.sin(ph) * np.cos(th), np.sin(ph) * np.sin(th), np.cos(ph)], 1)
    out = np.zeros(len(P))
    for k in range(len(P)):
        n = N[k]
        a = np.array([0, 1., 0]) if abs(n[1]) < .9 else np.array([1., 0, 0])
        t = np.cross(a, n); t /= max(1e-9, np.linalg.norm(t)); b = np.cross(n, t)
        o = Vector(P[k] + n * .012); s = 0
        for q in d:
            w = t * q[0] + b * q[1] + n * q[2]
            h = bvh.ray_cast(o, Vector(w), far)
            s += 1 if h[0] is None else .35 * (h[3] / far)
        out[k] = s / rays
    return np.clip(out, 0, 1)


def build(what, dst):
    g = wide_grid(.0125)
    skin = np.minimum(np.minimum(sculpt(g.x, g.y, g.z, S0, FACES['a']), sculpt(g.x, g.y, g.z, S0, FACES['b'])), sculpt(g.x, g.y, g.z, S0, FACES['c']))
    at = field(g, skin)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    head = g.mesh('skull', skin)
    me = head.data; me.calc_loop_triangles()
    hv = [(v.co.x, v.co.z, -v.co.y) for v in me.vertices]
    hf = [tuple(t.vertices) for t in me.loop_triangles]
    save = {}
    for nm in what:
        for lv in (1, 0):
            parts = HATS[nm](at, lv)
            V, F, b = list(hv), list(hf), len(hv)
            for (P, N, f), cd in parts:
                V += [tuple(p) for p in P]; F += [tuple(int(i) + b for i in t) for t in f]; b += len(P)
            bvh = BVHTree.FromPolygons(V, F)
            rows = []
            for (P, N, f), cd in parts:
                ao = .22 + .78 * np.clip(openness(bvh, P, N) * 1.06, 0, 1)
                AB = np.stack([np.arctan2(P[:, 2], P[:, 0] + .05) * .43, P[:, 1]], 1)
                loose = np.zeros(len(P))
                if nm == 'dogears' and cd != WEAR2: loose = .75 * np.clip((np.abs(P[:, 2]) - .36) / .22, 0, 1) ** 1.3
                if nm == 'hood': loose = .16 * np.clip((-P[:, 0] - .30) / .3, 0, 1)
                rows.append(row(P, N, np.zeros_like(P), AB, cd, loose, ao, f))
            VV, FF = join_rows(rows)
            save[f'{nm}{lv}_v'], save[f'{nm}{lv}_f'] = VV, FF
            print(nm, lv, len(VV), 'verts', len(FF), 'tris', flush=True)
    np.savez_compressed(dst, **save)


if __name__ == '__main__':
    import sys
    a = sys.argv[sys.argv.index('--') + 1:]
    build(a[2:] or list(HATS), a[1])
