# What turns up round every floor for a month at a time (src/season.ts): one big thing for behind the corners of the
# glass (and, smaller, on the floor by whoever's on the front page), and the small thing that falls out of people.
#   bl/bin/python tools/blender/season.py -- public/models/season.bin all        every piece from scratch
#   bl/bin/python tools/blender/season.py -- public/models/season.bin duck gift  just those, the rest left alone
# The same coordinates, zones and helpers as street.py. The colours are in src/game/monthset.ts.
import math, os, random, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import street  # noqa: E402  (bpy has to be in before mathutils will come)
from mathutils import Vector  # noqa: E402
from street import B, R, ball, bar, box, cyl, lathe, mesh, parts, path, prism, run, slab, turn  # noqa: E402

T = math.tau


# ------------------------------------------------------------------ shapes

def shift(n0, f):
    """Everything made since there were `n0` of them, moved by f."""
    for o in parts[n0:]:
        for v in o.data.vertices: v.co = B(f((v.co.x, v.co.z, -v.co.y)))


def put(at=(0, 0, 0), k=1.0, yaw=0.0, pitch=0.0, roll=0.0):
    t = turn(yaw, pitch, roll)
    def f(p):
        q = t(p)
        return tuple(at[i] + q[i] * k for i in range(3))
    return f


def skin(P, W, H, zone, n=10, up=(0, 1, 0), low=None, ang=60):
    """Ellipses strung along a line: half as wide as W and half as high as H at each point of it."""
    P = [Vector(p) for p in P]; k = len(P)
    v, f = [], []
    for i, p in enumerate(P):
        d = (P[min(k - 1, i + 1)] - P[max(0, i - 1)]).normalized()
        s = d.cross(Vector(up)).normalized(); u = s.cross(d)
        for j in range(n):
            a = j / n * T
            q = p + s * math.cos(a) * W[i] + u * math.sin(a) * H[i]
            if low is not None: q.y = max(low, q.y)
            v.append(tuple(q))
    for i in range(k - 1):
        for j in range(n): f.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    f += [tuple(range(n - 1, -1, -1)), tuple(range((k - 1) * n, k * n))]
    return mesh(v, f, zone, ang=ang)


def curve(pts, n):
    P = [Vector(p) for p in pts]; P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(n):
        t = i / (n - 1) * (len(P) - 3 - 1e-6); j = int(t); f = t - j
        a, b, c, d = P[j:j + 4]
        out.append(tuple(.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)))
    return out


def lerp(n, w):
    """n values read off [(where 0..1, how much)]."""
    out = []
    for i in range(n):
        t = i / (n - 1)
        for (a, p), (b, q) in zip(w, w[1:]):
            if t <= b + 1e-9: out.append(p + (q - p) * (t - a) / max(1e-9, b - a)); break
    return out


def torus(c, R0, r, zone, n=20, m=8, axis='y', s=1.0):
    v, f = [], []
    for i in range(n):
        a = i / n * T
        for j in range(m):
            b = j / m * T; q = R0 + math.cos(b) * r; h = math.sin(b) * r * s
            p = {'y': (math.cos(a) * q, h, math.sin(a) * q), 'x': (h, math.cos(a) * q, math.sin(a) * q), 'z': (math.cos(a) * q, math.sin(a) * q, h)}[axis]
            v.append(tuple(c[k] + p[k] for k in range(3)))
    for i in range(n):
        for j in range(m): f.append((i * m + j, i * m + (j + 1) % m, (i + 1) % n * m + (j + 1) % m, (i + 1) % n * m + j))
    return mesh(v, f, zone, ang=60)


def puff(c, r, zone, n=8, m=5, s=(1, 1, 1), rough=.13, ang=70):
    o = ball(c, r, zone, n, m, s)
    for v in o.data.vertices: v.co += (v.co - Vector(B(c))) * R.uniform(-rough, rough)
    o['ang'] = ang
    return o


