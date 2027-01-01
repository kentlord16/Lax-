# What stands round each floor: cars, a food truck, brick blocks, boxes off a ship, a cabin, a train, what roofs collect,
# what barns collect.
#   bl/bin/python tools/blender/street.py -- public/models/set.bin all        every piece from scratch
#   bl/bin/python tools/blender/street.py -- public/models/set.bin car pine   just those, the rest left alone
# Game coords: x forward (a car's nose, a building's front), y up, z to the side; feet. Each piece stands on y = 0.
# The pack holds positions within 16 of the middle, so a big piece is shipped small with the scale beside it ('k').
# Zones are what the game paints them with (see SET_MAT in src/game/setdress.ts).
import math, os, random, sys
import bpy, bmesh  # noqa: F401
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clx

ZONES = 'a b c metal dark glass warm cool red wood stone white leaf snow rub d'.split()
Z = {n: i for i, n in enumerate(ZONES)}
parts = []
R = random.Random(7)


# ------------------------------------------------------------------ shapes

def B(p): return Vector((p[0], -p[2], p[1]))


def mesh(verts, faces, zone, bevel=0.0, segs=1, ang=32, fix=True, tf=None):
    if tf: verts = [tf(p) for p in verts]
    me = bpy.data.meshes.new('m')
    me.from_pydata([B(p) for p in verts], [], faces)
    if fix:
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(me); bm.free()
    me.update()
    o = bpy.data.objects.new('m', me)
    bpy.context.collection.objects.link(o)
    o['zone'] = Z[zone]; o['ang'] = ang
    if bevel:
        m = o.modifiers.new('bv', 'BEVEL')
        m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(30)
    parts.append(o)
    return o


CUBE = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def turn(yaw=0.0, pitch=0.0, roll=0.0, c=(0, 0, 0)):
    """A turn about c: roll about x, then pitch about z, then yaw about y."""
    m = Matrix.Rotation(yaw, 3, 'Y') @ Matrix.Rotation(pitch, 3, 'Z') @ Matrix.Rotation(roll, 3, 'X')
    c = Vector(c)
    return lambda p: tuple(m @ (Vector(p) - c) + c)


def box(c, h, zone, bevel=0.0, segs=1, rot=None):
    v = [(c[0] + sx * h[0], c[1] + sy * h[1], c[2] + sz * h[2]) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    return mesh(v, CUBE, zone, bevel, segs, tf=turn(*rot, c=c) if rot else None)


def hexa(lo, hi, zone, bevel=0.0, segs=1):
    """Between two quads: lo and hi are four corners each, going the same way round."""
    return mesh(list(lo) + list(hi), [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], zone, bevel, segs)


def slab(x0, x1, z0, z1, y0, y1, zone, bevel=0.0, segs=1, top=(0, 0, 0, 0)):
    """A box from its edges; `top` pulls the top face in at x0, x1, z0, z1."""
    a, b, c, d = top
    return hexa([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], [(x0 + a, y1, z0 + c), (x1 - b, y1, z0 + c), (x1 - b, y1, z1 - d), (x0 + a, y1, z1 - d)], zone, bevel, segs)


def prism(poly, z0, z1, zone, bevel=0.0, segs=1, tf=None, ang=32):
    """An outline in x-y pushed across z."""
    n = len(poly)
    v = [(x, y, z0) for x, y in poly] + [(x, y, z1) for x, y in poly]
    return mesh(v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], zone, bevel, segs, tf=tf, ang=ang)


def run(poly, x0, x1, zone, bevel=0.0, segs=1, ang=32, caps=True):
    """An outline in z-y pushed along x."""
    n = len(poly)
    v = [(x0, y, z) for z, y in poly] + [(x1, y, z) for z, y in poly]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if caps: f += [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    return mesh(v, f, zone, bevel, segs, ang=ang)


def basis(d):
    d = d.normalized()
    u = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized()
    return u, d.cross(u)


def cyl(a, b, r, zone, n=10, r2=None, caps=True, phase=0.0):
    a, b = Vector(a), Vector(b)
    u, w = basis(b - a)
    r2 = r if r2 is None else r2
    v = []
    for c, q in ((a, r), (b, r2)):
        for i in range(n):
            t = i / n * math.tau + phase
            v.append(tuple(c + (u * math.cos(t) + w * math.sin(t)) * max(q, 1e-3)))
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if caps: f += [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    return mesh(v, f, zone, ang=40 if n > 6 else 20)


def bar(a, b, r, zone, n=4): return cyl(a, b, r, zone, n, caps=False, phase=math.pi / 4)


def path(pts, r, zone, n=5, closed=False):
    """A pipe through some points."""
    P = [Vector(p) for p in pts]
    k = len(P)
    v, f = [], []
    side = None
    for i, p in enumerate(P):
        d = (P[(i + 1) % k] - P[i - 1]) if closed else (P[min(k - 1, i + 1)] - P[max(0, i - 1)])
        d.normalize()
        if side is None: side = basis(d)[0]
        side = (side - d * side.dot(d)).normalized()
        w = d.cross(side)
        for j in range(n):
            t = j / n * math.tau
            v.append(tuple(p + (side * math.cos(t) + w * math.sin(t)) * r))
    for i in range(k if closed else k - 1):
        for j in range(n):
            q = ((i + 1) % k) * n
            f.append((i * n + j, i * n + (j + 1) % n, q + (j + 1) % n, q + j))
    if not closed: f += [tuple(range(n - 1, -1, -1)), tuple(range((k - 1) * n, k * n))]
    return mesh(v, f, zone, ang=60)


def lathe(prof, zone, n=16, c=(0, 0, 0), axis='y', ang=40, s=(1, 1), jag=None):
    """Turned: (radius, along the axis) points, open at the ends unless they reach the middle."""
    v, f, rows = [], [], []
    for j, (r, h) in enumerate(prof):
        row = []
        for i in range(1 if r < 1e-4 else n):
            t = i / n * math.tau
            q = r * (jag(i, j) if jag else 1)
            x, y = math.cos(t) * q * s[0], math.sin(t) * q * s[1]
            row.append(len(v))
            v.append({'y': (c[0] + x, c[1] + h, c[2] - y), 'z': (c[0] + x, c[1] + y, c[2] + h), 'x': (c[0] + h, c[1] + x, c[2] + y)}[axis])
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            q = [x for k, x in enumerate(q) if x != q[k - 1]]
            if len(q) > 2: f.append(tuple(q))
    return mesh(v, f, zone, ang=ang)


def ball(c, r, zone, n=10, m=6, s=(1, 1, 1), y0=-1.0):
    a0 = math.asin(y0)
    prof = [(math.cos(a0 + (math.pi / 2 - a0) * k / m), math.sin(a0 + (math.pi / 2 - a0) * k / m)) for k in range(m + 1)]
    o = lathe([(max(0, q) if q > 1e-3 else 0, h) for q, h in prof], zone, n, ang=60)
    for v in o.data.vertices: v.co = B((c[0] + v.co.x * r * s[0], c[1] + v.co.z * r * s[1], c[2] - v.co.y * r * s[2]))
    return o


def pane(a, b, c, d, zone):
    """One flat face, seen from the side its corners go round anticlockwise."""
    return mesh([a, b, c, d], [(0, 1, 2, 3)], zone, fix=False)


def face(o, u, v, zone, pts, off=0.0):
    """A flat outline on a plane at o along u and v, lifted off it a touch."""
    o, u, v = Vector(o), Vector(u), Vector(v)
    n = u.cross(v).normalized() * off
    return mesh([tuple(o + u * x + v * y + n) for x, y in pts], [tuple(range(len(pts)))], zone, fix=False)


def rect(o, u, v, x0, y0, x1, y1, zone, off=0.0): return face(o, u, v, zone, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], off)


def wheel(x, z, r=1.08, w=0.7, side=1, y=None, hub='metal'):
    y = r if y is None else y
    lathe([(r * 0.6, w / 2), (r * 0.92, w / 2), (r, w * 0.3), (r, -w * 0.3), (r * 0.92, -w / 2), (r * 0.3, -w / 2)], 'rub', 11, (x, y, z), 'z')
    k = side * w / 2
    lathe([(0, k * 0.9), (r * 0.17, k * 0.85), (r * 0.3, k * 0.45), (r * 0.52, k * 0.62), (r * 0.62, k * 1.02), (r * 0.62, -k * 0.5), (0, -k * 0.5)], hub, 8, (x, y, z), 'z')


def arch(x, z, r, y0, side, zone='dark', y=1.08, gap=0.3):
    """The dark round a wheel, on the side of a body."""
    a0 = math.asin(max(-1, min(1, (y0 - y) / r)))
    n = 9
    v = []
    for i in range(n + 1):
        a = a0 + (math.pi - 2 * a0) * i / n
        for q in (r - gap, r): v.append((x + math.cos(a) * q, max(y0, y + math.sin(a) * q), z))
    f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]
    mesh(v, f if side > 0 else [q[::-1] for q in f], zone, fix=False)


# ------------------------------------------------------------------ buildings

def facade(o, u, v, w, h, xs, ys, wall, lit=0.55, sill=True, cool=0.2, mull='white', deep=0.45, bars=1, frame=None):
    """A wall with windows let into it. o: bottom left as you face it, u along, v up. xs and ys: where the windows start and stop."""
    o, u, v = Vector(o), Vector(u), Vector(v)
    n = u.cross(v)
    at = lambda x, y, d=0.0: tuple(o + u * x + v * y + n * d)
    gx = sorted({0.0, w, *[q for p in xs for q in p]})
    gy = sorted({0.0, h, *[q for p in ys for q in p]})
    verts, faces = [], []
    ix = {}

    def vx(x, y):
        if (x, y) not in ix:
            ix[(x, y)] = len(verts); verts.append(at(x, y))
        return ix[(x, y)]
    for a, b in zip(gx, gx[1:]):
        for c, d in zip(gy, gy[1:]):
            if any(p[0] <= a and b <= p[1] for p in xs) and any(p[0] <= c and d <= p[1] for p in ys): continue
            faces.append((vx(a, c), vx(b, c), vx(b, d), vx(a, d)))
    mesh(verts, faces, wall, fix=False)
    for (a, b) in xs:
        for (c, d) in ys:
            q = R.random()
            zone = 'glass' if q > lit else 'cool' if q < lit * cool else 'warm'
            pane(at(a, c, -deep), at(b, c, -deep), at(b, d, -deep), at(a, d, -deep), zone)
            fz = frame or wall
            for (x0, y0, x1, y1) in ((a, c, a, d), (b, d, b, c), (b, c, a, c), (a, d, b, d)):
                pane(at(x0, y0), at(x0, y0, -deep), at(x1, y1, -deep), at(x1, y1), fz) if (x0 == x1) else pane(at(x0, y0, -deep), at(x0, y0), at(x1, y1), at(x1, y1, -deep), fz)
            t = 0.09 * max(1, (b - a) / 3)
            m = (a + b) / 2
            if bars:
                for k in range(1, bars + 1):
                    xx = a + (b - a) * k / (bars + 1)
                    pane(at(xx - t, c, -deep + 0.06), at(xx + t, c, -deep + 0.06), at(xx + t, d, -deep + 0.06), at(xx - t, d, -deep + 0.06), mull)
                yy = c + (d - c) * 0.52
                pane(at(a, yy - t, -deep + 0.08), at(b, yy - t, -deep + 0.08), at(b, yy + t, -deep + 0.08), at(a, yy + t, -deep + 0.08), mull)
            if sill:
                for (y0, y1, dd, x) in ((c - 0.45, c, 0.4, 0.35), (d, d + 0.6, 0.16, 0.45)):
                    q = [(a - x, y0), (b + x, y0), (b + x, y1), (a - x, y1)]
                    mesh([at(*p) for p in q] + [at(*p, dd) for p in q], [(4, 5, 6, 7)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)], 'stone')


def spans(w, n, ww, m=None):
    """n openings of width ww spread along w."""
    m = (w - n * ww) / (n + 1) if m is None else m
    g = (w - 2 * m - n * ww) / max(1, n - 1)
    return [(m + i * (ww + g), m + i * (ww + g) + ww) for i in range(n)]


def cornice(x0, x1, z0, z1, y, zone='stone', d=1.0, h=1.5):
    slab(x0 - d, x1 + d, z0 - d, z1 + d, y + h * 0.55, y + h, zone)
    slab(x0 - d * 0.5, x1 + d * 0.5, z0 - d * 0.5, z1 + d * 0.5, y, y + h * 0.55, zone)


def fire(x, z, y0, floors, fh, w=9.0, d=3.4):
    """A fire escape down a front that faces +x."""
    for f in range(floors):
        y = y0 + f * fh
        slab(x, x + d, z - w / 2, z + w / 2, y, y + 0.22, 'dark')
        for h in (1.6, 3.2):
            path([(x, y + h, z - w / 2), (x + d, y + h, z - w / 2), (x + d, y + h, z + w / 2), (x, y + h, z + w / 2)], 0.1, 'dark', 3)
        for q in range(6): bar((x + d, y, z - w / 2 + w * q / 5), (x + d, y + 3.2, z - w / 2 + w * q / 5), 0.07, 'dark', 3)
        for s in (-1, 1): bar((x + 0.2, y - 2.6, z + s * w * 0.42), (x + d - 0.3, y, z + s * w * 0.42), 0.12, 'dark', 3)
        if f:  # the stairs up from the last one
            s = 1 if f % 2 else -1
            for q in (1.0, 2.4): bar((x + q, y - fh, z + s * w * 0.4), (x + q, y, z - s * w * 0.3), 0.14, 'dark', 3)
            for k in range(1, 7):
                t = k / 7
                box((x + 1.7, y - fh + fh * t, z + s * w * (0.4 - 0.7 * t)), (0.7, 0.06, 0.35), 'dark')
    # and the ladder nobody ever pulls down
    for q in (-0.7, 0.7): bar((x + d - 0.5, y0 - 5.5, z + w * 0.3 + q), (x + d - 0.5, y0 + 0.2, z + w * 0.3 + q), 0.1, 'dark', 3)
    for k in range(5): bar((x + d - 0.5, y0 - 5 + k * 1.1, z + w * 0.3 - 0.7), (x + d - 0.5, y0 - 5 + k * 1.1, z + w * 0.3 + 0.7), 0.07, 'dark', 3)


