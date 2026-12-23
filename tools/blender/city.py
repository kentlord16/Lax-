# The city: ten blocks round a harbour, one for each crew on the Street Circuit, seen from across the water.
#   bl/bin/python tools/blender/city.py -- public/models/city.bin
# Game coords: x right, y up, z toward the viewer; the water is y = 0. Every block is its own mesh (d0 .. d9, in circuit
# order) so the game can light it up, dim it and put it in somebody's colours; `land` and `town` belong to nobody.
# Windows, lamps, signs, roads and chimney smoke go in the header as lists: the game makes those itself, so they can change.
# File: 'CITY', then gzip of: u32 header length, JSON header, then per mesh byte planes of
# pos i16x3 (1/150, each less the one before), normal i8x3, zone u8, shade u8, and u16 indices (less the one before).
import gzip, json, math, os, random, struct, sys
import bpy  # noqa: F401  (mathutils comes with it)
from mathutils import Vector, geometry, noise
from mathutils.bvhtree import BVHTree

ZONES = 'road walk wall wall2 wall3 roof trim metal dark wood green green2 snow court line crew1 crew2 glass lamp red stone boxA boxB boxC boxD hull pale leaf pine hay sand fire tarp'.split()
Z = {n: i for i, n in enumerate(ZONES)}
GR = 1.2  # street level over the water
PL = GR + 0.18  # the pavement
R = random.Random(11)

wins, lamps, signs, smoke, dots, courts, flags = [], [], [], [], [], [], []


