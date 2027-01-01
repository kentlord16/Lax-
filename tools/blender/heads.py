# Bare heads for the street: a sculpted head, what grows on it and what gets worn on it, all from distance functions.
# Positions are in the game's rest pose. Everything rides the head bone whole; only loose ends swing.
#
# The face can move a little without any bones: each point's tangent slot holds how far it travels between his mouth
# shut and his mouth wide open (the renderer slides between the two), and his eyes are painted on by the shader, so
# they can look about and blink.
import math
import numpy as np
import bpy
from shape import *
from sdf import *

HY = 3.45
HO = (0.10, HY + 2.95, 0)          # the middle of the head
EYE = (.268, .018, .128)           # an eyeball's middle, from there
ER = .083


def arc(x, y, z, pts, r, k=.0):
    """A bent tube through points, its thickness running from first to last through r (a number or a list)."""
    rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    d = None
    for i in range(len(pts) - 1):
        a, b = np.array(pts[i], float), np.array(pts[i + 1], float)
        ab = b - a
        t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / (ab @ ab), 0, 1)
        e = np.sqrt((x - a[0] - ab[0] * t) ** 2 + (y - a[1] - ab[1] * t) ** 2 + (z - a[2] - ab[2] * t) ** 2) - (rs[i] + (rs[i + 1] - rs[i]) * t)
        d = e if d is None else (su(d, e, k) if k else np.minimum(d, e))
    return d


def cranium(x, y, z):
    return ell(x, y, z, (-.050, .130, 0), (.415, .365, .335))


# Three kinds of face. jaw: how far out the corners sit, hol: how hollow the cheeks are, fat: what fills them instead,
# nw/nl: how wide and long the nose is, lip: how full, chin: how broad, brow: how heavy
FACES = {
    'a': dict(jaw=.236, hol=.55, fat=.0, nw=1.0, nl=1.0, lip=1.0, chin=1.0, brow=1.0, long=1.0),
    'b': dict(jaw=.214, hol=1.0, fat=.0, nw=.84, nl=1.12, lip=.86, chin=.8, brow=.8, long=1.035),
    'c': dict(jaw=.258, hol=.0, fat=1.0, nw=1.32, nl=.9, lip=1.25, chin=1.25, brow=1.25, long=.985),
}


# how full his lips are, middle to corner
LIPR = [1, 1.06, 1.06, 1, .92, .78, .60, .42]


def mouth(s, F):
    """Upper and lower lip lines, middle to corner, and the line between them."""
    drop = .085 * s
    mw = .134 - .014 * s
    cu = .010 - .008 * s
    T = np.linspace(0, 1, 8)
    ul = [(.346 - 4.2 * (t * mw) ** 2, -.224 + .020 * s * (1 - t ** 3) + .007 * math.cos(t * 5.2) * (1 - t) - .008 * (1 - t) + cu * t ** 2, t * mw) for t in T]
    ll = [(.343 - 4.3 * (t * mw) ** 2, -.262 - 1.30 * drop * (1 - t ** 2.6) - .009 * (1 - t * t) + cu * t ** 2 + (.032 * t ** 3), t * mw) for t in T]
    return mw, T, ul, ll


def sculpt(x, y, z, shout=0.0, F=FACES['a']):
    """The whole head as one skin. `shout` 0 mouth shut .. 1 roaring."""
    az = np.abs(z)
    s = shout
    drop = .085 * s                                          # how far the jaw has come down
    y0 = y
    y = np.where(y < 0, y / F['long'], y)
    d = cranium(x, y, z)
    # the front of the face is flatter than a ball, and narrows from the cheeks to the chin
    fy = np.clip((-.02 - y) / .46, 0, 1)
    face = box(x, y + drop * .4, az, (.110, -.150 - drop * .3, 0), (.212, .285 + drop * .4, F['jaw'] + .022 - .085 * fy ** 1.6), .13)
    d = su(d, face, .09)
    # forehead
    d = su(d, ell(x, y, z, (.185, .190, 0), (.185, .165, .235)), .08)
    # the jaw, corner to chin
    j = F['jaw']
    jaw = arc(x, y, az, [(-.045, -.170, j), (-.015, -.285 - drop * .5, j - .016), (.16, -.405 - drop, .145), (.265, -.438 - drop, .05)], [.050, .062, .062, .068], .02)
    d = su(d, jaw, .065)
    d = su(d, box(x, y, az, (.262, -.430 - drop, 0), (.068, .050, .082 * F['chin']), .045), .05)
    if F['fat']:
        d = su(d, ell(x, y, az, (.165, -.235 - drop * .5, .180), (.150, .150, .110)), .07)
        d = su(d, ell(x, y, z, (.10, -.455 - drop, 0), (.17, .085, .19)), .06)
    # the throat it runs into
    d = su(d, arc(x, y0, z, [(-.05, -.34, 0), (-.06, -.62, 0)], [.205, .222]), .06)
    # cheekbones, and the hollow under them
    d = su(d, ell(x, y, az, (.200, -.066, .205), (.110, .062, .074)), .06)
    if F['hol']:
        d = ss(d, ell(x, y, az, (.205, -.225 - drop * .4, .312 - .040 * F['hol']), (.130, .095, .060)), .07)
    # temples
    d = ss(d, ell(x, y, az, (.17, .125, .392), (.15, .13, .062)), .07)
    # eye sockets under a heavy brow
    up = .020 * s
    d = ss(d, ell(x, y, az, (.405, .006, .126), (.118, .074, .100)), .045)
    k = F['brow']
    d = su(d, arc(x, y, az, [(.350, .078 + up * .7, .026), (.348, .110 + up, .104), (.296, .118 + up, .182), (.215, .088 + up * .6, .240)], [.036 * k, .040 * k, .032 * k, .016], .02), .034)
    # lids: a skin over the ball with an almond cut out of it
    ex, ey, ez = x - EYE[0], y - EYE[1], az - EYE[2]
    er = np.sqrt(ex ** 2 + ey ** 2 + ez ** 2)
    u = np.clip(ez / .077, -1, 1)
    top = (.040 + .010 * s) * (1 - np.abs(u) ** 2.3) + .008 * u        # a touch higher at the outside
    bot = -.032 * (1 - np.abs(u) ** 2.0) + .008 * u
    hole = np.maximum(np.maximum(ey - top, bot - ey), -ex)
    lid = np.maximum(er - (ER + .013), -(er - (ER - .012)))
    d = su(d, np.maximum(lid, -ex - .02), .016)
    d = np.maximum(d, -(er - (ER - .004)))                          # room for the ball
    d = ss(d, hole, .008)
    # crease over the lid
    d = ss(d, arc(x, y, az, [(.350, .060, .070), (.362, .074, .125), (.325, .062, .190)], .005), .012)
    # nose: bridge, ball, wings, nostrils
    nw, nl = F['nw'], F['nl']
    tx = .345 + .078 * nl
    d = su(d, arc(x, y, z, [(.330, .070, 0), (.366, -.006, 0), (tx - .010, -.094, 0)], [.029 * nw, .032 * nw, .042 * nw], .015), .036)
    d = su(d, ell(x, y, z, (tx - .002, -.110, 0), (.050, .042, .048 * nw)), .022)
    d = su(d, ell(x, y, az, (.374, -.126, .050 * nw), (.050, .034, .030)), .020)
    d = ss(d, ell(x, y, az, (.412, -.156, .027 * nw), (.026, .015, .015)), .008)
    # mouth: a mound, two lips, and the line or the hole between them
    d = su(d, ell(x, y, az, (.232, -.248 - drop * .45, 0), (.135, .105 + drop * .5, .160)), .06)
    mw, T, ul, ll = mouth(s, F)
    lp = F['lip']
    R = np.array(LIPR)
    d = su(d, arc(x, y, az, ul, list(.0175 * lp * R), .006), .012)
    d = su(d, arc(x, y, az, ll, list(.0215 * lp * R), .006), .012)
    ta = np.clip(az / mw, 0, 1)
    gu = np.interp(ta, T, [q[1] for q in ul]) - .0125
    gl = np.interp(ta, T, [q[1] for q in ll]) + .0165
    if s < .05:
        line = [((ul[i][0] + ll[i][0]) / 2 + .018 * R[i], (ul[i][1] + ll[i][1]) / 2 + .002, T[i] * mw * 1.04) for i in range(8)]
        d = ss(d, arc(x, y, az, line, .0045), .010)
    else:
        mid, half = (gu + gl) / 2, (gu - gl) / 2
        d = ss(d, np.maximum(np.maximum(np.abs(y - mid) - half, az - mw * .97), .165 - x), .008)
    # chin crease, and the groove from the nose
    d = ss(d, arc(x, y, az, [(.352, -.335 - drop, 0), (.330, -.328 - drop, .06)], .012), .025)
    d = ss(d, arc(x, y, z, [(.392, -.176, 0), (.386, -.205, 0)], .006), .014)
    # ears
    cx, sx = math.cos(.32), math.sin(.32)
    a1, b1 = (x + .035) * cx - (y + .015) * sx, (x + .035) * sx + (y + .015) * cx
    e1 = ell(a1, b1, az - .338 + .20 * a1, (0, 0, 0), (.076, .118, .030))
    e1 = ss(e1, ell(a1, b1, az - .368 + .20 * a1, (.008, .010, 0), (.050, .084, .026)), .014)
    e1 = su(e1, ell(a1, b1, az - .346 + .20 * a1, (.050, -.010, 0), (.018, .030, .022)), .012)
    d = su(d, e1, .016)
    return d


