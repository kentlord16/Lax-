# The league belt: a manhole cover, plated, crossed sticks behind it and a crown on top, hubcaps and number plates down a
# riveted strap. Drawn flat and then bent, so it comes out twice: buckled round a man (prop_belt) and pulled tight between
# his hands with the ends hanging (prop_beltup).
#   bl/bin/python tools/blender/append.py -- public/models/belt.bin belt
# Flat, it runs along z with its face to +x and y up, as the game holds things. Zones: 0 the plates' metal, 1 the fittings'
# metal, 2 strap, 3 white, 4 the holder's colour, 5 the strap's edge.
import bpy, bmesh, math
from mathutils import Vector
import props
from props import B, G, pipe

PLATE, FIT, STRAP, WHITE, TRIM, EDGE = range(6)
HIGH = 0.25         # half the strap's height
SKIN = 0.03         # and how far its face stands off the middle of it


def made(bm, zone, smooth):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces: f.smooth = smooth
    me = bpy.data.meshes.new('part'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('part', me)
    bpy.context.collection.objects.link(o)
    o['zone'] = zone
    return o


def spun(prof, u, v, zone, n=32, smooth=True):
    """Turned on a lathe that points out of the belt: (radius, height off it) round the point (u, v)."""
    bm = bmesh.new()
    rows = []
    for r, w in prof:
        if r < 1e-5: rows.append([bm.verts.new(B((w, v, u)))] * n)
        else: rows.append([bm.verts.new(B((w, v + r * math.sin(i / n * math.tau), u + r * math.cos(i / n * math.tau)))) for i in range(n)])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            k = (i + 1) % n
            q = []
            for p in (a[i], a[k], b[k], b[i]):
                if p not in q: q.append(p)
            if len(q) > 2: bm.faces.new(q)
    return made(bm, zone, smooth)


def cut(poly, w0, w1, zone, lip=0.0, mid=None):
    """Sawn out of plate: a shape in (u, v), from w0 up to w1, its top edge knocked back by `lip`."""
    cx = mid[0] if mid else sum(p[0] for p in poly) / len(poly)
    cy = mid[1] if mid else sum(p[1] for p in poly) / len(poly)
    n = len(poly)
    bm = bmesh.new()

    def row(w, k):
        out = []
        for u, v in poly:
            L = math.hypot(u - cx, v - cy) or 1
            f = max(0.0, 1 - k / L)
            out.append(bm.verts.new(B((w, cy + (v - cy) * f, cx + (u - cx) * f))))
        return out
    rows = [row(w0, 0), row(w1 - lip * 0.7, 0), row(w1, lip)] if lip else [row(w0, 0), row(w1, 0)]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            k = (i + 1) % n
            bm.faces.new((a[i], a[k], b[k], b[i]))
    # (a fan from the middle: every shape here can see its own)
    c = bm.verts.new(B((w1, cy, cx)))
    for i in range(n): bm.faces.new((rows[-1][i], rows[-1][(i + 1) % n], c))
    return made(bm, zone, False)


def star(u, v, r, k=0.44, pts=5):
    return [(u + (r if i % 2 == 0 else r * k) * math.cos(math.pi / 2 + i * math.pi / pts), v + (r if i % 2 == 0 else r * k) * math.sin(math.pi / 2 + i * math.pi / pts)) for i in range(pts * 2)]


def ball(u, v, w, r, zone, n=10):
    m = 5
    return spun([(r * math.sin(i / m * math.pi), w - r * math.cos(i / m * math.pi)) for i in range(m + 1)], u, v, zone, n)


def rib(us, v0, v1, w0, w1, zone, end, sides=(0, 1, 2, 3)):
    """A strip along the strap: us are where it's allowed to bend, v0..v1 across it, w0..w1 thick; `end` rounds the tips off.
    `sides`: which of its four are ever seen (low edge, face, high edge, back). Smooth along it, crisp across."""
    bm = bmesh.new()
    rows = []
    for u in us:
        e = end(u)
        rows.append([bm.verts.new(B((w, v * e, u))) for w, v in ((w0, v0), (w1, v0), (w1, v1), (w0, v1))])
    fs = []
    for a, b in zip(rows, rows[1:]):
        for i in range(4):
            k = (i + 1) % 4
            fs.append((i, bm.faces.new((a[i], a[k], b[k], b[i]))))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if not e.is_boundary and e.calc_face_angle(0) > 0.7])
    bmesh.ops.delete(bm, geom=[f for i, f in fs if i not in sides], context='FACES')
    for f in bm.faces: f.smooth = True
    me = bpy.data.meshes.new('rib'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('rib', me)
    bpy.context.collection.objects.link(o)
    o['zone'] = zone
    return o


def flat(half, second, step, tip):
    """Every part of it, laid out along z. `half`: how long it is each way; `second`: where the number plates go; `tip`: how much of
    each end is rounded off (none, and they meet at the back under a buckle)."""
    O = []
    # the strap, a rib along each edge of it, rivets
    n = round(half / step)
    us = [i * half / n for i in range(-n, n + 1)]

    def end(u):
        e = max(0.0, (abs(u) - (half - tip)) / tip) if tip else 0
        return (1 - 0.2 * min(1, abs(u) / 1.9)) * math.sqrt(max(0.12, 1 - e * e))
    O.append(rib(us, -HIGH + 0.02, HIGH - 0.02, -SKIN, SKIN, STRAP, end, (1, 3)))
    O.append(rib(us, HIGH - 0.03, HIGH + 0.03, -SKIN - 0.004, SKIN + 0.014, TRIM, end, (1, 2, 3)))
    O.append(rib(us, -HIGH - 0.03, -HIGH + 0.03, -SKIN - 0.004, SKIN + 0.014, TRIM, end, (0, 1, 3)))
    if not tip:
        for s in (-1, 1): O.append(cut([(s * half, -0.15), (s * (half - 0.17), -0.15), (s * (half - 0.17), 0.15), (s * half, 0.15)], 0.02, 0.07, FIT, 0.012, (s * (half - 0.085), 0)))
    u = 0.66
    while u < half - 0.08:
        for a in (-1, 1):
            for s in (-1, 1):
                O.append(spun([(0.021, SKIN - 0.004), (0.017, SKIN + 0.014), (0, SKIN + 0.021)], a * u, s * (HIGH - 0.075) * end(u), FIT, 6))
        u += 0.17
    # crossed sticks behind the plate, heads up
    for s in (-1, 1):
        d = Vector((s * 0.78, 0.63)).normalized()
        p = Vector((-d.y, d.x))
        at = lambda t, k=0.0: (0.062, d.y * t + p.y * k, d.x * t + p.x * k)
        O.append(props.cyl(at(-0.66), at(0.5), 0.024, FIT, 7))
        O.append(props.cyl(at(-0.7), at(-0.62), 0.033, STRAP, 7))
        loop = [at(0.49, -0.028), at(0.56, -0.066), at(0.68, -0.098), at(0.8, -0.092), at(0.865, -0.04), at(0.865, 0.04), at(0.8, 0.092), at(0.68, 0.098), at(0.56, 0.066), at(0.49, 0.028)]
        O.append(pipe(loop, 0.0175, WHITE, 4, True))
        for q in (((0.58, -0.066), (0.79, 0.085)), ((0.58, 0.066), (0.79, -0.085)), ((0.7, -0.095), (0.7, 0.095)), ((0.55, 0.0), (0.86, 0.0))):
            O.append(props.cyl(at(*q[0]), at(*q[1]), 0.0065, WHITE, 3, False))
    # a crown on the rim
    c = [(-0.27, 0.40), (0.27, 0.40), (0.315, 0.70), (0.155, 0.575), (0.0, 0.79), (-0.155, 0.575), (-0.315, 0.70)]
    O.append(cut(c, 0.03, 0.095, FIT, 0.018, (0, 0.5)))
    for u, v, r in ((0, 0.81, 0.036), (0.322, 0.718, 0.03), (-0.322, 0.718, 0.03)): O.append(ball(u, v, 0.066, r, PLATE, 8))
    O.append(cut([(0, 0.665), (-0.035, 0.6), (0, 0.535), (0.035, 0.6)], 0.09, 0.112, TRIM, 0.01))
    # the cover itself: a lip, the cast face, a ring of lugs, a ring inside that
    O.append(spun([(0.49, 0.02), (0.522, 0.03), (0.53, 0.07), (0.52, 0.115), (0.495, 0.13), (0.462, 0.125), (0.447, 0.1)], 0, 0, FIT, 36))
    O.append(spun([(0.462, 0.098), (0.3, 0.104)], 0, 0, PLATE, 36))
    for i in range(14):
        a = (i + 0.5) / 14 * math.tau
        e = 0.12
        O.append(cut([(r * math.cos(a + q), r * math.sin(a + q)) for r, q in ((0.325, -e), (0.432, -e * 0.86), (0.432, e * 0.86), (0.325, e))], 0.095, 0.126, PLATE, 0.009))
    O.append(spun([(0.312, 0.1), (0.31, 0.135), (0.294, 0.148), (0.274, 0.138), (0.268, 0.112)], 0, 0, FIT, 32))
    # the holder's colour in the middle of it, and a star
    O.append(spun([(0.275, 0.113), (0.16, 0.121), (0, 0.125)], 0, 0, TRIM, 24))
    O.append(cut(star(0, -0.008, 0.235), 0.11, 0.156, WHITE, 0.02, (0, -0.008)))
    # hubcaps either side: a rim, a dish, five spokes and a nut
    for s in (-1, 1):
        u = s * 0.84
        O.append(spun([(0.196, 0.02), (0.214, 0.035), (0.212, 0.068), (0.196, 0.08), (0.176, 0.07), (0.168, 0.05)], u, 0, FIT, 24))
        O.append(spun([(0.17, 0.052), (0.1, 0.062), (0, 0.07)], u, 0, PLATE, 20))
        for i in range(5):
            a = math.pi / 2 + i / 5 * math.tau
            d, p = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
            q = [d * 0.035 - p * 0.028, d * 0.172 - p * 0.019, d * 0.172 + p * 0.019, d * 0.035 + p * 0.028]
            O.append(cut([(u + k.x, k.y) for k in q], 0.05, 0.083, FIT, 0.006))
        O.append(spun([(0.05, 0.06), (0.05, 0.098), (0.036, 0.108), (0, 0.108)], u, 0, FIT, 6, False))
    # number plates, off cars that weren't using them
    for s in (-1, 1):
        u = s * second
        w, t, r = 0.23, 0.128, 0.035
        q = []
        for cx, cy, a0 in ((w - r, t - r, 0), (-w + r, t - r, 90), (-w + r, -t + r, 180), (w - r, -t + r, 270)):
            for k in range(3):
                a = math.radians(a0 + k * 45)
                q.append((u + cx + r * math.cos(a), cy + r * math.sin(a)))
        O.append(cut(q, 0.02, 0.058, FIT, 0.01))
        O.append(cut([(u + (a - u) * 0.88, b * 0.8) for a, b in q], 0.05, 0.063, WHITE))
        for i, k in enumerate((-0.135, -0.05, 0.05, 0.135)):
            h = 0.062
            O.append(cut([(u + k - 0.027, -h), (u + k + 0.027, -h), (u + k + 0.027, h), (u + k - 0.027, h)], 0.058, 0.07, TRIM if i in (0, 3) else STRAP))
    return O


def real(objs):
    """Curves and all turned into plain meshes, so their points can be moved."""
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        q = bpy.data.objects.new('real', me)
        bpy.context.collection.objects.link(q)
        q['zone'] = o['zone']
        out.append(q)
    return out


def bend(objs, f):
    for o in objs:
        for v in o.data.vertices:
            w, y, u = G(v.co)
            v.co = B(f(w, y, u))
        o.data.update()
    return objs


# a man in his jersey is nearly square at the waist: how deep, how wide, and how square
DEEP, WIDE, SQ = 0.80, 1.0, 2.7


def waist():
    """Where each foot of strap goes round him: a table of (how far along, x, z, and which way is out)."""
    T = []
    s, last = 0.0, None
    N = 720
    for i in range(N + 1):
        a = i / N * math.pi
        c, q = math.cos(a), math.sin(a)
        r = (abs(c / DEEP) ** SQ + abs(q / WIDE) ** SQ) ** (-1 / SQ)
        x, z = r * c, r * q
        g = Vector((math.copysign(abs(x / DEEP) ** (SQ - 1) / DEEP, c), abs(z / WIDE) ** (SQ - 1) / WIDE)).normalized()
        if last: s += math.hypot(x - last[0], z - last[1])
        last = (x, z)
        T.append((s, x, z, g.x, g.y))
    return T


def round_him(T):
    def f(w, y, u):
        t = min(abs(u), T[-1][0])
        lo, hi = 0, len(T) - 1
        while hi - lo > 1:
            m = (lo + hi) // 2
            if T[m][0] <= t: lo = m
            else: hi = m
        a, b = T[lo], T[hi]
        k = (t - a[0]) / ((b[0] - a[0]) or 1)
        x, z, gx, gz = (a[i] + (b[i] - a[i]) * k for i in range(1, 5))
        s = -1 if u < 0 else 1
        # it rides lower at the front than the back, and the plate lies back on his belly
        return (x + gx * w - 0.05 * y * gx, y - 0.09 * x / DEEP, s * (z + gz * w))
    return f


HAND = 1.3


def held(w, y, u):
    """Pulled between two fists 2.6 ft apart, bunched where he's got hold of it, the ends dropping off the far side."""
    s = -1 if u < 0 else 1
    t = abs(u)
    R = 0.17
    quarter = R * math.pi / 2
    sm = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(max(0.0, min(1.0, (x - a) / (b - a))))
    pinch = 1 - 0.56 * sm(HAND - 0.26, HAND - 0.02, t) * (1 - sm(HAND + quarter, HAND + quarter + 0.34, t))
    y *= pinch
    w *= 1 + (1 - pinch) * 0.9
    if t <= HAND:
        k = t / HAND
        return (w + 0.05 * (1 - k * k), y - 0.07 * (1 - k * k), s * t)
    if t <= HAND + quarter:
        a = (t - HAND) / R
        return (w - 0.05 * a, -R + (R + y) * math.cos(a), s * (HAND + (R + y) * math.sin(a)))
    d = t - HAND - quarter
    # the loose end turns side on as it hangs, and kicks out at the bottom
    a = 0.62 * sm(0, 0.6, d)
    return (w * math.cos(a) + y * math.sin(a) - 0.08 - 0.05 * d, -R - d, s * (HAND + R + y * math.cos(a) - w * math.sin(a) + 0.1 * d * d))


def welded(m):
    """The same corner listed twice is one corner."""
    seen, V, to = {}, [], []
    for q in m[0]:
        k = tuple(q)
        if k not in seen: seen[k] = len(V); V.append(q)
        to.append(seen[k])
    return V, [to[i] for i in m[1]]


def build():
    T = waist()
    out = []
    for half, second, step, tip, f in ((T[-1][0], 1.44, 0.1, 0, round_him(T)), (2.62, 2.0, 0.065, 0.16, held)):
        out.append(welded(props.export(bend(real(flat(half, second, step, tip)), f))))
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    return out