class Mesh:
    def __init__(self, name, d=-1):
        self.name, self.d = name, d
        self.v, self.i = [], []
        self.at(0, 0)

    # ---- where the next things go
    def at(self, x, z, rot=0.0, y=0.0):
        self.o = (x, y, z, math.cos(rot), math.sin(rot))
        return self

    def P(self, p):
        x, y, z, c, s = self.o
        return (x + p[0] * c + p[2] * s, y + p[1], z - p[0] * s + p[2] * c)

    def N(self, n):
        _, _, _, c, s = self.o
        return (n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c)

    def vert(self, p, n, z):
        self.v.append((self.P(p), self.N(n), Z[z]))
        return len(self.v) - 1

    # ---- shapes
    def grid(self, o, u, v, z, nu=1, nv=1):
        o, u, v = Vector(o), Vector(u), Vector(v)
        n = u.cross(v).normalized()
        b = len(self.v)
        for j in range(nv + 1):
            for i in range(nu + 1):
                self.vert(o + u * (i / nu) + v * (j / nv), n, z)
        for j in range(nv):
            for i in range(nu):
                a = b + j * (nu + 1) + i
                c = a + nu + 1
                self.i += [a, a + 1, c + 1, a, c + 1, c]

    def tri(self, a, b, c, z):
        n = (Vector(b) - Vector(a)).cross(Vector(c) - Vector(a)).normalized()
        k = [self.vert(p, n, z) for p in (a, b, c)]
        self.i += k

    def quad(self, a, b, c, d, z):
        n = (Vector(b) - Vector(a)).cross(Vector(d) - Vector(a))
        if n.length < 1e-6: n = (Vector(b) - Vector(a)).cross(Vector(c) - Vector(a))  # one corner on top of another
        n.normalize()
        k = [self.vert(p, n, z) for p in (a, b, c, d)]
        self.i += [k[0], k[1], k[2], k[0], k[2], k[3]]

    def box(self, x, y, z, w, h, d, zone, top=None, faces='fblrt', nu=1, nv=1):
        """x, z: middle; y: foot. Faces: front (+z), back, left, right, top, under."""
        x0, x1, z0, z1, y1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h
        if 'f' in faces: self.grid((x0, y, z1), (w, 0, 0), (0, h, 0), zone, nu, nv)
        if 'r' in faces: self.grid((x1, y, z1), (0, 0, -d), (0, h, 0), zone, nu, nv)
        if 'b' in faces: self.grid((x1, y, z0), (-w, 0, 0), (0, h, 0), zone, nu, nv)
        if 'l' in faces: self.grid((x0, y, z0), (0, 0, d), (0, h, 0), zone, nu, nv)
        if 't' in faces: self.grid((x0, y1, z1), (w, 0, 0), (0, 0, -d), top or zone, nu, nu)
        if 'u' in faces: self.grid((x0, y, z0), (w, 0, 0), (0, 0, d), zone)

    def bar(self, a, b, r, zone, r2=None):
        """A square rod from a to b."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        s = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized()
        t = s.cross(d)
        r2 = r if r2 is None else r2
        for k in range(4):
            p = [s, t, -s, -t][k]
            q = [t, -s, -t, s][k]
            self.quad(a + (p + q) * r * 0.7, a + (q - p) * r * 0.7, b + (q - p) * r2 * 0.7, b + (p + q) * r2 * 0.7, zone)

    def tube(self, x, y, z, r0, r1, h, zone, n=10, top=None, rings=1):
        b = len(self.v)
        sl = (r0 - r1) / max(h, 0.01)
        for j in range(rings + 1):
            f = j / rings
            for k in range(n + 1):
                a = math.tau * k / n
                nn = Vector((math.cos(a), sl, math.sin(a))).normalized()
                rr = r0 + (r1 - r0) * f
                self.vert((x + math.cos(a) * rr, y + h * f, z + math.sin(a) * rr), nn, zone)
        for j in range(rings):
            for k in range(n):
                a = b + j * (n + 1) + k
                c = a + n + 1
                self.i += [a, c, a + 1, a + 1, c, c + 1]
        if top:
            m = self.vert((x, y + h, z), (0, 1, 0), top)
            for k in range(n):
                p = [self.vert((x + math.cos(math.tau * q / n) * r1, y + h, z + math.sin(math.tau * q / n) * r1), (0, 1, 0), top) for q in (k, k + 1)]
                self.i += [m, p[1], p[0]]

    def ball(self, x, y, z, r, zone, n=8, rings=5, sy=1.0, rough=0.0, half=False, seed=0):
        b = len(self.v)
        lo = 0.0 if half else -math.pi / 2
        for j in range(rings + 1):
            la = lo + (math.pi / 2 - lo) * j / rings
            for k in range(n + 1):
                a = math.tau * (k % n) / n
                d = Vector((math.cos(la) * math.cos(a), math.sin(la), math.cos(la) * math.sin(a)))
                q = r * (1 + rough * noise.noise(d * 1.7 + Vector((seed * 3.1, seed, 0))))
                self.vert((x + d.x * q, y + d.y * q * sy, z + d.z * q), d, zone)
        for j in range(rings):
            for k in range(n):
                a = b + j * (n + 1) + k
                c = a + n + 1
                self.i += [a, c, a + 1, a + 1, c, c + 1]

    # ---- windows on a wall: the wall's foot corner, along it, its height
    def win(self, o, u, h, cols, rows, fw=0.55, fh=0.6, style=0):
        p = self.P(o)
        q = self.N(u)
        wins.append([self.d, style] + [round(t, 2) for t in (*p, q[0], q[2], h)] + [cols, rows, fw, fh])


# ---------------------------------------------------------------- buildings

def house(m, x, z, w, d, h, wall='wall', roof='roof', style=0, cols=None, rows=None, base=2.6, sides='fblr', trim='trim', fw=0.5, fh=0.58, y=PL, lip=0.55):
    """A flat-roofed building with a parapet and windows on the sides you can see."""
    nu, nv = max(1, round(w / 4.5)), max(1, round(h / 4))
    m.box(x, y, z, w, h + lip, d, wall, faces=sides, nu=nu, nv=nv)
    x0, x1, z0, z1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2
    t = 0.4
    yt = y + h + lip
    # the rim, the inside of it, and the roof set down behind
    m.quad((x0, yt, z1), (x1, yt, z1), (x1 - t, yt, z1 - t), (x0 + t, yt, z1 - t), trim)
    m.quad((x1, yt, z1), (x1, yt, z0), (x1 - t, yt, z0 + t), (x1 - t, yt, z1 - t), trim)
    m.quad((x1, yt, z0), (x0, yt, z0), (x0 + t, yt, z0 + t), (x1 - t, yt, z0 + t), trim)
    m.quad((x0, yt, z0), (x0, yt, z1), (x0 + t, yt, z1 - t), (x0 + t, yt, z0 + t), trim)
    a, b, c, e = x0 + t, x1 - t, z0 + t, z1 - t
    yr = y + h
    m.quad((a, yt, c), (a, yr, c), (b, yr, c), (b, yt, c), wall)
    m.quad((a, yt, e), (a, yr, e), (a, yr, c), (a, yt, c), wall)
    m.quad((b, yt, c), (b, yr, c), (b, yr, e), (b, yt, e), wall)
    m.grid((a, yr, e), (b - a, 0, 0), (0, 0, c - e), roof, max(2, nu), max(2, round(d / 4.5)))
    if style is not None:
        rows = rows or max(1, round((h - base) / 2.7))
        c1 = cols or max(1, round(w / 2.3))
        c2 = max(1, round(d / 2.3))
        yy = y + base
        hh = h - base - 0.2
        if 'f' in sides: m.win((x0 + 0.4, yy, z1), (w - 0.8, 0, 0), hh, c1, rows, fw, fh, style)
        if 'r' in sides: m.win((x1, yy, z1 - 0.4), (0, 0, -(d - 0.8)), hh, c2, rows, fw, fh, style)
        if 'l' in sides: m.win((x0, yy, z0 + 0.4), (0, 0, d - 0.8), hh, c2, rows, fw, fh, style)
    return yr


def clutter(m, x, z, w, d, y, n=3, seed=0):
    """What roofs collect: plant, vents, a stair hut."""
    r = random.Random(seed * 7 + 3)
    for k in range(n):
        px = x + r.uniform(-0.32, 0.32) * w
        pz = z + r.uniform(-0.32, 0.32) * d
        t = r.random()
        if t < 0.45:
            m.box(px, y, pz, r.uniform(1.1, 1.9), r.uniform(0.7, 1.1), r.uniform(1, 1.5), 'metal', 'pale')
        elif t < 0.75:
            m.box(px, y, pz, 1.7, 1.7, 2.1, 'wall2', 'roof')
        else:
            m.tube(px, y, pz, 0.28, 0.28, 1.1, 'metal', 6, 'dark')


def tank(m, x, y, z, s=1.0):
    """A wooden water tank on its legs."""
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        m.bar((x + a * 0.85 * s, y, z + b * 0.85 * s), (x + a * 0.7 * s, y + 1.9 * s, z + b * 0.7 * s), 0.13 * s, 'metal')
    m.box(x, y + 1.75 * s, z, 2.3 * s, 0.16 * s, 2.3 * s, 'metal')
    m.tube(x, y + 1.9 * s, z, 1.18 * s, 1.1 * s, 2.0 * s, 'wood', 10)
    m.tube(x, y + 3.9 * s, z, 1.32 * s, 0.05, 0.95 * s, 'roof', 10)


def escape(m, x, z, y0, floors, side=1):
    """A fire escape down the front of a tenement (the wall is at z, facing +z)."""
    w = 3.2
    for f in range(floors):
        y = y0 + f * 2.7
        m.box(x, y, z + 0.55, w, 0.12, 1.1, 'dark', faces='ftlru')
        m.box(x, y + 0.75, z + 1.06, w, 0.08, 0.08, 'dark', faces='ft')
        for q in (-1, -0.33, 0.33, 1):
            m.box(x + q * w * 0.49, y, z + 1.06, 0.07, 0.8, 0.07, 'dark', faces='flr')
        if f < floors - 1:
            s = side if f % 2 else -side
            a, b = x + s * w * 0.4, x - s * w * 0.32
            m.quad((a, y + 0.1, z + 0.3), (b, y + 2.7, z + 0.3), (b, y + 2.7, z + 0.75), (a, y + 0.1, z + 0.75), 'metal')
            m.quad((a, y + 0.1, z + 0.76), (b, y + 2.7, z + 0.76), (b, y + 2.95, z + 0.76), (a, y + 0.35, z + 0.76), 'dark')


def awning(m, x, y, z, w, zone, d=1.2):
    m.quad((x - w / 2, y, z + d), (x + w / 2, y, z + d), (x + w / 2, y + 0.65, z), (x - w / 2, y + 0.65, z), zone)
    m.quad((x - w / 2, y - 0.28, z + d), (x + w / 2, y - 0.28, z + d), (x + w / 2, y, z + d), (x - w / 2, y, z + d), zone)


def shop(m, x, z, w, zone='crew1', y=PL, style=3):
    """A lit front at street level with something over it to keep the rain off."""
    m.win((x - w / 2, y + 0.35, z), (w, 0, 0), 1.75, max(1, round(w / 1.7)), 1, 0.86, 0.95, style)
    awning(m, x, y + 2.15, z, w + 0.4, zone)


def gable(m, x, z, w, d, h, rise, wall, roof, y=PL, over=0.5, along='x', style=0, cols=None, rows=1, base=1.0, chim=True):
    """A house with a pitched roof; `along`: which way the ridge runs."""
    if along == 'z':
        o = m.o
        c, s = o[3], o[4]
        p = m.P((x, 0, z))
        m.o = (p[0], o[1], p[2], -s, c)  # a quarter turn on
        gable(m, 0, 0, d, w, h, rise, wall, roof, y, over, 'x', style, cols, rows, base, chim)
        m.o = o
        return
    x0, x1, z0, z1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2
    m.box(x, y, z, w, h, d, wall, faces='fblr', nu=max(1, round(w / 4)), nv=2)
    yt, yr = y + h, y + h + rise
    m.tri((x1, yt, z1), (x1, yt, z0), (x1, yr, z), wall)
    m.tri((x0, yt, z0), (x0, yt, z1), (x0, yr, z), wall)
    k = rise / (d / 2)
    a, b = x0 - over * 0.7, x1 + over * 0.7
    zo = d / 2 + over
    yo = yt - over * k
    nu = max(1, round(w / 4))
    m.grid((a, yo, z + zo), (b - a, 0, 0), (0, yr - yo, -zo), roof, nu, 2)
    m.grid((b, yo, z - zo), (a - b, 0, 0), (0, yr - yo, zo), roof, nu, 2)
    # the thickness of the eaves
    m.quad((a, yo - 0.22, z + zo), (b, yo - 0.22, z + zo), (b, yo, z + zo), (a, yo, z + zo), 'trim')
    for xx, s in ((b, 1), (a, -1)):
        p = [(xx, yo - 0.22, z + s * zo), (xx, yr - 0.22, z), (xx, yr, z), (xx, yo, z + s * zo)]
        m.quad(*p, 'trim') if s > 0 else m.quad(*p, 'trim')
        p = [(xx, yr - 0.22, z), (xx, yo - 0.22, z - s * zo), (xx, yo, z - s * zo), (xx, yr, z)]
        m.quad(*p, 'trim')
    if chim: m.box(x + w * 0.22, yt + rise * 0.4, z - d * 0.12, 0.7, rise * 0.95, 0.7, 'wall2', 'dark')
    if style is not None:
        m.win((x0 + 0.3, y + base, z1), (w - 0.6, 0, 0), h - base - 0.15, cols or max(1, round(w / 2)), rows, 0.5, 0.75, style)
        for q, u in ((x1, -1), (x0, 1)):
            m.win((q, y + base, z - u * (-d / 2 + 0.3)), (0, 0, u * (d - 0.6)), h - base - 0.15, max(1, round(d / 2.2)), rows, 0.45, 0.75, style)


# ---------------------------------------------------------------- things about the place

def rink(m, x, z, rot=0.0, y=PL, w=16.0, d=8.2, fence=True):
    """Every block has one: boards, chain link, lines, two cages and four lamp masts."""
    o = m.o
    c, s = math.cos(rot), math.sin(rot)
    p = m.P((x, 0, z))
    m.o = (p[0], o[1], p[2], o[3] * c - o[4] * s, o[4] * c + o[3] * s)
    m.grid((-w / 2, y + 0.06, d / 2), (w, 0, 0), (0, 0, -d), 'court', 8, 4)
    e = y + 0.1
    def strip(x0, z0, x1, z1): m.quad((x0, e, z1), (x1, e, z1), (x1, e, z0), (x0, e, z0), 'line')
    strip(-0.12, -d / 2 + 0.3, 0.12, d / 2 - 0.3)
    for q in (-1, 1):
        strip(q * w * 0.27 - 0.07, -d / 2 + 0.3, q * w * 0.27 + 0.07, d / 2 - 0.3)
    for cx, r in ((0, 1.25), (-w * 0.385, 1.15), (w * 0.385, 1.15)):
        n = 14
        for k in range(n):
            a, b = math.tau * k / n, math.tau * (k + 1) / n
            for_ = [(math.cos(t) * rr + cx, e + 0.01, math.sin(t) * rr) for t, rr in ((a, r - 0.16), (a, r), (b, r), (b, r - 0.16))]
            m.quad(for_[0], for_[3], for_[2], for_[1], 'line')
    # boards, a rail on top of them, and link fence on posts behind the goals
    H = 0.72
    for q in (-1, 1):
        m.box(0, y, q * d / 2, w, H, 0.22, 'pale', 'crew1', nu=6)
        m.box(q * w / 2, y, 0, 0.22, H, d, 'pale', 'crew1')
        # cages
        gx = q * w * 0.385
        for zz in (-0.62, 0.62): m.box(gx, y, zz, 0.16, 1.05, 0.16, 'red')
        m.box(gx, y + 0.98, 0, 0.16, 0.16, 1.4, 'red')
        m.quad((gx, y + 1.05, 0.62), (gx + q * 0.9, y + 0.1, 0.5), (gx + q * 0.9, y + 0.1, -0.5), (gx, y + 1.05, -0.62), 'pale')
        if fence:
            for k in range(5): m.box(q * w / 2, y + H, (k / 4 - 0.5) * d, 0.1, 1.9, 0.1, 'metal')
            m.box(q * w / 2, y + H + 1.85, 0, 0.1, 0.1, d, 'metal')
            m.box(q * w / 2, y + H + 0.9, 0, 0.06, 0.06, d, 'metal')
    for a in (-1, 1):
        for b in (-1, 1):
            px, pz = a * (w / 2 - 1.6), b * (d / 2 + 0.9)
            m.box(px, y, pz, 0.2, 5.4, 0.2, 'metal')
            m.box(px, y + 5.3, pz - b * 0.25, 1.5, 0.5, 0.35, 'lamp')
    q = m.P((0, y, 0))
    courts.append([m.d] + [round(t, 2) for t in q] + [round(math.atan2(m.o[4], m.o[3]), 3), w, d])
    m.o = o


def lamp(m, x, z, y=PL, h=3.4, warm=1):
    m.box(x, y, z, 0.13, h, 0.13, 'dark', faces='flrb')
    m.ball(x, y + h + 0.12, z, 0.26, 'lamp', 5, 3)
    p = m.P((x, y, z))
    lamps.append([round(p[0], 1), round(p[2], 1), warm, round(p[1] + h + 0.12, 1)])


def tree(m, x, z, s=1.0, y=PL, seed=0):
    m.box(x, y, z, 0.24 * s, 1.5 * s, 0.24 * s, 'wood', faces='flrb')
    m.ball(x, y + 2.3 * s, z, 1.25 * s, 'leaf', 7, 5, 1.05, 0.5, seed=seed)


def pine(m, x, z, s=1.0, y=PL, snow=True):
    m.box(x, y, z, 0.26 * s, 0.9 * s, 0.26 * s, 'wood', faces='flrb')
    for k, (r, h, yy) in enumerate(((1.45, 1.9, 0.7), (1.15, 1.7, 1.7), (0.8, 1.7, 2.7))):
        m.tube(x, y + yy * s, z, r * s, 0.12 * s, h * s, 'pine', 7)
        if snow: m.tube(x, y + (yy + h * 0.42) * s, z, r * 0.62 * s, 0.05 * s, h * 0.64 * s, 'snow', 7)


def car(m, x, z, rot, zone, y=GR):
    o = m.o
    m.at(x, z, rot, 0)
    m.box(0, y + 0.18, 0, 2.3, 0.5, 1.05, zone, faces='fblrt')
    m.box(-0.12, y + 0.68, 0, 1.25, 0.42, 0.9, 'dark', zone)
    m.o = o


def sign(m, o, u, h, kind, d=None):
    """A lit board with the crew's name on it (the game paints it). Foot corner, along it, height."""
    p, q = m.P(o), m.N(u)
    signs.append([m.d if d is None else d, kind] + [round(t, 2) for t in (*p, q[0], q[2], h)])


def board(m, x, y, z, w, h, legs=1.6):
    """A hoarding on a roof."""
    for q in (-0.4, 0, 0.4):
        m.box(x + q * w, y, z - 0.3, 0.14, legs + h, 0.14, 'metal', faces='flrb')
        m.bar((x + q * w, y, z - 1.7), (x + q * w, y + legs + h * 0.6, z - 0.35), 0.09, 'metal')
    m.box(x, y + legs, z, w + 0.4, h + 0.3, 0.25, 'dark', nu=1)
    sign(m, (x - w / 2, y + legs + 0.15, z + 0.15), (w, 0, 0), h, 0)


def flag(m, x, y, z, h=4.5):
    m.box(x, y, z, 0.13, h, 0.13, 'pale', faces='flrb')
    p = m.P((x, y + h, z))
    flags.append([m.d] + [round(t, 2) for t in p])


# ---------------------------------------------------------------- the land