def field(g, d):
    """Read a grid of distances anywhere (straight lines between)."""
    def at(P):
        q = (P - g.lo) / g.h
        n = np.array(d.shape) - 2
        i = np.clip(np.floor(q).astype(int), 0, n); f = np.clip(q - i, 0, 1)
        r = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    r = r + d[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
        return r
    return at


def grad(at, P, e=.006):
    n = np.stack([at(P + np.eye(3)[k] * e) - at(P - np.eye(3)[k] * e) for k in range(3)], 1)
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))


def shade(at, P, N, reach=.20):
    """How open to the sky a point is, felt out along its own normal."""
    o = np.zeros(len(P)); w = 0
    for k, t in enumerate((.02, .045, .08, .13, reach)):
        a = .72 ** k; w += a
        o += a * np.clip(at(P + N * t) / t, 0, 1)
    return np.clip(o / w, 0, 1)


def grid(h=.0085):
    return Grid((-.52, -.60, -.44), (.54, .60, .44), h)


# ------------------------------------------------------------------ what grows on it

LINE = np.array([(-.60, -.27), (-.42, -.26), (-.30, -.215), (-.17, -.10), (-.085, .055), (.03, .105), (.10, .105), (.20, .205), (.285, .290), (.36, .318), (.60, .33)])


def scalp(x, y, lift=0.0):
    """Under zero where hair grows: over the forehead, round the ears, down to the nape."""
    return (np.interp(x, LINE[:, 0], LINE[:, 1]) + lift - y) * .80


def rnd(n, seed):
    return np.random.default_rng(seed).random(n)


def dome_pts(n, seed, jit=.35):
    """Points spread evenly over the top of a ball (up, forward, right)."""
    i = np.arange(n) + .5
    ph = np.arccos(1 - 1.35 * i / n); th = np.pi * (1 + 5 ** .5) * i
    r = np.random.default_rng(seed)
    ph = ph + (r.random(n) - .5) * jit * .3; th = th + (r.random(n) - .5) * jit
    return np.stack([np.sin(ph) * np.cos(th), np.cos(ph), np.sin(ph) * np.sin(th)], 1)


def balls(g, P, R, k=.02):
    """Lots of soft lumps, only working near each one."""
    d = np.full(g.x.shape, 1.0)
    lo, h = g.lo, g.h
    for p, r in zip(P, R):
        m = r + .07
        a = np.maximum(0, np.floor((p - m - lo) / h).astype(int)); b = np.minimum(d.shape, np.ceil((p + m - lo) / h).astype(int) + 1)
        if (a >= b).any(): continue
        q = tuple(slice(i, j) for i, j in zip(a, b))
        e = np.sqrt((g.x[q] - p[0]) ** 2 + (g.y[q] - p[1]) ** 2 + (g.z[q] - p[2]) ** 2) - r
        d[q] = su(d[q], e, k)
    return d


def tubes(g, L, k=.012):
    """Many bent, tapering ropes: [(points, radii)], only working near each one."""
    d = np.full(g.x.shape, 1.0)
    lo, h = g.lo, g.h
    for pts, rs in L:
        for i in range(len(pts) - 1):
            A, B_ = np.array(pts[i]), np.array(pts[i + 1])
            m = max(rs[i], rs[i + 1]) + .05
            a = np.maximum(0, np.floor((np.minimum(A, B_) - m - lo) / h).astype(int)); b = np.minimum(d.shape, np.ceil((np.maximum(A, B_) + m - lo) / h).astype(int) + 1)
            if (a >= b).any(): continue
            q = tuple(slice(u, v) for u, v in zip(a, b))
            d[q] = su(d[q], arc(g.x[q], g.y[q], g.z[q], [A, B_], [rs[i], rs[i + 1]]), k)
    return d


def h_crop(g, skin):
    """Short and rough on top, pushed forward."""
    x, y, z = g.x, g.y, g.z
    d = si(skin - .026 - .022 * step(y, .22, .42), scalp(x, y, .012), .03)
    L = []
    r = np.random.default_rng(21)
    for i, p in enumerate(dome_pts(80, 21, .9)):
        if p[1] < .42: continue
        A = p * np.array([.400, .350, .310]) + np.array([-.050, .130, 0])
        n = p / np.linalg.norm(p)
        w = np.array([.75, .28, 0]) + (r.random(3) - .5) * np.array([.3, .3, .9])
        L.append(([A, A + n * .035 + w * .045, A + n * .050 + w * .105], [.040, .032, .010]))
    return su(d, tubes(g, L, .010), .018)


def h_top(g, skin):
    """A high flat top over faded sides."""
    x, y, z = g.x, g.y, g.z
    f = .035 * (y - .30)
    d = box(x, y, z, (-.045, .455, 0), (.330 + f, .165, .262 + f), .085)
    d = si(d, skin - .30, .02)
    d = d + .006 * np.sin(x * 60) * np.sin(z * 60) * np.sin(y * 60)
    return np.maximum(d, .215 + .10 * step(x, .1, .3) - y)


