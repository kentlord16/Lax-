# The runner: detailed sculpts of everything he wears. Cloth is simulated, the rest is modelled.
# crew.py turns these into light game meshes and bakes the detail into a normal map.
import math
import bpy, bmesh
import numpy as np
from shape import *

HY = 3.45
SHY, SHZ = HY + 1.96, 0.83
UA, FA = 1.32, 1.28            # upper arm, forearm (to the middle of the fist)


def joints(gk=False):
    """The rest pose the game's joints map onto (see bones() in crew.py)."""
    g = 1.18 if gk else 1.0
    a = math.radians(30)
    J = {'hip': (0, HY - 0.05, 0.36), 'knee': (0.04, HY - 1.8, 0.37), 'ank': (0, HY - 3.55, 0.38), 'sh': (0, SHY, SHZ * g)}
    J['el'] = (-0.04, SHY - UA * math.cos(a), SHZ * g + UA * math.sin(a))
    J['hand'] = (0.2, J['el'][1] - FA * math.cos(a), J['el'][2] + FA * math.sin(a))
    return J


def mir(p, s):
    return (p[0], p[1], p[2] * s)


# ------------------------------------------------------------------ the man under the kit

LEG = [  # x, y, z, front, back, outer, inner, power
    (0, 3.3, .36, .42, .50, .42, .33, 2), (0, 2.75, .375, .435, .46, .415, .355, 2), (.02, 2.3, .38, .40, .385, .365, .32, 2),
    (.035, 1.98, .375, .325, .295, .295, .275, 2.1), (.05, 1.76, .37, .285, .245, .262, .25, 2.3), (.06, 1.62, .37, .285, .23, .255, .245, 2.4),
    (.05, 1.47, .37, .25, .24, .245, .235, 2.2), (.03, 1.28, .372, .215, .30, .262, .245, 2), (.01, 1.05, .378, .195, .35, .292, .262, 2),
    (0, .8, .38, .185, .31, .262, .228, 2), (0, .5, .38, .17, .215, .195, .18, 2), (0, .22, .38, .155, .165, .155, .15, 2),
    (0, .02, .38, .155, .165, .158, .158, 2), (.01, -.14, .38, .17, .18, .165, .165, 2), (.03, -.3, .38, .17, .17, .15, .15, 2)]


def leg(s, grow=0.0, n=48, sub=5, lo=None, hi=None):
    st = [(x, y, z * s, f + grow, b + grow, o + grow, i + grow, p) for x, y, z, f, b, o, i, p in LEG if (lo is None or y >= lo) and (hi is None or y <= hi)]
    return loft('leg', st, side=s, n=n, sub=sub)


def arm_rows(J, s, grow=0.0):
    sh, el, hd = (mir(J[k], s) for k in ('sh', 'el', 'hand'))
    R = [(sh, el, -.05, .27, .27, .27, .27), (sh, el, .2, .285, .28, .29, .27), (sh, el, .42, .275, .275, .265, .255), (sh, el, .62, .245, .25, .235, .235),
         (sh, el, .8, .212, .22, .222, .212), (sh, el, .93, .2, .222, .222, .208), (el, hd, .03, .2, .222, .22, .205), (el, hd, .14, .21, .222, .238, .212),
         (el, hd, .27, .212, .212, .232, .21), (el, hd, .42, .19, .188, .195, .185), (el, hd, .56, .155, .155, .16, .155), (el, hd, .72, .15, .15, .13, .13), (el, hd, .9, .16, .16, .13, .13)]
    return [(*lerp(a, b, t), f + grow, k + grow, o + grow, i + grow, 2) for a, b, t, f, k, o, i in R]


def arm(J, s, grow=0.0, n=40, sub=5):
    return loft('arm', arm_rows(J, s, grow), side=s, n=n, sub=sub)