def watertank(x, y, z, r=4.2, h=8.0, leg=6.0, body='wood'):
    """Timber staves in iron hoops, up on legs."""
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        bar((x + math.cos(a) * r * 0.95, y, z + math.sin(a) * r * 0.95), (x + math.cos(a) * r * 0.8, y + leg, z + math.sin(a) * r * 0.8), 0.28, 'dark')
        b = a + math.pi / 2
        bar((x + math.cos(a) * r * 0.93, y + 0.6, z + math.sin(a) * r * 0.93), (x + math.cos(b) * r * 0.82, y + leg - 0.5, z + math.sin(b) * r * 0.82), 0.11, 'dark', 3)
    cyl((x, y + leg - 0.1, z), (x, y + leg + 0.5, z), r * 1.02, 'dark', 14)
    lathe([(r * 0.98, leg + 0.5), (r, leg + 0.5), (r * 0.95, leg + h), (0, leg + h)], body, 14, (x, y, z), ang=30)
    for k in (0.12, 0.38, 0.64, 0.9):
        q = r * (1 - 0.05 * k) + 0.07
        lathe([(q - 0.1, leg + 0.45 + h * k), (q, leg + 0.5 + h * k), (q, leg + 0.75 + h * k), (q - 0.1, leg + 0.8 + h * k)], 'dark', 14, (x, y, z))
    lathe([(r * 1.12, leg + h - 0.1), (r * 1.12, leg + h + 0.15), (0, leg + h + r * 0.62)], 'd', 14, (x, y, z), ang=20)
    ball((x, y + leg + h + r * 0.62, z), 0.4, 'dark', 6, 4)


def tenement():
    """Four storeys of brick with the stairs down the front, a stoop and a shop that never shuts. 34 across, 52 tall."""
    W, D, H, F = 34.0, 22.0, 48.0, 11.0
    x = 0.0
    z0 = -W / 2
    # upstairs, windows all the way up
    xs = spans(W, 4, 3.6, 3.0)
    ys = [(12.6 + F * f, 12.6 + F * f + 6.0) for f in range(3)]
    facade((x, 10.5, W / 2), (0, 0, -1), (0, 1, 0), W, H - 10.5, xs, [(a - 10.5, b - 10.5) for a, b in ys], 'a')
    # street level: a shop window, a door up three steps, another window
    facade((x, 0, W / 2), (0, 0, -1), (0, 1, 0), W, 10.5, [(2.0, 12.5), (21.5, 32.0)], [(2.4, 8.4)], 'b', lit=1.0, cool=0.0, bars=2, sill=False, mull='dark', deep=0.7)
    slab(-0.05, 0.5, -W / 2 - 0.2, W / 2 + 0.2, 10.0, 11.2, 'stone')
    slab(0, 0.35, -2.6, 2.6, 0, 9.0, 'stone'); slab(0.36, 0.5, -1.7, 1.7, 1.6, 8.2, 'c')
    rect((0.52, 0, 1.7), (0, 0, -1), (0, 1, 0), 0.6, 5.0, 2.8, 7.6, 'warm')
    for k in range(3): slab(0, 3.4 - k * 1.0, -2.6, 2.6, k * 0.55, 0.55 + k * 0.55, 'stone')
    for s in (-1, 1): path([(0.6, 4.4, s * 2.5), (3.2, 3.0, s * 2.5), (3.2, 0, s * 2.5)], 0.12, 'dark', 4)
    # an awning over each window, in stripes
    for zc in (W / 2 - 7.25, -W / 2 + 7.25):
        n = 7
        for i in range(n):
            a, b = zc - 5.7 + 11.4 * i / n, zc - 5.7 + 11.4 * (i + 1) / n
            zn = 'c' if i % 2 else 'white'
            pane((0.2, 9.8, b), (4.2, 8.0, b), (4.2, 8.0, a), (0.2, 9.8, a), zn)
            pane((4.2, 7.2, b), (4.2, 7.2, a), (4.2, 8.0, a), (4.2, 8.0, b), zn)
        for s in (-5.7, 5.7): bar((0.2, 8.3, zc + s), (4.1, 8.0, zc + s), 0.07, 'dark', 3)
    # the other three sides
    side = spans(D, 2, 3.4, 4.0)
    yy = [(1.8 + F * f, 7.8 + F * f) for f in range(4)]
    facade((0, 0, -W / 2), (-1, 0, 0), (0, 1, 0), D, H, side, yy, 'a', sill=False, lit=0.4)
    facade((-D, 0, W / 2), (1, 0, 0), (0, 1, 0), D, H, side, yy, 'a', sill=False, lit=0.4)
    pane((-D, 0, -W / 2), (-D, 0, W / 2), (-D, H, W / 2), (-D, H, -W / 2), 'a')
    # up top: a heavy cornice on brackets, a parapet, plant, a tank
    slab(-D, 1.6, z0 - 0.5, W / 2 + 0.5, H, H + 0.9, 'stone'); slab(-D, 0.8, z0 - 0.2, W / 2 + 0.2, H - 1.1, H, 'stone')
    for i in range(9): slab(0.1, 1.3, z0 + 1.2 + i * (W - 2.4) / 8 - 0.35, z0 + 1.2 + i * (W - 2.4) / 8 + 0.35, H - 2.6, H, 'stone', top=(0, 0, 0, 0))
    slab(-D + 0.3, 0.4, z0 + 0.2, W / 2 - 0.2, H + 0.9, H + 1.0, 'dark')
    slab(-0.4, 0.6, z0, W / 2, H + 0.9, H + 3.0, 'a')
    for s in (z0, W / 2 - 0.9): slab(-D, -0.4, s, s + 0.9, H + 0.9, H + 2.6, 'a')
    watertank(-D * 0.55, H + 0.9, -W * 0.18, 4.4, 8.5, 7.0)
    slab(-D * 0.75, -D * 0.4, 7, 13, H + 0.9, H + 8.0, 'a'); rect((-D * 0.4, H + 0.9, 12), (0, 0, -1), (0, 1, 0), 0.8, 0, 3.8, 6, 'dark', 0.05)
    fire(0.0, 0.0, 12.0, 3, F, 10.0)
    return dict(k=4.4, reach=7.0)


def corner():
    """Three storeys on a corner, chamfered, with a lit shop under it and a hoarding on the roof. 28 across."""
    W, D, H, F = 28.0, 26.0, 37.0, 11.5
    c = 7.0
    # the footprint, anticlockwise from above: front at x = 0, its left corner cut off
    P = [(0, W / 2), (0, -W / 2 + c), (-c, -W / 2), (-D, -W / 2), (-D, W / 2)]
    for i, (a, b) in enumerate(zip(P, P[1:] + P[:1])):
        d = Vector((b[0] - a[0], 0, b[1] - a[1]))
        L = d.length
        u = tuple(d / L)
        n = 3 if i == 0 else 1 if i == 1 else 2
        ups = [(F + 2.2 + F * f, F + 2.2 + F * f + 6.4) for f in range(2)]
        if i == 3:
            pane((a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], H, b[1]), (a[0], H, a[1]), 'a'); continue
        ow = (a[0], 0, a[1])
        facade(ow, u, (0, 1, 0), L, F, spans(L, 2 if L > 15 else 1, 7.5 if L > 15 else L * 0.62), [(1.6, 8.6)] if i < 3 else [], 'b' if i < 3 else 'a', lit=1.0 if i < 3 else 0, cool=0.35, sill=False, bars=2 if i != 1 else 1, mull='dark', deep=0.6)
        facade((a[0], F, a[1]), u, (0, 1, 0), L, H - F, spans(L, n, 3.7), [(p - F, q - F) for p, q in ups], 'a', lit=0.5)
    ring = lambda k, y0, y1, zn: mesh([(x + (k if x == 0 else -k if x == -D else 0), y, z + (k if z > 0 else -k)) for y in (y0, y1) for x, z in P], [tuple(range(4, -1, -1)), tuple(range(5, 10))] + [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)], zn)
    ring(0.5, F - 0.6, F + 0.8, 'stone'); ring(0.5, H - 1.2, H, 'stone'); ring(1.2, H, H + 0.9, 'stone')
    ring(-0.2, H + 0.9, H + 1.6, 'dark')
    # the hoarding: a lit face on a steel frame (the game paints it)
    slab(-6.6, -5.6, -11, 11, H + 6.5, H + 17.5, 'dark')
    for z in (-9, -3, 3, 9):
        bar((-6.4, H + 1, z), (-6.4, H + 17, z), 0.28, 'dark'); bar((-13, H + 1, z), (-6.8, H + 15, z), 0.2, 'dark', 3)
    slab(-5.6, -4.0, -11, 11, H + 6.0, H + 6.5, 'metal')
    for z in (-8, 0, 8):
        bar((-5.6, H + 6.2, z), (-2.6, H + 6.0, z), 0.12, 'dark', 3); box((-2.5, H + 6.2, z), (0.5, 0.25, 0.7), 'warm')
    slab(-20, -14, 4, 11, H + 1, H + 5, 'metal', 0.3)
    cyl((-17, H + 5, 7.5), (-17, H + 5.7, 7.5), 2.2, 'dark', 12)
    return dict(k=4.0, reach=7.0)


def works():
    """A long low workshop: roller doors, steel windows, a saw-tooth roof with the light on underneath. 60 across."""
    W, D, H = 60.0, 34.0, 20.0
    facade((0, 0, W / 2), (0, 0, -1), (0, 1, 0), W, H, [(3, 13), (17, 29), (33, 45), (49, 57)], [(0.02, 11.5)], 'a', lit=0, sill=False, bars=0, deep=0.5)
    facade((0, 13.2, W / 2 - 0.01), (0, 0, -1), (0, 1, 0), W - 0.02, 0.02, [], [], 'stone')
    z = lambda t: W / 2 - t
    for i, (a, b) in enumerate(((3, 13), (17, 29), (33, 45), (49, 57))):
        n = 9
        up = 7.0 if i == 1 else 0.0  # one of them's half open, somebody working late
        for k in range(n):
            y0, y1 = up + (11.5 - up) * k / n, up + (11.5 - up) * (k + 1) / n
            pane((-0.42, y0, z(a)), (-0.42, y0, z(b)), (-0.18, y1 - 0.15, z(b)), (-0.18, y1 - 0.15, z(a)), 'c' if i % 2 else 'metal')
        if up:
            pane((-0.48, 0, z(a)), (-0.48, 0, z(b)), (-0.48, up, z(b)), (-0.48, up, z(a)), 'warm')
        slab(0, 1.0, z(b) - 0.6, z(a) + 0.6, 11.5, 13.0, 'dark')
        box((1.2, 14.2, (z(a) + z(b)) / 2), (1.0, 0.16, 0.5), 'dark'); box((2.0, 13.95, (z(a) + z(b)) / 2), (0.45, 0.1, 0.42), 'warm')
    for s in (-1, 1):
        zz = s * W / 2
        q = [(-D, 0, zz), (0, 0, zz), (0, H, zz), (-D, H, zz)]
        pane(*(q if s > 0 else q[::-1]), 'a')
    pane((-D, 0, -W / 2), (-D, 0, W / 2), (-D, H, W / 2), (-D, H, -W / 2), 'a')
    slab(-D, 0.6, -W / 2 - 0.4, W / 2 + 0.4, H - 1, H + 0.5, 'stone')
    # the saw teeth: glass up one side, tin down the other
    n = 5
    for i in range(n):
        a, b = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
        for x0, x1 in ((-D + 1, -1),):
            pane((x1, H + 0.5, a + 0.3), (x0, H + 0.5, a + 0.3), (x0, H + 7, a + 0.9), (x1, H + 7, a + 0.9), 'cool')
            for k in range(1, 5): pane((x1 - (x1 - x0) * k / 5 + 0.3, H + 0.5, a + 0.24), (x1 - (x1 - x0) * k / 5 - 0.3, H + 0.5, a + 0.24), (x1 - (x1 - x0) * k / 5 - 0.3, H + 7, a + 0.84), (x1 - (x1 - x0) * k / 5 + 0.3, H + 7, a + 0.84), 'dark')
            pane((x0, H + 7.2, a + 0.6), (x0, H + 0.5, b), (x1, H + 0.5, b), (x1, H + 7.2, a + 0.6), 'd')
            for x, q in ((x1, 1), (x0, -1)):
                t = [(x, H + 0.5, a + 0.3), (x, H + 7.2, a + 0.8), (x, H + 0.5, b)]
                mesh(t if q > 0 else t[::-1], [(0, 1, 2)], 'a', fix=False)
    # a stack at one end
    lathe([(2.6, 0), (2.1, H + 24), (2.4, H + 24), (2.4, H + 26), (1.7, H + 26), (1.6, H + 23)], 'a', 12, (-D * 0.7, 0, W / 2 - 6))
    return dict(k=4.0, reach=7.0)