def h_fro(g, skin, far=False):
    """
    Round, and a lot of it. (From further away it's smooth, and so's the corner at his temple: the splinters there can't be thinned
    any further, so the whole of the rest went instead.)
    """
    x, y, z = g.x, g.y, g.z
    if far: d = ell(x, y, z, (-.085, .195, 0), (.520, .470, .510))
    else:
        P = dome_pts(210, 3) * np.array([.475, .425, .465]) + np.array([-.085, .195, 0])
        d = su(ell(x, y, z, (-.085, .195, 0), (.475, .425, .465)), balls(g, P, .050 + .022 * rnd(210, 4)), .02)
    w = step1(x, .02, .24) if far else x > .12
    return si(d, scalp(x, y, -.01) * w + (-.12 - y) * .9 * (1 - w), .05)


def h_locks(g, skin, far=False):
    """Dreadlocks to the shoulder. (Fewer and thicker from further away.)"""
    x, y, z = g.x, g.y, g.z
    d = si(skin - .030 - .012 * np.abs(np.sin(np.arctan2(z, x + .05) * 9)), scalp(x, y, .0), .03)
    L = []
    r = np.random.default_rng(11)
    for ring, (n, y0, r0, ln) in enumerate([(10, .10, .36, .56)] if far else [(17, .02, .36, .50), (15, .16, .37, .56), (11, .32, .28, .60)]):
        for i in range(n):
            th = math.pi * (.40 + 1.20 * (i + .5 * (ring % 2)) / (n - 1)) if ring < 2 else math.pi * (.22 + 1.56 * i / (n - 1))
            c, s_ = math.cos(th), math.sin(th)
            L_ = ln * (.86 + .28 * r.random()); out = .055 + .035 * ring + .02 * r.random()
            A = np.array([-.05 + c * r0, y0, s_ * r0 * .92])
            pts = [A]
            for k in (.22, .5, .8, 1.0):
                pts.append(np.array([-.05 + c * (r0 + out * math.sin(min(1, k * 1.6) * 1.57) - .05 * max(0, k - .5)), y0 - L_ * k ** 1.15 + .02, s_ * (r0 * .92 + out * math.sin(min(1, k * 1.6) * 1.57))]) + (r.random(3) - .5) * .030)
            L.append((pts, [.06, .066, .064, .056, .036] if far else [.034, .036, .035, .031, .020]))
    return su(d, tubes(g, L), .02)


def h_hawk(g, skin):
    """One stripe, front to back."""
    x, y, z = g.x, g.y, g.z
    a = np.arctan2(y - .06, x + .05)
    sp = .5 + .5 * np.cos(a * 17)
    t = (.150 + .055 * sp) * step(a, .25, .75) * step(-a, -3.05, -2.4) + .015
    w = .052 - .028 * np.clip((skin - .03) / .17, 0, 1)
    d = si(skin - t, np.abs(z) - w, .025)
    return np.maximum(d, np.maximum(scalp(x, y, -.005), -.22 - y))


def h_flow(g, skin):
    """Long, pushed back off the face, out over the collar."""
    x, y, z = g.x, g.y, g.z
    az = np.abs(z)
    st = np.sin(np.arctan2(z, y + .1) * 15 + x * 5)
    t = .052 + .040 * step(y, .2, .42) + .009 * st
    d = si(skin - t, scalp(x, y, .0), .035)
    L = []
    r = np.random.default_rng(5)
    for i in range(13):
        th = math.pi * (.50 + 1.0 * i / 12)
        c, s_ = math.cos(th), math.sin(th)
        ln = .56 * (.80 + .28 * abs(c)) * (.92 + .16 * r.random())
        pts = [np.array([-.05 + c * R * 1.02, .02 - ln * k, s_ * R * .98]) + (r.random(3) - .5) * .02 for k, R in ((0, .365), (.25, .385), (.5, .355), (.78, .375), (1, .43))]
        L.append((pts, [.085, .080, .075, .058, .026]))
    return su(d, tubes(g, L, .03), .04)


def h_curls(g, skin):
    """Curls piled on top."""
    x, y, z = g.x, g.y, g.z
    P = dome_pts(210, 8, .8)
    P = P[P[:, 1] > .10]
    n = len(P)
    P = P * np.array([.375, .330, .315]) + np.array([-.035, .160, 0]) + (np.random.default_rng(9).random((n, 3)) - .5) * .045
    d = balls(g, P, .046 + .030 * rnd(n, 10), .012)
    lo = .115 + .19 * step(x, .10, .30)
    d = su(d, si(skin - .026, lo + .03 - y, .03), .02)
    return np.maximum(d, lo - .03 * np.cos(np.arctan2(z, x) * 13) * 0 - y)


def h_bun(g, skin):
    """Scraped back and tied up."""
    x, y, z = g.x, g.y, g.z
    d = si(skin - .024 - .006 * np.sin(np.arctan2(z, y - .02) * 26), scalp(x, y, .0), .03)
    b = ell(x, y, z, (-.375, .430, 0), (.120, .115, .125)) + .007 * np.sin(np.arctan2(z, y - .43) * 7 + x * 30)
    return su(d, b, .03)


def h_rows(g, skin):
    """Cornrows, with the ends hanging off the back."""
    x, y, z = g.x, g.y, g.z
    # rows run front to back: lines of the same angle over the crown
    a = np.arctan2(z, y + .02)
    row = np.abs(np.sin(a * 4.4 + np.pi / 2))
    t = .010 + .032 * row ** .7 * (.90 + .10 * np.sin(x * 95))
    d = si(skin - t, scalp(x, y, .004), .02)
    L = []
    for i in range(7):
        th = math.pi * (.68 + .64 * i / 6)
        c, s_ = math.cos(th), math.sin(th)
        pts = [np.array([-.05 + c * R, -.06 - .40 * k, s_ * R * .92]) for k, R in ((0, .355), (.3, .385), (.65, .37), (1, .385))]
        L.append((pts, [.036, .034, .031, .022]))
    return su(d, tubes(g, L), .02)


def gap(g, F, top=.35, low=1.1, wide=1.08):
    """Where no hair goes: his lips, and everything behind them, or there's hair in his mouth when he shouts. Under zero inside."""
    x, y, az = g.x, np.where(g.y < 0, g.y / F['long'], g.y), np.abs(g.z)
    mw, T, ul, ll = mouth(S0, F)
    t = np.clip(az / mw, 0, 1)
    R = np.interp(t, T, LIPR) * F['lip']
    hi = np.interp(t, T, [q[1] for q in ul]) + .0175 * R * top
    lo = np.interp(t, T, [q[1] for q in ll]) - .0215 * R * low
    return np.maximum(np.maximum(y - hi, lo - y), np.maximum(az - mw * wide, .10 - x))