def torso_pads(J):
    """Chest, back and shoulder pads: the shape the jersey hangs on."""
    P = [loft('torso', [(0.0, 3.05, 0, .36, .44, .58, .58, 2.4), (0, 3.4, 0, .44, .54, .72, .72, 2.4), (0.01, 3.85, 0, .43, .41, .65, .65, 2.3), (0.03, 4.3, 0, .48, .44, .71, .71, 2.3),
                        (0.05, 4.75, 0, .57, .53, .86, .86, 2.4), (0.05, 5.10, 0, .60, .57, .95, .95, 2.4), (0.03, 5.40, 0, .49, .52, .92, .92, 2.2), (0.0, 5.58, 0, .34, .42, .64, .64, 2.1), (0.02, 5.78, 0, .25, .27, .29, .29, 2)], n=36)]
    for s in (-1, 1):
        sh, el = mir(J['sh'], s), mir(J['el'], s)
        P.append(ball('pad', (0.0, 5.28, s * .84), (.49, .27, .47)))
        P.append(ball('cap', lerp(sh, el, .12), (.41, .36, .34)))
        P.append(arm(J, s, .02, 24, 3))
    return P


def under(J):
    P = torso_pads(J)
    for s in (-1, 1):
        P.append(leg(s, 0, 28, 3))
    return remesh(join(P, 'bodycol'), .05, 2)


# ------------------------------------------------------------------ cloth

def shorts(J, body, leglen=1.93):
    P = [loft('p', [(0, 2.9, 0, .45, .55, .66, .66, 2.6), (0, 3.3, 0, .52, .62, .80, .80, 2.5), (0, 3.7, 0, .50, .54, .76, .76, 2.4), (0, 4.05, 0, .48, .47, .70, .70, 2.3)], n=36)]
    for s in (-1, 1):
        P.append(loft('l', [(0, 3.3, s * .38, .50, .58, .46, .36, 2.3), (.02, 2.7, s * .44, .54, .59, .49, .38, 2.2), (.04, 2.2, s * .47, .53, .54, .52, .40, 2.1), (.05, 1.6, s * .48, .53, .54, .54, .41, 2.1)], side=s, n=28))
    o = remesh(join(P, 'shorts'), .045, 3)
    vol = copy(o, 'vol')
    cut_off(o, (0, 3.92, 0), (0, 1, 0))
    cut_off(o, (0, leglen, 0), (0, -1, 0))
    keep_pre(o)
    cloth(o, body, lambda p: 1.0 if p[1] > 3.62 else 0.0, frames=40, bend=9, tens=15, comp=8, shrink=-.065)
    return o, vol


def keep_pre(ob):
    """Remember where every point sat before the cloth moved: kit designs are painted in that space."""
    P = verts(ob)
    for k, nm in enumerate(('px', 'py', 'pz')):
        a = ob.data.attributes.new(nm, 'FLOAT', 'POINT')
        a.data.foreach_set('value', P[:, k].astype('f'))