def plate(m, pts, y, zone, step=2.6, wall='stone', foot=-2.0, holes=()):
    """A flat piece of ground with any outline, fine enough to take shade, with a wall down to `foot` round it."""
    P2 = [Vector(p) for p in pts]
    xs, zs = [p[0] for p in pts], [p[1] for p in pts]
    inside = lambda q, poly: sum(((a[1] > q[1]) != (b[1] > q[1])) and q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(poly, poly[1:] + poly[:1])) % 2 == 1
    near = lambda q: min(geometry.intersect_point_line(Vector(q), a, b)[0].to_2d().__sub__(Vector(q)).length if 0 <= geometry.intersect_point_line(Vector(q), a, b)[1] <= 1 else 9 for a, b in zip(P2, P2[1:] + P2[:1]))
    grid = []
    x = min(xs) + step / 2
    while x < max(xs):
        z = min(zs) + step / 2
        while z < max(zs):
            q = (x, z)
            if inside(q, pts) and near(q) > step * 0.4 and not any(a < x < b and c < z < e for a, b, c, e in holes): grid.append(Vector(q))
            z += step
        x += step
    V, _, F, *_ = geometry.delaunay_2d_cdt(P2 + grid, [(i, (i + 1) % len(P2)) for i in range(len(P2))], [list(range(len(P2)))], 1, 1e-4)
    b = len(m.v)
    for q in V: m.vert((q.x, y, q.y), (0, 1, 0), zone)
    for f in F:
        a, c, e = (V[k] for k in f)
        up = (c - a).to_3d().cross((e - a).to_3d()).z
        m.i += [b + f[0], b + f[1], b + f[2]] if up < 0 else [b + f[0], b + f[2], b + f[1]]
    area = sum(p.x * q.y - q.x * p.y for p, q in zip(P2, P2[1:] + P2[:1]))
    if area > 0: P2.reverse()
    for p, q in zip(P2, P2[1:] + P2[:1]):
        n = max(1, round((q - p).length / 7))
        m.grid((q.x, foot, q.y), (p.x - q.x, 0, p.y - q.y), (0, y - foot, 0), wall, n, 2)


