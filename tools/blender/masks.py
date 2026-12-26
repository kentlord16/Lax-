# What's stuck to the goalies' masks (src/data/masks.ts): ears, horns, a fin, a spider. The paint's drawn by the game itself;
# these are the bits that stand off it. Laid on the outside of the shell lids.py builds, in the shell's own frame (its middle at
# nought, x forward, y up, z right), and moved to the head's at the end.
#   $PY $B/masks.py -- build work/mesh_h5.npz [names]          then crew.py -- pack as usual
import math
import numpy as np
import bpy
from mathutils.bvhtree import BVHTree
from heads import CAGE, LENS, WEAR1, WEAR2, join_rows, row, sheet
from hats import both, curve, flip, loft, openness, puck
from sdf import Grid, ell, su

HELM, PAD, DARK, BLACK = 8, 10, 11, 21
SHIFT = np.array([-.01, .05, 0])


# ------------------------------------------------------------------ the shell, and places on it (the game's painter has the same three)

def shell(x, y, z):
    yy = np.where(y < 0, y / 1.45, y)
    o = ell(x + .03, yy, z, (0, 0, 0), (.62, .57, .52))
    o = su(o, ell(x, y, z, (.20, -.45, 0), (.36, .34, .31)), .16)
    return su(o, ell(x, y, z, (-.28, -.32, 0), (.32, .24, .40)), .12)


def hit(o, d, lift=0.0):
    o, d = np.array(o, float), np.array(d, float)
    a, b = 0., 1.4
    for _ in range(26):
        t = (a + b) / 2; p = o + d * t
        a, b = (t, b) if float(shell(*p)) < lift else (a, t)
    return o + d * a


def front(z, y, lift=0.0): return hit((0, y, z), (1, 0, 0), lift)
def around(az, y, lift=0.0): return hit((-.03, y, 0), (math.cos(az), 0, math.sin(az)), lift)
def over(t, z, lift=0.0): return hit((-.03, 0, z), (math.cos(t), math.sin(t), 0), lift)


def off(p):
    e = .004
    g = np.array([float(shell(p[0] + e * i, p[1] + e * j, p[2] + e * k)) - float(shell(p[0] - e * i, p[1] - e * j, p[2] - e * k)) for i, j, k in ((1, 0, 0), (0, 1, 0), (0, 0, 1))])
    return g / np.linalg.norm(g)


def unit(v): v = np.array(v, float); return v / np.linalg.norm(v)


# ------------------------------------------------------------------ shapes

def closed(R, back, face):
    """Rings of points skinned and capped at both ends."""
    k, n = R.shape[:2]
    V = np.concatenate([R.reshape(-1, 3), [back, face]]); F = []
    for j in range(k - 1):
        for i in range(n):
            q = [j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i]
            F += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    for i in range(n): F += [((i + 1) % n, i, k * n), ((k - 1) * n + i, (k - 1) * n + (i + 1) % n, k * n + 1)]
    F = np.array(F)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:, i], fn)
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))
    return V, N, F


def dish(c, ax, up, prof, n, shape=None, w=1., h=1., bow=0.):
    """An ear: [(how far out, how far forward)] from the middle of its back, round the edge, to the middle of its face.
    shape(angle): how far out its edge is that way (0 his right, a quarter turn the tip). bow: how much the sides come forward."""
    c, ax = np.array(c, float), unit(ax)
    u = np.array(up, float); u = unit(u - ax * (u @ ax)); s = np.cross(u, ax)
    th = np.pi / 2 + 2 * np.pi * np.arange(n) / n
    k = np.ones(n) if shape is None else shape(th)
    at = lambda r, d: c + np.outer(np.cos(th) * k * r * w, s) + np.outer(np.sin(th) * k * r * h, u) + ax * d + np.outer(bow * (np.cos(th) * k * r * w) ** 2, ax)
    R = np.stack([at(r, d) for r, d in prof[1:-1]])
    V, N, F = closed(R, c + ax * prof[0][1], c + ax * prof[-1][1])
    # (which way round it came out)
    if (N[len(R) * n + 1] @ ax) < 0: N, F = -N, F[:, ::-1]
    return V, N, F


def point(p=6.):
    """Three sides with a corner at the top, softened."""
    def f(th):
        q = sum(np.maximum(0, np.cos(th - math.radians(a))) ** p for a in (30, 150, 270))
        return q ** (-1 / p)
    return f


def orb(c, r, n, m, ax=(0, 1, 0), long=1.):
    return puck(c, unit(ax), [(r * math.sin(t), -r * long * math.cos(t)) for t in np.linspace(.42, math.pi - .42, m)], n)


def horn(pts, r, k, n, flat=1., side=(1, 0, 0), sq=0.):
    L = curve(pts, k)
    q = np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(r)), r)
    return loft(L, q, q * flat, n, side, sq=sq)