# ------------------------------------------------------------------ on wheels

def car():
    """A boxy old saloon, polished every Sunday. 16.4 long."""
    prof = [(7.2, 0.95), (7.7, 1.2), (7.75, 2.2), (7.35, 2.62), (3.0, 2.98), (-4.8, 3.02), (-7.4, 2.9), (-7.7, 2.5), (-7.72, 1.3), (-7.3, 0.95)]
    tuck = lambda p: (p[0], p[1], p[2] * (1 - 0.055 * max(0, p[1] - 1.8)))
    prism(prof, -2.95, 2.95, 'a', 0.2, 2, tf=tuck, ang=40)
    # glass all round, then the roof and what holds it up
    base = [(3.1, 2.95, -2.55), (3.1, 2.95, 2.55), (-4.6, 2.95, 2.55), (-4.6, 2.95, -2.55)]
    top = [(1.15, 4.55, -2.12), (1.15, 4.55, 2.12), (-3.35, 4.55, 2.12), (-3.35, 4.55, -2.12)]
    hexa(base, top, 'glass')
    slab(-3.55, 1.35, -2.24, 2.24, 4.5, 4.72, 'a', 0.1, 2)
    L = lambda a, b, t: tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
    for s in (0, 1):
        f0, f1, r0, r1 = base[s], top[s], base[3 - s], top[3 - s]
        o = 0.05 if s else -0.05
        for (p, q, w0, w1) in ((f0, f1, 0.0, 0.05), (r0, r1, 0.86, 1.0), (f0, f1, 0.47, 0.51)):
            a, b = L(f0, r0, w0), L(f0, r0, w1)
            c, d = L(f1, r1, w1), L(f1, r1, w0)
            a, b, c, d = [(v[0], v[1], v[2] + o) for v in (a, b, c, d)]
            pane(*((a, d, c, b) if s else (a, b, c, d)), 'a')
    for s in (-1, 1):
        for x in (4.75, -4.7):
            arch(x, s * 2.965, 1.32, 0.98, s); wheel(x, s * 2.62, 1.12, 0.74, s)
        slab(-7.2, 7.3, s * 2.95 - 0.04, s * 2.95 + 0.04, 1.62, 1.78, 'metal')
        for x in (2.75, -0.85, -3.7): box((x, 2.3, s * 2.92), (0.025, 0.62, 0.02), 'dark')
        for x in (-0.3, -3.2): box((x, 2.62, s * 2.93), (0.32, 0.06, 0.05), 'metal')
        box((2.5, 3.2, s * 2.85), (0.22, 0.2, 0.28), 'a', 0.07)
        box((7.74, 2.02, s * 2.1), (0.05, 0.27, 0.55), 'warm'); box((-7.74, 2.12, s * 2.15), (0.05, 0.27, 0.5), 'red')
        cyl((-7.6, 0.85, s * 1.9), (-8.0, 0.85, s * 1.9), 0.13, 'metal', 6)
    box((7.72, 2.02, 0), (0.05, 0.27, 1.45), 'dark')
    for k in range(3): box((7.78, 1.86 + k * 0.16, 0), (0.03, 0.03, 1.4), 'metal')
    box((7.86, 1.28, 0), (0.2, 0.24, 2.95), 'metal', 0.1); box((-7.86, 1.28, 0), (0.2, 0.24, 2.95), 'metal', 0.1)
    box((8.08, 1.3, 0), (0.02, 0.18, 0.6), 'white'); box((-7.8, 2.05, 0), (0.02, 0.18, 0.6), 'white')
    # a stripe over the top of it
    for z in (-0.55, 0.55): hexa([(3.1, 2.9, z - 0.32), (7.3, 2.6, z - 0.32), (7.3, 2.6, z + 0.32), (3.1, 2.9, z + 0.32)], [(3.1, 3.0, z - 0.32), (7.3, 2.66, z - 0.32), (7.3, 2.66, z + 0.32), (3.1, 3.0, z + 0.32)], 'b');
    return dict(k=1.0, reach=1.8)


def pickup():
    """A work truck with something in the back. 18 long."""
    tuck = lambda p: (p[0], p[1], p[2] * (1 - 0.05 * max(0, p[1] - 2.4)))
    prism([(8.4, 1.2), (8.8, 1.5), (8.8, 2.9), (8.4, 3.3), (3.6, 3.62), (-1.6, 3.62), (-1.6, 1.2)], -3.1, 3.1, 'a', 0.22, 2, tf=tuck, ang=40)
    # the bed: floor, sides, tailgate
    slab(-9.0, -1.6, -3.1, 3.1, 1.2, 1.9, 'a', 0.08)
    for s in (-1, 1): slab(-9.0, -1.6, s * 2.98 - 0.13, s * 2.98 + 0.13, 1.8, 3.55, 'a', 0.06); slab(-9.05, -1.6, s * 2.98 - 0.2, s * 2.98 + 0.2, 3.5, 3.68, 'dark')
    slab(-9.12, -8.86, -3.0, 3.0, 1.8, 3.5, 'a', 0.06)
    base = [(3.7, 3.55, -2.75), (3.7, 3.55, 2.75), (-1.6, 3.55, 2.75), (-1.6, 3.55, -2.75)]
    top = [(2.0, 5.6, -2.35), (2.0, 5.6, 2.35), (-1.3, 5.6, 2.35), (-1.3, 5.6, -2.35)]
    hexa(base, top, 'glass')
    slab(-1.5, 2.2, -2.5, 2.5, 5.55, 5.8, 'a', 0.12, 2)
    for s in (-1, 1):
        z, y = s * 2.79, s * 2.39
        for a, b in (((3.7, 3.55), (2.0, 5.6)), ((-1.3, 3.55), (-1.05, 5.6)), ((1.2, 3.55), (0.9, 5.6))):
            w = 0.28
            q = [(a[0] - w, a[1], z), (a[0] + 0.03, a[1], z), (b[0] + 0.03, b[1], y), (b[0] - w, b[1], y)]
            pane(*(q if s > 0 else q[::-1]), 'a')
        for x in (5.6, -5.4): arch(x, s * 3.12, 1.62, 1.22, s, y=1.4); wheel(x, s * 2.75, 1.4, 0.9, s)
        box((8.82, 2.5, s * 2.35), (0.05, 0.34, 0.5), 'warm'); box((-9.14, 2.7, s * 2.75), (0.05, 0.5, 0.22), 'red')
        box((3.0, 3.95, s * 3.15), (0.22, 0.34, 0.34), 'dark', 0.08)
        box((0.0, 3.25, s * 3.06), (0.35, 0.07, 0.05), 'metal')
    box((8.82, 2.5, 0), (0.06, 0.36, 1.75), 'dark')
    for k in range(3): box((8.88, 2.28 + k * 0.2, 0), (0.03, 0.035, 1.7), 'metal')
    box((9.0, 1.6, 0), (0.24, 0.3, 3.15), 'metal', 0.1); box((-9.25, 1.55, 0), (0.2, 0.26, 3.05), 'metal', 0.1)
    # lamps on the roof bar
    bar((1.0, 6.05, -1.9), (1.0, 6.05, 1.9), 0.09, 'dark')
    for z in (-1.5, -0.5, 0.5, 1.5): cyl((0.9, 6.25, z), (1.25, 6.25, z), 0.27, 'dark', 8); cyl((1.25, 6.25, z), (1.29, 6.25, z), 0.23, 'warm', 8)
    # the load
    box((-4.2, 2.7, 0.9), (1.4, 0.8, 1.2), 'wood', 0.06); box((-6.9, 2.5, -0.8), (1.2, 0.6, 1.6), 'wood', 0.06, rot=(0.3, 0, 0))
    return dict(k=1.0, reach=2.0)


def truck():
    """The food truck. Hatch up on the +z side, bulbs along the roof. 22 long."""
    slab(-11, 5.6, -3.9, 3.9, 1.7, 10.0, 'a', 0.35, 3)
    hexa([(5.4, 1.7, -3.7), (10.6, 1.7, -3.7), (10.6, 1.7, 3.7), (5.4, 1.7, 3.7)], [(5.4, 8.6, -3.6), (7.6, 8.6, -3.45), (7.6, 8.6, 3.45), (5.4, 8.6, 3.6)], 'a', 0.3, 2)
    hexa([(5.6, 1.7, -3.75), (11.0, 1.7, -3.75), (11.0, 1.7, 3.75), (5.6, 1.7, 3.75)], [(5.6, 4.6, -3.75), (10.7, 4.6, -3.7), (10.7, 4.6, 3.7), (5.6, 4.6, 3.75)], 'a', 0.3, 2)
    # windscreen and side glass
    pane((9.74, 4.75, 3.25), (9.74, 4.75, -3.25), (7.95, 8.1, -3.1), (7.95, 8.1, 3.1), 'glass')
    for s in (-1, 1):
        q = [(5.9, 4.9, s * 3.72), (8.9, 4.9, s * 3.72), (7.5, 7.7, s * 3.6), (5.9, 7.7, s * 3.6)]
        pane(*(q if s > 0 else q[::-1]), 'glass')
        for x in (7.9, -7.2): arch(x, s * 3.93, 1.85, 1.72, s, y=1.6); wheel(x, s * 3.45, 1.55, 1.0, s)
        box((10.95, 3.2, s * 2.7), (0.06, 0.45, 0.55), 'warm'); box((-11.02, 2.9, s * 3.2), (0.05, 0.4, 0.3), 'red')
        slab(-10.8, 5.4, s * 3.92 - 0.03, s * 3.92 + 0.03, 2.9, 3.5, 'b')
    box((11.0, 3.2, 0), (0.05, 0.5, 1.7), 'metal'); box((11.15, 2.0, 0), (0.2, 0.3, 3.75), 'metal', 0.1)
    # the hatch: what you'd see inside, the counter, the lid propped open in stripes
    z = 3.95
    rect((-7.0, 4.9, z), (1, 0, 0), (0, 1, 0), 0, 0, 9.4, 3.7, 'warm')
    for y in (6.0, 7.2): box((-2.3, y, z + 0.03), (4.6, 0.05, 0.03), 'dark')
    for i in range(11): box((-6.5 + i * 0.84 + R.random() * 0.2, 6.32 + (i % 3 == 0) * 1.2, z + 0.03), (0.16, 0.26 + R.random() * 0.1, 0.03), 'c' if i % 3 else 'white')
    # somebody in there cooking
    ball((-3.4, 7.5, z + 0.05), 0.52, 'dark', 8, 6, (1, 1.1, 0.2)); slab(-4.4, -2.4, z, z + 0.08, 4.9, 6.9, 'dark', top=(0.25, 0.25, 0, 0)); slab(-3.95, -2.85, z, z + 0.12, 7.8, 8.3, 'white')
    for (x0, x1, y0, y1) in ((-7.3, 2.7, 4.6, 4.9), (-7.3, 2.7, 8.6, 8.9), (-7.3, -7.0, 4.6, 8.9), (2.4, 2.7, 4.6, 8.9)): slab(x0, x1, z - 0.02, z + 0.12, y0, y1, 'metal')
    slab(-7.4, 2.8, z, z + 1.4, 4.45, 4.65, 'metal', 0.05)
    for x in (-6.6, -2.3, 2.0): bar((x, 3.4, z), (x, 4.5, z + 1.2), 0.07, 'metal', 3)
    n = 9
    for i in range(n):
        a, b = -7.4 + 10.2 * i / n, -7.4 + 10.2 * (i + 1) / n
        zn = 'b' if i % 2 else 'white'
        pane((a, 8.95, z + 0.1), (a, 9.9, z + 4.2), (b, 9.9, z + 4.2), (b, 8.95, z + 0.1), zn)
        pane((a, 8.9, z + 0.1), (b, 8.9, z + 0.1), (b, 9.85, z + 4.2), (a, 9.85, z + 4.2), zn)
        pane((a, 9.2, z + 4.25), (b, 9.2, z + 4.25), (b, 9.95, z + 4.2), (a, 9.95, z + 4.2), zn)
    for x in (-7.2, 2.6): bar((x, 6.8, z + 0.1), (x, 9.8, z + 3.9), 0.07, 'metal', 3)
    # bits on the counter: bottles, a jar for tips
    for i, x in enumerate((-6.4, -6.0, -5.6, 1.2)): cyl((x, 4.65, z + 1.0), (x, 5.25, z + 1.0), 0.12 if i < 3 else 0.24, ('red', 'warm', 'white', 'cool')[i], 6)
    # a board with the menu on it, and the plant on the roof
    slab(3.2, 5.2, z - 0.02, z + 0.1, 4.4, 8.6, 'dark');
    for k in range(6): slab(3.5, 4.9 - R.random() * 0.5, z + 0.1, z + 0.12, 7.9 - k * 0.55, 8.05 - k * 0.55, 'white')
    box((-7.5, 10.6, -1.2), (1.4, 0.6, 1.4), 'metal', 0.1); cyl((-7.5, 11.2, -1.2), (-7.5, 11.5, -1.2), 1.0, 'dark', 10)
    cyl((0.5, 10.0, -2), (0.5, 12.4, -2), 0.38, 'metal', 8); cyl((0.5, 12.4, -2), (0.5, 12.9, -2), 0.75, 'metal', 8, 0.2)
    # the sign (the game paints it)
    slab(-6.6, 2.0, 2.1, 2.5, 10.2, 13.2, 'dark')
    for x in (-6, 1.4): bar((x, 9.9, 2.3), (x, 10.4, 2.3), 0.12, 'dark')
    for i in range(12): ball((-10.6 + i * 1.44, 10.15, 4.0), 0.2, 'warm', 5, 3)
    return dict(k=1.0, reach=2.4)