def rounded(x0, x1, z0, z1, r=2.0, n=3):
    o = []
    for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180), (x1 - r, z0 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            o.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return o


BLOCKS = [  # x0, x1, z0, z1
    (-111, -58, 16, 51), (-50, -8, 16, 52), (48, 111, 21, 49), (48, 110, -65, -23), (48, 111, -15, 13),
    (0, 34.6, 8, 52), (-112, -58, -20, 8), (-50, -8, -20, 8), (-110, -8, -63, -28), (0, 34.6, -62, 0),
]


def land():
    m = Mesh('land')
    west = [(-116, -44), (-112, -58), (-98, -67), (-60, -70), (-20, -68), (22, -67), (36, -64), (36, 53.5), (31, 56.5), (-6, 57), (-52, 57), (-92, 56), (-108, 54), (-117, 46), (-118, 20), (-117, -10)]
    east = [(46, -66), (60, -70), (92, -69), (108, -64), (114, -50), (115, -10), (114, 30), (112, 50), (104, 52), (46, 52)]
    holes = [(a + 2.6, b - 2.6, c + 2.6, d - 2.6) for a, b, c, d in BLOCKS]
    plate(m, west, GR, 'road', 2.9, holes=holes)
    plate(m, east, GR, 'road', 2.9, holes=holes)
    # paint on the roads
    e = GR + 0.03
    def dash(x0, z0, x1, z1, w=0.22, every=3.4, long=1.7):
        L = math.hypot(x1 - x0, z1 - z0)
        dx, dz = (x1 - x0) / L, (z1 - z0) / L
        t = 1.0
        while t < L - long:
            a = Vector((x0 + dx * t, e, z0 + dz * t))
            b = a + Vector((dx * long, 0, dz * long))
            s = Vector((-dz * w / 2, 0, dx * w / 2))
            m.quad(a + s, b + s, b - s, a - s, 'line')
            t += every
    for z in (12, -24): dash(-114, z, -1, z)
    dash(1, 4, 34, 4)
    for x in (-54, -4): dash(x, 54, x, 13.5); dash(x, 10.5, x, -22.5); dash(x, -25.5, x, -64)
    dash(-104, 54.2, 28, 54.2)
    for z in (17, -19): dash(48, z, 112, z)
    def cross(x, z, along):
        for k in range(5):
            q = (k - 2) * 1.1
            m.box(x + (0 if along == 'x' else q), GR - 0.1, z + (q if along == 'x' else 0), 2.0 if along == 'x' else 0.55, 0.13, 0.55 if along == 'x' else 2.0, 'line', faces='t')
    for x in (-54, -4):
        cross(x - 6, 12, 'x'), cross(x + 6, 12, 'x'), cross(x, 18, 'z'), cross(x, 6, 'z')
        cross(x - 6, -24, 'x'), cross(x, -18, 'z')
    # rails along the front
    for x in range(-100, 30, 5): m.box(x, GR, 56.3, 0.14, 0.9, 0.14, 'metal', faces='flrb')
    m.box(-36, GR + 0.86, 56.3, 130, 0.1, 0.1, 'metal', faces='ft', nu=8)
    return m


def town():
    """What joins the blocks up: bridges, street lamps, cars, boats, and the big bridge out of here."""
    m = Mesh('town')
    # over the canal, three times: humped, with parapets
    for z, w in ((14.5, 5.5), (-21.5, 5.0), (46.5, 3.0)):
        n = 8
        for k in range(n):
            a, b = k / n, (k + 1) / n
            x0, x1 = 34 + 14 * a, 34 + 14 * b
            y0, y1 = GR + 0.05 + math.sin(math.pi * a) * 1.7, GR + 0.05 + math.sin(math.pi * b) * 1.7
            m.quad((x0, y0, z + w / 2), (x1, y1, z + w / 2), (x1, y1, z - w / 2), (x0, y0, z - w / 2), 'road')
            for s in (1, -1):
                zz = z + s * w / 2
                u0, u1 = GR - 1.6 + math.sin(math.pi * a) * 2.0, GR - 1.6 + math.sin(math.pi * b) * 2.0
                p = [(x0, u0, zz), (x1, u1, zz), (x1, y1 + 0.7, zz), (x0, y0 + 0.7, zz)]
                m.quad(*(p if s > 0 else p[::-1]), 'stone')
                m.quad((x0, y0 + 0.7, zz + 0.2), (x1, y1 + 0.7, zz + 0.2), (x1, y1 + 0.7, zz - 0.2), (x0, y0 + 0.7, zz - 0.2), 'trim')
        for x in (34.5, 47.5):
            for s in (1, -1): lamp(m, x, z + s * (w / 2 + 0.2), GR + 0.6, 2.2)
    # street lamps
    for x in range(-106, -4, 13):
        if abs(x + 54) > 5: lamp(m, x, 14.9, GR), lamp(m, x + 6, -26.9, GR)
    for x in range(-104, 30, 12): lamp(m, x, 55.6, GR, 3.0)
    for z in (22, 33, 44, -2, -14, -36, -48): lamp(m, -57.2, z, GR), lamp(m, -7.2, z + 4, GR)
    for x in range(54, 110, 13): lamp(m, x, 19.6, GR), lamp(m, x + 5, -16.4, GR)
    # parked
    for k in range(34):
        z = R.choice((9.4, 14.6, -21.4, -26.6))
        x = R.uniform(-108, -12)
        if abs(x + 54) < 8: continue
        car(m, x, z, 0.0 if R.random() < 0.5 else math.pi, R.choice(('boxA', 'boxB', 'boxC', 'boxD', 'pale', 'dark', 'metal')))
    for k in range(12): car(m, R.uniform(54, 108), R.choice((19.0, 14.9, -21.0, -17.2)), 0, R.choice(('boxA', 'boxB', 'pale', 'dark')))
    # the big bridge, off the left end and away
    x0, x1, zc = -118, -206, 24
    m.box((x0 + x1) / 2, 7.0, zc, x0 - x1, 0.9, 6.4, 'metal', 'road', faces='fbtu', nu=12)
    for k in range(7): m.box(x0 - 2 - k * 2.2, 0.4 + 0, zc, 0.9, 6.6 - 0, 5, 'stone', faces='fblr') if k < 2 else None
    m.quad((x0 + 8, GR + 0.02, zc + 3.2), (x0 + 8, GR + 0.02, zc - 3.2), (x0, 7.9, zc - 3.2), (x0, 7.9, zc + 3.2), 'road')
    towers = (-136, -188)
    for x in towers:
        for s in (-1, 1): m.box(x, -1, zc + s * 3.6, 1.8, 31, 1.5, 'boxA', nv=6)
        for y in (13.5, 21, 27.5): m.box(x, y, zc, 1.5, 1.5, 6.4, 'boxA')
        dots.append([x, 30.6, zc + 3.6, 'red']), dots.append([x, 30.6, zc - 3.6, 'red'])
    def cable(xa, ya, xb, yb, sag, n=14):
        pts = []
        for k in range(n + 1):
            f = k / n
            pts.append((xa + (xb - xa) * f, ya + (yb - ya) * f - sag * 4 * f * (1 - f)))
        for s in (-1, 1):
            for (px, py), (qx, qy) in zip(pts, pts[1:]): m.bar((px, py, zc + s * 3.6), (qx, qy, zc + s * 3.6), 0.2, 'boxA')
            for (px, py) in pts[1:-1]:
                m.box(px, 7.6, zc + s * 3.6, 0.09, py - 7.6, 0.09, 'metal', faces='flr')
                if s > 0: dots.append([round(px, 1), round(py + 0.2, 1), zc + 3.6, 'warm'])
    cable(towers[0], 29.6, towers[1], 29.6, 19)
    cable(x0 + 2, 8.0, towers[0], 29.6, 2.5, 6)
    cable(towers[1], 29.6, x1, 9.0, 2.5, 6)
    # boats at anchor out front, and one going by the canal
    for x, z, r, s in ((-70, 66, 0.4, 1.0), (4, 68, 2.7, 0.8), (41, 30, 1.5, 0.75), (41, -4, 1.6, 0.7), (41.2, -44, 1.5, 0.7), (-24, 74, 3.3, 1.2)):
        m.at(x, z, r)
        L, W = 5.2 * s, 1.7 * s
        prof = [(-0.5, 0.75), (-0.2, 1.0), (0.2, 0.9), (0.42, 0.45), (0.52, 0.02)]
        for (a, wa), (b, wb) in zip(prof, prof[1:]):
            for q in (1, -1):
                p = [(a * L, 0.75 * s, q * wa * W / 2), (a * L, -0.3, q * wa * W * 0.36), (b * L, -0.3, q * wb * W * 0.36), (b * L, 0.75 * s, q * wb * W / 2)]
                m.quad(*(p if q > 0 else p[::-1]), 'hull')
            m.quad((a * L, 0.7 * s, wa * W / 2), (b * L, 0.7 * s, wb * W / 2), (b * L, 0.7 * s, -wb * W / 2), (a * L, 0.7 * s, -wa * W / 2), 'wood')
        m.quad((-0.5 * L, 0.75 * s, -0.75 * W / 2), (-0.5 * L, -0.3, -0.75 * W * 0.36), (-0.5 * L, -0.3, 0.75 * W * 0.36), (-0.5 * L, 0.75 * s, 0.75 * W / 2), 'hull')
        m.box(-0.12 * L, 0.7 * s, 0, 1.9 * s, 1.0 * s, 1.1 * s, 'pale', 'crew2')
        p = m.P((-0.1 * L, 2.0 * s, 0))
        dots.append([round(p[0], 1), round(p[1], 1), round(p[2], 1), 'warm'])
        m.at(0, 0)
    # small places on the corners nobody claims
    return m


# ---------------------------------------------------------------- the ten blocks

def slab(m, k, zone='walk', step=2.3, r=2.2):
    x0, x1, z0, z1 = BLOCKS[k]
    plate(m, rounded(x0, x1, z0, z1, r), PL, zone, step, 'trim', GR - 0.1)


def alley():
    """Iron Alley: brick tenements with their stairs on the outside, packed round a cracked court."""
    m = Mesh('d0', 0)
    slab(m, 0)
    rink(m, -80, 40.5)
    rows = [(-104, 24, 10, 12, 4, 'wall'), (-93, 22.5, 9.4, 10, 5, 'wall2'), (-82.6, 23, 9.6, 11, 4, 'wall'), (-72, 22.4, 9.4, 10, 6, 'wall3'), (-62.6, 23.4, 7.8, 11, 4, 'wall2')]
    for k, (x, z, w, d, f, wall) in enumerate(rows):
        h = f * 2.7 + 1.0
        y = house(m, x, z, w, d, h, wall, base=3.2, rows=f - 1)
        m.box(x, y + 0.1, z + d / 2 + 0.12, w + 0.3, 0.6, 0.3, 'trim')
        shop(m, x, z + d / 2, w * 0.72, ('crew2', 'boxA', 'crew1', 'boxB', 'boxC')[k]) if k != 2 else m.win((x - 1.4, PL + 0.2, z + d / 2), (2.8, 0, 0), 2, 2, 1, 0.8, 0.95, 3)
        if k in (0, 2, 3): escape(m, x + 1.6, z + d / 2, PL + 3.6, f - 1, 1 if k else -1)
        clutter(m, x, z, w, d, y, 3, k)
        if k in (1, 3): tank(m, x + 1.8, y, z - 1.5, 1.05)
        if k == 4: board(m, x, y, z + d / 2 - 1.2, 7, 2.6)
    # the near corner, and the wall they learned on
    y = house(m, -103.5, 43, 10, 9.5, 8.6, 'wall3', rows=2, base=3.0)
    tank(m, -105, y, 42)
    clutter(m, -102, 44, 8, 7, y, 2, 9)
    shop(m, -103.5, 47.75, 7.4, 'crew1')
    m.box(-93.2, PL, 41, 0.6, 4.4, 9, 'wall', 'trim', nu=3, nv=2)
    sign(m, (-92.88, PL + 0.8, 45.2), (0, 0, -8.4), 3.0, 1)
    y = house(m, -63.8, 43.6, 8, 9, 5.8, 'wall', rows=1, base=2.8)
    clutter(m, -64, 43, 7, 8, y, 2, 10)
    awning(m, -63.8, PL + 2.2, 48.1, 7, 'crew2')
    for x, z in ((-96, 31.5), (-88, 30.6), (-69, 31)): m.box(x, PL, z, 2.0, 1.1, 1.2, 'crew1', 'dark')
    for x, z in ((-86, 48.6), (-74, 48.8), (-97.2, 49)): tree(m, x, z, 0.9, seed=int(x))
    # washing across the back
    for k in range(7): m.quad((-98.4 + k * 0.7, PL + 8.4, 29.2), (-97.9 + k * 0.7, PL + 8.4, 29.2), (-97.9 + k * 0.7, PL + 9.3, 29.2), (-98.4 + k * 0.7, PL + 9.3, 29.2), R.choice(('pale', 'boxA', 'crew2', 'boxB')))
    flag(m, -72, PL + 17.2 + 0.0, 25)
    return m


def southside():
    """Southside: rows of small houses, a diner, a chapel, a filling station under its lights."""
    m = Mesh('d1', 1)
    slab(m, 1)
    rink(m, -28, 41)
    for k in range(5):
        x = -46.2 + k * 5.6
        gable(m, x, 21.4, 5.0, 6.4, 3.8 + (k % 2) * 0.5, 2.0, ('wall', 'wall2', 'pale', 'wall3', 'wall')[k], ('roof', 'crew1', 'roof', 'roof', 'crew1')[k], along='z', rows=2, base=0.9)
        m.box(x, PL, 25.3, 2.4, 0.5, 1.2, 'trim')
        awning(m, x, PL + 2.0, 24.6, 2.6, 'crew2', 1.0)
        if k % 2: tree(m, x + 2.8, 27.6, 0.85, seed=k)
    for k in range(3):
        gable(m, -46.5, 32.2 + k * 6.0, 5.6, 4.6, 3.6, 1.7, ('wall3', 'pale', 'wall')[k], ('roof', 'crew1', 'roof')[k], along='x', rows=1, base=1.0)
    # chapel
    gable(m, -14, 23, 5.6, 9.0, 4.6, 3.6, 'pale', 'roof', along='z', style=2, cols=1, rows=1, chim=False, over=0.35)
    m.box(-14, PL, 28.2, 2.6, 9.6, 2.6, 'pale', nv=3)
    m.tube(-14, PL + 9.6, 28.2, 1.95, 0.05, 4.8, 'roof', 4)
    m.box(-14, PL + 14.2, 28.2, 0.16, 1.5, 0.16, 'lamp'), m.box(-14, PL + 14.9, 28.2, 0.8, 0.16, 0.16, 'lamp')
    m.win((-14.7, PL + 6.2, 29.5), (1.4, 0, 0), 2.2, 1, 1, 0.8, 0.9, 3)
    # the diner: a long tin box, all window
    m.box(-15.6, PL, 45, 11.6, 0.8, 4.8, 'crew1', nu=2)
    m.box(-15.6, PL + 0.8, 45, 11.4, 2.1, 4.6, 'metal', nu=2)
    m.box(-15.6, PL + 2.9, 45, 12.0, 0.55, 5.2, 'pale', 'crew2', nu=2)
    m.win((-21.2, PL + 0.95, 47.32), (11.2, 0, 0), 1.75, 8, 1, 0.9, 0.95, 3)
    m.win((-9.88, PL + 0.95, 47.1), (0, 0, -4.2), 1.75, 3, 1, 0.9, 0.95, 3)
    board(m, -15.6, PL + 3.4, 45.6, 7.4, 2.0, 0.5)
    # filling station
    for x in (-22, -12.6): m.box(x, PL, 35.4, 0.4, 3.4, 0.4, 'pale')
    m.box(-17.3, PL + 3.4, 35.4, 12.4, 0.6, 4.2, 'crew1', 'pale', faces='fblrtu', nu=3)
    m.win((-23.4, PL + 3.44, 37.52), (12.2, 0, 0), 0.5, 1, 1, 0.98, 0.9, 3)
    for x in (-19.4, -15.2): m.box(x, PL, 35.4, 0.8, 1.5, 0.6, 'crew2', 'pale')
    car(m, -17.4, 33.7, 0.1, 'boxB', PL)
    lamps.append([-17.3, 35.6, 3])
    for x, z, r, c in ((-40.6, 33, 1.57, 'boxC'), (-40.6, 38, 1.57, 'dark'), (-40.7, 45, 1.57, 'crew1')): car(m, x, z, r, c, PL)
    for x, z in ((-41, 28.6), (-21, 50), (-35, 50.2), (-47.6, 49.4), (-9.6, 40)): tree(m, x, z, 1.0, seed=int(x))
    flag(m, -39.6, PL, 48.6, 7)
    return m


def docks():
    """Dockside: boxes stacked by the water, a crane over a ship, sheds with saw-tooth roofs."""
    m = Mesh('d2', 2)
    slab(m, 2, 'stone')
    # the pier they play on, and piles under it
    m.box(76, GR - 0.5, 55.8, 26, 0.68, 12.4, 'wood', 'stone', faces='fblrt', nu=6)
    for x in range(64, 90, 5):
        for z in (51.5, 56, 61.4): m.tube(x, -2, z, 0.4, 0.4, 2.8, 'wood', 6)
    rink(m, 76, 56, y=PL)
    # ship alongside
    sx, sz = 99.5, 60
    prof = [(-17, 2.6), (-14, 3.6), (0, 3.8), (9, 3.7), (14, 2.4), (17.4, 0.1)]
    for (a, wa), (b, wb) in zip(prof, prof[1:]):
        for q in (1, -1):
            for y0, y1, k0, k1, zz in ((-0.6, 0.7, 0.86, 0.9, 'red'), (0.7, 3.6, 0.9, 1.0, 'hull')):
                p = [(sx + a, y0, sz + q * wa * k0), (sx + b, y0, sz + q * wb * k0), (sx + b, y1 + (0.9 if b > 13 and y1 > 3 else 0), sz + q * wb * k1), (sx + a, y1 + (0.9 if a > 13 and y1 > 3 else 0), sz + q * wa * k1)]
                m.quad(*(p if q > 0 else p[::-1]), zz)
        m.quad((sx + a, 3.3, sz + wa), (sx + b, 3.3, sz + wb), (sx + b, 3.3, sz - wb), (sx + a, 3.3, sz - wa), 'dark')
    m.quad((sx - 17, -0.6, sz - 2.3), (sx - 17, -0.6, sz + 2.3), (sx - 17, 3.6, sz + 2.6), (sx - 17, 3.6, sz - 2.6), 'hull')
    m.box(sx - 13.2, 3.3, sz, 4.6, 5.4, 6.2, 'pale', nv=2)
    m.box(sx - 13.2, 8.7, sz, 3.4, 1.6, 7.6, 'pale', 'crew1')
    m.win((sx - 15.4, 4.0, sz + 3.12), (4.4, 0, 0), 4.2, 3, 3, 0.45, 0.4, 0), m.win((sx - 14.7, 9.1, sz + 3.82), (3.0, 0, 0), 0.9, 3, 1, 0.85, 0.9, 1)
    m.tube(sx - 13.8, 10.3, sz, 0.8, 0.7, 2.0, 'crew1', 8, 'dark')
    for i in range(5):
        for j in range(3):
            for k in range(R.choice((1, 2, 2, 3))): m.box(sx - 7.6 + i * 3.9, 3.3 + k * 1.45, sz - 2.05 + j * 2.05, 3.7, 1.4, 1.9, R.choice(('boxA', 'boxB', 'boxC', 'boxD', 'crew1')))
    # boxes on the quay
    for bx, bz, nx, nz, hi in ((52.5, 43.5, 2, 3, 3), (62.5, 44.8, 2, 2, 4), (99, 44, 3, 2, 2)):
        for i in range(nx):
            for j in range(nz):
                for k in range(max(1, hi - R.choice((0, 0, 1, 1, 2)))):
                    m.box(bx + i * 4.4, PL + k * 1.6, bz - j * 2.3, 4.1, 1.55, 2.1, R.choice(('boxA', 'boxB', 'boxC', 'boxD', 'crew1', 'crew2')))
    # ship-to-shore crane
    cx, cz = 93, 45
    for a in (-4, 4):
        for b in (-3.4, 3.4): m.box(cx + a, PL, cz + b, 0.7, 14, 0.7, 'crew1', nv=3)
        m.box(cx + a, PL + 4.6, cz, 0.55, 0.55, 6.8, 'crew1'), m.bar((cx + a, PL + 5, cz - 3.3), (cx + a, PL + 13.5, cz + 3.3), 0.26, 'crew1')
    m.box(cx, PL + 14, cz - 3.4, 8.8, 0.7, 0.7, 'crew1'), m.box(cx, PL + 14, cz + 3.4, 8.8, 0.7, 0.7, 'crew1')
    for q in (-1, 1): m.box(cx + q * 1.2, PL + 14.7, cz + 4.5, 0.6, 0.9, 28, 'crew1', nu=2)
    for z in range(-9, 19, 4): m.box(cx, PL + 14.9, cz + z, 2.6, 0.25, 0.25, 'crew1')
    m.box(cx, PL + 15.6, cz - 6.6, 3.4, 2.2, 4.6, 'crew2', 'pale')
    m.bar((cx, PL + 22, cz + 1.8), (cx, PL + 15.6, cz + 17.4), 0.16, 'metal'), m.bar((cx, PL + 22, cz + 1.8), (cx, PL + 17.6, cz - 6), 0.16, 'metal')
    for q in (-1.1, 1.1): m.bar((cx + q, PL + 15.6, cz + 3), (cx, PL + 22.2, cz + 1.8), 0.26, 'crew1'), m.bar((cx + q, PL + 15.6, cz + 0.6), (cx, PL + 22.2, cz + 1.8), 0.26, 'crew1')
    m.box(cx, PL + 12.6, cz + 11, 2.2, 1.5, 1.8, 'pale'), m.win((cx - 1, PL + 12.9, cz + 11.92), (2, 0, 0), 0.9, 2, 1, 0.9, 0.9, 1)
    for q in (-0.7, 0.7): m.box(cx + q, PL + 7.6, cz + 14, 0.07, 7.0, 0.07, 'dark', faces='flr')
    m.box(cx, PL + 6.1, cz + 14, 4.0, 1.5, 2.0, 'boxB')
    dots.append([cx, PL + 22.6, cz + 1.8, 'red'])
    # sheds
    for k, (x, w) in enumerate(((58.5, 17), (79, 21), (101, 17))):
        y = PL
        n = max(3, round(w / 5))
        m.box(x, y, 27, w, 5.0, 10, ('wall2', 'wall', 'wall2')[k], faces='fblr', nu=4, nv=2)
        for i in range(n):
            a, b = x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n
            m.quad((a, y + 5, 32), (b, y + 5, 32), (b, y + 5, 22), (a, y + 5, 22), 'dark')
            m.quad((a, y + 5, 32), (b, y + 7.4, 32), (b, y + 7.4, 22), (a, y + 5, 22), 'roof')
            m.tri((a, y + 5, 32), (b, y + 5, 32), (b, y + 7.4, 32), 'wall2')
            m.quad((b, y + 5, 32), (b, y + 5, 22), (b, y + 7.4, 22), (b, y + 7.4, 32), 'metal')
            m.win((b + 0.03, y + 5.3, 31.6), (0, 0, -9.2), 1.8, 5, 1, 0.8, 0.8, 1)
        for i in range(max(2, n - 1)):
            dx = x - w / 2 + w * (i + 0.5) / max(2, n - 1)
            m.box(dx, y, 32.05, 3.4, 3.3, 0.12, 'crew1' if (i + k) % 2 else 'metal', nv=1)
        m.win((x - w / 2 + 0.5, y + 3.7, 32.04), (w - 1, 0, 0), 0.9, round(w / 1.6), 1, 0.7, 0.8, 0)
        if k == 1: sign(m, (x - 6.5, y + 6.0, 32.4), (13, 0, 0), 3.0, 0)
    m.box(79, PL + 6.0, 32.2, 13.4, 3.3, 0.2, 'dark')
    for x in range(52, 110, 6): m.tube(x, PL, 48.4, 0.28, 0.34, 0.7, 'dark', 6, 'dark')
    for x in (66, 86): lamp(m, x, 50.4, PL, 5.0, 0)
    flag(m, 58.5, PL + 7.2, 30, 5)
    return m


def hill(x, z):
    """How far up the snow is at Northgate."""
    f = max(0.0, min(1.0, (-40 - z) / 22)) ** 1.15
    q = noise.noise(Vector((x * 0.055, z * 0.055, 3.3))) * 0.5 + 0.5
    return PL + f * (4.0 + 10.0 * q)


def northgate():
    """Northgate: an old stone gate under the snow, pines, cabins, and a rink that never thaws."""
    m = Mesh('d3', 3)
    x0, x1, z0, z1 = BLOCKS[3]
    nx, nz = 27, 19
    b = len(m.v)
    for j in range(nz + 1):
        for i in range(nx + 1):
            x, z = x0 + (x1 - x0) * i / nx, z1 + (z0 - z1) * j / nz
            e = 0.8
            y = hill(x, z)
            n = Vector((hill(x - e, z) - hill(x + e, z), 2 * e, hill(x, z - e) - hill(x, z + e))).normalized()
            m.vert((x, y, z), n, 'snow')
    for j in range(nz):
        for i in range(nx):
            a = b + j * (nx + 1) + i
            c = a + nx + 1
            m.i += [a, a + 1, c + 1, a, c + 1, c]
    m.grid((x0, GR - 0.1, z1), (x1 - x0, 0, 0), (0, PL - GR + 0.1, 0), 'snow', 6)
    for q, u in ((x1, -1), (x0, 1)):
        for j in range(8):
            za, zb = z1 + (z0 - z1) * j / 8, z1 + (z0 - z1) * (j + 1) / 8
            p = [(q, GR - 0.1, za), (q, GR - 0.1, zb), (q, hill(q, zb), zb), (q, hill(q, za), za)]
            m.quad(*(p if u < 0 else p[::-1]), 'stone')
    rink(m, 70, -33.5)
    # the gate: two round towers and an arch between them
    gx, gz = 96, -36
    for q in (-1, 1):
        x = gx + q * 6.2
        m.tube(x, PL, gz, 3.0, 2.7, 12.5, 'stone', 12, rings=4)
        m.tube(x, PL + 12.5, gz, 3.2, 3.2, 1.0, 'trim', 12, 'snow')
        for k in range(8):
            a = math.tau * k / 8
            m.box(x + math.cos(a) * 2.8, PL + 13.5, gz + math.sin(a) * 2.8, 0.9, 1.1, 0.9, 'stone', 'snow')
        m.tube(x, PL + 13.6, gz, 2.3, 0.1, 5.2, 'crew2', 10)
        m.tube(x, PL + 15.8, gz, 1.42, 0.1, 3.05, 'snow', 10)
        m.win((x - 0.9, PL + 7.4, gz + 2.95), (1.8, 0, 0), 2.6, 1, 1, 0.75, 0.95, 4)
        m.win((x - 0.7, PL + 3.0, gz + 3.05), (1.4, 0, 0), 2.0, 1, 1, 0.7, 0.95, 4)
    n = 9
    for k in range(n):
        a, b_ = math.pi * k / n, math.pi * (k + 1) / n
        p = lambda t, r: (gx - math.cos(t) * r, PL + 4.2 + math.sin(t) * r * 0.95)
        (ax, ay), (bx, by) = p(a, 3.2), p(b_, 3.2)
        for s in (1, -1):
            q = [(ax, ay, gz + s * 1.6), (bx, by, gz + s * 1.6), (bx, PL + 10.2, gz + s * 1.6), (ax, PL + 10.2, gz + s * 1.6)]
            m.quad(*(q if s > 0 else q[::-1]), 'stone')
        m.quad((ax, ay, gz - 1.6), (bx, by, gz - 1.6), (bx, by, gz + 1.6), (ax, ay, gz + 1.6), 'trim')
    for q in (-1, 1): m.box(gx + q * 3.4, PL, gz, 0.5, 4.3, 3.2, 'stone')
    m.box(gx, PL + 10.2, gz, 8.0, 0.8, 3.8, 'trim', 'snow', nu=2)
    for k in range(4): m.box(gx - 3 + k * 2, PL + 11, gz + 1.5, 1.0, 1.0, 0.7, 'stone', 'snow')
    sign(m, (gx - 3.0, PL + 8.0, gz + 1.72), (6.0, 0, 0), 1.9, 1)
    # cabins, a church bell, a path of lamps
    for x, z, r, w in ((56, -47, 0.5, 6), (66, -50, -0.2, 7), (78, -47.4, 0.15, 6.4), (87, -52.5, -0.4, 6), (60.5, -58, 0.2, 6)):
        m.at(x, z, r)
        y = hill(x, z + 2) - 0.3
        gable(m, 0, 0, w, 4.8, 3.3, 2.5, 'wood', 'snow', y=y, rows=1, base=1.0, over=0.7)
        p = m.P((w * 0.22, y + 6.2, -0.6))
        smoke.append([3, round(p[0], 1), round(p[1], 1), round(p[2], 1), 0.6, 0])
        m.at(0, 0)
    for x in range(52, 90, 9): lamp(m, x, -26, PL, 3.2, 2)
    q = random.Random(5)
    for k in range(64):
        x, z = q.uniform(x0 + 2, x1 - 2), q.uniform(z0 + 1.5, -40.5)
        if any(math.hypot(x - a, z - b_) < 5.2 for a, b_ in ((56, -47), (66, -50), (78, -47.4), (87, -52.5), (60.5, -58))) or abs(x - gx) < 11 and z > -42: continue
        pine(m, x, z, q.uniform(0.85, 1.55), hill(x, z) - 0.2)
    for x, z in ((51, -29), (89, -28.5), (107.5, -30), (51.5, -39), (107, -40)): pine(m, x, z, 1.1)
    flag(m, gx, PL + 11.0, gz, 6)
    return m


def boiler():
    """The Boiler Room: a brick power station, fire in its windows, three stacks and a gas holder."""
    m = Mesh('d4', 4)
    slab(m, 4)
    rink(m, 66, 6)
    # turbine hall: tall arched windows between buttresses, a lantern along the ridge
    x, z, w, d, h = 88, -7.2, 34, 11, 11
    m.box(x, PL, z, w, h, d, 'wall', faces='fblr', nu=8, nv=3)
    m.box(x, PL + h, z, w + 0.8, 0.8, d + 0.8, 'trim', 'roof', nu=6)
    m.box(x, PL + h + 0.8, z, w - 6, 1.7, 3.6, 'metal', 'roof', nu=4)
    m.win((x - w / 2 + 3, PL + h + 1.0, z + 1.83), (w - 6, 0, 0), 1.3, 14, 1, 0.8, 0.8, 5)
    n = 9
    for k in range(n + 1): m.box(x - w / 2 + k * w / n, PL, z + d / 2 + 0.2, 0.9, h + 0.3, 0.8, 'wall2', 'trim', nv=3)
    m.win((x - w / 2 + 0.45, PL + 3.2, z + d / 2 + 0.03), (w, 0, 0), 6.4, n, 1, 0.56, 1.0, 5)
    m.win((x - w / 2 - 0.03, PL + 3.2, z - d / 2 + 1), (0, 0, d - 2), 6.4, 3, 1, 0.5, 1.0, 5)
    sign(m, (x - 9, PL + h - 0.6, z + d / 2 + 0.75), (18, 0, 0), 3.4, 0)
    m.box(x, PL + h - 0.7, z + d / 2 + 0.5, 18.6, 3.7, 0.3, 'dark')
    # the stacks
    for k, (sx, sz, sh) in enumerate(((76, -10, 27), (84.5, -11, 31), (93, -10.4, 28))):
        m.box(sx, PL + h, sz, 4.4, 2.6, 4.4, 'wall2', 'trim')
        m.tube(sx, PL + h + 2.6, sz, 1.75, 1.2, sh - h, 'wall', 12, 'dark', 6)
        for yy in (0.62, 0.8): m.tube(sx, PL + h + 2.6 + (sh - h) * yy, sz, 1.62 - yy * 0.32, 1.6 - yy * 0.32, 1.5, 'pale', 12)
        m.tube(sx, PL + sh + 2.0, sz, 1.42, 1.42, 0.7, 'trim', 12)
        smoke.append([4, sx, PL + sh + 3.2, sz, 2.2, 1])
        dots.append([sx, PL + sh + 1.4, sz + 1.4, 'red'])
    # boiler shed with the doors open, pipes across
    y = house(m, 101.5, 5.6, 12, 9, 7.2, 'wall2', rows=1, base=4.4, style=5)
    m.win((98.2, PL + 0.1, 10.13), (6.6, 0, 0), 3.6, 2, 1, 0.9, 1.0, 5)
    clutter(m, 101.5, 5.6, 12, 9, y, 4, 21)
    for q in (0, 0.9, 1.8):
        m.bar((82 + q, PL + 5.4 + q * 0.5, -1.6), (82 + q, PL + 5.4 + q * 0.5, 4.6), 0.34, 'metal'), m.bar((82 + q, PL + 5.4 + q * 0.5, 4.6), (96, PL + 5.4 + q * 0.5, 4.6 + q), 0.34, 'metal')
    for px in (82.8, 89): m.box(px, PL, 4.9, 0.4, 5.2, 2.6, 'dark')
    # gas holder
    gx, gz = 55.5, -7
    m.tube(gx, PL, gz, 4.7, 4.7, 6.2, 'metal', 16, rings=2)
    m.ball(gx, PL + 6.2, gz, 4.7, 'metal', 16, 3, 0.22, half=True)
    for k in range(8):
        a = math.tau * k / 8
        m.box(gx + math.cos(a) * 5.3, PL, gz + math.sin(a) * 5.3, 0.34, 10.5, 0.34, 'crew1', faces='fblrt')
    for yy in (5.2, 10.3):
        for k in range(8):
            a, b = math.tau * k / 8, math.tau * (k + 1) / 8
            m.bar((gx + math.cos(a) * 5.3, PL + yy, gz + math.sin(a) * 5.3), (gx + math.cos(b) * 5.3, PL + yy, gz + math.sin(b) * 5.3), 0.17, 'crew1')
    # coal
    for x_, z_, r in ((78, 9.6, 2.6), (81.6, 10, 1.9), (75.4, 1.0, 1.4)): m.ball(x_, PL, z_, r, 'dark', 8, 3, 0.62, 0.5, True, seed=int(x_))
    for x_ in (62, 88, 106): lamp(m, x_, 11.8, PL, 3.6)
    lamps.append([101.5, 11.6, 4]), lamps.append([80, 0.4, 4]), lamps.append([92, 0.4, 4])
    flag(m, 104, PL + 7.4, 8, 5)
    return m


def canal():
    """Canal Street: tall thin houses with stepped gables leaning over the water, green light in the bars."""
    m = Mesh('d5', 5)
    slab(m, 5)
    rink(m, 12.4, 43.6)
    def step(x, z, w, d, h, wall, face):
        """A canal house; `face`: which way its gable looks (0 the street, 1 the water)."""
        m.at(x, z, face * math.pi / 2)
        y = PL
        rows = round((h - 2.6) / 2.4)
        m.box(0, y, 0, w, h, d, wall, faces='fblr', nu=1, nv=4)
        n = 4
        for k in range(n):
            ww = w * (1 - (k + 0.4) / (n + 0.2))
            for s in (1, -1): m.box(0, y + h + k * 0.75, s * (d / 2 - 0.25), ww, 0.75, 0.5, wall, 'trim')
        m.quad((-w / 2, y + h, d / 2 - 0.5), (-w / 2, y + h, -d / 2 + 0.5), (0, y + h + 2.7, -d / 2 + 0.5), (0, y + h + 2.7, d / 2 - 0.5), 'roof')
        m.quad((w / 2, y + h, -d / 2 + 0.5), (w / 2, y + h, d / 2 - 0.5), (0, y + h + 2.7, d / 2 - 0.5), (0, y + h + 2.7, -d / 2 + 0.5), 'roof')
        m.win((-w / 2 + 0.25, y + 2.7, d / 2 + 0.02), (w - 0.5, 0, 0), h - 2.9, 2 if w < 4.4 else 3, rows, 0.62, 0.62, 0)
        m.win((-0.5, y + h + 0.3, d / 2 + 0.02), (1.0, 0, 0), 1.1, 1, 1, 0.8, 0.9, 0)
        m.win((-w / 2 + 0.3, y + 0.3, d / 2 + 0.02), (w - 0.6, 0, 0), 1.8, 2, 1, 0.84, 0.95, 6)
        awning(m, 0, y + 2.2, d / 2, w - 0.2, R.choice(('crew1', 'crew2', 'boxC', 'crew1')), 0.9)
        m.box(0, y + h + 2.2, d / 2 + 0.6, 0.14, 0.14, 1.4, 'dark')
        m.at(0, 0)
    walls = ('wall', 'wall2', 'wall3', 'pale')
    x = 2.6
    for k in range(6):
        w = R.uniform(3.8, 4.6)
        step(x + w / 2, 13.4, w - 0.12, 7.6, R.uniform(8.4, 13.2), walls[k % 4], 0)
        x += w
    z = 34.4
    for k in range(5):
        w = R.uniform(3.8, 4.4)
        step(29.2, z - w / 2, w - 0.12, 6.4, R.uniform(8.0, 12.0), walls[(k + 1) % 4], 1)
        z -= w
    for k, (x, w) in enumerate(((4.2, 4.4), (8.7, 4.2), (13, 4.2), (17.3, 4.2))): step(x, 29.6, w - 0.1, 6.6, 7.2 + (k * 1.7) % 3.4, walls[(k + 2) % 4], 0)
    m.box(22.4, PL, 27, 2.6, 0.5, 7.4, 'trim', 'green')
    # the quay: lamps, trees, tables under a string of bulbs
    for z in (22, 30, 38, 46): lamp(m, 34, z, PL, 2.8, 5)
    for x, z in ((24.6, 36.8), (30.6, 38.8), (24.6, 50), (31.4, 48.6), (2.6, 37.6), (2.4, 50)): tree(m, x, z, 1.05, seed=int(x + z))
    for i in range(3):
        for j in range(2):
            m.tube(27 + i * 2.3, PL, 42.4 + j * 2.4, 0.12, 0.12, 0.9, 'dark', 5), m.tube(27 + i * 2.3, PL + 0.9, 42.4 + j * 2.4, 0.7, 0.05, 0.5, ('crew1', 'crew2', 'pale')[i], 8)
    for a, b in (((25, 40.8), (33.6, 41.4)), ((25, 46.6), (33.6, 46.2))):
        for k in range(9):
            f = k / 8
            dots.append([round(a[0] + (b[0] - a[0]) * f, 1), round(PL + 3.6 - 3.2 * f * (1 - f), 2), round(a[1] + (b[1] - a[1]) * f, 1), 'bulb'])
        for q in (a, b): m.box(q[0], PL, q[1], 0.12, 3.6, 0.12, 'dark', faces='flrb')
    board(m, 10.4, PL + 11, 14.6, 9.4, 2.6, 1.4)
    flag(m, 20.4, PL, 38.6, 8)
    return m


def railyard():
    """The Railyard: carriages on the sidings, a vaulted depot, signals."""
    m = Mesh('d6', 6)
    slab(m, 6, 'stone')
    rink(m, -72, 2)
    # tracks along the back and across the front of the shed
    lines = (-17.6, -14.0, -10.4, -6.8)
    for z in lines:
        for q in (-0.72, 0.72): m.box(-85, PL + 0.18, z + q, 53, 0.16, 0.14, 'metal', faces='ft', nu=4)
        for k in range(36): m.box(-110.6 + k * 1.47, PL, z, 0.55, 0.16, 2.5, 'wood', faces='ft')
    def coach(x, z, n, c, nose=1):
        L = 8.6
        for k in range(n):
            cx = x + k * (L + 0.35)
            m.box(cx, PL + 0.42, z, L, 0.36, 1.9, 'dark')
            m.box(cx, PL + 0.75, z, L, 1.95, 2.1, 'metal', faces='fblr', nu=2)
            m.box(cx, PL + 1.0, z, L + 0.02, 0.34, 2.14, c, faces='fblr')
            m.quad((cx - L / 2, PL + 2.7, z + 1.05), (cx + L / 2, PL + 2.7, z + 1.05), (cx + L / 2, PL + 3.05, z + 0.55), (cx - L / 2, PL + 3.05, z + 0.55), 'pale')
            m.quad((cx - L / 2, PL + 3.05, z + 0.55), (cx + L / 2, PL + 3.05, z + 0.55), (cx + L / 2, PL + 3.05, z - 0.55), (cx - L / 2, PL + 3.05, z - 0.55), 'pale')
            m.quad((cx - L / 2, PL + 3.05, z - 0.55), (cx + L / 2, PL + 3.05, z - 0.55), (cx + L / 2, PL + 2.7, z - 1.05), (cx - L / 2, PL + 2.7, z - 1.05), 'pale')
            m.win((cx - L / 2 + 0.3, PL + 1.5, z + 1.09), (L - 0.6, 0, 0), 1.0, 7, 1, 0.78, 0.9, 3)
        e = x + (n - 1) * (L + 0.35) + L / 2 if nose > 0 else x - L / 2
        for q in (-0.55, 0.55): m.box(e + nose * 0.05, PL + 1.0, z + q, 0.14, 0.32, 0.32, 'lamp')
        m.win((e + nose * 0.06, PL + 1.55, z + nose * 0.8), (0, 0, -nose * 1.6), 0.9, 2, 1, 0.85, 0.9, 1)
    coach(-106, -17.6, 4, 'crew2'), coach(-90, -14.0, 3, 'boxB', -1), coach(-104, -6.8, 2, 'crew2')
    # the depot: a glazed vault you can see through the end of
    x, z, w, d = -99.5, 1.2, 20, 11.6
    m.box(x, PL, z - d / 2, w, 3.6, 0.4, 'wall'), m.box(x, PL, z + d / 2, w, 3.6, 0.4, 'wall', nu=4)
    m.win((x - w / 2 + 0.6, PL + 1.1, z + d / 2 + 0.22), (w - 1.2, 0, 0), 2.0, 8, 1, 0.66, 0.9, 0)
    n = 10
    for k in range(n):
        a, b = math.pi * k / n, math.pi * (k + 1) / n
        p = lambda t, r=1.0: (PL + 3.6 + math.sin(t) * 4.2 * r, z + math.cos(t) * (d / 2 + 0.3) * r)
        (ay, az), (by, bz) = p(a), p(b)
        m.quad((x - w / 2, ay, az), (x + w / 2, ay, az), (x + w / 2, by, bz), (x - w / 2, by, bz), 'glass' if 3 <= k <= 6 else 'roof')
        for e, s in ((x + w / 2, 1), (x - w / 2, -1)):
            q = [(e, ay, az), (e, PL + 3.6, az), (e, PL + 3.6, bz), (e, by, bz)]
            m.quad(*(q if s > 0 else q[::-1]), 'wall2')
        (cy, cz), (dy, dz) = p(a, 1.03), p(b, 1.03)
        for xx in (-0.5, -0.17, 0.17, 0.5): m.quad((x + xx * w - 0.25, cy, cz), (x + xx * w + 0.25, cy, cz), (x + xx * w + 0.25, dy, dz), (x + xx * w - 0.25, dy, dz), 'crew1')
    m.win((x + w / 2 + 0.03, PL + 0.2, z + 4.6), (0, 0, -9.2), 3.4, 3, 1, 0.9, 1.0, 3)
    sign(m, (x - 6, PL + 7.0, z + 2.9), (12, 0, 0), 2.8, 0)
    m.box(x, PL + 6.6, z + 2.7, 12.6, 3.3, 0.24, 'dark')
    # signal gantry
    for gx in (-79,):
        for zz in (-19.2, -4.9): m.box(gx, PL, zz, 0.4, 7, 0.4, 'dark')
        m.box(gx, PL + 6.8, -12, 0.5, 0.5, 14.8, 'dark')
        for k, zz in enumerate(lines): m.box(gx, PL + 5.2, zz, 0.6, 1.6, 0.8, 'dark'), dots.append([gx + 0.4, PL + 6.3, zz, 'red' if k % 2 else 'green'])
    y = house(m, -62.6, -14.6, 6.6, 7.6, 7.4, 'wall3', rows=2, base=1.0)
    clutter(m, -62.6, -14.6, 6, 6, y, 2, 31)
    tank(m, -87, PL, -1.4, 1.35)
    for x_ in (-108, -88.6, -61): lamp(m, x_, 6.8, PL, 3.6)
    flag(m, -62.6, PL + 7.6, -12.4, 5.5)
    return m


def uptown():
    """Uptown: glass towers, and a rink on the roof of the lowest of them."""
    m = Mesh('d7', 7)
    slab(m, 7)
    def tower(x, z, parts, style=1, crown=None):
        y = PL
        for k, (w, d, h, zz) in enumerate(parts):
            m.box(x, y, z, w, h, d, zz, 'roof', faces='fblrt', nu=2, nv=max(2, round(h / 5)))
            m.box(x, y + h, z, w + 0.3, 0.4, d + 0.3, 'trim', 'roof')
            r = round(h / 2.0)
            c, c2 = max(2, round(w / 1.45)), max(2, round(d / 1.45))
            fw, fh = (0.72, 0.55) if zz == 'glass' else (0.5, 0.6)
            m.win((x - w / 2 + 0.2, y + 0.4, z + d / 2 + 0.03), (w - 0.4, 0, 0), h - 0.6, c, r, fw, fh, style)
            m.win((x + w / 2 + 0.03, y + 0.4, z + d / 2 - 0.2), (0, 0, -d + 0.4), h - 0.6, c2, r, fw, fh, style)
            m.win((x - w / 2 - 0.03, y + 0.4, z - d / 2 + 0.2), (0, 0, d - 0.4), h - 0.6, c2, r, fw, fh, style)
            y += h
        w, d = parts[-1][:2]
        if crown == 'spire':
            m.box(x, y + 0.4, z, w * 0.55, 2.2, d * 0.55, 'pale'), m.tube(x, y + 2.6, z, w * 0.24, 0.05, 9, 'metal', 6)
            dots.append([x, y + 11.8, z, 'red'])
        elif crown == 'rim':
            for q in (-1, 1):
                m.box(x, y + 0.4, z + q * d / 2, w, 0.5, 0.25, 'fire'), m.box(x + q * w / 2, y + 0.4, z, 0.25, 0.5, d, 'fire')
            clutter(m, x, z, w, d, y + 0.4, 3, int(x) + 50)
        elif crown == 'wedge':
            m.quad((x - w / 2, y + 0.4, z + d / 2), (x + w / 2, y + 0.4, z + d / 2), (x + w / 2, y + 6.4, z - d / 2), (x - w / 2, y + 6.4, z - d / 2), 'glass')
            m.tri((x + w / 2, y + 0.4, z + d / 2), (x + w / 2, y + 0.4, z - d / 2), (x + w / 2, y + 6.4, z - d / 2), 'glass'), m.tri((x - w / 2, y + 0.4, z - d / 2), (x - w / 2, y + 0.4, z + d / 2), (x - w / 2, y + 6.4, z - d / 2), 'glass')
            dots.append([x, y + 6.8, z - d / 2, 'red'])
        else:
            clutter(m, x, z, w, d, y + 0.4, 4, int(x) + 60)
        return y
    tower(-45, -14, ((9, 9, 24, 'glass'), (7, 7, 12, 'glass')), crown='rim')
    tower(-34, -15, ((8.6, 8.6, 30, 'wall3'), (6.4, 6.4, 9, 'wall3'), (4.4, 4.4, 5, 'wall3')), 0, 'spire')
    tower(-23.4, -15, ((8, 8, 37, 'glass'),), crown='wedge')
    tower(-13.2, -14.6, ((8.6, 9, 20, 'glass'), (6.6, 7, 9, 'glass')), crown='rim')
    tower(-46, -3, ((6.6, 7.6, 17, 'wall3'),), 0)
    tower(-12.2, -3.4, ((6.6, 6.6, 26, 'glass'),), crown='rim')
    # the low one with the rink on it: neon round the edge of the roof
    x, z, w, d, h = -29.4, 0.2, 21, 13, 12
    m.box(x, PL, z, w, h, d, 'glass', faces='fblr', nu=5, nv=3)
    m.box(x, PL + h, z, w + 0.6, 0.6, d + 0.6, 'trim', 'roof', nu=5)
    m.win((x - w / 2 + 0.3, PL + 3.0, z + d / 2 + 0.03), (w - 0.6, 0, 0), h - 3.4, 13, 4, 0.76, 0.55, 1)
    for q in (1, -1): m.win((x + q * (w / 2 + 0.03), PL + 3.0, z + q * (d / 2 - 0.3)), (0, 0, -q * (d - 0.6)), h - 3.4, 8, 4, 0.76, 0.55, 1)
    m.win((x - w / 2 + 0.5, PL + 0.2, z + d / 2 + 0.03), (w - 1, 0, 0), 2.4, 9, 1, 0.92, 1, 3)
    for q in (-1, 1): m.box(x, PL + h + 0.5, z + q * (d / 2 + 0.2), w + 0.4, 0.35, 0.3, 'fire'), m.box(x + q * (w / 2 + 0.2), PL + h + 0.5, z, 0.3, 0.35, d + 0.4, 'fire')
    rink(m, x, z + 0.4, y=PL + h + 0.6)
    sign(m, (x - 7, PL + h - 3.3, z + d / 2 + 0.3), (14, 0, 0), 3.0, 0)
    m.box(x, PL + h - 3.5, z + d / 2 + 0.14, 14.4, 3.4, 0.2, 'dark')
    for x_ in (-46, -41.6, -17.6, -12): tree(m, x_, 5.6, 0.95, seed=int(x_))
    flag(m, -19.8, PL + h + 0.6, -5, 6)
    return m


def oldbarn():
    """The Old Barn: where the houses stop. A great red barn, a silo, fields, a mill."""
    m = Mesh('d8', 8)
    x0, x1, z0, z1 = BLOCKS[8]
    plate(m, rounded(x0, x1, z0, z1, 6, 4), PL, 'green', 2.9, 'trim', GR - 0.1)
    rink(m, -58, -34.2)
    # the barn: two-pitch roof, white trim, light coming out of the doors
    x, z, w, d, h = -62, -50, 17, 15, 6
    m.box(x, PL, z, w, h, d, 'crew1', faces='fblr', nu=4, nv=2)
    prof = [(-w / 2 - 0.7, h - 0.7), (-w / 2 + 2.6, h + 4.4), (0, h + 7.2), (w / 2 - 2.6, h + 4.4), (w / 2 + 0.7, h - 0.7)]
    for (ax, ay), (bx, by) in zip(prof, prof[1:]):
        m.grid((x + ax, PL + ay, z + d / 2 + 0.8), (0, 0, -d - 1.6), (bx - ax, by - ay, 0), 'roof', 4, 2) if False else m.grid((x + bx, PL + by, z + d / 2 + 0.8), (0, 0, -d - 1.6), (ax - bx, ay - by, 0), 'roof', 4, 2)
        for s in (1, -1):
            q = [(x + ax, PL + h, z + s * d / 2), (x + bx, PL + h, z + s * d / 2), (x + bx, PL + by, z + s * d / 2), (x + ax, PL + ay, z + s * d / 2)]
            m.quad(*(q if s > 0 else q[::-1]), 'crew1')
        a, b = Vector((x + ax, PL + ay, z + d / 2 + 0.82)), Vector((x + bx, PL + by, z + d / 2 + 0.82))
        m.bar(a, b, 0.26, 'pale')
    m.win((x - 3, PL, z + d / 2 + 0.05), (6, 0, 0), 4.8, 2, 1, 0.94, 1.0, 3)
    m.win((x - 1.1, PL + h + 1.4, z + d / 2 + 0.05), (2.2, 0, 0), 2.2, 1, 1, 0.9, 0.9, 3)
    m.win((x - w / 2 + 0.6, PL + 1.6, z + d / 2 + 0.05), (4.0, 0, 0), 1.7, 2, 1, 0.6, 0.9, 0), m.win((x + w / 2 - 4.6, PL + 1.6, z + d / 2 + 0.05), (4.0, 0, 0), 1.7, 2, 1, 0.6, 0.9, 0)
    for q in (-3.3, 3.3): m.box(x + q, PL, z + d / 2 + 0.1, 0.4, 5.0, 0.25, 'pale')
    m.box(x, PL + 4.8, z + d / 2 + 0.1, 7, 0.4, 0.25, 'pale')
    sign(m, (x - 4.4, PL + h - 0.6, z + d / 2 + 0.4), (8.8, 0, 0), 1.8, 1)
    lamps.append([x, z + d / 2 + 4, 3])
    # silo
    m.tube(-49, PL, -53, 2.7, 2.7, 12, 'metal', 14, rings=3), m.ball(-49, PL + 12, -53, 2.7, 'pale', 14, 4, 0.75, half=True)
    for yy in (3, 6, 9): m.tube(-49, PL + yy, -53, 2.8, 2.8, 0.25, 'dark', 14)
    # farmhouse
    gable(m, -41, -46, 9, 6.4, 4.8, 3.0, 'pale', 'roof', rows=2, base=0.8)
    m.box(-41, PL, -42, 8, 0.5, 1.8, 'wood'), m.box(-41, PL + 2.5, -41.9, 8.6, 0.25, 2.2, 'roof')
    for q in (-3.9, 0, 3.9): m.box(-41 + q, PL + 0.5, -41.1, 0.2, 2.0, 0.2, 'pale')
    smoke.append([8, -39, PL + 9, -46.8, 0.7, 0])
    # fields in strips
    for k in range(13): m.box(-105.5 + k * 2.1, PL - 0.05, -46.5, 1.25, 0.42, 27, 'hay' if k % 3 else 'green2', faces='flrt', nv=1, nu=5)
    for k in range(10): m.box(-34 + k * 2.2, PL - 0.05, -52, 1.2, 0.36, 17, 'green2' if k % 2 else 'hay', faces='flrt', nu=3)
    for a, b in (((-108, -31.4), (-68, -31.4)), ((-47, -31.4), (-10, -31.4))):
        n = round((b[0] - a[0]) / 2.8)
        for k in range(n + 1): m.box(a[0] + (b[0] - a[0]) * k / n, PL, a[1], 0.18, 1.1, 0.18, 'wood')
        for y in (0.45, 0.9): m.box((a[0] + b[0]) / 2, PL + y, a[1], b[0] - a[0], 0.14, 0.1, 'wood', faces='ft', nu=5)
    # mill
    mx, mz = -76, -57
    for a in (-1, 1):
        for b in (-1, 1): m.bar((mx + a * 1.5, PL, mz + b * 1.5), (mx + a * 0.25, PL + 11, mz + b * 0.25), 0.15, 'metal')
    for y in (3, 6.4): m.box(mx, PL + y, mz, 2.4 - y * 0.2, 0.12, 2.4 - y * 0.2, 'metal')
    for k in range(10):
        a = math.tau * k / 10
        c, s = math.cos(a), math.sin(a)
        m.quad((mx + c * 0.4, PL + 11.4 + s * 0.4, mz + 0.6), (mx + c * 2.6 - s * 0.32, PL + 11.4 + s * 2.6 + c * 0.32, mz + 0.45), (mx + c * 2.6 + s * 0.32, PL + 11.4 + s * 2.6 - c * 0.32, mz + 0.75), (mx + c * 0.4, PL + 11.4 + s * 0.4, mz + 0.6), 'pale')
    q = random.Random(9)
    for k in range(34):
        x_, z_ = q.uniform(-108, -12), q.uniform(-61.5, -57.5) if k % 3 else q.uniform(-61, -34)
        if -73 < x_ < -32 and z_ > -58.6 or -107 < x_ < -78 and z_ > -61 or -35 < x_ < -11.5 and z_ > -61.2: continue
        tree(m, x_, z_, q.uniform(1.0, 1.5), seed=k)
    for x_, z_ in ((-72.6, -36), (-71.8, -44.6), (-47, -37.6), (-33.4, -40.4), (-10.6, -34.6)): tree(m, x_, z_, 1.35, seed=int(-x_))
    for x_, z_ in ((-69.4, -41.2), (-54.6, -41.6)): m.tube(x_, PL, z_, 1.0, 1.0, 1.2, 'hay', 10, 'hay')
    # bulbs from the barn to the court
    for q in (-1, 1):
        for k in range(8):
            f = k / 7
            dots.append([round(-60 + q * (3 + f * 4), 1), round(PL + 5.6 - f * 1.2 - 3.0 * f * (1 - f), 2), round(-42 + f * 4.6, 1), 'bulb'])
    flag(m, -62, PL + h + 7.0, -43.4, 4.5)
    return m


def synd():
    """The Syndicate: nobody knows how many floors. Black glass, red light, steps up to a floor of its own."""
    m = Mesh('d9', 9)
    slab(m, 9, 'dark')
    x, z = 17.3, -36
    for k in range(3): m.box(x, PL, z - 1, 25 - k * 2.4, 0.5 * (k + 1), 23 - k * 2.2, 'stone', 'dark', nu=3)
    y = PL + 1.5
    parts = ((13.5, 13.5, 26), (11, 11, 17), (8, 8, 12))
    for k, (w, d, h) in enumerate(parts):
        m.box(x, y, z, w, h, d, 'glass', 'dark', nu=2, nv=6)
        # ribs up the corners with light behind them
        for a in (-1, 1):
            for b in (-1, 1):
                m.box(x + a * w / 2, y, z + b * d / 2, 1.0, h + 1.5, 1.0, 'dark', nv=5)
            m.box(x + a * (w / 2 - 1.6), y + 0.4, z + d / 2 + 0.12, 0.32, h - 1, 0.25, 'fire', faces='flrt', nv=3), m.box(x + a * (w / 2 + 0.12), y + 0.4, z + d / 2 - 1.6, 0.25, h - 1, 0.32, 'fire', faces='flrbt', nv=3)
        c = round((w - 4.4) / 1.25)
        m.win((x - w / 2 + 2.2, y + 1, z + d / 2 + 0.04), (w - 4.4, 0, 0), h - 1.6, c, round(h / 1.6), 0.8, 0.42, 7)
        m.win((x + w / 2 + 0.04, y + 1, z + d / 2 - 2.2), (0, 0, -(d - 4.4)), h - 1.6, c, round(h / 1.6), 0.8, 0.42, 7)
        m.win((x - w / 2 - 0.04, y + 1, z - d / 2 + 2.2), (0, 0, d - 4.4), h - 1.6, c, round(h / 1.6), 0.8, 0.42, 7)
        y += h
    m.box(x, y, z, 5.4, 2.4, 5.4, 'dark'), m.tube(x, y + 2.4, z, 0.8, 0.06, 12, 'metal', 6)
    dots.append([x, y + 14.8, z, 'red'])
    m.box(x, PL + 1.5, z + 6.9, 5.4, 5.0, 0.8, 'dark'), m.win((x - 2.2, PL + 1.6, z + 7.34), (4.4, 0, 0), 4.2, 2, 1, 0.9, 1, 7)
    sign(m, (x - 5.2, PL + 20.2, z + 7.0), (10.4, 0, 0), 4.6, 1)
    # the floor out front between four needles
    rink(m, 17.3, -11.4, w=17)
    for a in (-1, 1):
        for b in (-17.8, -4.2):
            px = x + a * 12.4
            m.box(px, PL, b, 2.0, 0.9, 2.0, 'stone')
            m.bar((px, PL + 0.9, b), (px, PL + 9.4, b), 0.95, 'dark', 0.4), m.box(px, PL + 9.3, b, 0.5, 0.9, 0.5, 'fire')
            lamps.append([px, b, 6])
    for x_ in (3.4, 31.4):
        for z_ in (-56, -49, -42, -28): m.box(x_, PL, z_, 2.6, 1.3, 4.4, 'stone', 'leaf')
    for x_ in (6, 28.6): lamp(m, x_, -21, PL, 3.0, 6)
    # office blocks behind, all theirs
    for k, (bx, bz, w, d, h) in enumerate(((6.2, -56.6, 9, 8, 15), (28.6, -56.4, 9.4, 8, 19))):
        yy = house(m, bx, bz, w, d, h, 'glass', style=7, base=1.4, fw=0.8, fh=0.42)
        clutter(m, bx, bz, w, d, yy, 3, 70 + k)
    flag(m, 17.3, PL, -3, 7.5)
    return m


# ---------------------------------------------------------------- shade, and out

def shade(meshes):
    P, T = [], []
    for m in meshes:
        b = len(P)
        P += [Vector(q[0]) for q in m.v]
        T += [(m.i[k] + b, m.i[k + 1] + b, m.i[k + 2] + b) for k in range(0, len(m.i), 3)]
    tree = BVHTree.FromPolygons(P, [t for t in T if len(set(t)) == 3])
    N = 56
    dirs = []
    for k in range(N):
        u = (k + 0.5) / N
        r, a = math.sqrt(u), k * 2.399963
        dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    reach = 9.0
    for m in meshes:
        ao = []
        for p, n, z in m.v:
            nn = Vector(n).normalized()
            t = nn.orthogonal().normalized()
            b = nn.cross(t)
            o = Vector(p) + nn * 0.05
            occ = 0.0
            for d in dirs:
                hit = tree.ray_cast(o, t * d[0] + b * d[1] + nn * d[2], reach)
                if hit[0] is not None:
                    f = 1 - hit[3] / reach
                    occ += f * (2 - f)
            ao.append(max(0.0, min(1.0, 1 - occ / N)) ** 1.1)
        m.ao = ao


def write(path, meshes):
    meta = {'zones': ZONES, 'meshes': [], 'win': wins, 'lamp': lamps, 'sign': signs, 'smoke': smoke, 'dot': dots, 'court': courts, 'flag': flags, 'block': BLOCKS}
    out = bytearray()
    for m in meshes:
        nv, ni = len(m.v), len(m.i)
        assert nv < 65536, m.name
        meta['meshes'].append({'name': m.name, 'd': m.d, 'nv': nv, 'ni': ni})
        planes = [bytearray(nv) for _ in range(11)]
        last = [0, 0, 0]
        for k, (p, n, z) in enumerate(m.v):
            for a in range(3):
                q = round(p[a] * 150)
                d = (q - last[a]) & 65535
                last[a] = q
                planes[a * 2][k], planes[a * 2 + 1][k] = d & 255, d >> 8
                planes[6 + a][k] = max(-127, min(127, round(n[a] * 127))) & 255
            planes[9][k], planes[10][k] = z, round(m.ao[k] * 255)
        for p in planes: out += p
        lo, hi, at = bytearray(ni), bytearray(ni), 0
        for k, q in enumerate(m.i):
            d = (q - at) & 65535
            at = q
            lo[k], hi[k] = d & 255, d >> 8
        out += lo + hi
    mj = json.dumps(meta, separators=(',', ':')).encode()
    z = gzip.compress(struct.pack('<I', len(mj)) + mj + bytes(out), 9, mtime=0)
    open(path, 'wb').write(b'CITY' + z)
    print(sum(len(m.v) for m in meshes), 'verts', sum(len(m.i) for m in meshes) // 3, 'tris', len(wins), 'window grids', sum(w[8] * w[9] for w in wins), 'windows', len(z) + 4, 'bytes')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    all_ = [land(), town(), alley(), southside(), docks(), northgate(), boiler(), canal(), railyard(), uptown(), oldbarn(), synd()]
    for m in all_: print(m.name, len(m.v), 'verts', len(m.i) // 3, 'tris')
    shade(all_)
    write(args[0], all_)