def heart(n, k=1.0, c=(0, 0)):
    """An outline, its point at the bottom of it: about 2k across."""
    P = []
    for i in range(n):
        t = i / n * T
        P.append((c[0] + math.sin(t) ** 3 * k, c[1] + (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16 * k))
    return P


def star(n, r0, r1, c=(0, 0), a0=math.pi / 2):
    return [(c[0] + math.cos(a0 + i * math.pi / n) * (r0 if i % 2 == 0 else r1), c[1] + math.sin(a0 + i * math.pi / n) * (r0 if i % 2 == 0 else r1)) for i in range(2 * n)]


def patch(S, u, lo, hi, zone, k=3, off=0.0):
    """A bit of a surface S(u, v, off): between two edges."""
    n = len(u); v = [S(u[i], lo[i] + (hi[i] - lo[i]) * j / k, off) for j in range(k + 1) for i in range(n)]
    f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(k) for i in range(n - 1)]
    # (whichever way round they've come out, they look forward)
    a, b, c = [Vector(v[q]) for q in f[(k // 2) * (n - 1) + n // 2][:3]]
    if (b - a).cross(c - a).x < 0: f = [q[::-1] for q in f]
    return mesh(v, f, zone, fix=False, ang=60)


def gift(c, h, za, zb, yaw=0.0):
    n0 = len(parts); t = .16 * max(h)
    box((0, h[1], 0), h, za, .05 * max(h))
    slab(-h[0] * 1.03, h[0] * 1.03, -t, t, 0, h[1] * 2.03, zb); slab(-t, t, -h[2] * 1.03, h[2] * 1.03, 0, h[1] * 2.035, zb)
    for s in (-1, 1):
        L = curve([(0, h[1] * 2.03, 0), (s * h[0] * .30, h[1] * 2.03 + h[0] * .42, s * .1 * h[0]), (s * h[0] * .72, h[1] * 2.03 + h[0] * .36, 0), (s * h[0] * .55, h[1] * 2.03 + h[0] * .06, 0), (0, h[1] * 2.05, 0)], 9)
        skin(L, [t * .9] * 9, [t * .22] * 9, zb, 4, (0, 0, 1))
    shift(n0, put(c, 1, yaw))


# ------------------------------------------------------------------ the big ones, January to December. Each faces +x

def snowman():
    """He's been stood there since New Year's Eve, and he wants a game. 12 tall."""
    ball((0, 2.75, 0), 3.35, 'snow', 18, 9, (1, .9, 1)); ball((.1, 6.75, 0), 2.45, 'snow', 16, 8, (1, .92, 1)); ball((.25, 9.75, 0), 1.75, 'snow', 16, 9)
    lathe([(1.15, 8.05), (1.95, 8.1), (2.1, 8.45), (1.75, 8.75), (1.2, 8.75)], 'a', 16, (.18, 0, 0))
    skin(curve([(1.75, 8.35, 1.0), (2.25, 7.7, 1.25), (2.35, 6.6, 1.35), (2.45, 5.6, 1.55)], 6), [.5, .5, .5, .5, .52, .55], [.17] * 6, 'a', 6, (1, 0, 0)); box((2.45, 5.35, 1.6), (.19, .16, .55), 'b')
    # a hat with a bobble on it
    lathe([(1.72, 10.15), (1.9, 10.2), (1.94, 10.65), (1.76, 10.85)], 'b', 16, (.25, 0, 0)); lathe([(1.72, 10.75), (1.62, 11.45), (1.15, 12.05), (.45, 12.3), (0, 12.32)], 'a', 16, (.25, 0, 0)); puff((.2, 12.75, 0), .62, 'b', 8, 6)
    for s in (-1, 1): ball((1.78, 10.05, s * .62), .22, 'dark', 7, 5)
    lathe([(.27, 0), (.24, .7), (.10, 1.7), (0, 1.95)], 'c', 8, (1.85, 9.55, 0), 'x')
    for i in range(5): a = (i - 2) * .34; ball((.25 + math.cos(a) * 1.70, 9.05 + abs(i - 2) * .11, math.sin(a) * 1.55), .13, 'dark', 5, 3)
    for y, x in ((7.8, 2.2), (6.9, 2.55), (6.0, 2.42)): ball((x, y, 0), .24, 'dark', 7, 4)
    # arms, mittens, and a stick off somebody
    for s in (-1, 1):
        A = curve([(.1, 7.2, s * 2.1), (.5, 7.0, s * 3.2), (1.3, 7.5, s * 4.1)] if s > 0 else [(.1, 7.2, -2.1), (.7, 7.3, -3.2), (1.7, 8.6, -3.7)], 5)
        path(A, .15, 'wood', 5); e = A[-1]
        ball(e, .55, 'a', 9, 6, (.8, 1.05, .9)); ball((e[0] + .1, e[1] + .25, e[2] - s * .42), .26, 'a', 6, 4); lathe([(.42, -.55), (.44, -.3), (.36, -.25)], 'b', 9, (e[0] - .08, e[1] - .1, e[2]))
    n0 = len(parts)
    cyl((0, -5.6, 0), (0, 3.2, 0), .13, 'metal', 6)
    H = curve([(0, 3.0, 0), (0, 3.7, .45), (.05, 4.7, .72), (.1, 5.5, .62), (.12, 5.75, 0), (.1, 5.5, -.62), (.05, 4.7, -.72), (0, 3.7, -.45), (0, 3.0, 0)], 15)
    path(H, .12, 'b', 5)
    for z in (-.36, 0, .36): path([(0, 3.4 + abs(z), z), (-.35, 4.5, z), (.1, 5.6 - abs(z) * .5, z)], .045, 'white', 3)
    for y in (3.9, 4.45, 5.0): path([(.02, y, -.62), (-.3, y - .05, 0), (.02, y, .62)], .045, 'white', 3)
    shift(n0, put((1.75, 8.6, -3.75), 1, 0, -.12, .16))
    for x, z, r in ((2.8, 2.6, .7), (3.4, 1.3, .45), (-1.2, 3.4, .8), (1.0, -3.5, .6)): puff((x, r * .5, z), r, 'snow', 7, 4)
    return dict(k=1.2, reach=3.0)


def broken():
    """A heart off the front of somewhere, all bulbs, with a crack down it. 11 tall."""
    k, y0 = 4.35, 6.9
    O = heart(46, k)
    zig = [(0, .30), (.30, .13), (-.26, -.05), (.24, -.30), (-.20, -.55), (.12, -.78)]
    zig = [(x * k * .55, y * k + .1) for x, y in zig]
    tip = (0, -17 / 16 * k)
    for s in (1, -1):
        half = [p for p in O if p[0] * s > .02]
        half = sorted(half, key=lambda p: math.atan2(p[0] * s, p[1] - .2 * k))
        L = [(0, 5 / 16 * k)] + half + [tip] + zig[::-1]
        g = put((0, y0 + tip[1], 0), 1, 0, 0, s * .105)
        for zone, x0, x1, grow, bev in (('b', -.42, -.05, 1.075, .08), ('a', -.2, .34, 1.0, .1)):
            n0 = len(parts); c = (s * k * .42, 0)
            run([((c[0] + (p[0] - c[0]) * grow), (c[1] + (p[1] - c[1]) * grow) - tip[1]) for p in L], x0, x1, zone, bev)
            shift(n0, g)
        # the bulbs, all the way round
        n0 = len(parts); acc, last = 0, None
        for p in [(0, 5 / 16 * k)] + half + [tip]:
            if last:
                acc += math.dist(p, last)
                if acc > .82: ball((.42, p[1] * .90 + .02 * k - tip[1], p[0] * .895 + s * .06), .235, 'red' if len(parts) % 2 else 'warm', 6, 4); acc = 0
            last = p
        shift(n0, g)
    for z in (-1, 1):
        path([(-.5, 0, z * 1.9), (-.5, 5.6, z * 1.3)], .16, 'dark', 5); path([(-2.4, 0, z * 1.7), (-.5, 4.6, z * 1.4)], .12, 'dark', 4)
    slab(-.9, -.1, -2.7, 2.7, 0, .3, 'dark')
    # and some balloons nobody's collected
    for x, y, z, r, c in ((-1.2, 10.9, 4.3, 1.0, 'c'), (-.4, 9.4, 5.0, .85, 'a'), (-1.6, 10.0, -4.6, .95, 'c')):
        n0 = len(parts); run(heart(16, r), -.42 * r, .42 * r, c, .30 * r, 2, ang=80); shift(n0, put((x, y, z), 1, 0, .1, .12 if z > 0 else -.12))
        path([(x, y - r, z), (x + .2, y * .5, z * .9), (-.3, 1.0, z * .62)], .035, 'white', 3)
    return dict(k=1.2, reach=2.5)


def clover():
    """What's at the end of the rainbow: a pot full, and something to keep it lucky. 12 tall."""
    lathe([(0, .35), (1.7, .35), (2.75, .95), (3.25, 2.1), (3.1, 3.2), (2.5, 3.95), (2.55, 4.15), (2.95, 4.2), (3.0, 4.65), (2.55, 4.7), (2.35, 4.3)], 'b', 20, ang=50)
    for i in range(3): a = i / 3 * T + .5; ball((math.cos(a) * 1.7, .3, math.sin(a) * 1.7), .45, 'b', 7, 5)
    for s in (-1, 1): torus((0, 3.15, s * 3.25), .55, .13, 'b', 12, 5, 'z')
    ball((0, 4.0, 0), 2.45, 'metal', 16, 6, (1, .62, 1), 0)
    for i in range(46):
        a, q = i * 2.39996, math.sqrt((i + .5) / 46) * 2.35
        y = 4.0 + 1.52 * math.sqrt(max(0, 1 - (q / 2.5) ** 2)); n0 = len(parts)
        lathe([(0, -.07), (.44, -.07), (.44, .07), (0, .07)], 'metal', 8)
        shift(n0, put((math.cos(a) * q, y + .1, math.sin(a) * q), 1, R.uniform(0, 6), R.uniform(-.7, .7), R.uniform(-.7, .7)))
    for i in range(9):
        a = R.uniform(-1.2, 1.2); q = R.uniform(3.3, 4.5); n0 = len(parts); lathe([(0, -.07), (.44, -.07), (.44, .07), (0, .07)], 'metal', 8); shift(n0, put((math.cos(a) * q, .1 + .12 * (i % 2), math.sin(a) * q), 1, 0, R.uniform(-.2, .2), 0))
    # four of them, and the stalk
    c = (-1.2, 9.0, .3)
    for i in range(4):
        n0 = len(parts)
        run([(p[0], p[1] + 1.06 * 1.72) for p in heart(22, 1.72)], -.26, .26, 'a', .2, 1, ang=70); run([(p[0] * .52, p[1] * .52 + 1.95) for p in heart(20, 1.72)], .2, .34, 'c', .08)
        shift(n0, lambda p, q=turn(0, 0, i * math.pi / 2 + .2, (0, 0, 0)): tuple(Vector(q((p[0] + .10 * abs(p[1]) * .6, p[1] + .1, p[2]))) + Vector(c)))
    skin(curve([(-1.25, 8.9, .3), (-1.5, 7.0, .1), (-1.3, 5.2, -.3), (-.8, 3.8, -.5)], 7), [.22, .22, .24, .26, .28, .3, .3], [.22, .22, .24, .26, .28, .3, .3], 'a', 7, (0, 0, 1))
    return dict(k=1.2, reach=2.5)


def duck():
    """A bath toy. Nobody saw it arrive. 11 tall."""
    P = [(-5.0, 6.0, 0), (-4.5, 5.45, 0), (-3.6, 4.65, 0), (-2.0, 3.75, 0), (0, 3.4, 0), (1.9, 3.45, 0), (3.2, 3.7, 0), (4.0, 3.9, 0), (4.3, 3.95, 0)]
    skin(P, [.15, .8, 1.9, 3.1, 3.65, 3.3, 2.3, 1.2, .2], [.1, .6, 1.5, 2.6, 3.35, 3.1, 2.2, 1.15, .2], 'a', 20, low=.18, ang=80)
    ball((1.55, 6.1, 0), 2.05, 'a', 18, 8, (1.05, .8, 1)); ball((1.75, 8.55, 0), 2.6, 'a', 20, 12)
    skin([(3.75, 8.25, 0), (4.7, 8.15, 0), (5.7, 8.1, 0), (6.35, 8.35, 0), (6.6, 8.55, 0)], [1.5, 1.42, 1.2, .8, .2], [.62, .42, .26, .16, .05], 'b', 12, ang=70)
    skin([(3.75, 7.75, 0), (4.6, 7.55, 0), (5.4, 7.55, 0), (5.75, 7.65, 0)], [1.15, 1.05, .8, .2], [.36, .28, .18, .05], 'c', 10, ang=70)
    for s in (-1, 1):
        ball((3.62, 9.35, s * 1.32), .62, 'white', 12, 8, (.62, 1.1, 1)); ball((3.98, 9.38, s * 1.42), .34, 'dark', 10, 6, (.5, 1.1, 1)); ball((4.14, 9.56, s * 1.36), .12, 'white', 6, 4)
        W = curve([(1.7, 3.9, s * 3.35), (.3, 4.1, s * 3.85), (-1.5, 4.55, s * 3.6), (-3.1, 5.25, s * 2.9), (-3.6, 5.6, s * 2.6)], 7)
        skin(W, [.12, .45, .5, .45, .38, .24, .08], [.2, 1.1, 1.45, 1.35, 1.0, .55, .1], 'a', 10, ang=70)
    # a tuft, standing up
    for z, y in ((-.25, 11.55), (.05, 11.85), (.32, 11.5)): skin([(1.6, 10.9, z * .4), (1.35, 11.3, z * .8), (.95, y, z)], [.3, .22, .05], [.24, .18, .04], 'a', 6)
    return dict(k=1.2, reach=3.0)


def blossom():
    """A tree in a tub, gone off all at once. 14 tall."""
    slab(-2.3, 2.3, -2.3, 2.3, 0, 2.2, 'stone', .12, 1, (-.25, -.25, -.25, -.25)); slab(-2.7, 2.7, -2.7, 2.7, 2.1, 2.55, 'stone', .08); slab(-2.2, 2.2, -2.2, 2.2, 2.5, 2.62, 'dark')
    t = curve([(0, 2.4, 0), (.25, 4.2, .1), (-.15, 6.0, .3), (.1, 7.6, .1)], 7); w = [.62, .5, .44, .42, .40, .38, .36]
    skin(t, w, w, 'wood', 8, (0, 0, 1), ang=50)
    for e, m in (((2.6, 10.2, 1.4), (1.4, 8.6, .6)), ((-2.4, 10.4, 1.2), (-1.0, 8.8, .5)), ((.6, 10.8, -2.6), (.3, 9.0, -1.2)), ((.1, 12.4, .3), (.2, 10.0, .2))):
        w = [.32, .26, .2, .15, .1]; skin(curve([(.05, 7.2, .15), m, e], 5), w, w, 'wood', 6, (0, 0, 1), ang=50)
    # something dark for the light to fall into, then the blossom itself: a lot of small ones, palest where the sun gets at them
    for i in range(11):
        u = .8 - 1.5 * (i + .5) / 11; q = math.sqrt(max(0, 1 - u * u)); a = i * 2.39996
        puff((.1 + math.cos(a) * q * 2.7, 10.5 + u * 2.1, .1 + math.sin(a) * q * 2.7), R.uniform(1.5, 1.9), 'a', 7, 4, (1, .85, 1), .1, 179)
    N = 104
    for i in range(N):
        u = 1 - 1.62 * (i + .5) / N; q = math.sqrt(max(0, 1 - u * u)); a = i * 2.39996
        k = 1 + .17 * math.sin(a * 2 + 1) * math.sin(u * 5) + R.uniform(-.06, .08)
        up = u + R.uniform(-.45, .45)
        puff((.1 + math.cos(a) * q * 4.15 * k, 10.4 + u * 3.35 * k, .1 + math.sin(a) * q * 4.15 * k), R.uniform(.52, .88), 'c' if up > .45 else 'b' if up > -.28 else 'a', 7, 4, (1, .8, 1), .2, 179)
    for i in range(18):
        a = R.uniform(0, T); q = 2.8 + R.uniform(0, 2.6) ** 1.0; n0 = len(parts); mesh([(-.22, 0, 0), (0, .05, .13), (.22, 0, 0), (0, .05, -.13)], [(0, 1, 2, 3)], 'abc'[i % 3]); shift(n0, put((math.cos(a) * q, .06, math.sin(a) * q), 1, R.uniform(0, 6)))
    return dict(k=1.2, reach=3.5)


def flamingo():
    """Out of its box, into the pool, never going back in. 11 tall."""
    for y, zn in ((.55, 'b'), (1.45, 'white'), (2.3, 'b')): torus((0, y, 0), 4.55, .56, zn, 30, 7)
    lathe([(4.4, 1.75), (0, 1.75)], 'cool', 30); lathe([(4.6, .1), (0, .1)], 'b', 30)
    torus((-.6, 2.5, 0), 2.35, 1.05, 'a', 24, 10, s=.95)
    N = curve([(1.5, 2.8, 0), (2.15, 4.4, 0), (1.75, 6.3, 0), (1.25, 8.1, 0), (1.55, 9.9, 0), (2.6, 10.75, 0), (3.6, 10.35, 0)], 15)
    skin(N, lerp(15, [(0, 1.05), (.3, .82), (.65, .66), (.85, .86), (1, .74)]), lerp(15, [(0, 1.05), (.3, .82), (.65, .66), (.85, .86), (1, .74)]), 'a', 12, (0, 0, 1), ang=80)
    skin(curve([(3.45, 10.4, 0), (4.1, 10.0, 0), (4.45, 9.3, 0)], 5), [.66, .56, .48, .42, .36], [.62, .52, .44, .38, .33], 'white', 10, (0, 0, 1), ang=80)
    skin(curve([(4.42, 9.42, 0), (4.5, 8.9, 0), (4.2, 8.35, 0)], 5), [.39, .36, .30, .2, .05], [.36, .33, .27, .18, .05], 'dark', 10, (0, 0, 1), ang=80)
    for s in (-1, 1):
        ball((2.95, 10.85, s * .74), .26, 'white', 9, 6, (1, 1, .6)); ball((3.02, 10.86, s * .86), .15, 'dark', 7, 5, (1, 1, .6))
        for i, (x, y, r) in enumerate(((.0, 3.5, 1.05), (-1.25, 3.75, 1.0), (-2.35, 3.95, .8))): ball((x, y, s * (2.35 - .22 * i)), r, 'c' if i % 2 else 'a', 10, 6, (1, .8, .32))
    for i, (x, y, r) in enumerate(((-2.9, 3.6, .9), (-3.4, 4.3, .72), (-3.6, 5.0, .5))): ball((x, y, 0), r, 'a' if i % 2 else 'c', 10, 6, (.7, 1, .8))
    # the ball that goes with it
    n0 = len(parts)
    for i in range(6):
        a0, a1 = i / 6 * T, (i + 1) / 6 * T; v, f = [], []
        for j in range(7):
            p = math.pi * j / 6
            for q in range(3): a = a0 + (a1 - a0) * q / 2; v.append((math.sin(p) * math.cos(a), math.cos(p), math.sin(p) * math.sin(a)))
        for j in range(6):
            for q in range(2): f.append((j * 3 + q, j * 3 + q + 1, (j + 1) * 3 + q + 1, (j + 1) * 3 + q))
        o = mesh(v, [x[::-1] for x in f], ('white', 'd', 'white', 'b', 'white', 'c')[i], fix=False, ang=80)
    shift(n0, put((3.6, 3.0, 3.1), 1.35, .4, .5, .3))
    return dict(k=1.2, reach=3.0)


def rockets():
    """Somebody's been saving up. 13 tall."""
    h = 2.6
    for s in (-1, 1):
        for i in range(3):
            y = .15 + i * .85
            slab(-2.5, 2.5, s * 2.5 - .1, s * 2.5 + .1, y, y + .66, 'wood'); slab(s * 2.5 - .1, s * 2.5 + .1, -2.5, 2.5, y, y + .66, 'wood')
        for q in (-1, 1): slab(s * 2.32 - .18, s * 2.32 + .18, q * 2.32 - .18, q * 2.32 + .18, 0, h + .1, 'wood')
    slab(-2.4, 2.4, -2.4, 2.4, 1.9, 2.1, 'd')
    for i in range(16): a = i * 2.4; q = .5 + (i % 5) * .42; bar((math.cos(a) * q, 2.0, math.sin(a) * q), (math.cos(a) * q * 1.3 + .2, 2.5 + .2 * (i % 3), math.sin(a) * q * 1.3), .05, 'd', 3)
    def one(x, z, y0, L, r, za, zb, zc, lean, tw):
        n0 = len(parts)
        cyl((-r * 1.05, -y0 + 1.6, 0), (-r * 1.05, L * .7, 0), .09, 'wood', 5)
        lathe([(0, 0), (r * .92, 0), (r, .08), (r, L * .22)], za, 14); lathe([(r, L * .22), (r * 1.03, L * .23), (r * 1.03, L * .33), (r, L * .34)], zb, 14); lathe([(r, L * .34), (r, L * .62)], za, 14)
        lathe([(r, L * .62), (r * 1.03, L * .63), (r * 1.03, L * .73), (r, L * .74)], zb, 14); lathe([(r, L * .74), (r, L)], za, 14)
        lathe([(r * 1.22, L - .02), (r * 1.25, L + .06), (r * .72, L + r * 1.15), (r * .2, L + r * 2.3), (0, L + r * 2.5)], zc, 14)
        prism(star(5, r * .62, r * .26, (0, 0)), -.03, .03, 'white', tf=lambda p: (r * 1.0 + p[2], L * .48 + p[1], p[0]))
        path(curve([(0, .05, 0), (r * .3, -.5, r * .5), (r * 1.4, -.7, r * .9), (r * 1.7, -.2, r * 1.0)], 6), .06, 'white', 4); ball((r * 1.72, -.08, r * 1.0), .17, 'warm', 6, 4)
        shift(n0, lambda p, f=put((x, y0, z), 1, tw, lean[0], lean[1]): f(p))
    one(-.2, 0, 4.4, 5.6, 1.05, 'a', 'white', 'b', (.03, .02), .1)
    one(1.0, 1.45, 3.9, 3.9, .74, 'b', 'white', 'a', (-.12, .16), -.3)
    one(.95, -1.5, 3.9, 4.4, .78, 'white', 'a', 'b', (-.12, -.17), .3)
    one(-1.4, 1.55, 4.2, 4.4, .74, 'white', 'b', 'a', (.10, .20), .2)
    one(-1.3, -1.5, 4.2, 3.7, .72, 'a', 'c', 'c', (.10, -.20), -.2)
    return dict(k=1.2, reach=2.5)


def cone():
    """Two scoops, sauce, a cherry. Taller than the van it came off. 13 tall."""
    lathe([(0, .5), (2.2, .5), (2.5, .35), (2.5, 0)], 'white', 18); lathe([(1.0, .5), (.72, .9), (.62, 2.6), (.9, 2.75), (.9, 2.3)], 'metal', 12)
    prof = [(.22, 1.5), (2.12, 6.5), (2.45, 6.55), (2.5, 7.25), (2.15, 7.3)]
    lathe(prof, 'd', 20, ang=25)
    r = lambda y: .22 + (y - 1.5) / 5.0 * 1.90 + .045
    for s in (-1, 1):
        for i in range(9):
            path([(math.cos(i / 9 * T + s * u * 1.5) * r(1.9 + 4.6 * u), 1.9 + 4.6 * u, math.sin(i / 9 * T + s * u * 1.5) * r(1.9 + 4.6 * u)) for u in (0, .25, .5, .75, 1)], .075, 'wood', 3)
    def scoop(y, q, zone, ph):
        jag = lambda i, j: 1 + (.055 * math.sin(i * 1.9 + ph) + .03 * math.sin(i * 3.1)) * (j < 3)
        lathe([(q * .80, y - q * .50), (q * 1.12, y - q * .46), (q * 1.13, y - q * .24), (q * .985, y - q * .10), (q * .96, y + q * .28), (q * .80, y + q * .60), (q * .52, y + q * .85), (q * .2, y + q * .97), (0, y + q)], zone, 24, ang=70, jag=jag)
    scoop(8.4, 2.35, 'a', 0); scoop(10.95, 1.95, 'b', 2)
    # the sauce, running
    dr = [.50, .15, .32, .05, .55, .30, .10, .42, .12, .36, .02, .28, .48, .16, .34, .06, .44, .20, .08, .38]
    v, f, n = [], [], 20
    for j in range(5):
        for i in range(n):
            u = j / 4; p = (1.18 + dr[i] * .75) * (1 - u) + .04 * u; q = 1.95 * (1.035 if j else 1.0)
            v.append((math.sin(p) * math.cos(i / n * T) * q, 10.95 + math.cos(p) * q, math.sin(p) * math.sin(i / n * T) * q))
    for j in range(4):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    f.append(tuple(range(4 * n, 5 * n)))
    mesh(v, f, 'c', ang=70)
    ball((.1, 13.35, 0), .55, 'red', 12, 8); path(curve([(.1, 13.8, 0), (.25, 14.4, .1), (.65, 14.85, .25)], 4), .05, 'dark', 4)
    for i in range(34):
        a, u = i * 2.39996, R.uniform(.1, .95); p = math.acos(u); up = i % 2; q, y = (1.99, 10.95) if up else (2.35, 8.4)
        if not up: p = math.pi / 2 - R.uniform(-.05, .32)
        n0 = len(parts); cyl((-.22, 0, 0), (.22, 0, 0), .075, ('white', 'leaf', 'snow', 'stone')[i % 4], 5); shift(n0, put((math.sin(p) * math.cos(a) * q, y + math.cos(p) * q, math.sin(p) * math.sin(a) * q), 1, R.uniform(0, 6), R.uniform(-.6, .6)))
    n0 = len(parts); slab(-.12, .12, -.55, .55, 0, 3.0, 'd', .04)
    for i in range(1, 5): slab(-.17, .17, -.57, .57, i * .6 - .04, i * .6 + .04, 'wood')
    shift(n0, put((-.5, 11.6, 1.2), 1, .3, .12, .55))
    return dict(k=1.2, reach=2.5)


def books():
    """It's a lot of reading. 12 tall, apple and all."""
    y = 0
    for zn, h, w, d, yaw, dx in (('b', 1.75, 3.6, 2.9, .10, 0), ('c', 1.35, 3.3, 2.75, -.16, .1), ('leaf', 1.9, 3.35, 2.6, .20, -.05), ('d', 1.15, 2.9, 2.4, -.05, .05)):
        n0 = len(parts); t = .16
        slab(-d, d, -w, w, 0, t, zn, .05); slab(-d, d, -w, w, h - t, h, zn, .05)
        # the spine faces the floor
        P = [(d - .1, 0), (d + .22, h * .12), (d + .34, h * .5), (d + .22, h * .88), (d - .1, h), (d - .1, h - t), (d + .04, h * .5), (d - .1, t)]
        prism(P, -w, w, zn, ang=60); slab(-d + .22, d - .05, -w + .2, w - .2, t, h - t, 'white')
        for q in (-.62, .62): prism([(d + .20, h * .10), (d + .385, h * .5), (d + .20, h * .90), (d + .15, h * .5)], q * w - .16, q * w + .16, 'metal', ang=60)
        slab(d + .33, d + .40, -w * .34, w * .34, h * .34, h * .66, 'metal')
        shift(n0, put((dx, y, 0), 1, yaw)); y += h
    # the apple
    n0 = len(parts)
    lathe([(0, .35), (.55, .12), (1.15, .0), (1.75, .55), (2.15, 1.6), (2.2, 2.4), (1.85, 3.2), (1.1, 3.55), (.45, 3.35), (0, 3.0)], 'a', 20, ang=80, jag=lambda i, j: 1 + (.03 * math.cos(i / 20 * T * 5) if j < 4 else 0))
    skin(curve([(0, 3.0, 0), (.1, 3.8, 0), (.4, 4.5, .1)], 4), [.12, .11, .13, .17], [.12, .11, .13, .17], 'wood', 6, (0, 0, 1)); skin(curve([(.15, 3.9, 0), (.4, 4.3, .8), (.3, 4.2, 1.7)], 5), [.05, .42, .5, .32, .04], [.05] * 5, 'leaf', 6, (0, 1, 0))
    shift(n0, put((.1, y - .02, .2), 1))
    # a pencil, leant on it
    n0 = len(parts); r = .46
    cyl((0, 0, 0), (0, 8.2, 0), r, 'c', 6); lathe([(r * .98, 8.2), (.16, 9.3)], 'stone', 6); lathe([(.16, 9.3), (0, 9.75)], 'dark', 6)
    lathe([(r * 1.02, 0), (r * 1.1, -.08), (r * 1.1, -.7), (r * 1.02, -.75)], 'metal', 10); lathe([(r * .98, -.7), (r * .98, -1.25), (.3, -1.45), (0, -1.45)], 'snow', 10)
    shift(n0, put((3.95, 1.35, -2.55), .98, 0, .22, -.10))
    return dict(k=1.2, reach=2.5)


def _pumpkin(c, r, h, ribs, face, stem='leaf', n=45):
    """Ribbed and carved: `r` out, `h` tall, sat at c."""
    rib = lambda a: 1 - .115 * (1 - abs(math.sin(ribs * a / 2))) ** 1.6
    def S(a, v, off=0.0):
        p = math.acos(max(-1, min(1, v))); q = max(.02, math.sin(p)) ** .84 * rib(a) * (1 + off)
        dip = .16 * math.exp(-(p / .45) ** 2) + .10 * math.exp(-((math.pi - p) / .5) ** 2) * -1
        return (c[0] + math.cos(a) * q * r, c[1] + h * (.5 + .5 * v * (1 + off) - dip), c[2] - math.sin(a) * q * r)
    m = 12; v, f = [], []
    for j in range(1, m):
        for i in range(n): v.append(S((i + .25) / n * T, math.cos(math.pi * j / m)))
    for j in range(m - 2):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    f += [tuple(range(n)), tuple(range((m - 2) * n, (m - 1) * n))]
    mesh(v, f, 'a', ang=70)
    y = c[1] + h * .84
    skin(curve([(c[0], y, c[2]), (c[0] - r * .03, y + r * .30, c[2]), (c[0] - r * .18, y + r * .52, c[2] + r * .08), (c[0] - r * .36, y + r * .56, c[2] + r * .14)], 6), [r * q for q in (.19, .13, .105, .1, .1, .12)], [r * q for q in (.19, .13, .105, .1, .1, .12)], stem, 7, (0, 0, 1), ang=40)
    if not face: return
    def hole(u, lo, hi, k=3):
        g = .030; m0, w = sum(u) / len(u), max(u) - min(u)
        patch(S, [m0 + (q - m0) * (1 + 2.4 * g / w) for q in u], [q - g for q in lo], [q + g for q in hi], 'b', k, .012); patch(S, u, lo, hi, 'warm', k, .024)
    for s in (-1, 1):
        u = [.13, .20, .29, .38, .47, .55, .60]
        lo = [.20 + .05 * abs((q - .34) / .27) ** 2 for q in u]; hi = [.27 + (q - .13) / .47 * .36 - .04 * math.sin((q - .13) / .47 * math.pi) for q in u]
        hole([q * s for q in u], lo, hi)
    hole([-.09, -.045, 0, .045, .09], [-.06] * 5, [-.05, .05, .13, .05, -.05])
    N = 41; u = [-.80 + 1.6 * i / (N - 1) for i in range(N)]
    lo, hi = [], []
    for q in u:
        a, b = -.52 + .50 * (q / .8) ** 2, -.24 + .26 * (q / .8) ** 2; e = min(1, (.8 - abs(q)) / .1)
        t = lambda m1, w: max(0, min(1, (w - abs(abs(q) - m1)) / .028))
        b -= .115 * t(.235, .07) * e; a += .115 * t(0, .07) + .105 * t(.48, .065) * e
        m1 = (a + b) / 2; e = max(e, .12); lo.append(m1 + (a - m1) * e); hi.append(m1 + (b - m1) * e)
    hole(u, lo, hi)


def pumpkin():
    """Carved, lit, and looking at you. 12 tall."""
    for z in (-1.6, 1.6):
        for i in range(4): slab(-3.2, 3.2, z - 1.55 + i * .8, z - .85 + i * .8, 1.55, 1.8, 'wood')
        slab(-3.1, 3.1, z - 1.5, z + 1.5, .1, 1.5, 'wood', .05)
    _pumpkin((0, 1.6, 0), 4.35, 8.2, 11, True)
    n0 = len(parts); _pumpkin((0, 0, 0), 1.75, 2.7, 8, True, n=33); shift(n0, put((3.7, 0, 3.4), 1, -.35))
    n0 = len(parts); _pumpkin((0, 0, 0), 1.3, 2.3, 8, False, n=24); shift(n0, put((4.1, 0, -3.2), 1))
    n0 = len(parts); _pumpkin((0, 0, 0), .95, 1.5, 7, False, n=21); shift(n0, put((4.6, 0, -.9), 1))
    return dict(k=1.2, reach=3.0)


def roast():
    """A bird the size of a car, on the good tablecloth. 11 tall."""
    # the table, and a cloth that hangs
    n, v, f = 40, [], []
    def edge(i):
        a = i / n * T; c, s = math.cos(a), math.sin(a); k = max(abs(c), abs(s)) ** .82; return c / k * 3.3, s / k * 4.2
    for j, (q, y) in enumerate(((1, 4.0), (1.03, 3.85), (1.07, 2.6), (1.11, 1.3))):
        for i in range(n): x, z = edge(i); w = 1 + (.035 * math.sin(i * math.pi / 2.0) * j / 3); v.append((x * q * w, y, z * q * w))
    for j in range(3):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    mesh(v[:n], [tuple(range(n))], 'white')
    mesh(v, [q for i, q in enumerate(f) if (i % n) // 2 % 2 == (i // n) % 2], 'a', ang=60); mesh(v, [q for i, q in enumerate(f) if (i % n) // 2 % 2 != (i // n) % 2], 'white', ang=60)
    for x in (-2.6, 2.6):
        for z in (-3.4, 3.4): slab(x - .22, x + .22, z - .22, z + .22, 0, 3.9, 'wood')
    lathe([(0, 4.12), (2.6, 4.12), (3.3, 4.42), (3.45, 4.40), (2.7, 4.0), (0, 4.0)], 'metal', 26, s=(.88, 1.22))
    for i in range(20):
        a = i / 20 * T; q = 1 + .06 * math.sin(i * 2.6)
        skin([(math.cos(a) * 1.9, 4.25, math.sin(a) * 2.6), (math.cos(a) * 2.5 * q, 4.7, math.sin(a) * 3.45 * q), (math.cos(a) * 2.95 * q, 4.5 + .15 * (i % 2), math.sin(a) * 4.0 * q)], [.3, .75, .2], [.05, .09, .05], 'leaf', 6)
    ball((0, 6.0, .15), 2.0, 'b', 20, 11, (1.05, .92, 1.42))
    for s in (-1, 1): ball((s * .62 + .05, 6.75, .55), 1.35, 'b', 14, 8, (.72, .85, 1.45))
    for s in (-1, 1):
        L = curve([(s * 1.5 + .2, 5.9, -1.1), (s * 1.75 + .35, 6.7, -2.4), (s * 1.45 + .45, 7.9, -3.2), (s * 1.2 + .5, 8.9, -3.5)], 9)
        w = lerp(9, [(0, .85), (.35, .98), (.7, .5), (1, .24)]); skin(L, w, w, 'b', 12, (1, 0, 0), ang=80)
        e, d = Vector(L[-1]), (Vector(L[-1]) - Vector(L[-3])).normalized(); n0 = len(parts)
        lathe([(.27, -.35), (.36, -.32), (.38, .15), (.62, .72), (.30, .62), (0, .55)], 'snow', 16, jag=lambda i, j: 1 if j != 3 else (1.12 if i % 2 else .74))
        q = Vector((0, 1, 0)).rotation_difference(d); shift(n0, lambda p, q=q, e=e: tuple(q @ Vector(p) + e))
        skin(curve([(s * 1.9, 6.0, .3), (s * 2.35, 6.4, 1.3), (s * 2.1, 5.9, 2.3), (s * 2.0, 5.5, 1.4)], 8), lerp(8, [(0, .3), (.4, .5), (1, .25)]), lerp(8, [(0, .35), (.4, .6), (1, .3)]), 'c', 8, (0, 1, 0), ang=80)
    # corn, and a pie that won't last
    for x, z, a in ((2.6, -3.2, .5), (2.5, 3.4, -.6)):
        n0 = len(parts); skin([(0, 0, -.9), (0, 0, -.6), (0, 0, .2), (0, 0, .8), (0, 0, 1.0)], [.1, .33, .36, .24, .05], [.1, .33, .36, .24, .05], 'd', 9, (0, 1, 0))
        for s in (-1, 1): skin([(s * .2, -.1, -1.0), (s * .42, 0, -.3), (s * .5, .1, .5)], [.2, .26, .04], [.05, .06, .03], 'leaf', 5)
        shift(n0, put((x, 4.35, z), 1, a))
    return dict(k=1.2, reach=2.5)


def tree():
    """Somebody found the lights. 16 tall."""
    lathe([(1.5, 0), (1.85, 1.7), (2.0, 1.7), (2.0, 2.0), (1.6, 2.0)], 'a', 16); lathe([(1.62, 1.85), (0, 1.85)], 'dark', 12); cyl((0, 1.8, 0), (0, 4, 0), .5, 'wood', 7)
    n = 14
    tiers = [(4.7, 2.6, 4.6), (4.0, 5.2, 4.2), (3.2, 7.7, 3.9), (2.35, 10.0, 3.5), (1.45, 12.1, 3.1)]
    for k, (r, y, h) in enumerate(tiers):
        v = []; f = []
        for q, hh, j in ((.05, h, 0), (.46, h * .50, 1), (.80, h * .16, 2), (1.0, -.35, 3)):
            for i in range(n * 2):
                g = 1 if j == 0 else (1.07 if i % 2 else .80 + .05 * (j == 1)); a = (i + k * .5) / (2 * n) * T
                v.append((math.cos(a) * r * q * g, y + hh - (.35 * (i % 2) if j == 3 else 0) + (.12 if j and not i % 2 else 0), math.sin(a) * r * q * g))
        N = 2 * n
        for j in range(3):
            for i in range(N): f.append((j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i))
        c = len(v); v.append((0, y + h * .3, 0)); f += [(3 * N + (i + 1) % N, 3 * N + i, c) for i in range(N)]
        mesh(v, f, 'leaf', ang=35)
    # round and round with the lights; a bauble wherever there's room
    def at(t):
        y = 2.7 + 11.4 * t
        r = max(max(0, R0 * (1 - (y - Y) / H) ** .8) if Y - .3 <= y <= Y + H else 0 for R0, Y, H in tiers) if t < 1 else 0
        return y, r
    M = 70
    for i in range(M):
        t = (i + .5) / M; y, r = at(t); a = t * T * 6.2
        ball((math.cos(a) * (r * .93 + .10), y, math.sin(a) * (r * .93 + .10)), .20, ('warm', 'red', 'cool')[i % 3], 4, 2)
    for i in range(30):
        t = ((i + .5) / 30) ** 1.25 * .92; y, r = at(t); a = i * 2.39996
        x, z = math.cos(a) * (r * .98 + .05), math.sin(a) * (r * .98 + .05); q = .40 - .12 * t; ball((x, y - .25, z), q, ('a', 'b', 'c')[i % 3], 7, 4); cyl((x, y - .25 + q * .9, z), (x, y - .25 + q * 1.25, z), .09, 'metal', 5)
    prism(star(5, 1.15, .50, (0, 16.0), math.pi / 2), -.16, .16, 'warm', .08, tf=lambda p: (p[2], p[1], p[0]))
    for c, h, a, b, yaw in (((3.6, 0, 1.6), (1.1, .85, 1.1), 'b', 'white', .3), ((3.4, 0, -1.4), (.85, 1.15, .85), 'c', 'a', -.4), ((4.7, 0, .1), (.7, .5, .9), 'a', 'c', .1), ((1.2, 0, 3.7), (.95, .7, .95), 'a', 'white', .7), ((1.0, 0, -3.8), (1.05, .6, .8), 'b', 'c', -.2)): gift(c, h, a, b, yaw)
    return dict(k=1.2, reach=3.0)


# ------------------------------------------------------------------ the small ones: what falls out of people. About 1 across, standing on 0

def mitten():
    skin(curve([(0, 0, 0), (0, .22, 0), (.02, .5, 0), (.03, .78, .02), (.02, .97, .03)], 7), [.20, .22, .27, .30, .28, .20, .04], [.13, .14, .17, .18, .16, .11, .03], 'a', 10, (1, 0, 0), ang=80)
    skin([(0, .36, .16), (.02, .52, .36), (.02, .70, .43), (.02, .78, .43)], [.12, .115, .09, .02], [.11, .10, .08, .02], 'a', 7, (1, 0, 0), ang=80); lathe([(.20, -.02), (.27, 0), (.28, .16), (.22, .19)], 'b', 10, s=(.72, 1))
    prism(star(4, .15, .05, (0, .58)), -.02, .02, 'b', tf=lambda p: (.175 + p[2], p[1], p[0]))
    return dict(k=.08, reach=.4)


def sweetheart():
    run([(x, y + .50) for x, y in heart(26, .47)], -.14, .14, 'a', .07, 2, ang=70); run([(x * .74, y * .74 + .52) for x, y in heart(22, .47)], .13, .155, 'b', .012); run([(x * .74, y * .74 + .52) for x, y in heart(22, .47)], -.155, -.13, 'b', .012)
    return dict(k=.08, reach=.4)


def coin():
    lathe([(0, .045), (.33, .045), (.36, .075), (.46, .075), (.485, .04), (.485, -.04), (.46, -.075), (.36, -.075), (.33, -.045), (0, -.045)], 'metal', 22, (0, .5, 0), 'x', ang=30)
    for s in (-1, 1):
        for i in range(4):
            a = i * math.pi / 2 + .78; run([(x + math.cos(a) * .125, y + .5 + math.sin(a) * .125) for x, y in star(8, .115, .10)], s * .04, s * .07, 'a')
    return dict(k=.08, reach=.4)


def duckling():
    n0 = len(parts); duck(); shift(n0, put((-.02, -.012, 0), .0862))
    return dict(k=.08, reach=.4)


def flower():
    for i in range(6):
        a = i / 6 * T; n0 = len(parts); ball((0, 0, 0), .235, 'a', 9, 5, (.26, 1.18, .86)); shift(n0, lambda p, a=a: (p[0] + .02 + .06 * (p[1] + .2), math.cos(a) * (p[1] + .27) - math.sin(a) * p[2] + .5, math.sin(a) * (p[1] + .27) + math.cos(a) * p[2]))
    ball((.05, .5, 0), .155, 'b', 11, 6, (.6, 1, 1)); ball((-.06, .5, 0), .12, 'leaf', 8, 5, (.6, 1, 1))
    return dict(k=.08, reach=.4)


def balloon():
    lathe([(0, .03), (.22, .07), (.40, .24), (.44, .42), (.36, .62), (.20, .78), (.085, .87), (.06, .90)], 'a', 14, ang=80); lathe([(.06, .89), (.075, .92), (.16, .99), (.10, 1.0), (.03, .95)], 'a', 10); torus((0, .905, 0), .072, .03, 'b', 9, 5)
    ball((.27, .55, .17), .07, 'white', 7, 4, (.5, 1.5, .8))
    return dict(k=.08, reach=.4)


def cracker():
    n0 = len(parts)
    lathe([(0, 0), (.20, 0), (.215, .02), (.215, .16)], 'a', 12); lathe([(.215, .16), (.225, .17), (.225, .30), (.215, .31)], 'b', 12); lathe([(.215, .31), (.215, .54)], 'a', 12); lathe([(.215, .54), (.225, .55), (.225, .68), (.215, .69)], 'b', 12); lathe([(.215, .69), (.215, .78), (.19, .80), (0, .80)], 'a', 12)
    path(curve([(0, .79, 0), (.02, .92, .03), (.12, 1.0, .1), (.22, .99, .13)], 6), .022, 'white', 4); ball((.235, .99, .135), .06, 'warm', 7, 5)
    shift(n0, put((0, .02, 0), 1, 0, .12, .2))
    return dict(k=.08, reach=.4)


def icepop():
    slab(-.05, .05, -.09, .09, 0, .34, 'wood', .02)
    P = [(-.235, .27), (.235, .27), (.25, .30), (.25, .74)] + [(.25 * math.cos(a), .74 + .25 * math.sin(a)) for a in (.4, .8, 1.2, math.pi / 2, 1.94, 2.34, 2.74)] + [(-.25, .74), (-.25, .30)]
    cut = lambda y0, y1: [(z, min(y1, max(y0, y))) for z, y in P]
    for y0, y1, zn in ((.27, .52, 'a'), (.52, .74, 'b'), (.74, 1.0, 'c')):
        q = [p for p in P if y0 - 1e-6 <= p[1] <= y1 + 1e-6]
        if zn == 'b': q = [(-.25, .52), (.25, .52), (.25, .74), (-.25, .74)]
        if zn == 'a': q = [(-.235, .27), (.235, .27), (.25, .30), (.25, .52), (-.25, .52), (-.25, .30)]
        run(q, -.12, .12, zn, .035 if zn != 'b' else 0)
    for z in (-.10, .10): slab(.11, .135, z - .025, z + .025, .36, .80, 'white')
    return dict(k=.08, reach=.4)


def apple():
    lathe([(0, .09), (.14, .03), (.29, .0), (.44, .14), (.53, .40), (.54, .58), (.45, .77), (.27, .86), (.11, .81), (0, .72)], 'a', 14, ang=80)
    skin(curve([(0, .72, 0), (.02, .92, 0), (.10, 1.08, .02)], 4), [.035, .03, .035, .045], [.035, .03, .035, .045], 'wood', 5, (0, 0, 1)); skin(curve([(.03, .94, 0), (.10, 1.03, .2), (.08, 1.0, .42)], 5), [.01, .10, .12, .08, .01], [.015] * 5, 'leaf', 6)
    return dict(k=.08, reach=.4)


def candy():
    ball((0, .30, 0), .30, 'a', 12, 7, (1, 1, 1.1))
    for i in range(5):
        a = i / 5 * T; path([(math.cos(a + u * 2.2) * .302 * math.sin(p), .30 + math.sin(a + u * 2.2) * .302 * math.sin(p), math.cos(p) * .332) for u, p in ((0, .35), (.25, .9), (.5, 1.57), (.75, 2.24), (1, 2.79))], .034, 'b', 4)
    for s in (-1, 1): lathe([(.06, s * .28), (.07, s * .34), (.25, s * .56), (.02, s * .47)], 'a', 14, (0, .30, 0), 'z', jag=lambda i, j: 1 if j != 2 else (1.12 if i % 2 else .76)); torus((0, .30, s * .325), .065, .03, 'b', 8, 4, 'z')
    return dict(k=.08, reach=.4)


def drumstick():
    n0 = len(parts)
    skin(curve([(0, .28, -.50), (0, .28, -.40), (0, .30, -.12), (0, .28, .14), (0, .25, .34)], 9), [.03, .19, .27, .285, .25, .19, .13, .085, .06], [.03, .19, .27, .285, .25, .19, .13, .085, .06], 'a', 12, ang=80)
    cyl((0, .255, .30), (0, .235, .50), .055, 'white', 7); ball((.045, .23, .53), .075, 'white', 8, 5); ball((-.045, .23, .53), .075, 'white', 8, 5)
    return dict(k=.08, reach=.4)


def present():
    gift((0, 0, 0), (.40, .36, .40), 'a', 'b')
    return dict(k=.08, reach=.4)


ALL = 'snowman broken clover duck blossom flamingo rockets cone books pumpkin roast tree mitten sweetheart coin duckling flower balloon cracker icepop apple candy drumstick present'.split()

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    street.bake(a[0], a[1:], globals(), ALL)