def fork():
    """A forklift that's put down a pallet and gone for a smoke."""
    slab(-4.6, 0.8, -1.9, 1.9, 0.9, 3.2, 'a', 0.25, 2)
    slab(-5.4, -3.0, -2.0, 2.0, 1.1, 3.9, 'dark', 0.35, 2, (0.2, 0, 0, 0))
    slab(-2.9, -1.3, -1.1, 1.1, 3.2, 3.7, 'dark', 0.12); slab(-3.3, -2.8, -1.1, 1.1, 3.5, 5.3, 'dark', 0.12)
    slab(0.3, 0.9, -1.7, 1.7, 3.0, 4.3, 'a', 0.1)
    path([(0.4, 4.2, 0), (-0.4, 5.0, 0)], 0.08, 'dark', 4); lathe([(0.62, 0), (0.7, 0.06), (0.62, 0.12)], 'dark', 10, (-0.45, 5.0, 0))
    # the cage over his head
    for s in (-1, 1):
        path([(0.7, 3.2, s * 1.75), (0.2, 7.6, s * 1.6), (-3.6, 7.6, s * 1.6), (-4.6, 3.6, s * 1.75)], 0.13, 'dark', 4)
        wheel(0.1, s * 1.85, 1.15, 0.9, s, hub='a'); wheel(-3.9, s * 1.75, 0.95, 0.8, s, hub='a')
    for i in range(6): bar((0.0 - i * 0.68, 7.6, -1.6), (0.0 - i * 0.68, 7.6, 1.6), 0.08, 'dark', 3)
    box((-1.8, 7.95, 0), (0.3, 0.25, 0.3), 'red', 0.08)
    # the mast and the forks
    for s in (-1, 1): box((1.5, 4.7, s * 1.15), (0.2, 4.4, 0.16), 'dark'); box((1.85, 4.2, s * 0.85), (0.14, 3.6, 0.12), 'metal')
    for y in (1.0, 5.0, 9.0): box((1.5, y, 0), (0.18, 0.16, 1.2), 'dark')
    box((2.1, 2.3, 0), (0.12, 1.0, 1.6), 'metal')
    for s in (-1, 1): box((4.0, 1.38, s * 0.9), (1.95, 0.09, 0.26), 'metal')
    # what it's carrying
    for s in (-1.7, 0, 1.7): box((4.4, 1.7, s), (1.9, 0.24, 0.18), 'wood')
    for i in range(5): box((2.8 + i * 0.8, 2.0, 0), (0.32, 0.07, 1.95), 'wood')
    for x in (3.4, 5.3):
        for zz in (-0.95, 0.95): box((x + R.uniform(-0.06, 0.06), 2.95, zz), (0.88, 0.85, 0.88), 'b' if (x + zz) % 2 > 1 else 'wood', 0.05)
    box((4.2, 4.5, 0.2), (0.95, 0.7, 0.95), 'wood', 0.05, rot=(0.25, 0, 0))
    return dict(k=1.0, reach=1.8)


# ------------------------------------------------------------------ street corners

def skip():
    """A dumpster with the lid up, and what didn't fit."""
    hexa([(-1.9, 0.7, -3.5), (1.7, 0.7, -3.5), (1.7, 0.7, 3.5), (-1.9, 0.7, 3.5)], [(-2.1, 4.6, -3.7), (2.3, 4.1, -3.7), (2.3, 4.1, 3.7), (-2.1, 4.6, 3.7)], 'a')
    for z in (-2.6, -0.9, 0.9, 2.6): hexa([(1.7, 0.9, z - 0.14), (1.95, 0.9, z - 0.14), (1.95, 0.9, z + 0.14), (1.7, 0.9, z + 0.14)], [(2.25, 3.9, z - 0.14), (2.5, 3.9, z - 0.14), (2.5, 3.9, z + 0.14), (2.25, 3.9, z + 0.14)], 'a')
    slab(-2.2, 2.45, -3.85, 3.85, 4.05, 4.3, 'a', 0.06)
    for s in (-1, 1): box((0.1, 2.9, s * 3.85), (1.2, 0.25, 0.22), 'dark')
    box((0.1, 4.5, 1.9), (2.25, 0.09, 1.75), 'dark', 0.04, rot=(0, 0.1, 0)); box((-2.2, 6.1, -1.9), (0.09, 1.9, 1.75), 'dark', 0.04, rot=(0, 0.16, 0))
    for x, y, z, r in ((0.6, 4.6, -1.0, 1.0), (-0.5, 4.8, -2.4, 1.15), (0.9, 4.5, -2.7, 0.9), (3.2, 0.7, -2.4, 0.95), (3.8, 0.6, -0.9, 0.8), (3.0, 0.65, 3.3, 0.9)):
        ball((x, y, z), r, 'dark', 8, 5, (1, 0.8, 1.1)); cyl((x, y + r * 0.72, z), (x + 0.1, y + r * 1.1, z), 0.12, 'dark', 5, 0.2)
    box((3.0, 0.7, 1.4), (0.8, 0.7, 0.9), 'wood', 0.03, rot=(0.4, 0, 0))
    for x in (-1.5, 1.4):
        for z in (-3.0, 3.0): cyl((x, 0.35, z - 0.15), (x, 0.35, z + 0.15), 0.35, 'rub', 8)
    return dict(k=1.0, reach=2.0)


def pallets():
    """Pallets stood in a stack, crates on top, tyres beside."""
    for k in range(6):
        y = k * 0.52
        t = R.uniform(-0.06, 0.06)
        for s in (-1.6, 0, 1.6): box((0, y + 0.2, s), (2.0, 0.16, 0.16), 'wood', rot=(t, 0, 0))
        for i in range(5): box((-1.65 + i * 0.82, y + 0.42, 0), (0.31, 0.06, 1.9), 'wood', rot=(t, 0, 0))
    for (x, z, y, q) in ((-0.8, -0.8, 3.95, 0.1), (0.9, 0.7, 3.95, -0.2), (-0.1, -0.1, 5.4, 0.4)):
        box((x, y, z), (0.8, 0.75, 0.9), 'a', 0.05, rot=(q, 0, 0))
        for s in (-1, 1): box((x, y + 0.3, z), (0.84, 0.09, 0.94), 'b', rot=(q, 0, 0))
    for (x, z, n) in ((0.6, 4.2, 4), (-1.9, 4.9, 2)):
        for k in range(n):
            q = R.uniform(-0.15, 0.15)
            lathe([(0.62, 0.05), (1.15, 0.0), (1.32, 0.16), (1.32, 0.5), (1.15, 0.66), (0.62, 0.6), (0.62, 0.05)], 'rub', 12, (x + q, k * 0.67, z - q))
    return dict(k=1.0, reach=1.8)


def lamp():
    """A street lamp with an arm over the road. 24 tall."""
    lathe([(0.75, 0), (0.75, 0.5), (0.5, 0.8), (0.42, 3.2), (0.28, 3.5), (0.2, 21.5)], 'dark', 8, ang=30)
    path([(0, 21, 0), (0.3, 22.6, 0), (1.4, 23.7, 0), (3.2, 24.1, 0), (5.4, 24.0, 0)], 0.17, 'dark', 5)
    hexa([(4.9, 23.6, -0.55), (7.9, 23.6, -0.42), (7.9, 23.6, 0.42), (4.9, 23.6, 0.55)], [(5.1, 24.25, -0.4), (7.7, 24.05, -0.3), (7.7, 24.05, 0.3), (5.1, 24.25, 0.4)], 'dark')
    pane((5.3, 23.57, -0.4), (7.7, 23.57, -0.32), (7.7, 23.57, 0.32), (5.3, 23.57, 0.4), 'warm')
    box((0.0, 11.5, 0.75), (0.06, 1.4, 0.7), 'b'); bar((0, 12.6, 0), (0, 12.6, 1.3), 0.07, 'dark', 3)
    return dict(k=1.6, reach=2.0)


def cones():
    """Road works that never finish: barrier, cones, a light."""
    for x, z in ((0, -3.6), (0.7, -5.2), (-0.4, 5.0)):
        box((x, 0.08, z), (0.65, 0.08, 0.65), 'dark'); lathe([(0.5, 0.15), (0.34, 0.85)], 'a', 10, (x, 0, z)); lathe([(0.345, 0.85), (0.24, 1.35)], 'white', 10, (x, 0, z)); lathe([(0.24, 1.35), (0.1, 2.1), (0, 2.1)], 'a', 10, (x, 0, z))
    for y in (1.6, 2.9):
        for i in range(6): slab(-0.1, 0.1, -2.6 + i * 0.95, -1.65 + i * 0.95, y, y + 0.75, 'white' if i % 2 else 'a')
    for z in (-2.2, 2.6): bar((-0.9, 0, z), (0, 3.6, z), 0.12, 'dark'); bar((0.9, 0, z), (0, 3.6, z), 0.12, 'dark')
    cyl((0, 3.65, 2.6), (0, 4.1, 2.6), 0.24, 'warm', 8)
    return dict(k=1.0, reach=1.5)


# ------------------------------------------------------------------ the docks

def wave(w, h, n, d, zone, tf):
    """Pressed steel: n ribs along w, standing d proud."""
    v, f = [], []
    p = w / n
    prof = []
    for i in range(n): prof += [(i * p, 0), (i * p + p * 0.32, 0), (i * p + p * 0.5, d), (i * p + p * 0.82, d)]
    prof.append((w, 0))
    for x, q in prof: v += [tf((x, 0, q)), tf((x, h, q))]
    for i in range(len(prof) - 1): f.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    return mesh(v, f, zone, fix=False)


def _can(x0, x1, y0, y1, z0, z1, zone, n=13, left=True, right=True):
    """A shipping container; its doors at +x."""
    L, W, H = x1 - x0, z1 - z0, y1 - y0
    e = 0.28
    if right: wave(L - 2 * e, H - 2 * e, n, 0.2, zone, lambda p: (x0 + e + p[0], y0 + e + p[1], z1 - 0.2 + p[2]))
    if left: wave(L - 2 * e, H - 2 * e, n, 0.2, zone, lambda p: (x1 - e - p[0], y0 + e + p[1], z0 + 0.2 - p[2]))
    wave(W - 2 * e, H - 2 * e, 5, 0.18, zone, lambda p: (x0 + 0.2 - p[2], y0 + e + p[1], z0 + e + p[0]))
    pane((x0, y1 - 0.12, z0), (x0, y1 - 0.12, z1), (x1, y1 - 0.12, z1), (x1, y1 - 0.12, z0), zone)
    for y in (y0 + e / 2, y1 - e / 2):
        for z in (z0 + e / 2, z1 - e / 2): box(((x0 + x1) / 2, y, z), (L / 2, e / 2, e / 2), zone)
        for x in (x0 + e / 2, x1 - e / 2): box((x, y, (z0 + z1) / 2), (e / 2, e / 2, W / 2), zone)
    for x in (x0 + e / 2, x1 - e / 2):
        for z in (z0 + e / 2, z1 - e / 2): box((x, (y0 + y1) / 2, z), (e / 2, H / 2, e / 2), zone)


def _doors(x1, y0, y1, z0, z1, zone):
    m = (z0 + z1) / 2
    pane((x1 - 0.12, y0, z1), (x1 - 0.12, y0, z0), (x1 - 0.12, y1, z0), (x1 - 0.12, y1, z1), zone)
    slab(x1 - 0.12, x1 - 0.1, m - 0.05, m + 0.05, y0 + 0.2, y1 - 0.2, 'dark')
    for z in (z0 + 1.0, m - 0.9, m + 0.9, z1 - 1.0):
        bar((x1 + 0.02, y0 + 0.2, z), (x1 + 0.02, y1 - 0.2, z), 0.08, 'metal', 4)
        box((x1 + 0.08, y0 + 3.4, z + 0.3), (0.04, 0.07, 0.42), 'metal')


def can():
    """A twenty-foot box off a ship."""
    _can(-10, 10, 0, 8.6, -4, 4, 'a'); _doors(10, 0, 8.6, -4, 4, 'a')
    # a number and a worn patch on the side
    for s in (-1, 1): slab(3.0, 8.4, s * 4.0 - 0.02, s * 4.0 + 0.03, 6.2, 7.3, 'white')
    return dict(k=1.0, reach=2.2)