def b_full(g, skin, F):
    """A proper beard: next to nothing where it starts on his cheeks and round his lips, most of it off the chin."""
    x, y, z = g.x, g.y, g.z
    m = gap(g, F)
    lineup = np.interp(x, [-.10, .02, .10, .18, .27, .34, .42], [.02, -.02, -.100, -.148, -.158, -.154, -.148]) * F['long']
    k = step(np.minimum(np.minimum(lineup - y, m), x + .035), -.005, .055)          # how far in from its edge
    t = (.022 + .045 * step(-y, .26, .47) + .006 * np.sin(z * 60 + np.sin(y * 40))) * (.25 + .75 * k)
    # the moustache has more to it than that
    t = t + .016 * np.exp(-((y / F['long'] + .182) / .032) ** 2) * step(-np.abs(z), -.175, -.120) * step(x, .24, .30)
    d = si(skin - t, (y - lineup) * .8, .010)
    d = np.maximum(d, -.035 - x)
    d = si(d, ell(x, y, z, (.12, -.22, 0), (.42, .43, .36)), .04)
    return ss(d, m, .008)


def b_goat(g, skin, F):
    """Round the mouth and off the chin."""
    x, y, z = g.x, g.y, g.z
    m = gap(g, F)
    ring = ell(x, y, z, (.32, -.305, 0), (.26, .165, .182))
    k = step(np.minimum(-ring, m), -.005, .045)
    d = si(skin - (.022 + .032 * step(-y, .34, .48)) * (.25 + .75 * k), ring, .010)
    return ss(np.maximum(d, .10 - x), m, .008)


def b_tache(g, skin, F):
    """The old man's: down past the corners of his mouth."""
    x, y, z = g.x, g.y, g.z
    az = np.abs(z)
    d = arc(x, y, az, [(.398, -.186, .0), (.392, -.190, .05), (.352, -.222, .115), (.310, -.292, .152), (.302, -.345, .150)], [.026, .034, .034, .026, .014], .01)
    return d + .005 * np.sin(z * 70 + y * 40)


# ------------------------------------------------------------------ what gets worn on it

def w_cap(g, skin):
    """Backwards. (shell, bill)"""
    x, y, z = g.x, g.y, g.z
    az = np.abs(z)
    out = su(ell(x, y, z, (-.055, .150, 0), (.462, .400, .384)), skin - .035, .03)
    ang = np.arctan2(z, x + .055)
    out = out + .008 * np.exp(-(np.abs(np.sin(ang * 3)) / .06) ** 2) * step(y, .2, .3)      # panel seams
    rim = .135 + .16 * (x + .05) * 1.0
    d = np.maximum(out, -(out + .020))
    d = np.maximum(d, (rim - y) * .95)
    d = ss(d, ell(x, y, z, (.42, .215, 0), (.30, .125, .150)), .012)                         # the gap over the strap
    strap = np.maximum(np.maximum(np.abs(out + .008) - .011, np.abs(y - rim - .018) - .017), .1 - x)
    d = np.minimum(d, strap)
    d = np.minimum(d, ell(x, y, z, (-.055, .556, 0), (.030, .016, .030)))
    # the bill hangs off the back, bent down at its sides
    bx = -x - .40
    py = .060 - .10 * bx - 1.10 * z * z
    b = np.maximum(np.abs(y - py) - .0125, (np.sqrt((np.maximum(0, x + .30) ** 2 * 0 + ((-x - .27) / .52) ** 2) + (z / .345) ** 2) - 1) * .34)
    b = np.maximum(b, x + .36)
    b = np.maximum(b, -(out + .01))
    return d, b


def w_beanie(g, skin):
    """Knitted, cuff turned up. (hat, cuff)"""
    x, y, z = g.x, g.y, g.z
    ang = np.arctan2(z, x + .055)
    out = su(ell(x, y, z, (-.070, .185, 0), (.465, .435, .385)), skin - .038, .03)
    out = su(out, ell(x, y, z, (-.16, .47, 0), (.23, .19, .20)), .08)                      # the slack at the back of it
    rib = .0055 * np.cos(ang * 30)
    hat = np.maximum(out + rib * step(y, .1, .3), .12 + .10 * x - y)
    rim = .105 + .15 * (x + .05)
    cuff = np.abs(np.abs(out - .012) - 0) - .036 + rib * 1.4
    cuff = si(cuff, np.abs(y - rim - .085) - .080, .022)
    return hat, cuff


def w_rag(g, skin):
    """A bandana, knotted behind, tails loose. (cloth, knot)"""
    x, y, z = g.x, g.y, g.z
    ang = np.arctan2(z, x + .05)
    out = su(cranium(x, y, z) - .036, skin - .024, .02) + .005 * np.sin(ang * 9 + y * 22) * step(-x, -.1, .3)
    rim = np.interp(x, [-.55, -.40, -.1, .15, .34, .5], [-.09, -.08, .060, .120, .195, .20])
    d = np.maximum(np.maximum(out, -(out + .03)), (rim - y) * .92)
    hem = np.maximum(np.abs(out - .004) - .010, np.abs(y - rim - .016) - .015)
    d = su(d, hem, .008)
    k = ell(x, y, z, (-.480, -.045, 0), (.052, .050, .062))
    for sg in (1, -1):
        L = [(-.49, -.06, sg * .02), (-.545, -.17, sg * .075), (-.545, -.32, sg * .115), (-.575, -.47, sg * .150)]
        for i in range(3):
            A, B_ = np.array(L[i]), np.array(L[i + 1])
            t = np.clip(((x - A[0]) * (B_ - A)[0] + (y - A[1]) * (B_ - A)[1] + (z - A[2]) * (B_ - A)[2]) / ((B_ - A) @ (B_ - A)), 0, 1)
            qx, qy, qz = (g_ - A[j] - (B_ - A)[j] * t for j, g_ in enumerate((x, y, z)))
            w = (.030, .048, .060, .052)[i] * (1 - t) + (.030, .048, .060, .052)[i + 1] * t
            e = np.sqrt((qx / .16) ** 2 + (qy / .9) ** 2 + (qz / 1.0) ** 2)
            k = su(k, np.maximum(np.abs(qx) - .011, np.sqrt(qy ** 2 + qz ** 2) - w), .01)
    return d, k


def w_band(g, skin):
    """A sweatband round the brow."""
    x, y, z = g.x, g.y, g.z
    out = su(cranium(x, y, z) - .012, skin - .004, .02)
    rim = .185 + .26 * (x - .30) * step(-x, -.40, .1)
    rim = np.interp(x, [-.5, -.3, 0, .2, .36], [.04, .075, .135, .185, .215])
    d = np.maximum(np.abs(out - .018) - .020, np.abs(y - rim) - .058)
    return si(np.abs(out - .018) - .021, np.abs(y - rim) - .058, .012),


def w_bucket(g, skin):
    """A bucket hat. (hat, band)"""
    x, y, z = g.x, g.y, g.z
    r = np.sqrt(((x + .055) / 1.0) ** 2 + (z / .84) ** 2)
    prof = np.interp(y, [.10, .17, .30, .50, .545], [.480, .452, .430, .385, .34])
    side = np.maximum(np.abs(r - prof + .012) - .012, np.maximum(.155 + .05 * x - y, y - .53))
    top = np.maximum(np.abs(y - .528) - .012, r - .375)
    yb = .165 - (r - .45) * .40 + .012 * np.sin(np.arctan2(z, x) * 5) + .05 * x
    brim = np.maximum(np.abs(y - yb) - .011, np.maximum(r - .640, .435 - r))
    d = su(np.minimum(side, top), brim, .018)
    band = np.maximum(np.abs(r - prof - .004) - .012, np.abs(y - .215 - .05 * x) - .026)
    return d, band