def jersey(J, body, vol, hem=3.22, sleeve=.78):
    """Over pads and shorts: collar held, everything else free to hang and fold."""
    big = copy(body, 'jcol')
    v2 = copy(vol, 'v2')
    P0 = verts(v2)
    c = P0 * np.array([1.05, 1, 1.05])
    set_verts(v2, c)
    col = remesh(join([big, v2], 'jcol'), .05, 2)
    P = [loft('j', [(0, 2.9, 0, .66, .76, .95, .95, 2.5), (0, 3.3, 0, .66, .76, .95, .95, 2.5), (0, 3.7, 0, .62, .68, .92, .92, 2.5), (.03, 4.3, 0, .62, .60, .92, .92, 2.5), (.05, 4.9, 0, .69, .65, 1.0, 1.0, 2.4),
                    (.04, 5.2, 0, .65, .64, 1.0, 1.0, 2.3), (.02, 5.46, 0, .50, .56, .82, .82, 2.2), (.01, 5.64, 0, .37, .43, .52, .52, 2.1), (.02, 5.95, 0, .33, .37, .38, .38, 2)], n=44)]
    for s in (-1, 1):
        sh, el = mir(J['sh'], s), mir(J['el'], s)
        P.append(loft('s', [(*lerp(sh, el, .02), .38, .38, .32, .32), (*lerp(sh, el, .16), .455, .455, .395, .40), (*lerp(sh, el, .38), .435, .435, .40, .40), (*lerp(sh, el, sleeve - .05), .405, .405, .40, .40), (*lerp(sh, el, sleeve + .06), .41, .41, .405, .405)], side=s, n=28))
        P.append(ball('p', (0.0, 5.285, s * .845), (.525, .305, .51)))
        P.append(ball('q', lerp(sh, el, .14), (.445, .40, .385)))
    o = remesh(join(P, 'jersey'), .045, 3)
    cut_off(o, (0, hem, 0), (0, -1, 0))
    # a round neck, dipping a little at the front
    bm = bmesh.new(); bm.from_mesh(o.data)
    def hole(p): return (p[0] - .06) ** 2 / .37 ** 2 + p[2] ** 2 / .36 ** 2 + ((p[1] - 5.62) / 1.5) ** 2 < 1 and p[1] > 5.3 - .1 * p[0]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if hole(G(f.calc_center_median()))], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # even out the stepped edge the voxels leave
    for _ in range(12):
        mv = {}
        for v in bm.verts:
            if v.is_boundary and v.co.z > 5.2:
                nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
                if len(nb) == 2: mv[v] = v.co * .4 + (nb[0].co + nb[1].co) * .3
        for v, c in mv.items(): v.co = c
    bm.to_mesh(o.data); bm.free()
    for s in (-1, 1):
        sh, el = mir(J['sh'], s), mir(J['el'], s)
        d = tuple(el[k] - sh[k] for k in range(3))
        ce = lerp(sh, el, sleeve)
        cut_off(o, ce, d, near=lambda p, ce=ce: math.dist(p, ce) < .5)
    keep_pre(o)
    def pin(p):
        # the yoke lies still on the pads (left free it only crumples there); the rest hangs from it
        r = math.sqrt((p[0] - .06) ** 2 / .37 ** 2 + p[2] ** 2 / .36 ** 2)
        k = (1.55 - r) / .35 if p[1] > 5.35 else 0.0
        return max(0.0, min(1.0, max(k, (p[1] - 5.12) / .25)))
    cloth(o, col, pin, frames=46, bend=7, tens=14, comp=7, shrink=-.045)
    bpy.data.objects.remove(col)
    return o