def bar_can():
    """One with a side cut out and the lights on: the only place on the pier to get fed. The open side faces +z."""
    _can(-10, 10, 0, 8.6, -4, 4, 'a', right=False); _doors(10, 0, 8.6, -4, 4, 'a')
    # inside
    pane((-9.7, 0.3, -3.6), (9.7, 0.3, -3.6), (9.7, 8.3, -3.6), (-9.7, 8.3, -3.6), 'warm')
    pane((-9.7, 0.35, 4), (9.7, 0.35, 4), (9.7, 0.35, -3.6), (-9.7, 0.35, -3.6), 'wood')
    pane((-9.7, 8.3, -3.6), (9.7, 8.3, -3.6), (9.7, 8.3, 4), (-9.7, 8.3, 4), 'dark')
    for y in (4.9, 6.5): box((0, y, -3.2), (8.8, 0.08, 0.45), 'wood')
    for i in range(24): cyl((-8.4 + (i % 12) * 1.5, 4.98 + (i // 12) * 1.6, -3.1), (-8.4 + (i % 12) * 1.5, 5.7 + (i // 12) * 1.6 + R.random() * 0.3, -3.1), 0.17, ('c', 'red', 'white', 'cool')[i % 4] if i % 4 != 1 else 'c', 6)
    slab(-9.6, 6.5, 2.7, 4.2, 0.3, 3.7, 'wood', 0.05); slab(-9.7, 6.7, 2.4, 4.6, 3.7, 3.95, 'metal', 0.05)
    slab(-9.6, 6.5, 4.2, 4.26, 1.4, 2.6, 'b')
    for x in (-6, -1.5, 3.2): cyl((x, 7.0, 3.0), (x, 8.3, 3.0), 0.05, 'dark', 4); cyl((x, 6.6, 3.0), (x, 7.1, 3.0), 0.55, 'dark', 8, 0.1); ball((x, 6.6, 3.0), 0.26, 'warm', 6, 4)
    for x in (-7.2, -3.8, -0.4, 3.0):  # stools
        cyl((x, 0, 6.2), (x, 2.5, 6.2), 0.1, 'metal', 5); cyl((x, 2.5, 6.2), (x, 2.72, 6.2), 0.62, 'b', 10); cyl((x, 0, 6.2), (x, 0.1, 6.2), 0.6, 'dark', 10)
    # him behind it
    ball((1.0, 6.2, 1.2), 0.55, 'dark', 8, 6); slab(0.0, 2.0, 0.8, 1.6, 3.4, 5.6, 'dark', 0.2, 1, (0.2, 0.2, 0, 0))
    # an awning out over the stools, bulbs on its edge
    n = 10
    for i in range(n):
        a, b = -9.8 + 19.6 * i / n, -9.8 + 19.6 * (i + 1) / n
        zn = 'b' if i % 2 else 'white'
        pane((a, 8.5, 4.1), (a, 7.7, 8.0), (b, 7.7, 8.0), (b, 8.5, 4.1), zn); pane((a, 8.45, 4.1), (b, 8.45, 4.1), (b, 7.65, 8.0), (a, 7.65, 8.0), zn)
        pane((a, 6.9, 8.05), (b, 6.9, 8.05), (b, 7.72, 8.0), (a, 7.72, 8.0), zn)
        ball((a, 6.8, 8.05), 0.17, 'warm', 5, 3)
    for x in (-9.6, 9.6): bar((x, 0, 7.9), (x, 7.7, 7.9), 0.12, 'dark')
    return dict(k=1.0, reach=2.4)


def crane():
    """The gantry over the water: four legs, a boom out over the ship, a cab hung under it. 110 tall. It runs along z."""
    H = 78.0
    for sx in (-1, 1):
        for sz in (-1, 1):
            hexa([(sx * 22 - 2, 0, sz * 17 - 2), (sx * 22 + 2, 0, sz * 17 - 2), (sx * 22 + 2, 0, sz * 17 + 2), (sx * 22 - 2, 0, sz * 17 + 2)], [(sx * 18 - 1.6, H, sz * 13 - 1.6), (sx * 18 + 1.6, H, sz * 13 - 1.6), (sx * 18 + 1.6, H, sz * 13 + 1.6), (sx * 18 - 1.6, H, sz * 13 + 1.6)], 'a')
            box((sx * 22, 1.5, sz * 17), (4.5, 1.5, 2.6), 'dark', 0.4)
        box((sx * 21, 24, 0), (1.5, 1.8, 15), 'a')
        for sz in (-1, 1): bar((sx * 21, 25, sz * 15), (sx * 18, H - 2, -sz * 13), 0.8, 'a')
    for sz in (-1, 1): box((0, H - 6, sz * 13.5), (18.5, 1.8, 1.5), 'a'); bar((-20, 26, sz * 15.4), (18, H - 7, sz * 13.6), 0.8, 'a')
    # the boom: two long beams tied together
    for sz in (-1, 1): box((20, H + 2, sz * 5), (92, 2.4, 1.1), 'a')
    for i in range(16): x = -68 + i * 11.6; bar((x, H + 2, -5), (x + 11.6, H + 2, 5) if i % 2 else (x + 11.6, H + 2, -5), 0.5, 'a', 3); bar((x, H + 2, -5), (x, H + 2, 5), 0.5, 'a', 3)
    # the mast and its ties
    for sz in (-1, 1):
        bar((-16, H + 4, sz * 11), (4, H + 34, sz * 1.5), 1.1, 'a'); bar((16, H + 4, sz * 11), (4, H + 34, sz * 1.5), 1.1, 'a')
        bar((4, H + 34, sz * 1.5), (104, H + 4, sz * 5), 0.35, 'dark', 3); bar((4, H + 34, sz * 1.5), (62, H + 4, sz * 5), 0.35, 'dark', 3); bar((4, H + 34, sz * 1.5), (-66, H + 4, sz * 5), 0.35, 'dark', 3)
    box((4, H + 34.5, 0), (2, 1.5, 2.6), 'a'); ball((4, H + 37.5, 0), 1.1, 'red', 6, 4); ball((111, H + 5.6, 0), 1.1, 'red', 6, 4); ball((-71, H + 5.6, 0), 1.1, 'red', 6, 4)
    # the machine house, the cab, the hook with a box on it
    slab(-62, -36, -7, 7, H + 4, H + 14, 'white', 0.5);
    for i in range(4): rect((-36, H + 4, 7), (0, 0, -1), (0, 1, 0), 1 + i * 3.4, 4, 3.4 + i * 3.4, 8, 'warm', 0.1)
    slab(38, 48, -4, 4, H - 10, H - 1, 'white', 0.5); slab(47.2, 48.6, -3.4, 3.4, H - 9.4, H - 3, 'glass'); slab(39, 47, 4.0, 4.2, H - 8.6, H - 3.6, 'warm')
    for sx in (-3, 3):
        for sz in (-3, 3): bar((66 + sx, H, sz), (66 + sx, 52, sz), 0.16, 'dark', 3)
    box((66, 51, 0), (11, 0.8, 4.2), 'b'); box((66, 45.4, 0), (10, 4.6, 4.2), 'c')
    for sz in (-1, 1):
        for i in range(8): box((58 + i * 2.3, 45.4, sz * 4.3), (0.4, 4.2, 0.18), 'c')
    # lamps under the legs
    for sx in (-1, 1): box((sx * 14, H - 8.4, 0), (1.6, 0.5, 1.6), 'warm')
    return dict(k=8.0, reach=12.0)


def ship():
    """What it all came in on. Broadside to you, bow at +z. 190 long."""
    L, H = 95.0, 24.0
    # the hull by stations: half width and sheer at each step along it
    st = [(-L, 11, 26), (-L * 0.92, 15, 25), (-L * 0.6, 17, 24), (0, 17, 24), (L * 0.5, 16.5, 25), (L * 0.76, 12, 27), (L * 0.9, 6, 29.5), (L * 1.0, 0.4, 32)]
    lev = [(0.0, 0.78), (0.2, 0.9), (0.24, 0.92), (0.8, 0.98), (0.86, 1.0), (1.0, 1.0)]
    for k, zn in enumerate(('red', 'white', 'd', 'white', 'd')):
        if zn == 'red': zn = 'c'
        v, f = [], []
        for (z, w, h) in st:
            for (t, q) in lev[k:k + 2]:
                rake = 0 if z < L * 0.7 else (t - 1) * 9 * ((z / L) - 0.7) / 0.3
                v.append((w * q, h * t, z + rake)); v.append((-w * q, h * t, z + rake))
        for i in range(len(st) - 1):
            a, b = i * 4, i * 4 + 4
            f += [(a, a + 2, b + 2, b), (a + 1, b + 1, b + 3, a + 3)]
        mesh(v, f, zn, fix=False)
    z, w, h = st[0]
    pane((-w, 0, -L), (w, 0, -L), (w, h, -L), (-w, h, -L), 'd')
    mesh([(w * s, h - 0.6, z) for (z, w, h) in st for s in (1, -1)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(st) - 1)], 'stone', fix=False)
    for i in range(13):
        if i % 5 != 4: cyl((16.9, 19.2, -70 + i * 9.5), (17.3, 19.2, -70 + i * 9.5), 0.9, 'warm' if R.random() < 0.7 else 'glass', 8)
    # the bridge at the back: white decks, rows of windows, a funnel
    y = 24.0
    for k, (d, hh) in enumerate(((13, 9), (11.5, 9), (10.5, 9), (10, 9))):
        facade((d, y, -44 - k), (0, 0, -1), (0, 1, 0), 36 - 2 * k, hh, spans(36 - 2 * k, 7, 2.6), [(3.2, 6.4)], 'white', lit=0.75, sill=False, bars=0, deep=0.3)
        for (a, b, u) in (((d, -80 + k), (-d, -80 + k), (-1, 0, 0)), ((-d, -44 - k), (d, -44 - k), (1, 0, 0))): rect((a[0], y, a[1]), u, (0, 1, 0), 0, 0, 2 * d, hh, 'white')
        slab(-d - 1.4, d + 1.4, -81.4 + k, -42.6 - k, y + hh - 0.4, y + hh + 0.3, 'white')
        y += hh
    slab(-11, 11, -78, -46, y, y + 8, 'white', 0.4); rect((11, y, -47), (0, 0, -1), (0, 1, 0), 0.5, 2.6, 29.5, 6.6, 'cool', 0.1); rect((-11, y, -46), (1, 0, 0), (0, 1, 0), 1, 2.6, 21, 6.6, 'cool', 0.1)
    slab(-5, 5, -90, -80, 26, 62, 'b', 0.8, 1, (0.6, 0.6, 1, 1)); slab(-5.1, 5.1, -90.1, -80, 50, 55, 'white', top=(0.2, 0.2, 0.3, 0.3))
    cyl((0, y + 8, -62), (0, y + 30, -62), 0.6, 'white', 6, 0.25); bar((0, y + 20, -70), (0, y + 20, -54), 0.3, 'white', 3); ball((0, y + 30, -62), 0.9, 'red', 6, 4)
    for zz in (-69, -55): ball((0, y + 20.6, zz), 0.7, 'warm', 6, 4)
    # boxes on the deck
    for i in range(6):
        for j in range(3):
            n = R.choice((1, 2, 3)) if i < 5 else 1
            for q in range(n): box((-10 + j * 9.4, 24.3 + 4.2 + q * 8.6, -28 + i * 17.5), (4.4, 4.2, 8.2), R.choice(('a', 'b', 'c', 'd', 'wood')))
    for i in range(24):
        zz = -L * 0.45 + i * 6.2
        if zz < L * 0.55: bar((16.9, 24, zz), (16.9, 27.4, zz), 0.14, 'white', 3)
    bar((16.9, 27.4, -L * 0.45), (16.9, 27.4, L * 0.5), 0.16, 'white', 3); bar((16.9, 25.8, -L * 0.45), (16.9, 25.8, L * 0.5), 0.12, 'white', 3)
    return dict(k=8.0, reach=10.0)


def bollard():
    """Two iron bollards and the rope between."""
    for z in (-2.4, 2.4): lathe([(0.95, 0), (0.95, 0.25), (0.62, 0.5), (0.55, 1.9), (0.95, 2.2), (0.95, 2.6), (0.6, 2.85), (0, 2.9)], 'dark', 10, (0, 0, z));
    for k in range(3): lathe([(0.66 + k * 0.03, 0.7 + k * 0.24), (0.84, 0.82 + k * 0.24), (0.66, 0.94 + k * 0.24)], 'wood', 10, (0, 0, -2.4))
    path([(0.6, 1.2, -2.4), (1.0, 0.5, -1.2), (1.1, 0.15, 0), (1.0, 0.5, 1.2), (0.6, 1.4, 2.4)], 0.14, 'wood', 5)
    return dict(k=1.0, reach=1.5)


# ------------------------------------------------------------------ the snow

def pine():
    """A pine with a winter's worth on it: five skirts of boughs, the snow lying on top of each and the green showing under it. 30 tall."""
    cyl((0, 0, 0), (0, 6, 0), 1.0, 'wood', 7, 0.8)
    tiers = 5
    for k in range(tiers):
        t = k / (tiers - 1)
        r = 9.0 * (1 - t) ** 0.9 + 2.0
        y = 3.9 + 20.6 * t
        h = 9.0 - 3.0 * t
        n = (9, 8, 8, 7, 6)[k]
        m = n * 2
        off = k * 1.1
        # every other column runs down the back of a bough, the ones between down the gap to the next
        reach = [(1.1 if c % 2 == 0 else 0.78) * R.uniform(0.94, 1.06) for c in range(m)]
        ang = [(c + R.uniform(-0.14, 0.14)) / m * math.tau + off for c in range(m)]
        def at(c, u, up=0.0):
            c %= m
            top = c % 2 == 0
            q = r * u * reach[c]
            hh = h * (1 - u) ** 1.25 + (0.55 if top else -0.45) * math.sin(min(1, u * 1.3) * math.pi * 0.5) - 1.15 * u ** 3
            return (math.cos(ang[c]) * q, y + hh + up, math.sin(ang[c]) * q)
        ix = lambda j, c: j * m + c % m
        quads = lambda js: [(ix(j, c), ix(j, c + 1), ix(j + 1, c + 1), ix(j + 1, c)) for j in js for c in range(m)]
        v = [at(c, u) for u in (0.34, 0.72, 1.0) for c in range(m)]
        e = len(v)
        mesh(v + [(0, y + h * 0.3, 0)], quads((0, 1)) + [(ix(2, c), ix(2, c + 1), e) for c in range(m)], 'leaf', ang=42, fix=False)
        # the snow: thick at the middle, further down a bough than down a gap, its edge rolled under
        edge = [(0.86 if c % 2 == 0 else 0.56) * R.uniform(0.93, 1.05) for c in range(m)]
        v = [at(c, 0.05, 0.5) for c in range(m)] + [at(c, edge[c] * 0.55, 0.6) for c in range(m)] + [at(c, edge[c] * 0.95, 0.42) for c in range(m)] + [at(c, edge[c], -0.1) for c in range(m)]
        mesh(v, quads((0, 1, 2)), 'snow', ang=62, fix=False)
    lathe([(0.95, 29.4), (0.6, 31.2), (0, 33)], 'snow', 7)
    return dict(k=2.2, reach=4.0)


def cabin():
    """The warming hut: logs, a stove going, two feet of snow on the roof. Door at +x."""
    W, D, H = 15.0, 11.0, 7.4
    r = 0.46
    n = 8
    # log walls: a scalloped sheet each side, cut round the door and windows by laying them on top
    prof = []
    for i in range(n):
        for k in range(4): a = -math.pi / 2 + math.pi * k / 3; prof.append((r * 0.62 * math.cos(a), i * 2 * r + r + r * math.sin(a) * 0.98))
    for (o, u, w) in (((0, 0, W / 2), (0, 0, -1), W), ((0, 0, -W / 2), (-1, 0, 0), D), ((-D, 0, -W / 2), (0, 0, 1), W), ((-D, 0, W / 2), (1, 0, 0), D)):
        o, u = Vector(o), Vector(u); nn = u.cross(Vector((0, 1, 0)))
        v, f = [], []
        for q, y in prof:
            for t in (-0.3, w + 0.3): v.append(tuple(o + u * t + nn * q + Vector((0, y, 0))))
        for i in range(len(prof) - 1): f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        mesh(v, f, 'wood', ang=50, fix=False)
    for x in (0.1, -D - 0.1):
        for z in (-W / 2 - 0.1, W / 2 + 0.1):
            for i in range(n): cyl((x - 0.75, i * 2 * r + r, z), (x + 0.75, i * 2 * r + r, z), r * 0.92, 'wood', 7) if i % 2 else cyl((x, i * 2 * r + r, z - 0.75), (x, i * 2 * r + r, z + 0.75), r * 0.92, 'wood', 7)
    # gables, the roof under its snow
    P = 5.2
    for x, s in ((0.15, 1), (-D - 0.15, -1)): pass
    for s in (-1, 1):
        t = [(0.2, H - 0.1, s * W / 2), (-D / 2, H + P, s * W / 2), (-D - 0.2, H - 0.1, s * W / 2)]
        mesh(t if s > 0 else t[::-1], [(0, 1, 2)], 'wood', fix=False)
        pane(*[(p[0], p[1], p[2] + s * 0.03) for p in (((-D / 2 + 1, H + 0.8, s * W / 2), (-D / 2 + 1, H + 2.8, s * W / 2), (-D / 2 - 1, H + 2.8, s * W / 2), (-D / 2 - 1, H + 0.8, s * W / 2)) if s > 0 else ((-D / 2 - 1, H + 0.8, s * W / 2), (-D / 2 - 1, H + 2.8, s * W / 2), (-D / 2 + 1, H + 2.8, s * W / 2), (-D / 2 + 1, H + 0.8, s * W / 2)))], 'warm')
    over = 2.0
    for s in (-1, 1):
        e = (-D / 2 + s * (D / 2 + over), H - 0.1 - over * P / (D / 2))
        c = (-D / 2, H + P + 0.15)
        nx, ny = s * P, D / 2
        l = math.hypot(nx, ny); nx, ny = nx / l, ny / l
        for t0, t1, zn, z in ((0, 0.35, 'wood', W / 2 + 1.5), (0.35, 1.75, 'snow', W / 2 + 1.75)):
            poly = [(e[0] + nx * t0, e[1] + ny * t0), (e[0] + nx * t1, e[1] + ny * t1), (c[0], c[1] + t1 * 1.38), (c[0], c[1] + t0 * 1.38)]
            prism(poly, -z, z, zn, 0.45 if zn == 'snow' else 0, 2)
    for i in range(13):
        z = -W / 2 - 0.8 + i * (W + 1.6) / 12
        lathe([(0.17, 0), (0.1, -0.5 - R.random() * 0.6), (0, -1.2 - R.random() * 0.8)], 'glass', 5, (over + 0.05, H - 0.1 - over * P / (D / 2) + 0.2, z))
    # the front: a door with a lamp by it, a window either side, a step, a woodpile
    slab(0.2, 0.75, -1.9, 1.9, 0, 7.0, 'wood'); slab(0.7, 0.85, -1.5, 1.5, 0.3, 6.6, 'a'); rect((0.86, 0, 1.0), (0, 0, -1), (0, 1, 0), 0, 4.0, 2.0, 5.9, 'warm')
    box((0.95, 3.2, -1.1), (0.12, 0.12, 0.12), 'metal')
    for z in (-4.9, 4.9):
        slab(0.2, 0.75, z - 1.75, z + 1.75, 2.7, 6.1, 'wood'); rect((0.77, 0, z + 1.4), (0, 0, -1), (0, 1, 0), 0, 3.05, 2.8, 5.75, 'warm')
        slab(0.77, 0.86, z - 0.09, z + 0.09, 3.05, 5.75, 'wood'); slab(0.77, 0.86, z - 1.4, z + 1.4, 4.3, 4.48, 'wood')
        slab(0.7, 1.15, z - 1.9, z + 1.9, 2.5, 2.75, 'wood'); slab(0.72, 1.2, z - 1.85, z + 1.85, 2.75, 3.0, 'snow', 0.1)
    box((1.1, 6.0, 2.4), (0.24, 0.42, 0.24), 'warm'); slab(0.7, 1.5, 2.1, 2.7, 6.45, 6.6, 'dark')
    slab(0.7, 3.6, -3.2, 3.2, 0, 0.55, 'wood'); slab(0.7, 3.7, -3.4, -2.2, 0.5, 0.9, 'snow', 0.18); slab(0.7, 3.7, 2.3, 3.4, 0.5, 0.95, 'snow', 0.18)
    for i in range(15):
        j, k = i % 5, i // 5
        cyl((0.8, 0.5 + k * 0.78, 5.3 + j * 0.82 + (k % 2) * 0.35), (2.7, 0.5 + k * 0.78, 5.3 + j * 0.82 + (k % 2) * 0.35), 0.4, 'wood', 7)
    slab(0.7, 2.8, 4.9, 9.2, 2.45, 2.95, 'snow', 0.22)
    # the chimney (the game does the smoke)
    slab(-8.6, -6.6, 3.4, 5.4, H, H + 9.0, 'stone', 0.1); slab(-8.9, -6.3, 3.1, 5.7, H + 8.8, H + 9.5, 'stone'); slab(-8.8, -6.4, 3.2, 4.6, H + 9.4, H + 9.9, 'snow', 0.2)
    # a stick and a pair of skis against the wall
    bar((1.5, 0, -6.2), (0.8, 7.6, -5.9), 0.12, 'b'); bar((1.6, 0, -6.9), (0.8, 7.8, -6.7), 0.12, 'b')
    return dict(k=1.2, reach=2.4)


def snowman():
    """He's got a lid on, a stick, and a crew's scarf. Seven feet of him."""
    ball((0, 1.7, 0), 2.1, 'snow', 14, 9, (1, 0.92, 1)); ball((0, 4.4, 0), 1.55, 'snow', 14, 8); ball((0, 6.6, 0), 1.12, 'snow', 12, 8)
    lathe([(1.0, -0.2), (1.36, 0.05), (1.36, 0.42), (1.02, 0.6)], 'a', 14, (0, 5.5, 0)); slab(1.05, 1.35, 0.25, 0.85, 3.7, 5.6, 'a', 0.08); slab(1.0, 1.3, 0.75, 1.3, 4.2, 5.6, 'b', 0.08)
    # the lid: a shell with a peak and a couple of bars
    ball((-0.05, 6.75, 0), 1.24, 'b', 14, 6, (1.05, 1.0, 1.0), y0=0.12); slab(0.75, 1.75, -0.75, 0.75, 6.85, 7.05, 'b', 0.08)
    for y in (6.0, 6.4): path([(0.35, y, -1.18), (1.2, y, -0.8), (1.45, y, 0), (1.2, y, 0.8), (0.35, y, 1.18)], 0.055, 'metal', 4)
    lathe([(0.17, 0), (0, 1.3)], 'd', 6, (0.95, 6.5, 0), 'x');
    for z in (-0.4, 0.4): ball((0.98, 6.85, z), 0.13, 'dark', 6, 4)
    for y in (3.7, 4.5, 5.1): ball((1.5 - abs(y - 4.4) * 0.35, y, 0), 0.15, 'dark', 6, 4)
    # arms, and what he plays with
    path([(0, 4.8, 1.4), (0.5, 5.6, 2.6), (0.7, 6.5, 3.3)], 0.1, 'wood', 4); path([(0, 4.8, -1.4), (0.5, 4.9, -2.7), (0.9, 5.6, -3.2)], 0.1, 'wood', 4)
    bar((1.3, 1.6, -2.9), (0.6, 9.0, -3.4), 0.1, 'metal', 5)
    path([(0.6, 9.0, -3.4), (0.55, 9.5, -4.0), (0.5, 10.6, -4.1), (0.48, 11.3, -3.5), (0.5, 10.6, -2.8), (0.55, 9.5, -2.8)], 0.09, 'white', 4, closed=True)
    return dict(k=1.0, reach=1.8)


def drift():
    """Shovelled snow. 18 across."""
    n, m = 16, 6
    v, f = [], []
    for j in range(m + 1):
        t = j / m
        for i in range(n):
            a = i / n * math.tau
            b = 1 + 0.12 * math.sin(a * 3 + 1.2) + 0.08 * math.sin(a * 5)
            q = math.cos(t * math.pi / 2)
            y = math.sin(t * math.pi / 2) ** 1.5 * (2.9 + 0.7 * math.sin(a * 2 + t * 2)) * (1 if j else 0)
            v.append((math.cos(a) * 3.6 * b * q, y - 0.05, math.sin(a) * 9 * b * q))
    for j in range(m):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    mesh(v, f, 'snow', ang=70)
    for x, y, z, r in ((1.8, 1.4, 3.8, 1.1), (-1.0, 2.6, -3.2, 1.2), (2.2, 0.7, -5.2, 0.8), (0.6, 2.6, 1.4, 0.9), (2.8, 0.4, 1.2, 0.6)): ball((x, y, z), r, 'snow', 8, 5, (1, 0.8, 1))
    return dict(k=1.0, reach=2.0)


# ------------------------------------------------------------------ under the city

def train():
    """The last one of the night, doors shut, lights on. A 56 ft car; front end at +x."""
    L, W = 28.0, 4.9
    prof = [(-W + 0.3, 3.0), (-W, 3.6), (-W, 9.6), (-W + 0.5, 11.2), (-W + 2.0, 12.4), (W - 2.0, 12.4), (W - 0.5, 11.2), (W, 9.6), (W, 3.6), (W - 0.3, 3.0)]
    run(prof, -L, L, 'metal', 0.12, 1, ang=36)
    run([(-W + 1.2, 1.6), (-W + 1.2, 3.1), (W - 1.2, 3.1), (W - 1.2, 1.6)], -L + 1, L - 1, 'dark')
    for x in (-19, 19):
        box((x, 1.5, 0), (5.2, 0.8, 3.4), 'dark', 0.2)
        for q in (-3, 3):
            for s in (-1, 1): cyl((x + q, 1.35, s * 2.6), (x + q, 1.35, s * 3.3), 1.35, 'dark', 12); cyl((x + q, 1.35, s * 3.3), (x + q, 1.35, s * 3.36), 0.7, 'metal', 8)
    for s in (-1, 1):
        zz = s * W
        u = (s, 0, 0)
        o = lambda x: (x, 0, zz)
        # stripes, ribs along the skirt, then doors with windows between
        slab(-L + 0.2, L - 0.2, zz - 0.05, zz + 0.05, 5.0, 5.6, 'a'); slab(-L + 0.2, L - 0.2, zz - 0.05, zz + 0.05, 5.65, 5.85, 'b')
        for y in (3.6, 4.0, 4.4): slab(-L + 0.2, L - 0.2, zz - 0.06, zz + 0.06, y, y + 0.14, 'metal')
        for x in (-18.5, 0, 18.5):
            rect(o(x), u, (0, 1, 0), -2.5, 3.2, 2.5, 10.4, 'dark', 0.06)
            for q in (-1.2, 1.2):
                rect(o(x + q * s), u, (0, 1, 0), -1.12, 3.4, 1.12, 10.2, 'metal', 0.1); rect(o(x + q * s), u, (0, 1, 0), -0.75, 6.4, 0.75, 9.4, 'warm', 0.14)
            box((x + 3.1, 8.8, zz), (0.25, 0.25, 0.12), 'red')
        for c in (-9.25, 9.25):
            for q in (-3.4, 0, 3.4): rect(o(c + q), u, (0, 1, 0), -1.55, 6.3, 1.55, 9.6, 'dark', 0.05); rect(o(c + q), u, (0, 1, 0), -1.38, 6.45, 1.38, 9.45, 'warm', 0.09); rect(o(c + q), u, (0, 1, 0), -1.38, 8.55, 1.38, 8.65, 'dark', 0.11)
        for c in (-24.4, 24.4): rect(o(c), u, (0, 1, 0), -1.9, 6.3, 1.9, 9.6, 'dark', 0.05); rect(o(c), u, (0, 1, 0), -1.7, 6.45, 1.7, 9.45, 'warm', 0.09)
        # where it's going, over the middle door
        rect(o(0), u, (0, 1, 0), -3.0, 10.55, 3.0, 11.0, 'cool', 0.02)
    # the ends: a door between two windows, lamps, a number in lights
    for s in (-1, 1):
        u = (0, 0, -s)
        e = lambda z: (s * L, 0, z)
        rect(e(0), u, (0, 1, 0), -1.5, 3.4, 1.5, 10.6, 'a', 0.05); rect(e(0), u, (0, 1, 0), -1.0, 6.6, 1.0, 9.8, 'warm', 0.09)
        for z in (-3.05, 3.05): rect(e(z), u, (0, 1, 0), -1.25, 6.4, 1.25, 9.8, 'glass', 0.05); cyl((s * L, 4.6, z), (s * (L + 0.18), 4.6, z), 0.5, 'warm' if s > 0 else 'red', 10); cyl((s * L, 5.7, z), (s * (L + 0.12), 5.7, z), 0.28, 'red', 8)
        rect(e(0), u, (0, 1, 0), -1.5, 10.8, 1.5, 11.7, 'cool', 0.06)
        box((s * (L + 0.7), 2.6, 0), (0.9, 0.35, 0.5), 'dark')
    for x in (-15, 0, 15): slab(x - 3.5, x + 3.5, -1.8, 1.8, 12.3, 12.95, 'dark', 0.2)
    return dict(k=2.0, reach=3.0)


def column():
    """A tiled column with the line's number on it and a bench round its foot. 54 to the roof."""
    slab(-1.9, 1.9, -1.9, 1.9, 0, 54, 'stone', 0.15); slab(-2.3, 2.3, -2.3, 2.3, 0, 1.2, 'dark'); slab(-2.02, 2.02, -2.02, 2.02, 8.6, 9.8, 'a'); slab(-2.02, 2.02, -2.02, 2.02, 14.6, 15.0, 'a')
    slab(-2.8, 2.8, -2.8, 2.8, 50, 54, 'stone')
    for (o, u) in (((2.05, 0, 0), (0, 0, -1)), ((-2.05, 0, 0), (0, 0, 1)), ((0, 0, 2.05), (1, 0, 0)), ((0, 0, -2.05), (-1, 0, 0))):
        n = 16
        face(o, u, (0, 1, 0), 'b', [(math.cos(i / n * math.tau) * 1.45, 12.2 + math.sin(i / n * math.tau) * 1.45) for i in range(n)], 0.03)
        # a six
        face(o, u, (0, 1, 0), 'dark', [(-0.62, 12.0), (-0.3, 12.0), (0.42, 13.15), (0.08, 13.15)], 0.06);
        n = 12
        a = [(math.cos(i / n * math.tau) * 0.64, 11.75 + math.sin(i / n * math.tau) * 0.6) for i in range(n)]
        face(o, u, (0, 1, 0), 'dark', a, 0.06); face(o, u, (0, 1, 0), 'b', [(x * 0.45, 11.75 + (y - 11.75) * 0.45) for x, y in a], 0.09)
    return dict(k=3.6, reach=4.0)


def vend():
    """Two machines and a bench: everything a platform needs."""
    for i, (z, zn, gl) in enumerate(((-2.4, 'a', 'cool'), (1.9, 'b', 'warm'))):
        slab(-1.6, 1.5, z - 1.9, z + 1.9, 0.2, 7.6, zn, 0.12); slab(-1.4, 1.3, z - 1.7, z + 1.7, 0, 0.3, 'dark')
        rect((1.52, 0, z + 1.9), (0, 0, -1), (0, 1, 0), 0.3, 2.4, 2.75, 7.1, gl, 0.0)
        for r in range(4):
            slab(1.52, 1.62, z + 1.6 - 2.45, z + 1.6, 2.9 + r * 1.05, 2.98 + r * 1.05, 'dark')
            for k in range(5): cyl((1.58, 3.0 + r * 1.05, z + 1.36 - k * 0.48), (1.58, 3.6 + r * 1.05, z + 1.36 - k * 0.48), 0.15, ('c', 'red', 'white', 'd', 'b')[(k + r * 2 + i) % 5], 5)
        slab(1.5, 1.62, z - 1.6, z - 1.1, 3.8, 6.0, 'dark'); slab(1.5, 1.6, z - 1.0, z + 1.5, 0.7, 1.7, 'dark')
    slab(-0.9, 1.0, 5.2, 12.6, 1.5, 1.75, 'wood', 0.05); slab(-1.2, -0.95, 5.2, 12.6, 2.1, 3.6, 'wood', 0.05)
    for z in (5.8, 8.9, 12.0): box((0, 0.75, z), (0.8, 0.75, 0.12), 'dark')
    # a bin that's seen better nights
    lathe([(0.85, 0), (1.0, 3.0), (1.06, 3.0), (1.06, 3.25), (0.8, 3.25), (0.7, 2.0)], 'metal', 12, (0.2, 0, -6.2))
    return dict(k=1.0, reach=2.0)


# ------------------------------------------------------------------ forty floors up

def plant():
    """Air handling: a big box with two fans in the top and pipes off the back. 14 long."""
    slab(-7, 7, -3.6, 3.6, 0.9, 6.4, 'metal', 0.18)
    for x in (-5.5, 5.5): box((x, 0.45, 0), (0.6, 0.45, 3.4), 'dark')
    for s in (-1, 1):
        for x in (-4.6, 0, 4.6):
            rect((x, 0, s * 3.6), (s, 0, 0), (0, 1, 0), -1.9, 1.6, 1.9, 5.6, 'dark', 0.02)
            for k in range(6): box((x, 1.95 + k * 0.62, s * 3.68), (1.85, 0.07, 0.14), 'metal', rot=(0, 0, s * 0.5))
    for x in (-3.4, 3.4):
        lathe([(2.75, 6.4), (2.75, 7.3), (2.5, 7.35), (2.45, 6.5)], 'metal', 16, (x, 0, 0)); cyl((x, 6.42, 0), (x, 6.5, 0), 2.5, 'dark', 16)
        for i in range(5):
            a = i / 5 * math.tau
            c, s = math.cos(a), math.sin(a)
            v = [(x + c * 0.4 - s * 0.15, 6.85, s * 0.4 + c * 0.15), (x + c * 2.3 - s * 0.65, 6.72, s * 2.3 + c * 0.65), (x + c * 2.3 + s * 0.65, 7.05, s * 2.3 - c * 0.65), (x + c * 0.4 + s * 0.15, 6.95, s * 0.4 - c * 0.15)]
            mesh(v, [(0, 1, 2, 3), (3, 2, 1, 0)], 'white', fix=False)
        cyl((x, 6.5, 0), (x, 7.15, 0), 0.45, 'metal', 8)
        for a in (0, math.pi / 2): bar((x - math.cos(a) * 2.7, 7.4, -math.sin(a) * 2.7), (x + math.cos(a) * 2.7, 7.4, math.sin(a) * 2.7), 0.05, 'dark', 3)
    path([(-7, 3.6, -1.5), (-9.4, 3.6, -1.5), (-9.4, 0.6, -1.5), (-9.4, 0.6, 7)], 0.45, 'metal', 7); path([(-7, 2.4, 0.4), (-8.4, 2.4, 0.4), (-8.4, 0.6, 0.4), (-8.4, 0.6, 7)], 0.32, 'a', 6)
    return dict(k=1.0, reach=2.4)


def tower():
    """A roof's own water tank, and the hut the stairs come up in. Door lit."""
    watertank(-3.0, 0, -7.5, 5.0, 9.0, 9.0)
    slab(-7, 4, 3.0, 13.0, 0, 9.6, 'stone', 0.12); slab(-7.5, 4.6, 2.5, 13.5, 9.5, 10.2, 'dark')
    rect((4, 0, 10.4), (0, 0, -1), (0, 1, 0), 0, 0.1, 4.0, 7.6, 'a', 0.06); rect((4, 0, 9.6), (0, 0, -1), (0, 1, 0), 0.4, 4.2, 2.0, 6.6, 'warm', 0.1)
    box((4.5, 8.4, 8.4), (0.5, 0.18, 0.7), 'dark'); box((4.6, 8.2, 8.4), (0.35, 0.08, 0.55), 'warm')
    slab(4, 6.6, 5.9, 10.9, 0, 0.5, 'stone')
    lathe([(0.75, 10.2), (0.75, 12.2), (1.1, 12.3), (1.1, 12.8), (0, 13.4)], 'metal', 10, (-3.5, 0, 6));
    for z in (4.6, 11.6): bar((4.15, 3, z), (4.15, 9, z), 0.12, 'dark', 3)
    # an aerial and a dish on the hut
    bar((-5.6, 10, 11), (-5.6, 20, 11), 0.13, 'dark', 4)
    for y in (13, 15, 17, 18.6): bar((-5.6, y, 11 - (20 - y) * 0.3), (-5.6, y, 11 + (20 - y) * 0.3), 0.06, 'dark', 3)
    lathe([(0, 0.0), (1.2, 0.18), (2.1, 0.62), (2.2, 0.7), (2.1, 0.74), (1.1, 0.32), (0, 0.14)], 'white', 14, (1.2, 13.0, 9.0), 'x'); path([(1.2, 10, 9), (0.9, 12.8, 9)], 0.15, 'dark', 4); bar((1.3, 13, 9), (3.0, 13, 9), 0.06, 'dark', 3); box((3.1, 13, 9), (0.18, 0.18, 0.18), 'red')
    return dict(k=1.5, reach=3.0)


def heli():
    """Somebody important came by air. 40 long with the blades out."""
    # cabin: rings along x, each (x, y centre, half height, half width)
    st = [(8.6, 5.0, 0.15, 0.15), (8.2, 5.0, 1.0, 1.1), (6.8, 5.2, 2.0, 2.0), (4.2, 5.6, 2.75, 2.65), (0.5, 5.8, 2.95, 2.85), (-3.0, 6.0, 2.6, 2.5), (-6.0, 6.7, 1.5, 1.4), (-9.0, 7.1, 0.85, 0.75), (-19.0, 7.7, 0.42, 0.4), (-19.4, 7.7, 0.1, 0.1)]
    n = 14
    v = []
    for (x, y, h, w) in st:
        for i in range(n):
            a = i / n * math.tau
            c, s = math.cos(a), math.sin(a)
            p = 0.8  # a touch square
            v.append((x, y + h * math.copysign(abs(s) ** p, s), w * math.copysign(abs(c) ** p, c)))
    glass, body, low = [], [], []
    for j in range(len(st) - 1):
        for i in range(n):
            q = (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
            up = 0 <= i < n / 2
            (glass if j < 3 and (up or i in (n - 1, n // 2)) else low if not up and j < 6 else body).append(q)
    mesh(v, glass, 'glass', ang=60); mesh(v, body, 'a', ang=60); mesh(v, low, 'b', ang=60)
    for s in (-1, 1):  # side windows, a door line, skids
        rect((0, 0, s * 2.9), (s, 0, 0), (0, 1, 0), -1.9, 5.9, 1.9, 7.8, 'glass', 0.02)
        path([(7.2, 1.1, s * 3.2), (6.4, 0.35, s * 3.3), (-4.6, 0.35, s * 3.3)], 0.18, 'dark', 5)
        for x in (3.6, -2.4): path([(x, 0.4, s * 3.3), (x, 2.0, s * 2.9), (x, 3.3, s * 1.6)], 0.14, 'dark', 5)
    for (a, b, c, d) in (((-17.6, 7.8), (-19.2, 7.8), (-20.8, 12.0), (-19.2, 12.0)), ((-17.8, 7.6), (-19.2, 7.6), (-20.0, 5.0), (-19.0, 5.0))):
        prism([a, b, c, d], -0.12, 0.12, 'a')
    slab(-15.6, -14.0, -2.6, 2.6, 7.5, 7.7, 'a')
    slab(-4.0, 1.6, -1.2, 1.2, 8.4, 9.7, 'b', 0.35, 2, (0.8, 0.8, 0.2, 0.2))
    cyl((-1.0, 9.6, 0), (-1.0, 11.2, 0), 0.24, 'metal', 8); cyl((-1.0, 11.0, 0), (-1.0, 11.4, 0), 0.7, 'metal', 10)
    for i in range(4):
        a = 0.5 + i * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        P = lambda r, w, y: (-1.0 + c * r - s * w, y, s * r + c * w)
        hexa([P(0.6, -0.35, 11.2), P(17.5, -0.45, 10.6), P(17.5, 0.45, 10.6), P(0.6, 0.35, 11.2)], [P(0.6, -0.35, 11.3), P(17.5, -0.45, 10.68), P(17.5, 0.45, 10.68), P(0.6, 0.35, 11.3)], 'dark')
    for i in range(3):
        a = i / 3 * math.tau
        bar((-19.6, 8.0, -0.35), (-19.6 + math.cos(a) * 2.2, 8.0 + math.sin(a) * 2.2, -0.35), 0.16, 'dark', 3)
    ball((-20.6, 12.1, 0), 0.3, 'red', 6, 4); ball((1.5, 2.95, 0), 0.32, 'red', 6, 4); box((7.4, 3.5, 0), (0.3, 0.25, 0.4), 'warm')
    return dict(k=1.4, reach=2.4)


# ------------------------------------------------------------------ the barn

def hay():
    """Bales stacked up the wall, a fork left in one. 16 across."""
    rows = [(-1.6, 4, 0), (1.9, 3, 0), (-1.8, 3, 1), (-2.0, 2, 2)]
    for (x, n, lv) in rows:
        for i in range(n):
            z = (i - (n - 1) / 2) * 4.1 + R.uniform(-0.2, 0.2)
            t = R.uniform(-0.05, 0.05)
            c = (x + R.uniform(-0.15, 0.15), 1.15 + lv * 2.25, z)
            box(c, (1.55, 1.1, 1.95), 'd', 0.2, 1, rot=(t, 0, 0))
            for q in (-0.75, 0.75): box((c[0], c[1], c[2] + q), (1.58, 1.13, 0.05), 'wood', rot=(t, 0, 0))
    lathe([(0, 0), (1.9, 0.0), (1.4, 0.7), (0.4, 1.2), (0, 1.25)], 'd', 10, (4.4, 0, 3.6))
    bar((2.2, 2.1, -4.0), (4.6, 7.4, -4.8), 0.11, 'wood')
    for q in (-0.35, 0, 0.35): bar((2.2 + q * 0.2, 2.2, -4.0 + q), (1.8 + q * 0.2, 1.0, -3.9 + q), 0.05, 'metal', 3)
    return dict(k=1.0, reach=2.0)


def tractor():
    """Older than the building and still starts first time. 13 long."""
    slab(0.2, 6.0, -1.15, 1.15, 3.2, 5.6, 'a', 0.3, 2, (0, 0.15, 0.1, 0.1)); slab(-3.4, 0.3, -1.3, 1.3, 2.8, 4.2, 'a', 0.2)
    slab(5.95, 6.15, -0.9, 0.9, 3.4, 5.3, 'dark')
    for k in range(7): box((6.2, 3.6 + k * 0.25, 0), (0.05, 0.05, 0.9), 'white')
    for s in (-1, 1):
        for i in range(5): box((1.4 + i * 0.75, 4.5, s * 1.16), (0.12, 0.55, 0.03), 'dark')
        cyl((5.6, 5.5, s * 1.35), (6.1, 5.5, s * 1.35), 0.42, 'metal', 10); cyl((6.1, 5.5, s * 1.35), (6.14, 5.5, s * 1.35), 0.36, 'warm', 10)
        # the big back wheel, lugs and all
        c = (-2.6, 3.0, s * 2.7)
        lathe([(1.7, 0.75), (2.6, 0.75), (2.86, 0.4), (2.86, -0.4), (2.6, -0.75), (1.7, -0.75)], 'rub', 20, c, 'z')
        for i in range(18):
            a = i / 18 * math.tau
            for q in (-1, 1): box((c[0] + math.cos(a + q * 0.05) * 2.92, c[1] + math.sin(a + q * 0.05) * 2.92, c[2] + q * 0.36), (0.13, 0.13, 0.36), 'rub', rot=(0, a, 0))
        lathe([(0, s * 0.5), (0.5, s * 0.5), (0.7, s * 0.15), (1.5, s * 0.25), (1.75, s * 0.6), (1.75, -s * 0.5), (0, -s * 0.5)], 'b', 16, c, 'z')
        slab(-4.9, -0.4, s * 1.55 - 0.05 if s > 0 else -2.5, 2.5 if s > 0 else -1.5, 5.95, 6.15, 'a', 0.08)
        hexa([(-0.5, 5.0, s * 1.55), (-0.3, 5.0, s * 1.55), (-0.3, 5.0, s * 2.5), (-0.5, 5.0, s * 2.5)], [(-0.75, 6.1, s * 1.55), (-0.45, 6.1, s * 1.55), (-0.45, 6.1, s * 2.5), (-0.75, 6.1, s * 2.5)], 'a')
        wheel(4.9, s * 1.95, 1.5, 0.75, s, hub='b')
    box((4.9, 1.7, 0), (0.28, 0.28, 1.9), 'dark'); box((4.8, 2.6, 0), (0.45, 0.9, 0.5), 'dark'); box((-2.6, 3.0, 0), (0.45, 0.45, 2.4), 'dark')
    cyl((3.0, 5.5, 0.6), (3.0, 8.6, 0.6), 0.16, 'dark', 7); cyl((3.0, 6.4, 0.6), (3.0, 7.6, 0.6), 0.28, 'metal', 7)
    path([(-0.2, 4.2, 0), (-1.0, 6.2, 0)], 0.09, 'dark', 4); lathe([(0.85, -0.05), (0.95, 0.03), (0.85, 0.1)], 'dark', 14, (-1.05, 6.3, 0))
    ball((-2.9, 4.9, 0), 0.95, 'dark', 10, 5, (0.9, 0.35, 1.0)); slab(-3.95, -3.7, -0.8, 0.8, 4.9, 6.1, 'dark', 0.1)
    bar((-2.9, 3.4, 0), (-2.9, 4.7, 0), 0.14, 'metal')
    return dict(k=1.0, reach=1.8)


def truss():
    """What holds the roof up: a tie beam, two rafters and everything between. 154 across, 58 to the tie."""
    W, Y = 77.0, 58.0
    bz = lambda a, b, r=0.9: bar(a, b, r * 1.41, 'wood')
    bz((0, Y, -W), (0, Y, W), 1.0); P = 26.0
    for s in (-1, 1):
        bz((0, Y, s * W), (0, Y + P, 0), 1.0)
        for t in (0.25, 0.5, 0.75):
            z = s * W * (1 - t)
            bz((0, Y, z), (0, Y + P * t, z), 0.6); bz((0, Y, s * W * (1 - t + 0.25)), (0, Y + P * t, z), 0.5)
        # the post it stands on, with a knee
        bz((0, 0, s * W), (0, Y + 1, s * W), 1.2); bz((0, Y - 14, s * W), (0, Y, s * (W - 14)), 0.8)
    bz((0, Y, 0), (0, Y + P, 0), 0.8)
    for z in (-W, 0, W): box((0, Y, z), (1.25, 1.6, 1.6), 'dark')
    return dict(k=5.4, reach=6.0)


def barnside():
    """One bay of the wall: boards, rails, a hay loft with a rail on it and a lamp under. 40 along, 46 tall. Faces +x."""
    W, H = 40.0, 58.0
    n = 16
    for i in range(n):
        a, b = W / 2 - W * i / n, W / 2 - W * (i + 1) / n
        q = R.uniform(-0.12, 0.12)
        pane((q, 0, a - 0.06), (q, 0, b + 0.06), (q, H, b + 0.06), (q, H, a - 0.06), 'a' if i % 5 else 'wood')
    pane((-0.3, 0, W / 2), (-0.3, 0, -W / 2), (-0.3, H, -W / 2), (-0.3, H, W / 2), 'dark')
    for y in (9.0, 40.0): slab(0.1, 0.8, -W / 2, W / 2, y, y + 1.4, 'wood')
    # the loft
    slab(0, 11, -W / 2, W / 2, 24, 25.2, 'wood'); slab(10.2, 11.2, -W / 2, W / 2, 22.6, 24, 'wood')
    for z in (-W / 2 + 1, 0, W / 2 - 1): bar((10.6, 0, z), (10.6, 24, z), 0.9, 'wood'); bar((10.6, 25, z), (10.6, 30, z), 0.4, 'wood'); bar((10.6, 17, z), (3, 24, z), 0.5, 'wood')
    for y in (27.3, 29.6): slab(10.4, 10.8, -W / 2, W / 2, y, y + 0.6, 'wood')
    for i in range(7):
        z = -W / 2 + 4 + i * 5.2
        if i != 3:
            box((5.6, 27.4, z), (2.6, 2.1, 2.3), 'd', 0.3, rot=(R.uniform(-0.1, 0.1), 0, 0))
            if i % 2: box((5.4, 31.5, z + 0.8), (2.6, 2.0, 2.3), 'd', 0.3, rot=(R.uniform(-0.1, 0.1), 0, 0))
    cyl((7.5, 20.5, 8), (7.5, 22.8, 8), 0.1, 'dark', 4); cyl((7.5, 19.6, 8), (7.5, 20.7, 8), 1.5, 'dark', 10, 0.3); ball((7.5, 19.6, 8), 0.6, 'warm', 8, 5)
    # a cartwheel, a lantern and a pair of old crossed sticks on the boards
    lathe([(3.0, 0.5), (3.4, 0.5), (3.4, 0.9), (3.0, 0.9), (3.0, 0.5)], 'wood', 18, (0, 16, -9), 'x')
    for i in range(5): a = i / 5 * math.pi; bar((0.7, 16 - math.sin(a) * 3.1, -9 - math.cos(a) * 3.1), (0.7, 16 + math.sin(a) * 3.1, -9 + math.cos(a) * 3.1), 0.2, 'wood')
    for s in (-1, 1):
        # bent wood, hooked over at the tip, and strung: `q` is (up the stick, out to the side of it)
        a = math.atan2(8.1, 7.0)
        on = lambda q: (0.6, 19 + q[0] * math.cos(a) - q[1] * math.sin(a), 4 + s * (3.6 + q[0] * math.sin(a) + q[1] * math.cos(a)))
        bar((0.6, 12, 4 - s * 4.5), on((3.5, -0.75)), 0.2, 'wood')
        wall = [(0, 0), (1.3, -0.62), (3.1, -0.86), (4.3, -0.5), (4.55, 0.3), (4.1, 0.95)]
        path([on(q) for q in wall], 0.17, 'white', 5)
        path([on(q) for q in ((4.1, 0.95), (2.4, 0.82), (1.1, 0.5), (0, 0))], 0.09, 'white', 4)
        for u in (1.2, 1.9, 2.6, 3.3, 4.0): bar(on((u, -0.42 - u * 0.1)), on((u + 0.1, 0.34 + u * 0.15)), 0.045, 'white', 3)
        for v in (-0.36, 0.0, 0.36): bar(on((0.5, v * 0.4)), on((4.3, v * 1.3)), 0.045, 'white', 3)
    return dict(k=4.0, reach=7.0)


# ------------------------------------------------------------------ out

ALL = 'tenement corner works car pickup truck fork skip pallets lamp cones can bar_can crane ship bollard pine cabin snowman drift train column vend plant tower heli hay tractor truss barnside'.split()


def export(k):
    dg = bpy.context.evaluated_depsgraph_get()
    V, I, seen = [], [], {}
    for o in parts:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(o['ang']))
        me.calc_loop_triangles()
        cn = me.corner_normals
        z = o['zone']
        for t in me.loop_triangles:
            if t.area < 1e-7: continue
            q = []
            for li in t.loops:
                c = me.vertices[me.loops[li].vertex_index].co
                n = cn[li].vector
                p = (c.x / k, c.z / k, -c.y / k)
                key = tuple(round(x * 2048) for x in p) + tuple(round(x * 90) for x in (n.x, n.z, -n.y)) + (z,)
                if key not in seen:
                    seen[key] = len(V)
                    V.append([*p, n.x, n.z, -n.y, z])
                q.append(seen[key])
            # nobody sees the underside of anything that's stood on the floor
            if all(V[i][1] * k < 0.06 for i in q): continue
            if len(set(q)) == 3: I += q
        bpy.data.meshes.remove(me)
    used = sorted(set(I))
    at = {v: i for i, v in enumerate(used)}
    return [V[i] for i in used], [at[i] for i in I]


N = 72
DIRS = [(math.sqrt((j + 0.5) / N) * math.cos(j * 2.399963), math.sqrt((j + 0.5) / N) * math.sin(j * 2.399963), math.sqrt(1 - (j + 0.5) / N)) for j in range(N)]


def shade(V, I, reach):
    """How much of the sky each corner sees, with the ground under it."""
    P = [Vector(q[:3]) for q in V]
    b = len(P)
    tree = BVHTree.FromPolygons(P + [Vector(p) for p in ((-90, 0, -90), (90, 0, -90), (90, 0, 90), (-90, 0, 90))], [tuple(I[i:i + 3]) for i in range(0, len(I), 3)] + [(b, b + 2, b + 1), (b, b + 3, b + 2)])
    out = []
    for q, p in zip(V, P):
        n = Vector(q[3:6]).normalized()
        t = n.orthogonal().normalized(); w = n.cross(t)
        o = p + n * reach * 0.006
        occ = 0.0
        for d in DIRS:
            h = tree.ray_cast(o, t * d[0] + w * d[1] + n * d[2], reach)
            if h[0] is not None: f = 1 - h[3] / reach; occ += f * (2 - f)
        out.append(max(0.0, min(1.0, 1 - occ / N)) ** 1.15)
    return out


def bake(dst, names, space, order):
    """Make each of `names` (functions out of `space`) and put it in the pack, leaving the rest of it alone."""
    meta, meshes = clx.read(dst) if os.path.exists(dst) else ({}, [])
    if names == ['all']: meshes, names = [], order
    for nm in names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        parts.clear(); R.seed(nm)
        info = space[nm]()
        k = info['k']
        V, I = export(k)
        ao = shade(V, I, info['reach'] / k)
        big = max(max(abs(x) for x in q[:3]) for q in V)
        assert big < 15.99, (nm, 'too big for its scale', big * k)
        q8 = lambda x, m: max(-m, min(m, round(x)))
        vv = [[q8(x * 2048, 32767) for x in q[:3]] + [q8(x * 127, 127) for x in q[3:6]] + [0, 0, 255, q[6], 0, 0, round(a * 255)] for q, a in zip(V, ao)]
        meshes = [m for m in meshes if m['name'] != nm] + [{'name': nm, 'v': vv, 'i': I, 'k': k}]
        print('%-10s %5d verts %5d tris  k %.2f' % (nm, len(V), len(I) // 3, k), flush=True)
    meshes.sort(key=lambda m: order.index(m['name']) if m['name'] in order else 99)
    print('bytes', clx.write(dst, meta, meshes))


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    bake(args[0], args[1:], globals(), ALL)