def w_shades(g, skin):
    """Wraparounds. (glass, frame)"""
    x, y, z = g.x, g.y, g.z
    az = np.abs(z)
    r = np.sqrt(((x - .02) / .405) ** 2 + (z / .348) ** 2)
    surf = np.abs(r - 1) * .36
    lo = -.052 + .050 * np.exp(-(az / .045) ** 2) + .035 * step(az, .16, .30)
    hi = .078 - .012 * step(az, .12, .28)
    lens = np.maximum(np.maximum(surf - .008, np.maximum(lo - y, y - hi)), np.maximum(.16 - x, az - .305))
    fr = np.maximum(surf - .014, np.maximum(np.abs(y - hi) - .011, .10 - x))
    arm = np.maximum(np.maximum(np.abs(az - .352 + .02 * step(x, .0, .2)) - .010, np.abs(y - .062 + .10 * np.maximum(0, -.02 - x)) - .016), np.maximum(-.09 - x, x - .19))
    return lens, np.minimum(fr, arm)


def w_mask(g, skin):
    """A bandana over the nose and mouth, down in a point."""
    x, y, z = g.x, g.y, g.z
    az = np.abs(z)
    fold = .006 * np.sin(y * 34 + az * 26)
    out = su(skin - .026, ell(x, y, z, (.10, -.30, 0), (.345, .36, .285)), .05) + fold
    top = np.interp(x, [-.5, -.3, .0, .2, .40, .5], [.02, .0, -.02, -.045, -.030, -.03])
    bot = np.interp(x, [-.5, -.3, -.05, .1, .3], [-.10, -.12, -.32, -.50, -.60])
    d = np.maximum(np.maximum(out, -(out + .028)), np.maximum((y - top) * .95, (bot - y) * .75))
    k = ell(x, y, z, (-.435, -.045, 0), (.045, .040, .055))
    return su(d, k, .01),


def w_crown(g, skin):
    """Heavy, gold, five points. (gold, stones)"""
    x, y, z = g.x, g.y, g.z
    r = np.sqrt((x + .05) ** 2 + (z / .87) ** 2)
    a = np.arctan2(z / .87, x + .05)
    tip = .335 + .155 * np.abs(((a / (2 * np.pi) * 7 + .5) % 1) - .5) * 2
    tip = .345 + .150 * (1 - 2 * np.abs(((a / (2 * np.pi) * 7) % 1) - .5)) * -1 + .150
    prof = .432 + .05 * (y - .25)
    d = np.maximum(np.abs(r - prof) - .016, np.maximum(.215 - y, (y - tip) * .62))
    d = su(d, np.maximum(np.abs(r - prof) - .026, np.abs(y - .235) - .022), .01)
    P = []
    for i in range(7):
        t = 2 * np.pi * (i + .0) / 7
        P.append((-.05 + math.cos(t) * .445, .505, math.sin(t) * .445 * .87))
    d = np.minimum(d, balls(g, np.array(P), [.026] * 7, .004))
    S = [(-.05 + math.cos(2 * np.pi * (i + .5) / 7) * .452, .300, math.sin(2 * np.pi * (i + .5) / 7) * .452 * .87) for i in range(7)]
    return d, balls(g, np.array(S), [.026] * 7, .002)


HAIR = {'crop': h_crop, 'top': h_top, 'fro': h_fro, 'locks': h_locks, 'hawk': h_hawk, 'flow': h_flow, 'curls': h_curls, 'bun': h_bun, 'rows': h_rows}
BEARD = {'full': b_full, 'goat': b_goat, 'tache': b_tache}
WEAR = {'cap': w_cap, 'beanie': w_beanie, 'rag': w_rag, 'band': w_band, 'bucket': w_bucket, 'shades': w_shades, 'mask': w_mask, 'crown': w_crown}


# ------------------------------------------------------------------ into the game

S0 = .35            # how far open his mouth is in the mesh itself
TK = .15            # a full tangent slot is this many feet

# palette slots only a bare head uses (game/crew3.ts knows them by these numbers)
FACE, MOUTH, TEETH, WEAR1, WEAR2, LENS = 26, 27, 28, 29, 30, 31
SKIN, CAGE, HAIRC, EYEC = 0, 9, 16, 17