def ringlet(c, a, b, R, r, n, m, lo=0., hi=2 * math.pi):
    """A bent bar round `c`, from angle lo to hi, in the plane of a and b."""
    c, a, b = np.array(c, float), unit(a), unit(b)
    full = hi - lo > 6.2
    L = np.array([c + (a * math.cos(t) + b * math.sin(t)) * R for t in np.linspace(lo, hi, n)])
    return loft(L, r, r, m, np.cross(a, b), ends=not full, sq=0.)


# ------------------------------------------------------------------ one for each: (near or far) -> [(points, normals, faces), palette slot]

def tiger(lv):
    out = []
    n = 16 if lv else 8
    p = over(1.22, .29); up = unit(off(p) + (-.1, .5, .1)); ax = (.86, .02, .34)
    c = p + up * .085
    ear = [(0, -.05), (.10, -.052), (.150, -.030), (.166, .004), (.150, .026), (.118, .010), (0, -.02)] if lv else [(0, -.05), (.13, -.04), (.166, .004), (.12, .02), (0, .0)]
    for m in both(dish(c, ax, up, ear, n, w=.96, h=1.05, bow=.5)): out.append((m, WEAR1))
    for m in both(dish(c + unit(ax) * .010, ax, up, [(0, -.03), (.128, -.012), (.126, .016), (.07, .004), (0, -.008)] if lv else [(0, -.03), (.12, .012), (0, .006)], n, w=.96, h=1.05, bow=.5)): out.append((m, HELM))
    if lv:
        for m in both(dish(c + unit(ax) * .020 - up * .02, ax, up, [(0, -.03), (.088, -.012), (.084, .008), (0, .002)], 12, w=.9, h=1.1, bow=.5)): out.append((m, WEAR2))
    return out


def fin(lv):
    k, n = (9, 10) if lv else (5, 6)
    L = curve([(-.05, .50, 0), (-.09, .66, 0), (-.19, .85, 0), (-.37, 1.02, 0), (-.47, 1.055, 0)], k)
    u = np.linspace(0, 1, k)
    out = [(loft(L, np.interp(u, [0, .3, .62, .88, 1], [.30, .235, .150, .062, .010]), np.interp(u, [0, .5, 1], [.062, .040, .006]), n, (1, 0, 0), sq=0.), HELM)]
    # a small one behind it, and the two at the sides that he steers with
    out.append((horn([(-.52, .24, 0), (-.60, .33, 0), (-.71, .39, 0)], [.10, .055, .006], 5 if lv else 3, 8 if lv else 5, .30, (0, 1, 0)), HELM))
    for m in both(loft(curve([(-.10, -.10, .47), (-.17, -.14, .60), (-.30, -.20, .73)], 6 if lv else 3), [.120, .105, .084, .060, .034, .006] if lv else [.12, .075, .006], [.026, .022, .018, .014, .010, .004] if lv else [.026, .016, .004], 8 if lv else 5, (1, 0, 0), sq=0.)): out.append((m, HELM))
    return out


def ears(lv):
    out = []
    n = 18 if lv else 9
    for sg in (1, -1):
        p = over(1.20, sg * .27); up = unit(off(p) * .6 + (-.12, .8, sg * .10)); ax = np.array((.90, .05, sg * .30))
        c = p + up * .075
        tri = point(7)
        # somebody's had a piece out of the left one
        f = tri if sg > 0 else lambda th: tri(th) * (1 - .30 * np.exp(-((np.mod(th, 2 * np.pi) - 2.62) / .16) ** 2))
        out.append((dish(c, ax, up, [(0, -.040), (.085, -.044), (.112, -.022), (.120, .006), (.108, .020), (.086, .006), (0, -.012)] if lv else [(0, -.04), (.10, -.03), (.12, .006), (0, .0)], n, f, 1.0, 1.36, bow=.9), HELM))
        out.append((dish(c + unit(ax) * .014 - up * .012, ax, up, [(0, -.03), (.078, -.010), (.074, .008), (0, -.004)] if lv else [(0, -.03), (.075, .012), (0, .006)], n, tri, .92, 1.34, bow=.9), WEAR2))
    return out


