# The gear bag: a duffel sewn from a tube of cloth, blown up and dropped on the floor by Blender's cloth simulation, so
# it slumps and creases where the straps and the zip pull it in. Comes out twice with the same points in the same order,
# zipped (prop_bag) and open (prop_bago), so the game can pull it from one to the other.
#   bl/bin/python tools/blender/append.py -- public/models/bag.bin bag
# Game local frame: x toward you, y up, z along the bag. Zones as in props.py; the light in the mouth is zone 6.
import bpy, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

METAL, TEAM, DARK, WHITE, TRIM, WOOD, LIGHT = range(7)
NA, NZ = 80, 104        # points round the tube and along it
L, RX, RY = 1.72, 0.80, 0.80
STRAPS = (-0.66, 0.66)
CAP = 7                 # rings in to the middle of each end


def grid():
    """The tube before the air goes in: angle 0 is the zip along the top, going round toward you. Ends round off."""
    P = np.zeros((NZ, NA, 3))
    for j in range(NZ):
        u = j / (NZ - 1) * 2 - 1
        z = u * L
        e = max(0.0, (abs(u) - 0.86) / 0.14)
        k = 1 - 0.2 * e ** 2
        for i in range(NA):
            a = i / NA * math.tau
            s, c = math.sin(a), math.cos(a)
            # squarer than a pipe
            q = (abs(s) ** 3 + abs(c) ** 3) ** (-1 / 3)
            P[j, i] = (s * q * RX * k, RY + 0.02 + c * q * RY * k, z)
    return P


def puff(P):
    me = bpy.data.meshes.new('bag')
    vs = [(p[0], -p[2], p[1]) for p in P.reshape(-1, 3)]
    fs = []
    ix = lambda j, i: j * NA + i % NA
    for j in range(NZ - 1):
        for i in range(NA):
            fs.append((ix(j, i), ix(j + 1, i), ix(j + 1, i + 1), ix(j, i + 1)))
    # the ends: rings in to a middle point
    caps = []
    for end, j in ((-1, 0), (1, NZ - 1)):
        rings = [[ix(j, i) for i in range(NA)]]
        c = P[j].mean(axis=0)
        for r in range(1, CAP):
            t = 1 - r / CAP
            row = []
            for i in range(NA):
                p = c + (P[j, i] - c) * t
                p[2] += end * 0.05 * (1 - t * t)
                row.append(len(vs)); vs.append((p[0], -p[2], p[1]))
            rings.append(row)
        m = len(vs); vs.append((c[0], -(c[2] + end * 0.05), c[1]))
        for r in range(CAP - 1):
            for i in range(NA):
                q = (rings[r][i], rings[r][(i + 1) % NA], rings[r + 1][(i + 1) % NA], rings[r + 1][i])
                fs.append(q if end < 0 else q[::-1])
        for i in range(NA):
            t = (rings[-1][i], rings[-1][(i + 1) % NA], m)
            fs.append(t if end < 0 else t[::-1])
        caps.append((rings, m))
    me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new('bag', me)
    bpy.context.collection.objects.link(o)
    # where it's pulled tight: under the straps, along the zip, round the end seams
    g = o.vertex_groups.new(name='tight')
    for j in range(NZ):
        z = P[j, 0, 2]
        for i in range(NA):
            w = max(math.exp(-((z - s) / 0.07) ** 2) for s in STRAPS)
            d = min(i, NA - i)
            w = max(w * 0.9, 0.62 * math.exp(-(d / 1.3) ** 2), 0.75 if j in (0, NZ - 1) else 0)
            g.add([ix(j, i)], w, 'REPLACE')
    m = o.modifiers.new('c', 'CLOTH')
    s = m.settings
    s.quality = 9
    s.mass = 0.35
    s.air_damping = 3
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness = 9
    s.bending_stiffness = 1.1
    s.use_pressure = True
    s.uniform_pressure_force = 7.5
    s.shrink_min = -0.05
    s.shrink_max = 0.2
    s.vertex_group_shrink = 'tight'
    m.collision_settings.distance_min = 0.02
    m.collision_settings.use_self_collision = False
    bpy.ops.mesh.primitive_plane_add(size=20)
    f = bpy.context.active_object
    f.modifiers.new('k', 'COLLISION')
    f.collision.thickness_outer = 0.02
    f.collision.cloth_friction = 12
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 60
    m.point_cache.frame_start, m.point_cache.frame_end = 1, 60
    for k in range(1, 61):
        sc.frame_set(k)
        # most of the air comes back out near the end, and it slumps
        if k == 30: s.uniform_pressure_force = 3.1
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg).to_mesh()
    ev.calc_loop_triangles()
    V = np.array([(v.co.x, v.co.z, -v.co.y) for v in ev.vertices])
    N = np.array([(v.normal.x, v.normal.z, -v.normal.y) for v in ev.vertices])
    bpy.data.objects.remove(f)
    V[:, 1] -= V[:, 1].min()
    return V, N, caps