def step1(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def travel(P):
    """How far each point goes as his mouth goes from shut to wide open."""
    x, y, z = P[:, 0], P[:, 1], np.abs(P[:, 2])
    mw, T, ul, ll = mouth(S0, FACES['a'])
    t = np.clip(z / mw, 0, 1)
    line = (np.interp(t, T, [q[1] for q in ul]) + np.interp(t, T, [q[1] for q in ll])) / 2
    soft = step1(-y, .17, .34)
    out = step1(z / mw, .80, 1.25)
    k = t ** 2.6 * (1 - out) + out
    hard = np.where(y < line, 1.30 - .30 * step1(-y, .28, .40), -.20 * (1 - step1(y, -.20, -.15)))
    w = hard * (1 - k) + soft * k
    w = w * step1(x, -.04, .15) * (1 - step1(-y, .50, .60) * (1 - step1(x, .05, .25)))
    D = np.zeros((len(P), 3))
    D[:, 1] = -.085 * w
    D[:, 0] = -.020 * np.maximum(0, w)
    # brows go up with it
    D[:, 1] += .020 * np.exp(-((y - .10) / .05) ** 2 - ((x - .34) / .10) ** 2)
    return D


def lips(P, F):
    """Over zero on his lips."""
    x, y, z = P[:, 0], P[:, 1], np.abs(P[:, 2])
    mw, T, ul, ll = mouth(S0, F)
    t = np.clip(z / mw, 0, 1)
    hi = np.interp(t, T, [q[1] for q in ul]) + .014 * F['lip'] * (1 - .55 * t ** 2)
    lo = np.interp(t, T, [q[1] for q in ll]) - .018 * F['lip'] * (1 - .55 * t ** 2)
    return np.minimum(np.minimum(hi - y, y - lo), (mw * 1.03 - z) * .6) * np.where(x > .2, 1, 0) - np.where(x > .2, 0, .1)


def row(P, N, T, AB, cd, loose, ao, F):
    """Corner records the way crew.py packs them (shade in one more column at the end)."""
    from crew import BONES, BI
    V = np.zeros((len(P), 16 + len(BONES) + 1))
    V[:, :3] = P + np.array(HO); V[:, 3:6] = N; V[:, 6:9] = np.clip(T / TK, -1, 1); V[:, 10:12] = (0, 1)
    V[:, 12] = cd; V[:, 13] = loose; V[:, 14:16] = AB; V[:, 16 + BI['head']] = 1; V[:, -1] = ao
    return V, F


def tris_of(o):
    me = o.data; me.calc_loop_triangles()
    F = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('vertices', F)
    return F.reshape(-1, 3)


def thin(o, tris):
    """Down to so many triangles (in goes: one big step can stall short)."""
    for _ in range(4):
        t = len(tris_of(o))
        if t <= tris * 1.08: break
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = max(tris / t, .12); d.use_collapse_triangulate = True
        apply(o)
        if len(tris_of(o)) > t * .97: break
    return o


def cull(o, bad, least=60):
    """Drop faces that never show, and crumbs left over, before thinning spends triangles on them."""
    P, F = verts(o), tris_of(o)
    C = P[F].mean(1); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fn /= np.maximum(1e-12, np.linalg.norm(fn, axis=1, keepdims=True))
    F = F[~bad(C, fn)]
    # islands
    par = np.arange(len(P))
    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for a, b, c in F:
        ra, rb, rc = root(a), root(b), root(c); par[rb] = ra; par[rc] = ra
    lab = np.array([root(i) for i in F[:, 0]]); u, n = np.unique(lab, return_counts=True)
    F = F[np.isin(lab, u[n >= least])]
    use = np.unique(F); m = np.full(len(P), -1); m[use] = np.arange(len(use))
    q = mesh_ob(o.name + '_c', [B(p) for p in P[use]], [tuple(int(i) for i in t) for t in m[F]])
    bpy.data.objects.remove(o)
    return q


def drop(P, F, bad):
    """Forget faces that never show, and the points only they used."""
    F = F[~bad((P[F[:, 0]] + P[F[:, 1]] + P[F[:, 2]]) / 3)]
    use = np.unique(F); m = np.full(len(P), -1); m[use] = np.arange(len(use))
    return P[use], m[F]


def join_rows(parts):
    Vs, Fs, b = [], [], 0
    for V, F in parts: Vs.append(V); Fs.append(F + b); b += len(V)
    return np.concatenate(Vs), np.concatenate(Fs)


def eyes(lv):
    """Front halves only. Paint coordinates: out from the nose, up, in eyeball radii (his left one filed 4 along)."""
    out = []
    n, m = ((14, 7), (8, 4), (5, 2))[2 - lv]
    r = ER - .006
    for sg in (1, -1):
        P, F = [], []
        for j in range(m + 1):
            a = 1.35 * j / m
            for i in range(n):
                t = 2 * math.pi * i / n
                P.append((math.cos(a) * r, math.sin(a) * math.sin(t) * r, math.sin(a) * math.cos(t) * r))
        for j in range(m):
            for i in range(n):
                a, b, c, e = j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i
                F += [(a, b, c), (a, c, e)] if j else [(a, c, e)]
        P = np.array(P); F = np.array(F)
        N = P / np.linalg.norm(P, axis=1, keepdims=True)
        v = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        if (v * N[F[:, 0]]).sum(1).mean() < 0: F = F[:, ::-1]
        AB = np.stack([P[:, 2] * sg / r + (4 if sg < 0 else 0), P[:, 1] / r], 1)
        Q = P + np.array([EYE[0], EYE[1], sg * EYE[2]])
        ao = np.clip(.62 + .5 * (1 - np.abs(P[:, 1] / r - .1)), 0, 1)
        out.append(row(Q, N, np.zeros_like(P), AB, EYEC, 0, ao, F))
    return out


def teeth():
    """A band each, top and bottom; the bottom one goes with the jaw. Paint coordinates count the gaps."""
    out = []
    for top in (1, 0):
        P, F = [], []
        n = 9
        for i in range(n):
            z = -.092 + .184 * i / (n - 1)
            x = .318 - 5.0 * z * z
            y0, y1 = (-.214, -.246) if top else (-.262 - 1.3 * .085 * S0 - .004, -.262 - 1.3 * .085 * S0 + .026)
            P += [(x, y0, z), (x + .004, y1, z)]
        for i in range(n - 1): a = i * 2; F += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
        P = np.array(P); F = np.array(F)
        N = np.stack([np.ones(len(P)), np.zeros(len(P)), P[:, 2] * 8], 1); N /= np.linalg.norm(N, axis=1, keepdims=True)
        v = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        if (v * N[F[:, 0]]).sum(1).mean() < 0: F = F[:, ::-1]
        T = np.zeros_like(P)
        if not top: T[:, 1] = -.1105; T[:, 0] = -.02
        out.append(row(P, N, T, np.stack([P[:, 2] / .023, P[:, 1] * 0], 1), TEETH, 0, .8, F))
    return out


def tongue():
    """Lies behind the bottom teeth and goes with the jaw. (A 1 in its paint slot is what tells it from the dark round it.)"""
    n, m = 7, 4
    P, F = [], []
    for j in range(m):
        u = j / (m - 1)                                  # back to front
        for i in range(n):
            v = 2 * i / (n - 1) - 1
            w = .078 * (1 - .45 * u ** 2.5)
            P.append((.175 + .132 * u - .018 * v * v * u, -.262 - 1.3 * .085 * S0 + .034 - .020 * u ** 2 - .030 * v * v + .007 * (abs(v) < .1) * -1, w * v))
    for j in range(m - 1):
        for i in range(n - 1): a = j * n + i; F += [(a, a + 1, a + n + 1), (a, a + n + 1, a + n)]
    P = np.array(P); F = np.array(F)
    N = np.zeros_like(P)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    if fn[:, 1].mean() < 0: F = F[:, ::-1]; fn = -fn
    for i in range(3): np.add.at(N, F[:, i], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    T = np.zeros_like(P); T[:, 1] = -.1105; T[:, 0] = -.02
    return row(P, N, T, np.tile([1., 0.], (len(P), 1)), MOUTH, 0, np.repeat([.35, .6, .85, .9], n), F)


def face_rows(F, g=None):
    """One kind of head at three levels of detail."""
    g = g or grid()
    d = sculpt(g.x, g.y, g.z, S0, F)
    at = field(g, d)
    hi = g.mesh('head', d)
    out = {}
    hi = cull(hi, lambda C, n: C[:, 1] < -.80)
    for lv, n in ((2, 3600), (1, 1000), (0, 230)):
        o = copy(hi, 'h%d' % lv)
        thin(o, n)
        P, f = drop(verts(o), tris_of(o), lambda c: c[:, 1] < -.585)
        N = grad(at, P, .006 if lv == 2 else .014)
        ao = shade(at, P, N)
        AB = np.stack([lips(P, F), -scalp(P[:, 0], P[:, 1])], 1)
        # inside the mouth: anything well behind the lips and not on the outside of the face
        mw = mouth(S0, F)[0]
        C = P[f].mean(1); cn = N[f].mean(1)
        inn = (np.abs(C[:, 2]) < mw * .99) & (C[:, 1] < -.20) & (C[:, 1] > -.335) & (C[:, 0] < .335 - 4.4 * C[:, 2] ** 2) & (C[:, 0] > .13)
        parts = []
        for cd, sel in ((FACE, ~inn), (MOUTH, inn)):
            if not sel.any(): continue
            u = np.unique(f[sel]); m = np.full(len(P), -1); m[u] = np.arange(len(u))
            parts.append(row(P[u], N[u], travel(P[u]), AB[u], cd, 0, ao[u] * (.35 if cd == MOUTH else 1), m[f[sel]]))
        parts += eyes(lv)
        if lv == 2: parts += teeth() + [tongue()]
        out['%d' % lv] = join_rows(parts)
        bpy.data.objects.remove(o)
    bpy.data.objects.remove(hi)
    return out


def swing_of(kind, P):
    """How freely it swings: only what hangs."""
    y = P[:, 1]
    if kind in ('locks', 'rows'): return .42 * step1(-y, .05, .60) ** 1.4
    if kind == 'flow': return .34 * step1(-y, .15, .62) ** 1.4
    if kind == 'rag': return .95 * step1(-y, .07, .50) * step1(-P[:, 0], .40, .47)
    if kind == 'mask': return .22 * step1(-y, .40, .60)
    return np.zeros(len(P))


#            near, far
TRIS = {'crop': (760, 130), 'top': (260, 60), 'fro': (980, 170), 'locks': (1250, 260), 'hawk': (300, 70), 'flow': (760, 170), 'curls': (1000, 170), 'bun': (520, 120), 'rows': (900, 190),
        'full': (460, 100), 'goat': (320, 70), 'tache': (170, 40),
        'cap': (640, 170), 'beanie': (760, 170), 'rag': (620, 160), 'band': (220, 70), 'bucket': (520, 160), 'shades': (330, 70), 'mask': (420, 110), 'crown': (760, 180),
        'locks_u': (820, 170), 'flow_u': (460, 100), 'rows_u': (420, 100)}


#: big round hair is skinned from every so many-th point: thinning it from the fine one folds it up
COARSE = {'fro': 3, 'curls': 2}


def skin_of(name, g, d):
    k = COARSE.get(name, 1)
    if k == 1: return g.mesh(name, d)
    q = Grid.__new__(Grid); q.lo, q.h = g.lo, g.h * k
    return q.mesh(name, d[::k, ::k, ::k])


def piece(name, ds, g, skin, sat, tr):
    """Hair, a beard or something worn: [(distances, palette slot)] on one grid, near and far."""
    kind = name.split('_')[0]
    allin = skin
    for d, _ in ds: allin = np.minimum(allin, d)
    uat = field(g, allin)
    total = [None, None]
    for d, cd in ds:
        at = field(g, d)
        hi = skin_of(name, g, d)
        def bad(C, fn):
            sd = sat(C)
            return (sd < -.012) | ((sd < .078) & ((fn * grad(sat, C, .012)).sum(1) < -.35) & (kind in WEAR and kind != 'shades'))
        hi = cull(hi, bad)
        share = len(hi.data.polygons)
        for k in (0, 1):
            total[k] = total[k] or []
        total[0].append((hi, at, cd, share))
    allsh = sum(q[3] for q in total[0])
    out = {}
    for lv in (1, 0):
        parts = []
        for hi, at, cd, share in total[0]:
            o = copy(hi, 'p')
            thin(o, max(16, int(tr[1 - lv] * share / allsh)))
            P, f = verts(o), tris_of(o)
            N = grad(at, P, .007)
            # (so few flat bits cut the corners of a skull, and his own comes through: a little further out with them)
            if lv == 0 and kind in HAIR: P = P + N * .016
            fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); fn /= np.maximum(1e-9, np.linalg.norm(fn, axis=1, keepdims=True))
            if (fn * N[f].mean(1)).sum(1).mean() < 0: f = f[:, ::-1]
            ao = .25 + .75 * shade(uat, P, N, .16)
            T = travel(P) if kind in ('full', 'goat', 'tache', 'mask') else np.zeros_like(P)
            if kind == 'tache': T *= .25
            AB = np.stack([np.arctan2(P[:, 2], P[:, 0] + .05) * .43, P[:, 1]], 1)
            parts.append(row(P, N, T, AB, cd, swing_of(kind, P), ao, f))
            bpy.data.objects.remove(o)
        out[str(lv)] = join_rows(parts)
    for q in total[0]: bpy.data.objects.remove(q[0])
    return out


# Plain round things come out cleaner (and far cheaper) as rings laid on the skull than thinned from a solid.

AX = -.055          # the axis they go round


def out_to(at, y, th, o, squash=.87):
    """The point `o` off the surface of `at` at height y, on the ray going th round the axis."""
    lo, hi = np.full(np.broadcast(y, th).shape, .10), np.full(np.broadcast(y, th).shape, .75)
    c, s_ = np.cos(th), np.sin(th) * squash
    for _ in range(18):
        m = (lo + hi) / 2
        ins = at(np.stack([AX + c * m, y + 0 * m, s_ * m], -1).reshape(-1, 3)).reshape(m.shape) < o
        lo, hi = np.where(ins, m, lo), np.where(ins, hi, m)
    m = (lo + hi) / 2
    return np.stack([AX + c * m, y + 0 * m, s_ * m], -1)


def sheet(R, shut=True, cap=False):
    """Skin over rings of points [rings][round][xyz]. `cap`: the last ring closes to a point."""
    k, n = R.shape[:2]
    P = R.reshape(-1, 3); F = []
    for j in range(k - 1):
        for i in range(n if shut else n - 1):
            a, b, c, d = j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i
            F += [(a, b, c), (a, c, d)]
    if cap:
        P = np.concatenate([P, P[-n:].mean(0, keepdims=True) + [[0, .004, 0]]])
        for i in range(n): F.append(((k - 1) * n + i, (k - 1) * n + (i + 1) % n, len(P) - 1))
    F = np.array(F)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    N = np.zeros_like(P)
    for i in range(3): np.add.at(N, F[:, i], fn)
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))
    # facing out from the middle of his head
    if ((P - np.array([AX, .05, 0])) * N).sum(1).mean() < 0: N = -N; F = F[:, ::-1]
    return P, N, F