def spider(lv):
    out = []
    p = over(1.10, .10, .0); n = off(p); f = unit(np.array((.75, 0, -.18)) - n * (np.array((.75, 0, -.18)) @ n)); s = np.cross(n, f)
    c = p + n * .082
    out.append((orb(c - f * .115 + n * .012, .104, 12 if lv else 7, 7 if lv else 4, f, 1.16), WEAR2))
    out.append((orb(c + f * .035, .062, 10 if lv else 6, 5 if lv else 3, f, 1.05), WEAR2))
    if lv:
        # the mark on its back, and what it sees you with
        out.append((dish(c - f * .125 + n * .108, n, f, [(0, -.02), (.034, -.008), (.030, .006), (0, .009)], 8, lambda th: 1 + .5 * np.cos(2 * th - np.pi), .8, 1.3), LENS))
        for q in (1, -1): out.append((orb(c + f * .088 + s * q * .022 + n * .022, .014, 5, 3, f), BLACK))
    # legs: up to a knee, then down to wherever the shell is
    for sg in (1, -1):
        for a, r, kn in ((.42, .30, .15), (1.10, .29, .17), (1.86, .30, .17), (2.62, .34, .15)):
            d = f * math.cos(a) + s * sg * math.sin(a)
            foot = p + d * r
            foot = hit((-.03, 0, 0), unit(foot - (-.03, 0, 0)), .004)
            root = c + f * .02 + d * .045
            knee = p + d * r * .56 + n * kn
            L = curve([root, knee, foot + n * .05 + d * .012, foot], 6 if lv else 4)
            out.append((loft(L, np.linspace(.0155, .006, len(L)), np.linspace(.0155, .006, len(L)), 4 if lv else 3, (.3, 1, .2), ends=False), WEAR2))
    return out


def bhorns(lv):
    k, n = (10, 9) if lv else (5, 5)
    P = [(-.03, .285, .37), (-.03, .345, .545), (.03, .455, .700), (.15, .620, .750), (.30, .790, .690)]
    r = [.112, .098, .076, .044, .004]
    out = [(m, WEAR2) for m in both(horn(P, r, k, n))]
    # dark at the tips, and where they grow out of
    L = curve(P, 21)
    out += [(m, WEAR1) for m in both(loft(L[15:], np.array([.0465, .039, .030, .021, .012, .003]) + .004, np.array([.0465, .039, .030, .021, .012, .003]) + .004, 7 if lv else 4, sq=0.))]
    out += [(m, WEAR1) for m in both(puck((-.03, .290, .385), unit((0, .35, 1)), [(.128, -.05), (.140, .004), (.128, .034), (.104, .046)] if lv else [(.135, -.04), (.13, .04)], 12 if lv else 6))]
    # ears under them
    out += [(m, HELM) for m in both(loft(curve([(-.12, .110, .46), (-.15, .115, .60), (-.16, .085, .73), (-.14, .040, .83)], 6 if lv else 3), [.040, .074, .088, .072, .042, .006] if lv else [.05, .085, .006], [.030, .026, .022, .018, .012, .004] if lv else [.03, .02, .004], 7 if lv else 4, (.55, .8, 0), sq=0.))]
    # and the ring
    c = front(0, -.575)
    out.append((ringlet(c + (.018, -.070, 0), (0, 0, 1), (.28, -1, 0), .082, .0165, 17 if lv else 8, 6 if lv else 3), CAGE))
    return out


def owl(lv):
    out = []
    for sg in (1, -1):
        # tufts
        for i, (z, back, h, w, cd) in enumerate([(.225, -.06, .30, .058, WEAR2), (.285, -.10, .25, .054, HELM), (.175, -.11, .20, .048, WEAR1)] if lv else [(.25, -.08, .29, .075, WEAR2)]):
            p = over(1.16 + i * .05, sg * z)
            q = [p - off(p) * .04, p + (back * .3, h * .42, sg * .035), p + (back, h * .82, sg * .10), p + (back * 2.1, h * 1.08, sg * .125)]
            out.append((horn(q, [w, w * 1.1, w * .72, .005], 6 if lv else 4, 6 if lv else 4, .34, (.75, .1, -sg * .6)), cd))
        # eyes like lamps
        p = front(sg * .18, .285); n = unit(off(p) + (.55, 0, 0))
        out.append((puck(p, n, [(.090, -.040), (.094, .012), (.080, .036), (.050, .050)] if lv else [(.092, -.03), (.07, .044)], 16 if lv else 8), BLACK))
        q = p + n * .043 + (0, -.002, -sg * .006)
        out.append((puck(q, n, [(.050, -.020), (.048, .006), (.028, .017)] if lv else [(.048, -.02), (.044, .012)], 12 if lv else 6), DARK))
        if lv: out.append((orb(q + n * .010 + (0, .022, -.018), .013, 5, 3, n), PAD))
        # brows, coming down to the middle
        L = [front(sg * z, y, .012 + .030 * t) for z, y, t in ((.030, .245, 1), (.115, .375, 1), (.230, .455, .8), (.350, .500, .3))]
        out.append((horn(L, [.018, .040, .036, .008], 7 if lv else 4, 5 if lv else 4, .8, (0, .5, sg * .5)), WEAR2))
    # beak
    b = [front(0, .275) - (.03, 0, 0), front(0, .235) + (.055, 0, 0), front(0, .20) + (.092, -.045, 0), front(0, .20) + (.082, -.125, 0)]
    out.append((horn(b, [.050, .050, .034, .004], 7 if lv else 4, 7 if lv else 5, 1., (0, 0, 1)), BLACK))
    return out