class Out:
    def __init__(self):
        self.v, self.i = [], []

    def add(self, V, N, zone, tris):
        b = len(self.v)
        z = zone if hasattr(zone, '__len__') else [zone] * len(V)
        for p, n, q in zip(V, N, z):
            l = math.sqrt(sum(c * c for c in n)) or 1
            self.v.append([round(float(c), 4) for c in p] + [round(float(c / l), 3) for c in n] + [0, 0, 1.0, int(q), 0.0, 0.0])
        self.i += [b + int(k) for t in tris for k in t]


def strip(nj, ni, wrap=False):
    """Two triangles a square for a grid of points, facing out for this way round."""
    T = []
    for j in range(nj - 1):
        for i in range(ni if wrap else ni - 1):
            a, b, c, d = j * ni + i, j * ni + (i + 1) % ni, (j + 1) * ni + i, (j + 1) * ni + (i + 1) % ni
            T += [(a, c, d), (a, d, b)]
    return T


def tube(pts, w, h, up, zone, out, n=8):
    """Webbing: a flat rounded tube down a line of points. `up` is the way its thin side faces at each."""
    pts = np.array(pts, float)
    V, N = [], []
    for k, p in enumerate(pts):
        d = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]
        d /= np.linalg.norm(d) or 1
        u = np.array(up[k], float); u -= d * u.dot(d); u /= np.linalg.norm(u) or 1
        s = np.cross(d, u)
        for e in range(n):
            a = e / n * math.tau
            c, q = math.cos(a), math.sin(a)
            V.append(p + s * c * w + u * q * h)
            N.append(s * c / w + u * q / h)
    out.add(V, N, zone, [t[::-1] for t in strip(len(pts), n, True)])


