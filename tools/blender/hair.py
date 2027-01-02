# Haircuts: what grows on a bare head, and what still hangs out from under a hat or a helmet. Distance functions, measured from the
# middle of the head they sit on (heads.py, which makes the meshes).
import math
import numpy as np
from sdf import *
import lids

# where his hair starts: how high up, for how far forward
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


def h_locks(g, skin, far=False, hat=False):
    """Dreadlocks to the shoulder. (Fewer and thicker from further away. Below a hat they lie closer, and longer at the back, or a helmet
    would hide the lot.)"""
    x, y, z = g.x, g.y, g.z
    d = si(skin - .030 - .012 * np.abs(np.sin(np.arctan2(z, x + .05) * 9)), scalp(x, y, .0), .03)
    L = []
    r = np.random.default_rng(11)
    for ring, (n, y0, r0, ln) in enumerate([(10, .10, .36, .56)] if far else [(17, .02, .36, .50), (15, .16, .37, .56), (11, .32, .28, .60)]):
        for i in range(n):
            th = math.pi * (.40 + 1.20 * (i + .5 * (ring % 2)) / (n - 1)) if ring < 2 else math.pi * (.38 + 1.24 * i / (n - 1))
            c, s_ = math.cos(th), math.sin(th)
            L_ = ln * (.86 + .28 * r.random()); out = .055 + .035 * ring + .02 * r.random()
            R, end = r0, 0
            if hat:
                far_back = max(0, -c)
                # (out over his ears, in again below them: a helmet narrows there)
                R, out, end, L_ = .345, .046 - .016 * far_back + .006 * ring, .10 * far_back - .025, (y0 + .33 + .35 * far_back) * (.82 + .26 * r.random())
            A = np.array([-.05 + c * R, y0, s_ * R * .92])
            pts = [A]
            for k in (.22, .5, .8, 1.0):
                o = out * math.sin(min(1, k * 1.6) * 1.57) + end * max(0, k - .7) / .3
                pts.append(np.array([-.05 + c * (R + o - .05 * max(0, k - .5)), y0 - L_ * k ** 1.15 + .02, s_ * (R * .92 + o)]) + (r.random(3) - .5) * .030)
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


def h_flow(g, skin, hat=False):
    """Long, pushed back off the face, out over the collar. (Closer to his head below a hat.)"""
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
        ln = (.62 if hat else .56) * (.80 + .28 * abs(c)) * (.92 + .16 * r.random())
        pts = [np.array([-.05 + c * R * 1.02, .02 - ln * k, s_ * R * .98]) + (r.random(3) - .5) * .02 for k, R in (((0, .345), (.25, .350), (.5, .345), (.78, .385), (1, .45)) if hat else ((0, .365), (.25, .385), (.5, .355), (.78, .375), (1, .43)))]
        L.append((pts, [.060, .060, .062, .058, .026] if hat else [.085, .080, .075, .058, .026]))
    return su(d, tubes(g, L, .03), .04)


def around(g, skin, y, th, o):
    """Points that far off his skull, at those heights and that far round him."""
    r = np.linspace(.15, .60, 91)
    P = np.stack([-.05 + np.outer(np.cos(th), r), np.repeat(y[:, None], 91, 1), np.outer(np.sin(th), r)], -1)
    i = tuple(np.clip(np.round((P[..., k] - g.lo[k]) / g.h).astype(int), 0, skin.shape[k] - 1) for k in range(3))
    return P[np.arange(len(y)), (skin[i] > o).argmax(1)]


def h_curls(g, skin):
    """Curls piled on top."""
    x, y, z = g.x, g.y, g.z
    P = dome_pts(210, 8, .8)
    P = P[P[:, 1] > .25]
    n = len(P)
    P = P * np.array([.375, .330, .315]) + np.array([-.035, .160, 0]) + (np.random.default_rng(9).random((n, 3)) - .5) * .045
    d = balls(g, P, .046 + .030 * rnd(n, 10), .008)
    # and round the back from temple to temple no two end equally low (cut off level, it sat on him like a bowl)
    r, n = np.random.default_rng(31), 30
    for up in (.145, .215):
        th = np.pi * (.36 + 1.28 * (np.arange(n) + .7 * r.random(n)) / n)
        d = su(d, balls(g, around(g, skin, up + .075 * r.random(n), th, -.006), .032 + .020 * r.random(n), .006), .010)
    lo = .115 + .19 * step(x, .10, .30)
    return su(d, si(skin + .012 - .052 * step(y - lo, .05, .16), lo + .05 - y, .02), .012)


def h_bun(g, skin):
    """Scraped back and tied up."""
    x, y, z = g.x, g.y, g.z
    d = si(skin - .024 - .006 * np.sin(np.arctan2(z, y - .02) * 26), scalp(x, y, .0), .03)
    b = ell(x, y, z, (-.375, .430, 0), (.120, .115, .125)) + .007 * np.sin(np.arctan2(z, y - .43) * 7 + x * 30)
    return su(d, b, .03)


def h_rows(g, skin, hat=False):
    """Cornrows, with the ends hanging off the back."""
    x, y, z = g.x, g.y, g.z
    # (the rows themselves are painted on: there are more of them than so few triangles could hold)
    t = .030
    d = si(skin - t, scalp(x, y, .004), .02)
    L = []
    for i in range(7):
        th = math.pi * (.68 + .64 * i / 6)
        c, s_ = math.cos(th), math.sin(th)
        pts = [np.array([-.05 + c * R, -.06 - (.54 if hat else .42) * k, s_ * R * .92]) for k, R in ((0, .355), (.3, .380), (.65, .37), (1, .43 if hat else .385))]
        L.append((pts, [.036, .034, .031, .022]))
    return su(d, tubes(g, L), .02)


HAIR = {'crop': h_crop, 'top': h_top, 'fro': h_fro, 'locks': h_locks, 'hawk': h_hawk, 'flow': h_flow, 'curls': h_curls, 'bun': h_bun, 'rows': h_rows}


def under(d, g, skin, ears):
    """What's left of it below a hat: flat on his head wherever one might sit (the crown sits highest), so there's no ledge of it under
    the brim, and inside a helmet as far down as a helmet goes. (`ears`: how far it is to him with those on. What goes over them stays
    over them, or they'd come through it in bits.)"""
    x, y, z = g.x, g.y, g.z
    brim = .105 + .15 * (x + .05)
    over = np.maximum(d, np.maximum(ears - .014, ears - skin + .008))
    d = np.maximum(np.maximum(d, x - .07), np.maximum(skin - .014 - .55 * np.maximum(0, brim - y), y - .235))
    d = np.minimum(d, over)
    # (a helmet's measured from a little further up)
    lid = np.maximum(lids.outside(x + .01, y - .05, z), lids.masked(x + .01, y - .05, z)) + .045
    return np.maximum(d, lid - 1.2 * np.maximum(0, -.33 - y))