def bot(lv):
    c = over(math.pi / 2, 0) + (-.02, .0, 0)
    out = [(puck(c, (0, 1, 0), [(.105, -.03), (.108, .022), (.080, .036), (.046, .042), (.040, .070)] if lv else [(.105, -.03), (.07, .04)], 14 if lv else 7), CAGE)]
    if lv:
        # a spring, then the bulb
        t = np.linspace(0, 3.6 * 2 * math.pi, 26)
        L = np.stack([c[0] + np.cos(t) * .034, c[1] + .065 + t / t[-1] * .135, np.sin(t) * .034], 1)
        out.append((loft(L, .0095, .0095, 4, (0, 1, 0)), CAGE))
    out.append((loft(np.array([c + (0, .05, 0), c + (0, .235, 0)]), .012, .012, 5 if lv else 3), CAGE))
    out.append((puck(c + (0, .225, 0), (0, 1, 0), [(.034, -.012), (.034, .012)], 8 if lv else 5), CAGE))
    out.append((orb(c + (0, .282, 0), .062, 12 if lv else 7, 7 if lv else 4), LENS))
    for m in both(puck((-.06, .02, .485), (0, 0, 1), [(.150, -.04), (.156, .020), (.128, .044), (.082, .046), (.078, .030), (.040, .030), (.038, .078)] if lv else [(.15, -.04), (.13, .04), (.04, .07)], 16 if lv else 8)): out.append((m, CAGE))
    if lv:
        for m in both(orb((-.06, .02, .567), .034, 8, 4, (0, 0, 1), .8)): out.append((m, LENS))
    # somebody winds him up
    b = around(math.pi, .06)
    out.append((puck(b, (-1, 0, 0), [(.052, -.03), (.052, .024), (.022, .030), (.022, .130)] if lv else [(.045, -.03), (.022, .13)], 8 if lv else 5), CAGE))
    for q in (1, -1): out.append((ringlet(b + (-.185, q * .074, 0), (1, 0, 0), (0, 1, 0), .062, .021, 13 if lv else 6, 6 if lv else 3), WEAR2))
    return out


def dragon(lv):
    out = []
    S = [(.98, .11, .070), (1.26, .16, .080), (1.55, .20, .088), (1.85, .20, .086), (2.15, .17, .080), (2.45, .14, .070), (2.75, .10, .060)]
    for t, h, w in S if lv else S[::2]:
        p = over(t, 0); n = off(p); b = np.array((-n[1], n[0], 0))
        if b[0] > 0: b = -b
        L = [p - n * .03, p + n * h * .5 + b * h * .16, p + n * h + b * h * .62]
        out.append((loft(np.array(L), [w, w * .62, .006], [.024, .018, .004], 5 if lv else 4, b, sq=0.), CAGE))
    P = [(.02, .455, .225), (-.12, .600, .330), (-.33, .720, .420), (-.55, .750, .440), (-.74, .690, .400)]
    out += [(m, BLACK) for m in both(horn(P, [.082, .072, .054, .032, .004], 10 if lv else 5, 8 if lv else 5))]
    if lv:
        # rings round them where they've grown
        L = curve(P, 24); r = np.interp(np.linspace(0, 1, 24), np.linspace(0, 1, 5), [.082, .072, .054, .032, .004])
        for i in (2, 5, 8, 11):
            for m in both(puck(L[i], unit(L[i + 1] - L[i - 1]), [(r[i] * .98, -.016), (r[i] * 1.13, 0), (r[i] * .98, .016)], 8)): out.append((m, CAGE))
    # spines along its jaw
    for y, a, l in (((-.02, 1.18, .19), (-.20, 1.10, .23), (-.38, .98, .18)) if lv else ((-.14, 1.12, .24),)):
        p = around(a, y); n = off(p)
        for m in both(horn([p - n * .02, p + n * l * .42 + (-.04, 0, 0), p + n * l * .7 + (-.17, .02, 0)], [.052, .038, .004], 4 if lv else 3, 5 if lv else 4, .42, (.1, 1, 0))): out.append((m, HELM))
    return out