def build():
    """Both states as (vertices, indices)."""
    P = grid()
    V, N, caps = puff(P)
    G = V[:NZ * NA].reshape(NZ, NA, 3)
    Q = N[:NZ * NA].reshape(NZ, NA, 3)
    top = [G[:, 0, 1].max()]
    MOUTH = 1.32

    def opened(p, side):
        """Where a point goes when the zip's undone: the lips roll out and back, most of all in the middle."""
        p = p.copy()
        z = p[..., 2]
        k = np.clip(1 - (np.abs(z) / MOUTH) ** 2, 0, 1) ** 0.62
        # how far round from the zip it was
        f = np.clip(1 - np.abs(p[..., 0]) / 0.74, 0, 1) * np.clip((p[..., 1] - 0.62) / 0.5, 0, 1)
        f = f ** 1.25
        p[..., 0] += side * 0.62 * k * f
        p[..., 1] += (0.1 * np.sin(np.pi * f) - 0.13 * f * f) * k
        return p

    def normals(A, wrap=False):
        dj = np.gradient(A, axis=0)
        di = np.gradient(A, axis=1)
        n = np.cross(dj, di)
        return n

    outs = []
    for st in (0, 1):
        o = Out()
        SK = 2
        js = list(range(0, NZ, SK))
        if js[-1] != NZ - 1: js.append(NZ - 1)
        half = NA // 2
        base = 27           # below here it's rubber
        for side in (1, -1):
            ii = [(side * i) % NA for i in range(0, half + 1)]
            A = G[:, ii]
            NN = Q[:, ii]
            if st:
                A = opened(A, side)
                M = normals(A)
                M *= np.sign((M * NN).sum(axis=2, keepdims=True) + 1e-9)
                w = np.clip(np.abs(A - G[:, ii]).sum(axis=2, keepdims=True) * 12, 0, 1)
                L2 = lambda q: q / (np.linalg.norm(q, axis=2, keepdims=True) + 1e-9)
                NN = L2(L2(M) * w + L2(NN) * (1 - w))
            for a, b, zone in ((0, base, TEAM), (base, half, DARK)):
                cs = list(range(a, b + 1, SK))
                if cs[-1] != b: cs.append(b)
                sub = A[np.ix_(js, cs)].reshape(-1, 3)
                nn = NN[np.ix_(js, cs)].reshape(-1, 3)
                T = strip(len(js), len(cs))
                o.add(sub, nn, zone, T if side < 0 else [t[::-1] for t in T])
            # the zip: a metal lip down this side of the split, with teeth
            zv, zn = [], []
            zs = [j for j in range(6, NZ - 6)]
            for j in zs:
                p = A[j, 0]; q = A[j, 1]
                n = NN[j, 0]; d = q - p; d = d / (np.linalg.norm(d) or 1)
                t = 0.052 + (0.014 if j % 2 else 0)
                zv += [p + n * 0.03 - d * (0.012 if st else 0.0), p + n * t + d * 0.045, p + n * 0.012 + d * 0.085]
                zn += [n - d, n, n + d]
            T = strip(len(zs), 3)
            o.add(zv, zn, METAL, T if side < 0 else [t[::-1] for t in T])
        # inside: dark cloth down to where the light comes from
        iv, inn, iz = [], [], []
        MZ, MX = 15, 7
        for j in range(MZ):
            z = (j / (MZ - 1) * 2 - 1) * MOUTH * 0.97
            k = max(0, 1 - (z / MOUTH) ** 2) ** 0.62
            jj = min(NZ - 1, max(0, int(round((z / L + 1) / 2 * (NZ - 1)))))
            rim = G[jj, 0, 1]
            for i in range(MX):
                x = i / (MX - 1) * 2 - 1
                gap = 0.6 * k if st else 0.0
                dep = (0.16 + 0.4 * (1 - x * x) * k) if st else 0.12
                iv.append((x * gap * 1.04 + (0 if st else x * 0.02), rim - dep, z))
                inn.append((-x * 0.4, 1, 0))
                iz.append(LIGHT if abs(x) < 0.7 and 1 < j < MZ - 2 else DARK)
        T = strip(MZ, MX)
        o.add(iv, inn, iz, T)
        # the ends: a panel in the second colour, and a loop to drag it by
        for e, (rings, m) in zip((-1, 1), caps):
            for r0, r1, zone in ((0, 2, DARK), (2, CAP, TRIM)):
                rr = [rings[r][::2] for r in range(r0, min(r1 + 1, CAP))]
                pts = [V[q] for r in rr for q in r]
                nr = [N[q] for r in rr for q in r]
                T = strip(len(rr), NA // 2, True)
                if r1 == CAP:
                    b = len(pts); pts.append(V[m]); nr.append(N[m])
                    k = (len(rr) - 1) * (NA // 2)
                    T += [(k + i, b, k + (i + 1) % (NA // 2)) for i in range(NA // 2)]
                o.add(pts, nr, zone, T if e > 0 else [t[::-1] for t in T])
            c = V[m]
            arc = [(c[0] + math.cos(a) * 0.3, c[1] + 0.12 + math.sin(a) * 0.05, c[2] + e * (0.02 + math.sin(a) * 0.17)) for a in np.linspace(0, math.pi, 9)]
            tube(arc, 0.07, 0.022, [(0, math.cos(a) * 0, e) if 0.3 < a < 2.8 else (math.copysign(1, math.cos(a)), 0, e) for a in np.linspace(0, math.pi, 9)], DARK, o, 6)
        # the straps: round the belly, up both sides, and over into the two handles
        for sz in STRAPS:
            jj = int(round((sz / L + 1) / 2 * (NZ - 1)))
            for side in (1, -1):
                pts, up = [], []
                for i in range(5, half + 1):
                    p = G[jj, (side * i) % NA]; n = Q[jj, (side * i) % NA]
                    if st:
                        p = opened(p[None], side)[0]
                    pts.append(p + n * 0.034); up.append(n)
                tube(pts[::2] + [pts[-1]], 0.105, 0.028, up[::2] + [up[-1]], DARK, o, 6)
        for side in (1, -1):
            pts, up = [], []
            K = 19
            jj = [int(round((s / L + 1) / 2 * (NZ - 1))) for s in STRAPS]
            a0 = opened(G[jj[0], (side * 7) % NA][None], side)[0] if st else G[jj[0], (side * 7) % NA]
            a1 = opened(G[jj[1], (side * 7) % NA][None], side)[0] if st else G[jj[1], (side * 7) % NA]
            for k in range(K):
                t = k / (K - 1)
                p = a0 * (1 - t) + a1 * t
                h = math.sin(math.pi * t) ** 0.55
                # stood up and leaning on each other when it's shut, flopped down the sides when it isn't
                lean = side * (0.5 if st else -0.24)
                p = p + np.array([lean * h * (1.0 if not st else 0.8), (0.5 if not st else 0.06 + 0.12 * math.sin(math.pi * t)) * h, 0])
                p[2] *= 1 - 0.1 * h
                pts.append(p); up.append((side * 1.0, 0.25 if not st else 0.9, 0))
            tube(pts, 0.085, 0.024, up, DARK, o, 6)
            # the wrap you grab
            tube(pts[K // 2 - 2:K // 2 + 3], 0.12, 0.06, up[K // 2 - 2:K // 2 + 3], TRIM, o, 8)
        # LAX across the side facing you, stuck to the creases
        tree = BVHTree.FromPolygons([Vector(p) for p in G.reshape(-1, 3)], [(j * NA + i, (j + 1) * NA + i, (j + 1) * NA + (i + 1) % NA, j * NA + (i + 1) % NA) for j in range(NZ - 1) for i in range(NA)])
        lv, lf = letters('LAX')
        LY = G[NZ // 2, :, 1].max() * 0.53
        for sgn in (1, -1):
            pv, pn = [], []
            for (a, b) in lv:
                hit = tree.ray_cast(Vector((sgn * 3, LY + b, -sgn * a)), Vector((-sgn, 0, 0)))
                if hit[0] is None: hit = tree.find_nearest(Vector((sgn * 0.8, LY + b, -sgn * a)))
                p, n = hit[0], hit[1]
                if n.x * sgn < 0: n = -n
                q = p + n * 0.03
                if st: q = Vector(opened(np.array(q)[None], sgn)[0])
                pv.append(q); pn.append(n)
            o.add(pv, pn, WHITE, lf)
        outs.append((o.v, o.i))
    assert len(outs[0][0]) == len(outs[1][0]) and outs[0][1] == outs[1][1], 'the two bags came out different'
    # every triangle turned to face the way its corners do; one list serves both
    v, ix = outs[0]
    q = np.array(v)
    for k in range(0, len(ix), 3):
        a, b, c = ix[k:k + 3]
        if np.cross(q[b, :3] - q[a, :3], q[c, :3] - q[a, :3]).dot(q[a, 3:6] + q[b, 3:6] + q[c, 3:6]) < 0: ix[k + 1], ix[k + 2] = c, b
    return [outs[0], (outs[1][0], ix)]


def letters(s):
    """Block letters as a fine flat mesh centred on 0, 0: (points, triangles)."""
    H, W, T, GAP = 0.29, 0.31, 0.105, 0.075
    rows = {'L': [((0, 0), (0, 2)), ((0, 0), (1, 0))], 'A': [((0, 0), (0.5, 2)), ((0.5, 2), (1, 0)), ((0.24, 0.62), (0.76, 0.62))], 'X': [((0, 0), (1, 2)), ((0, 2), (1, 0))]}
    V, F = [], []
    tot = len(s) * W + (len(s) - 1) * GAP
    x0 = -tot / 2
    for ch in s:
        for (a, b), (c, d) in rows[ch]:
            p = np.array([x0 + T / 2 + a * (W - T), (b - 1) * (H - T / 2)])
            q = np.array([x0 + T / 2 + c * (W - T), (d - 1) * (H - T / 2)])
            u = (q - p) / np.linalg.norm(q - p)
            n = np.array([-u[1], u[0]]) * T / 2
            # (upright strokes go square to the edge, slanted ones get cut level)
            if abs(u[1]) > 0.2: n = np.array([-T / 2 / abs(u[1]) * np.sign(u[1]), 0])
            e = u * T / 2 if abs(u[1]) < 0.2 or abs(u[0]) < 0.01 else u * 0.0
            if abs(u[0]) > 0.01 and abs(u[1]) > 0.2: e = np.array([u[0] / abs(u[1]), np.sign(u[1])]) * T / 2 * 0.98
            p, q = p - e, q + e
            K = 13
            b0 = len(V)
            for k in range(K + 1):
                m = p + (q - p) * k / K
                for t in (-1, 0, 1): V.append(tuple(m + n * t))
            for k in range(K):
                for t in range(2):
                    a0 = b0 + k * 3 + t
                    F += [(a0, a0 + 3, a0 + 4), (a0, a0 + 4, a0 + 1)]
        x0 += W + GAP
    # wind them all to face out of the side of the bag
    G = []
    for t in F:
        a, b, c = (np.array(V[k]) for k in t)
        cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        G.append(t if cr > 0 else t[::-1])
    return V, G


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    r = build()
    print(len(r[0][0]), 'points', len(r[0][1]) // 3, 'triangles')