def collar(o):
    """A ribbed neckband standing on the edge of the jersey's neck hole."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    ring = [v for v in bm.verts if v.is_boundary and v.co.z > 5.2]
    # walk the loop in order
    st = ring[0]; loop = [st]; prev = None; cur = st
    while True:
        nx = [e.other_vert(cur) for e in cur.link_edges if e.is_boundary and e.other_vert(cur) is not prev]
        if not nx or nx[0] is st: break
        prev, cur = cur, nx[0]; loop.append(cur)
        if len(loop) > 5000: break
    pts = [Vector(v.co) for v in loop]
    bm.free()
    # resample evenly
    n = 72
    seg = [0.0]
    for a, b in zip(pts, pts[1:] + pts[:1]): seg.append(seg[-1] + (b - a).length)
    L = seg[-1]
    def at(u):
        u = (u % 1.0) * L
        for i in range(len(pts)):
            if seg[i] <= u <= seg[i + 1]:
                f = (u - seg[i]) / max(1e-6, seg[i + 1] - seg[i])
                return pts[i].lerp(pts[(i + 1) % len(pts)], f)
        return pts[0]
    C = [at(k / n) for k in range(n)]
    for _ in range(6): C = [(C[k - 1] + C[k] * 2 + C[(k + 1) % n]) / 4 for k in range(n)]
    ce = sum(C, Vector()) / n
    V, F = [], []
    prof = [(.05, -.06), (.055, .0), (.035, .06), (.0, .085), (-.035, .06), (-.05, .0), (-.045, -.06)]   # out from the neck, up
    for k in range(n):
        r = C[k] - ce; r.z = 0; r.normalize()
        for (dx, dy) in prof: V.append(C[k] + r * dx + Vector((0, 0, 1)) * dy - r * .0)
    m = len(prof)
    for k in range(n):
        k2 = (k + 1) % n
        for j in range(m - 1): F.append((k * m + j, k2 * m + j, k2 * m + j + 1, k * m + j + 1))
    me = bpy.data.meshes.new('collar'); me.from_pydata([tuple(v) for v in V], [], F)
    c = bpy.data.objects.new('collar', me); bpy.context.scene.collection.objects.link(c)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    fix_normals(c)
    return c


# ------------------------------------------------------------------ gloves

def glove(J, s=1):
    """
    A lacrosse glove closed round a shaft that runs front to back. Rolls over the fingers, blocks on the back of the
    hand, a flared cuff. Built on the right hand; the left is its mirror.
    """
    el, hd = J['el'], J['hand']
    Y = unit(tuple(hd[k] - el[k] for k in range(3)))          # down the forearm
    X = unit(tuple(q - Y[k] * dot((1, 0, 0), Y) for k, q in enumerate((1, 0, 0))))   # along the shaft
    Z = cross(X, Y)
    if Z[2] < 0: Z = tuple(-q for q in Z)                     # out from the body: the back of the hand
    def W(x, y, z): return tuple(hd[k] + X[k] * x + Y[k] * y + Z[k] * z for k in range(3))
    rot = None
    parts = []
    def tube(name, pts, r, n=16, sub=4):
        # rounded sausage through points given in the hand's frame
        st = [(*W(*p), rr, rr, rr, rr, 2) for p, rr in zip(pts, r)]
        o = loft(name, st, axis_x=X, n=n, sub=sub)
        return o
    fingers = []
    # four finger rolls, curled from the knuckles round the shaft to the palm; each breaks at the joints
    for i in range(4):
        x = .235 - i * .152
        k = (1.0, 1.04, 1.0, .9)[i]
        arc = []
        for a in (-24, 46, 118, 192):
            t = math.radians(a)
            arc.append((x, .015 + math.sin(t) * .215 * k, math.cos(t) * .235 * k + .0))
        for j in range(3):
            # each roll bows out over the bone it covers
            p, q = arc[j], arc[j + 1]
            t = math.radians((-24, 46, 118, 192)[j] + 35.5)
            m = (x, .015 + math.sin(t) * .225 * k, math.cos(t) * .245 * k)
            fingers.append(tube('f', [p, lerp(p, m, .5), m, lerp(m, q, .5), q], [.076, .092, .095, .092, .076] if j < 2 else [.076, .088, .084, .076, .05], 14, 3))
    parts += fingers
    # thumb: across the front, over the fingertips
    th = [(.30, -.16, -.02), (.345, -.03, -.08), (.33, .1, -.15), (.25, .17, -.2)]
    for j in range(3): parts.append(tube('t', [th[j], lerp(th[j], th[j + 1], .5), th[j + 1]], [.085, .105, .085], 14, 4))
    # palm and wrist inside it all
    parts.append(ball('palm', W(0, -.02, -.03), (.27, .2, .17)))
    parts.append(loft('wr', [(*W(0, -.62, 0), .17, .17, .16, .16, 2), (*W(0, -.4, 0), .18, .18, .17, .17, 2), (*W(0, -.15, 0), .25, .25, .19, .15, 2.4), (*W(0, .05, .02), .29, .29, .2, .14, 2.6)], axis_x=X, n=24))
    # blocks on the back of the hand: two rows of three
    def block(x, y, z, hx, hy, hz, tilt=0.0, r=.45):
        o = rbox('b', (0, 0, 0), (hx, hy, hz), r)
        P = verts(o)
        c, sn = math.cos(tilt), math.sin(tilt)
        Q = np.stack([P[:, 0], P[:, 1] * c - P[:, 2] * sn, P[:, 1] * sn + P[:, 2] * c], 1)
        M = np.array([X, Y, Z])
        set_verts(o, Q @ M + np.array(W(x, y, z)))
        fix_normals(o)
        return o
    for k, x in enumerate((.19, 0, -.19)):
        parts.append(block(x, -.075, .19, .088, .075, .055, .28))
        parts.append(block(x, -.25, .185, .088, .08, .055, .0))
    # the cuff: three flared plates round the outside, a strap, and an open bell
    parts.append(loft('cuff', [(*W(0, -.36, .01), .2, .2, .2, .19, 2.2), (*W(0, -.46, .012), .245, .245, .235, .215, 2.2), (*W(0, -.60, .015), .275, .275, .262, .235, 2.2), (*W(0, -.70, .02), .285, .285, .275, .24, 2.2), (*W(0, -.725, .02), .265, .265, .255, .22, 2.2)], axis_x=X, n=32))
    for k, x in enumerate((.17, 0, -.17)):
        parts.append(block(x, -.55, .245 - abs(x) * .25, .078, .11, .045, -.12))
    o = remesh(join(parts, 'glove'), .017, 2)
    return o


def ring_tube(name, C, r, m=12):
    """A padded ring through a closed run of points."""
    n = len(C)
    ce = tuple(sum(c[k] for c in C) / n for k in range(3))
    V, F = [], []
    for k in range(n):
        d = unit(tuple(C[(k + 1) % n][q] - C[k - 1][q] for q in range(3)))
        o = tuple(C[k][q] - ce[q] for q in range(3))
        o = unit(tuple(o[q] - d[q] * dot(o, d) for q in range(3)))
        u = cross(d, o)
        for j in range(m):
            a = 2 * math.pi * j / m
            V.append(B(tuple(C[k][q] + (o[q] * math.cos(a) + u[q] * math.sin(a)) * r for q in range(3))))
    for k in range(n):
        for j in range(m): F.append((k * m + j, k * m + (j + 1) % m, ((k + 1) % n) * m + (j + 1) % m, ((k + 1) % n) * m + j))
    o = mesh_ob(name, V, F); fix_normals(o)
    return o


# ------------------------------------------------------------------ shoes

def shoe(J):
    """A mid-cut court shoe: moulded sole, toe cap, tongue, laces, a swept side panel. Right foot."""
    ank = J['ank']
    zc, gy = ank[2], ank[1] - .41
    x0, x1 = ank[0] - .30, ank[0] + .74
    L = x1 - x0
    def plan(u):
        # half widths: outer bulges at the ball of the foot, the inside is straighter
        e = abs(2 * u - 1)
        r = (1 - e ** 2.9) ** (1 / 2.6)
        o = .2 * r * (.88 + .3 * math.exp(-((u - .68) / .26) ** 2))
        i = .2 * r * (.88 + .16 * math.exp(-((u - .74) / .2) ** 2) - .08 * math.exp(-((u - .42) / .16) ** 2))
        return max(o, .012), max(i, .012)
    def ring(u, y0, k, dz=0): return u, y0, k, dz
    parts = []
    # sole: a slab that kicks up at the toe, with a fat heel
    NS, NA = 44, 40
    def slab(name, bot, top, grow, tuck=.0):
        V, F = [], []
        rows = [0, .25, .5, .75, 1]
        for j, r in enumerate(rows):
            for i in range(NS * 2):
                u = i / NS if i <= NS else 2 - i / NS
                sg = 1 if i <= NS else -1
                w = plan(u)[0 if sg > 0 else 1]
                kick = .06 * max(0, (u - .78) / .22) ** 2 + .015 * max(0, (.1 - u) / .1)
                b, t = bot(u) + kick, top(u) + kick * .8
                bulge = 1 + grow - tuck * abs(r - .5) * 2
                V.append(B((x0 + L * (.5 + (u - .5) * (1 + grow * .22)), gy + b + (t - b) * r, zc + sg * w * bulge)))
        n = NS * 2
        for j in range(len(rows) - 1):
            for i in range(n): F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
        F.append(tuple(range(n))); F.append(tuple((len(rows) - 1) * n + i for i in range(n)))
        o = mesh_ob(name, V, F); fix_normals(o)
        return o
    out = slab('outs', lambda u: 0, lambda u: .032, .10, .0)
    mid = slab('mids', lambda u: .036, lambda u: .115 + .035 * (1 - u) ** 1.4, .085, .06)
    # upper: rings along the foot, high at the ankle, low over the toes
    def topline(u):
        hp = [(0, .34), (.1, .45), (.22, .47), (.36, .43), (.5, .335), (.66, .245), (.82, .19), (.94, .125), (1, .06)]
        for (a, ha), (b, hb) in zip(hp, hp[1:]):
            if a <= u <= b:
                k = (u - a) / (b - a); return ha + (hb - ha) * k * k * (3 - 2 * k)
        return .06
    V, F = [], []
    for si in range(NS + 1):
        u = si / NS; ow, iw = plan(u); hh = topline(u); base = .09 + .03 * (1 - u)
        kick = .05 * max(0, (u - .78) / .22) ** 2
        for k in range(NA + 1):
            a = math.pi * k / NA; c, s_ = math.cos(a), math.sin(a)
            pw = .62 + .2 * max(0, min(1, (u - .4) / .4))
            cz = math.copysign(abs(c) ** pw, c); sy = abs(s_) ** .62
            narrow = 1 - .2 * sy * max(0, 1 - abs(u - .25) / .4)
            V.append(B((x0 + L * u, gy + base + kick + hh * sy, zc + (ow if c > 0 else iw) * cz * narrow)))
    m = NA + 1
    for si in range(NS):
        for k in range(NA): F.append((si * m + k, si * m + k + 1, (si + 1) * m + k + 1, (si + 1) * m + k))
        F.append((si * m + NA, si * m, (si + 1) * m, (si + 1) * m + NA))
    F.append(tuple(range(m))); F.append(tuple(NS * m + k for k in range(m)))
    up = mesh_ob('upper', V, F); fix_normals(up)
    # padded collar round the ankle
    def P(u, y, z): return (x0 + L * u, gy + y, zc + z)
    col = []
    for k in range(28):
        a = 2 * math.pi * k / 28
        u = .235 + math.cos(a) * .185
        col.append((P(u, .50 + .03 * math.cos(a) - .075 * abs(math.sin(a)) ** 2, math.sin(a) * .15)))
    pads = [ring_tube('c', col, .058)]
    # tongue, and laces across the instep
    tg = loft('tongue', [(*P(.36, .56, 0), .035, .035, .1, .1, 3), (*P(.44, .47, 0), .035, .035, .1, .1, 3), (*P(.56, .36, 0), .03, .03, .09, .09, 3), (*P(.68, .285, 0), .02, .02, .07, .07, 3)], n=20)
    lace = []
    for i in range(5):
        u = .43 + i * .062
        y = .115 + topline(u) + .012
        w = .118 - i * .008
        lace.append(loft('lace', [(*P(u + .012, y - .055, -w), .019, .019, .019, .019), (*P(u, y + .004, -w * .5), .02, .02, .02, .02), (*P(u - .004, y + .012, 0), .02, .02, .02, .02), (*P(u, y + .004, w * .5), .02, .02, .02, .02), (*P(u + .012, y - .055, w), .019, .019, .019, .019)], axis_x=(0, 1, 0), n=10))
    return {'out': out, 'mid': mid, 'up': up, 'collar': join(pads, 'pads'), 'tongue': tg, 'lace': join(lace, 'laces')}


if __name__ == '__main__':
    import sys, time
    a = sys.argv[sys.argv.index('--') + 1:]
    t0 = time.time()
    fresh()
    J = joints()
    if a[1] == 'gear':
        g = glove(J); print('glove', len(g.data.vertices), round(time.time() - t0, 1))
        sh = shoe(J); print('shoe', sum(len(o.data.vertices) for o in sh.values()), round(time.time() - t0, 1))
        for s in (1,):
            leg(s).name = 'skin'
            arm(J, s).name = 'skin'
    else:
        bd = under(J)
        h, vol = shorts(J, bd)
        print('shorts', round(time.time() - t0, 1))
        j = jersey(J, bd, vol)
        print('jersey', round(time.time() - t0, 1))
        collar(j)
        bpy.data.objects.remove(vol); bpy.data.objects.remove(bd)
        for s in (-1, 1):
            leg(s).name = 'skin'; arm(J, s).name = 'skin'
        loft('skinneck', [(0, 5.4, 0, .3, .3, .3, .3), (.02, 5.7, 0, .23, .24, .23, .23), (.05, 6.0, 0, .22, .23, .22, .22), (.1, 6.3, 0, .22, .23, .22, .22)])
        g = glove(J); g2 = copy(g, 'glove'); set_verts(g2, verts(g) * np.array([1, 1, -1])); fix_normals(g2)
        g.name = 'gloves'; g2.name = 'gloves2'
        for o in list(shoe(J).values()):
            o.name = 'shoes' + o.name; q = copy(o, o.name + 'L'); set_verts(q, verts(o) * np.array([1, 1, -1])); fix_normals(q)
    bpy.ops.wm.save_as_mainfile(filepath=a[0])
    print('done', round(time.time() - t0, 1))