def stem(lv):
    n = 15 if lv else 6
    L = curve([(-.03, .535, 0), (-.03, .615, .004), (-.055, .730, .030), (-.115, .835, .085)], 7 if lv else 4)
    k = len(L); u = np.linspace(0, 1, k)
    r = np.interp(u, [0, .2, .6, 1], [.150, .088, .066, .076])
    t = np.gradient(L, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True)
    s = np.array((1., 0, 0)) - t * t[:, :1]; s /= np.linalg.norm(s, axis=1, keepdims=True); b = np.cross(t, s)
    th = 2 * np.pi * np.arange(n) / n
    rib = 1 + (.20 if lv else 0) * np.cos(5 * th)
    R = np.stack([L[j] + np.outer(np.cos(th + u[j] * .5) * rib * r[j], s[j]) + np.outer(np.sin(th + u[j] * .5) * rib * r[j], b[j]) for j in range(k)])
    m = closed(R, L[0], L[-1] + t[-1] * -.012)
    if (m[1][k * n + 1] @ t[-1]) < 0: m = (m[0], -m[1], m[2][:, ::-1])
    out = [(m, WEAR2)]
    # a leaf lying down one side, and a curl
    p = over(1.33, .19, .012); a = off(p); up = unit(np.array((.45, -.2, .9)))
    out.append((dish(p + a * .012, a, up, [(0, -.012), (.150, -.012), (.155, .002), (.08, .016), (0, .010)] if lv else [(0, -.01), (.15, 0), (0, .01)], 20 if lv else 8, (lambda th: .80 + .26 * np.cos(5 * (th - np.pi / 2)) + .10 * np.sin(th)) if lv else None, 1.0, 1.1, bow=-1.4), WEAR2))
    if lv:
        q = np.linspace(0, 1, 22)
        a0 = np.array((.02, .60, -.05))
        L = np.stack([a0[0] + .05 * np.sin(q * 15) * (.3 + .7 * q) + .10 * q, a0[1] + .10 * np.sin(q * 3.1) - .02 * q, a0[2] - .30 * q + .05 * np.cos(q * 15) * (.3 + .7 * q)], 1)
        out.append((loft(L, np.interp(q, [0, 1], [.013, .005]), np.interp(q, [0, 1], [.013, .005]), 4, (0, 1, 0)), WEAR2))
    return out


def beacon(lv):
    n = 18 if lv else 8
    c = over(math.pi / 2, 0)
    out = [(puck(c, (0, 1, 0), [(.176, -.045), (.180, .022), (.158, .040), (.136, .044)] if lv else [(.18, -.04), (.15, .04)], n), WEAR1)]
    out.append((puck(c, (0, 1, 0), [(.120, .036), (.120, .130), (.108, .172), (.076, .200), (.030, .212)] if lv else [(.12, .03), (.12, .15), (.05, .21)], n), LENS))
    if lv:
        # bars over it: things fall on him
        for a in range(4):
            t = a * math.pi / 2 + math.pi / 4; d = np.array((math.cos(t), 0, math.sin(t)))
            L = curve([c + d * .150 + (0, .03, 0), c + d * .154 + (0, .14, 0), c + d * .118 + (0, .218, 0), c + (0, .243, 0)], 6)
            out.append((loft(L, .0125, .0125, 4, np.cross(d, (0, 1, 0)), ends=False), WEAR1))
        out.append((puck(c + (0, .240, 0), (0, 1, 0), [(.030, -.012), (.030, .012), (.014, .018)], 8), WEAR1))
    # a mirror each side, so he can see who's behind him
    for m in both(loft(np.array([(-.02, .24, .43), (.06, .27, .60)]), .012, .012, 4 if lv else 3)): out.append((m, WEAR1))
    for m in both(puck((.075, .285, .635), unit((-1, 0, -.12)), [(.066, -.022), (.070, .004), (.060, .010)] if lv else [(.068, -.02), (.062, .01)], 12 if lv else 6)): out.append((m, WEAR1))
    for m in both(puck((.066, .285, .634), unit((-1, 0, -.12)), [(.054, -.006), (.050, .006)], 12 if lv else 6)): out.append((m, CAGE))
    return out