def rim_y(at, f, th, o):
    """Heights for a rim whose height depends on how far forward it is."""
    y = np.full(th.shape, .12)
    for _ in range(5): y = f(out_to(at, y, th, o)[..., 0])
    return y


def hoop(at, f, prof, n):
    """A band lying on the head: f(x) the height of its middle, prof [(up, off the skin)] across it."""
    th = 2 * np.pi * np.arange(n) / n
    y0 = rim_y(at, f, th, prof[len(prof) // 2][1])
    return sheet(np.stack([out_to(at, y0 + u, th, o) for u, o in prof]))


def m_band(at, lv):
    f = lambda x: np.interp(x, [-.5, -.3, 0, .2, .36], [.050, .085, .140, .185, .215])
    prof = [(-.066, .004), (-.060, .040), (0, .054), (.060, .040), (.066, .004)] if lv else [(-.062, .004), (-.03, .05), (.03, .05), (.062, .004)]
    return [(hoop(at, f, prof, 34 if lv else 14), WEAR1)]


def m_beanie(at, lv):
    n = 30 if lv else 13
    th = 2 * np.pi * np.arange(n) / n
    f = lambda x: .105 + .15 * (x + .05)
    y0 = rim_y(at, f, th, .05)
    big = lambda P: np.minimum(at(P), su(su(ell(P[:, 0], P[:, 1], P[:, 2], (-.070, .185, 0), (.430, .400, .350)), ell(P[:, 0], P[:, 1], P[:, 2], (-.17, .46, 0), (.21, .18, .18)), .08), at(P), .02))
    rows = []
    c = np.array([-.075, .16, 0])
    y1 = y0 + .12
    base = out_to(big, y1, th, .036)
    for t in ((0, .16, .34, .52, .70, .86, .96) if lv else (0, .4, .75)):
        # up the outside, in toward the top
        e = t * np.pi / 2
        d = (base - c) * [1, 0, 1]; h = np.linalg.norm(d, axis=1, keepdims=True); d = d / h
        a0 = np.arctan2(base[:, 1] - c[1], h[:, 0]); a = a0 + (np.pi / 2 - a0) * t
        ray = np.concatenate([d[:, :1] * np.cos(a)[:, None], np.sin(a)[:, None], d[:, 2:] * np.cos(a)[:, None]], 1)
        lo, hi = np.full(n, .12), np.full(n, .8)
        for _ in range(18):
            m = (lo + hi) / 2; ins = big(c + ray * m[:, None]) < .036
            lo, hi = np.where(ins, m, lo), np.where(ins, hi, m)
        rows.append(c + ray * m[:, None])
    dome = sheet(np.stack(rows), cap=True)
    prof = [(-.004, .010), (0, .058), (.050, .078), (.120, .078), (.165, .066), (.170, .030)] if lv else [(-.004, .01), (.02, .07), (.15, .072), (.168, .03)]
    cuff = sheet(np.stack([out_to(big, y0 + u, th, o) for u, o in prof]))
    return [(dome, WEAR1), (cuff, WEAR2)]


def m_bucket(at, lv):
    n = 32 if lv else 14
    th = 2 * np.pi * np.arange(n) / n
    def ring(r, y, wave=0.0, tip=.05): 
        x = AX + np.cos(th) * r
        return np.stack([x, y + tip * x + wave * np.sin(th * 5 + .6), np.sin(th) * r * .85], 1)
    crown = [(.462, .150), (.447, .235), (.432, .33), (.415, .43), (.388, .520)]
    lid = [(.388, .520), (.372, .542), (.20, .556)]
    if not lv: crown = [crown[0], crown[2], crown[4]]; lid = [lid[0], lid[2]]
    brim = [(.462, .158), (.55, .118), (.650, .058)]
    out = [(sheet(np.stack([ring(*q) for q in crown])), WEAR1), (sheet(np.stack([ring(*q) for q in lid]), cap=True), WEAR1)]
    out.append((sheet(np.stack([ring(r, y, w) for (r, y), w in zip(brim, (0, .006, .014))])), WEAR1))
    out.append((sheet(np.stack([ring(.462, .172), ring(.474, .176), ring(.462, .238), ring(.448, .242)] if lv else [ring(.476, .172), ring(.462, .24)])), WEAR2))
    return out


MADE = {'band': m_band, 'beanie': m_beanie, 'bucket': m_bucket}


def made(nm, g, skin, sat):
    """One of those, near and far, shaded by the solid version of itself."""
    allin = skin
    for d in WEAR[nm](g, skin): allin = np.minimum(allin, d)
    uat = field(g, allin)
    out = {}
    for lv in (1, 0):
        parts = []
        for (P, N, F), cd in MADE[nm](sat, lv):
            ao = .25 + .75 * shade(uat, P + N * .012, N, .16)
            # the underside of a brim is drawn by its back faces
            AB = np.stack([np.arctan2(P[:, 2], P[:, 0] + .05) * .43, P[:, 1]], 1)
            parts.append(row(P, N, np.zeros_like(P), AB, cd, 0, ao, F))
        out[str(lv)] = join_rows(parts)
    return out


def under(d, g):
    """What's left hanging below a hat."""
    return np.maximum(d, g.y - .105 - .15 * (g.x + .05))


def build(what, out):
    """Make the named pieces ('face_a', 'crop', 'full_b', 'cap'...) and save their rows. (A beard's cut to fit the one face.)"""
    save = {}
    g = wide_grid()
    skin, sat = None, None
    for nm in what:
        fresh()
        if nm.startswith('face_'):
            r = face_rows(FACES[nm[5:]])
        else:
            base, _, of = nm.partition('_')
            if skin is None:
                skin = np.minimum(np.minimum(sculpt(g.x, g.y, g.z, S0, FACES['a']), sculpt(g.x, g.y, g.z, S0, FACES['b'])), sculpt(g.x, g.y, g.z, S0, FACES['c']))
                sat = field(g, skin)
            if nm in MADE:
                for lv, (V, F) in made(nm, g, skin, sat).items(): save[f'{nm}{lv}_v'], save[f'{nm}{lv}_f'] = V, F; print(nm, lv, len(V), len(F), flush=True)
                continue
            on, at = skin, sat
            if base in HAIR:
                d = HAIR[base](g, skin); ds = [(under(d, g) if of == 'u' else d, HAIRC)]
            elif base in BEARD:
                if of: on = sculpt(g.x, g.y, g.z, S0, FACES[of]); at = field(g, on)
                ds = [(BEARD[base](g, on, FACES[of or 'a']), HAIRC)]
            else:
                q = WEAR[base](g, skin)
                ds = list(zip(q, {'crown': (CAGE, LENS), 'shades': (LENS, WEAR2)}.get(base, (WEAR1, WEAR2))))
            r = piece(nm, ds, g, on, at, TRIS.get(nm) or TRIS[base])
            if nm in ('fro', 'locks'): r['0'] = piece(nm, [(HAIR[nm](g, skin, True), HAIRC)], g, on, at, TRIS[nm])['0']
        for lv, (V, F) in r.items():
            save[f'{nm}{lv}_v'], save[f'{nm}{lv}_f'] = V, F
        print(nm, {k: (len(v[0]), len(v[1])) for k, v in r.items()}, flush=True)
    np.savez_compressed(out, **save)


ALL = ['face_a', 'face_b', 'face_c'] + list(HAIR) + ['locks_u', 'flow_u', 'rows_u'] + [f'{b}_{f}' for b in ('full', 'goat') for f in FACES] + ['tache'] + list(WEAR)


def wide_grid(h=.0095):
    return Grid((-.98, -.70, -.72), (.72, .72, .72), h)


if __name__ == '__main__':
    import sys
    a = sys.argv[sys.argv.index('--') + 1:]
    if a[0] == 'build':          # build <out.npz> <share> <of how many>
        build(ALL[int(a[2])::int(a[3])], a[1]); sys.exit()
    fresh()
    s = float(a[1]) if len(a) > 1 else 0
    f, *on = (a[2] if len(a) > 2 else 'a').split('+')
    F = FACES[f]
    g = grid(float(a[3]) if len(a) > 3 else .0085)
    o = g.mesh('skin_head', sculpt(g.x, g.y, g.z, s, F))
    for sg in (1, -1):
        ball('eye', (EYE[0], EYE[1], sg * EYE[2]), (ER - .006,) * 3, 28, 18)
        ball('iris', (EYE[0] + .056, EYE[1] + .002, sg * (EYE[2] - .002)), (.026, .032, .032), 18, 12)
    if on:
        w = wide_grid(.0115)
        sk = sculpt(w.x, w.y, w.z, 0, F)
        for k in on:
            if k in HAIR: w.mesh('hair_' + k, HAIR[k](w, sk))
            elif k in BEARD: w.mesh('hair_' + k, BEARD[k](w, sk, F))
            else:
                for i, d in enumerate(WEAR[k](w, sk)):
                    w.mesh(('gold' if k == 'crown' and not i else 'dark' if k == 'shades' else 'cloth' if not i else 'trim') + '_' + k, d)
    bpy.ops.wm.save_as_mainfile(filepath=a[0])
    print(len(o.data.vertices))