def shoe(lv):
    out = []
    p = over(.86, 0); n = off(p); up = np.array((-n[1], n[0], 0)); rt = np.array((0, 0, 1.))
    a = np.linspace(math.radians(-232), math.radians(52), 15 if lv else 8)
    def at(t, R, o):
        q = p + rt * math.cos(t) * R * .94 + up * math.sin(t) * R * 1.12
        # (down onto the shell, then off it)
        d = unit(q - (-.03, 0, 0)); return hit((-.03, 0, 0), d, o)
    L = np.array([at(t, .165 if abs(t + math.pi / 2) < 1.9 else .150, .020) for t in a])
    u = np.abs(np.linspace(-1, 1, len(a)))
    # (it lies on the shell: its width is the way from its middle)
    out.append((loft(L, np.interp(u, [0, .7, 1], [.052, .044, .034]), .019, 6 if lv else 4, L.mean(0) - L[len(L) // 2], ends=True, side_at=lambda j: unit(L[j] - p - n * ((L[j] - p) @ n))), CAGE))
    if lv:
        for t in np.linspace(math.radians(-205), math.radians(25), 7):
            q = at(t, .160, .040)
            out.append((puck(q, off(q), [(.0135, -.016), (.0135, .003), (.007, .008)], 6), DARK))
    # and the cock off the roof
    c = over(1.72, 0)
    out.append((loft(np.array([c - (0, .03, 0), c + (0, .20, 0)]), .012, .012, 5 if lv else 3), DARK))
    out.append((loft(np.array([c + (-.17, .105, 0), c + (.17, .105, 0)]), .009, .009, 4 if lv else 3, (0, 0, 1)), DARK))
    out.append((puck(c + (.185, .105, 0), (1, 0, 0), [(.030, -.03), (.004, .04)], 5 if lv else 3), DARK))
    B = [((.10, .345), (.115, .300), (.150, .285), (.105, .270), (.085, .215), (.010, .185), (-.060, .200), (-.115, .260), (-.165, .335), (-.120, .345), (-.095, .315), (-.050, .285), (.000, .270), (.045, .300), (.055, .345), (.078, .372))][0]
    Q = np.array([[c[0] + x, c[1] + y, 0] for x, y in B])
    R = np.stack([Q + (0, 0, -.012), Q + (0, 0, .012)])
    # (not a round shape: it's cut out of sheet, so it's capped by hand)
    out.append((plate(Q, .012), CAGE))
    return out


def plate(Q, h):
    """An outline cut out of sheet, h either side of the middle. Corners to the ears."""
    n = len(Q)
    xy = Q[:, :2]
    if sum(xy[i][0] * xy[(i + 1) % n][1] - xy[(i + 1) % n][0] * xy[i][1] for i in range(n)) < 0: Q = Q[::-1]; xy = Q[:, :2]
    idx, T = list(range(n)), []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(idx) > 3:
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            if cr(xy[a], xy[b], xy[c]) <= 0: continue
            if any(j not in (a, b, c) and cr(xy[a], xy[b], xy[j]) >= 0 and cr(xy[b], xy[c], xy[j]) >= 0 and cr(xy[c], xy[a], xy[j]) >= 0 for j in idx): continue
            T.append((a, b, c)); idx.pop(i); break
        else: break
    T.append(tuple(idx[:3]))
    V = np.concatenate([Q + (0, 0, h), Q - (0, 0, h)]); F = list(T) + [(c + n, b + n, a + n) for a, b, c in T]
    N = np.concatenate([np.tile((0, 0, 1.), (n, 1)), np.tile((0, 0, -1.), (n, 1))])
    # the edge has its own points, so it keeps a corner
    W = np.concatenate([Q + (0, 0, h), Q - (0, 0, h)]); d = np.roll(Q, -1, 0) - np.roll(Q, 1, 0)
    e = np.stack([d[:, 1], -d[:, 0], 0 * d[:, 0]], 1); e /= np.maximum(1e-9, np.linalg.norm(e, axis=1, keepdims=True))
    for i in range(n):
        j = (i + 1) % n; b = 2 * n
        F += [(b + i, b + n + i, b + n + j), (b + i, b + n + j, b + j)]
    return np.concatenate([V, W]), np.concatenate([N, e, e]), np.array(F)


def viper(lv):
    out = []
    k, n = (8, 7) if lv else (4, 4)
    for sg in (1, -1):
        p = front(sg * .150, .150)
        out.append((horn([p - (.02, -.02, 0), p + (.095, .020, 0), p + (.186, -.050, -sg * .004), p + (.202, -.185, -sg * .012), p + (.165, -.300, -sg * .020)], [.050, .048, .038, .022, .003], k, n, 1., (0, 0, 1)), BLACK))
        # gums
        if lv: out.append((orb(p + (.035, .022, 0), .062, 10, 5, (1, .1, 0), .9), WEAR1))
        # a horn over each eye, and the plates of its brow
        q = front(sg * .235, .415)
        out.append((horn([q - (.05, .02, 0), q + (.045, .050, sg * .020), q + (.045, .160, sg * .050), q + (-.015, .265, sg * .075)], [.050, .042, .026, .003], 6 if lv else 3, 6 if lv else 4), WEAR2))
        L = [front(sg * z, y, .022) for z, y in ((.060, .255), (.150, .325), (.255, .385), (.345, .420))]
        out.append((horn(L, [.020, .042, .040, .010], 7 if lv else 4, 6 if lv else 4, .8, (0, .7, sg * .4)), HELM))
    if lv:
        # diamonds stood up along the top of its head
        for t, w in ((1.10, .050), (1.34, .058), (1.60, .062), (1.88, .058), (2.16, .050)):
            p = over(t, 0); a = off(p); b = np.array((-a[1], a[0], 0))
            out.append((dish(p + a * .014, a, b, [(0, -.02), (w, -.014), (w * .72, .012), (0, .022)], 4, None, .8, 1.5), WEAR2))
    return out


def rat(lv):
    out = []
    n = 22 if lv else 10
    for sg in (1, -1):
        p = over(1.34, sg * .36); ax = np.array((.90, .10, sg * .36)); up = unit((-.10, .82, sg * .56))
        c = p + up * .150
        f = None
        if sg > 0: f = lambda th: 1 - .30 * np.exp(-((np.mod(th, 2 * np.pi) - 1.05) / .17) ** 2) - .16 * np.exp(-((np.mod(th, 2 * np.pi) - .62) / .11) ** 2)
        out.append((dish(c, ax, up, [(0, -.050), (.150, -.046), (.218, -.020), (.236, .010), (.214, .026), (.176, .012), (0, -.022)] if lv else [(0, -.05), (.19, -.03), (.236, .01), (.18, .02), (0, .0)], n, f, .98, 1.02, bow=.55), HELM))
        out.append((dish(c + unit(ax) * .012, ax, up, [(0, -.05), (.180, -.022), (.174, .012), (.10, -.006), (0, -.016)] if lv else [(0, -.04), (.17, .014), (0, .006)], n, f, .96, 1.0, bow=.55), WEAR2))
    # teeth, for getting into things
    p = front(0, .125)
    for sg in (1, -1):
        L = [p + (.02, .03, sg * .042), p + (.165, -.005, sg * .042), p + (.205, -.075, sg * .041), p + (.198, -.165, sg * .038)]
        out.append((loft(curve(L, 6 if lv else 4), .037, .016, 6 if lv else 4, (0, 0, 1)), BLACK))
    out.append((orb(front(0, .185) + (.030, .004, 0), .066, 12 if lv else 7, 7 if lv else 4, (1, 0, 0), .85), WEAR2))
    return out


def dog(lv):
    out = []
    for sg in (1, -1):
        k, n = (9, 8) if lv else (5, 5)
        # one of them never did stand up
        if sg > 0: P = [(-.05, .400, .300), (-.06, .540, .395), (-.01, .625, .470), (.09, .600, .530), (.17, .490, .570), (.20, .360, .585)]
        else: P = [(-.05, .400, .290), (-.09, .570, .375), (-.09, .735, .440), (-.01, .825, .480), (.10, .800, .505), (.17, .715, .515)]
        L = curve(np.array(P) * (1, 1, sg), k); u = np.linspace(0, 1, k)
        w = np.interp(u, [0, .2, .5, .75, .92, 1], [.130, .150, .140, .105, .060, .012]); h = np.interp(u, [0, .5, 1], [.036, .024, .010])
        cd = WEAR2 if sg > 0 else HELM
        # (flat to the front, and it folds over forwards)
        out.append((loft(L, w, h, n, (0, -.55, .83 * sg), sq=.2), cd))
    q = front(0, .205)
    out.append((orb(q + (.030, .0, 0), .076, 14 if lv else 7, 7 if lv else 4, (1, 0, 0), .8), DARK))
    # jowls: they hang down over the corners of the cage
    for m in both(horn([front(.075, .165) + (.02, 0, 0), front(.190, .140) + (.105, -.02, 0), front(.300, .060) + (.075, -.10, 0), front(.330, -.02) + (.030, -.24, 0)], [.036, .056, .056, .010], 8 if lv else 4, 7 if lv else 4, .62, (0, .8, .4))): out.append((m, WEAR1))
    return out


def crown(lv):
    n = 48 if lv else 16
    th = 2 * np.pi * np.arange(n) / n
    pts = 8 if lv else 8
    # it stands on his brow and leans back a bit
    zig = np.abs(np.mod(th * pts / (2 * np.pi) + (0 if lv else 0), 1) - .5) * 2
    def ring(r, y, top=None):
        x, z = np.cos(th) * r, np.sin(th) * r * .86
        yy = np.full(n, float(y)) if top is None else top
        return np.stack([-.045 + x, yy + .16 * x, z], 1)
    tip = .560 + .215 * zig ** 1.15
    R = np.stack([ring(.455, .335), ring(.492, .342), ring(.500, .372), ring(.484, .392), ring(.484, .452), ring(.498, .470), ring(.492, .492), ring(.500, 0, .5 * (tip + .492)), ring(.516, 0, tip), ring(.498, 0, tip - .006), ring(.470, .492), ring(.440, .400)]) if lv else np.stack([ring(.47, .335), ring(.50, .37), ring(.49, .48), ring(.516, 0, tip), ring(.470, .47)])
    k = len(R)
    V = R.reshape(-1, 3); F = []
    for j in range(k - 1):
        for i in range(n):
            q = [j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i]
            F += [(q[0], q[2], q[1]), (q[0], q[3], q[2])]
    F = np.array(F)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    # (the outside is the outside on the first few rings)
    o = fn[: 2 * n * (2 if lv else 1)]; m = V[F[: len(o)]].mean(1) - (-.045, 0, 0)
    if (o * m * (1, 0, 1)).sum() < 0: F = F[:, ::-1]; fn = -fn
    N = np.zeros_like(V)
    for i in range(3): np.add.at(N, F[:, i], fn)
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))
    out = [((V, N, F), CAGE)]
    # pearls on the points, stones round the band, and what's inside it
    for i in range(pts):
        a = 2 * np.pi * (i + (0.0)) / pts
        j = int(round(a / (2 * np.pi) * n)) % n
        j = j if zig[j] > .9 else (j + n // pts // 2) % n
        q = R[-4 if lv else 3][j]
        out.append((orb(q + (0, .020, 0), .032, 8 if lv else 4, 4 if lv else 3), BLACK))
        if lv:
            a2 = th[j]
            d = unit((math.cos(a2), 0, math.sin(a2) / .86)); b = np.array([-.045 + math.cos(a2) * .486, .422 + .16 * math.cos(a2) * .486, math.sin(a2) * .486 * .86])
            out.append((dish(b, d, (0, 1, 0), [(0, -.02), (.034, -.006), (.024, .016), (0, .020)], 6 if i % 2 else 4, None, 1., 1.1), WEAR2))
    prof = [(.462, .46), (.455, .57), (.38, .655), (.24, .700), (.07, .690)] if lv else [(.46, .46), (.36, .66), (.1, .69)]
    m2 = 24 if lv else 10
    t2 = 2 * np.pi * np.arange(m2) / m2
    puff = lambda y: 1 + (.055 * np.cos(8 * t2) if lv and y > .5 and y < .69 else 0)
    out.append((sheet(np.stack([np.stack([-.045 + np.cos(t2) * r * puff(y), y + .16 * np.cos(t2) * r, np.sin(t2) * r * .86 * puff(y)], 1) for r, y in prof]), cap=True), HELM))
    return out


MASKS = {'mk_tiger': tiger, 'mk_fin': fin, 'mk_ears': ears, 'mk_spider': spider, 'mk_horns': bhorns, 'mk_owl': owl, 'mk_bot': bot, 'mk_dragon': dragon, 'mk_stem': stem, 'mk_beacon': beacon, 'mk_shoe': shoe, 'mk_viper': viper, 'mk_rat': rat, 'mk_dog': dog, 'mk_crown': crown}
# (what moves when he does: name, slot, how far off the middle it starts)
FLOP = {'mk_dog': lambda P, cd: .62 * np.clip((np.abs(P[:, 2]) - .42) / .16, 0, 1) * (cd in (WEAR2, HELM)), 'mk_owl': lambda P, cd: .3 * np.clip((P[:, 1] - .62) / .2, 0, 1), 'mk_bot': lambda P, cd: .45 * np.clip((P[:, 1] - .64) / .2, 0, 1) * (np.abs(P[:, 2]) < .2), 'mk_rat': lambda P, cd: .18 * np.clip((P[:, 1] - .66) / .2, 0, 1)}


def build(what, dst):
    g = Grid((-.80, -.95, -.72), (.86, .72, .72), .035)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ob = g.mesh('shell', shell(g.x, g.y, g.z))
    me = ob.data; me.calc_loop_triangles()
    hv = [(v.co.x, v.co.z, -v.co.y) for v in me.vertices]
    hf = [tuple(t.vertices) for t in me.loop_triangles]
    save = {}
    for nm in what:
        for lv in (1, 0):
            parts = MASKS[nm](lv)
            V, F, b = list(hv), list(hf), len(hv)
            for (P, N, f), cd in parts:
                V += [tuple(p) for p in P]; F += [tuple(int(i) + b for i in t) for t in f]; b += len(P)
            bvh = BVHTree.FromPolygons(V, F)
            rows = []
            for (P, N, f), cd in parts:
                ao = .24 + .76 * np.clip(openness(bvh, P, N) * 1.08, 0, 1)
                AB = np.stack([np.arctan2(P[:, 2], P[:, 0] + .05) * .43, P[:, 1]], 1)
                loose = FLOP[nm](P, cd) if nm in FLOP else np.zeros(len(P))
                rows.append(row(P + SHIFT, N, np.zeros_like(P), AB, cd, loose, ao, f))
            VV, FF = join_rows(rows)
            save[f'{nm}{lv}_v'], save[f'{nm}{lv}_f'] = VV, FF
            print(nm, lv, len(VV), 'verts', len(FF), 'tris', flush=True)
    np.savez_compressed(dst, **save)


if __name__ == '__main__':
    import sys
    a = sys.argv[sys.argv.index('--') + 1:]
    build(a[2:] or list(MASKS), a[1])
