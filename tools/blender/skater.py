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
    R = [(sh, el, .03, .14, .14, .10, .13), (sh, el, .2, .285, .28, .29, .27), (sh, el, .42, .275, .275, .265, .255), (sh, el, .62, .245, .25, .235, .235),
         (sh, el, .8, .212, .22, .222, .212), (sh, el, .93, .2, .222, .222, .208), (el, hd, .03, .2, .222, .22, .205), (el, hd, .14, .21, .222, .238, .212),
         (el, hd, .27, .212, .212, .232, .21), (el, hd, .42, .19, .188, .195, .185), (el, hd, .56, .155, .155, .16, .155), (el, hd, .72, .15, .15, .13, .13), (el, hd, .9, .16, .16, .13, .13)]
    return [(*lerp(a, b, t), f + grow, k + grow, o + grow, i + grow, 2) for a, b, t, f, k, o, i in R]


def arm(J, s, grow=0.0, n=40, sub=5):
    return loft('arm', arm_rows(J, s, grow), side=s, n=n, sub=sub)


def torso_pads(J):
    """Chest, back and shoulder pads: the shape the jersey hangs on."""
    P = [loft('torso', [(0.0, 3.05, 0, .36, .44, .58, .58, 2.4), (0, 3.4, 0, .44, .54, .72, .72, 2.4), (0.01, 3.85, 0, .43, .41, .65, .65, 2.3), (0.03, 4.3, 0, .48, .44, .71, .71, 2.3),
                        (0.05, 4.75, 0, .57, .53, .86, .86, 2.4), (0.05, 5.08, 0, .60, .57, .94, .94, 2.4), (0.03, 5.30, 0, .50, .53, .84, .84, 2.2), (0.01, 5.46, 0, .39, .45, .62, .62, 2.1), (0.01, 5.60, 0, .30, .36, .42, .42, 2), (0.02, 5.78, 0, .24, .26, .28, .28, 2)], n=36)]
    for s in (-1, 1):
        sh, el = mir(J['sh'], s), mir(J['el'], s)
        P.append(ball('pad', (0.0, 5.17, s * .78), (.46, .25, .44)))
        P.append(ball('cap', lerp(sh, el, .15), (.36, .23, .28)))
        # (what's under the sleeve may be an arm pad, so the cloth has to leave room for one)
        P.append(loft('arm', [(*r[:3], *(q + .02 + .07 * float(smooth01(r[1], SHY - .45, SHY - .75)) for q in r[3:7]), 2) for r in arm_rows(J, s)], side=s, n=24, sub=3))
    return P


def under(J):
    P = torso_pads(J)
    for s in (-1, 1):
        P.append(leg(s, 0, 28, 3))
    return remesh(join(P, 'bodycol'), .05, 2)


# ------------------------------------------------------------------ cloth

def legroom(grow=0.0):
    """The hips and legs the shorts hang on. The thighs are drawn in on the inside: at full size they all but touch
    there, and cloth caught between them comes out crumpled."""
    P = [loft('hips', [(0.0, 2.86, 0, .30, .38, .40, .40, 2.2), (0.0, 3.05, 0, .37, .46, .58, .58, 2.4), (0, 3.4, 0, .44, .54, .72, .72, 2.4), (0.01, 3.85, 0, .43, .41, .65, .65, 2.3), (0.03, 4.2, 0, .46, .43, .69, .69, 2.3)], n=30)]
    for s in (-1, 1):
        st = [(x, y, (z + .03) * s, f + grow, b + grow, o + grow, max(.12, i - .13 * max(0.0, min(1.0, (y - 1.5) / .8))), p) for x, y, z, f, b, o, i, p in LEG]
        P.append(loft('leg', st, side=s, n=28, sub=3))
    return remesh(join(P, 'legcol'), .05, 2)


def settle(ob, times, where=None, k=.5):
    """Iron out the ripples one stitch wide that the cloth ends up with; the folds are far wider and stay. `where(P)` = how much, 0..1."""
    me = ob.data
    E = np.empty(len(me.edges) * 2, 'i'); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
    P = verts(ob); n = len(P)
    bm = bmesh.new(); bm.from_mesh(me)
    rim = np.array([v.is_boundary for v in bm.verts]); eb = np.array([e.is_boundary for e in bm.edges]); bm.free()
    A, B_ = np.concatenate([E[:, 0], E[:, 1]]), np.concatenate([E[:, 1], E[:, 0]])
    # points along an open edge only go with their neighbours along it, or the hem creeps up
    keep = ~rim[A] | np.tile(eb, 2)
    A, B_ = A[keep], B_[keep]
    c = np.zeros(n); np.add.at(c, A, 1)
    for _ in range(times):
        S = np.zeros((n, 3)); np.add.at(S, A, P[B_])
        w = k * (where(P) if where else 1.0)
        w = np.broadcast_to(np.asarray(w, float), (n,))[:, None]
        P = np.where(c[:, None] > 0, P * (1 - w) + S / np.maximum(c, 1)[:, None] * w, P)
    set_verts(ob, P)


def waist(top):
    """What holds the shorts up: the waistband, and the seam between the legs where it was sewn. It's the panels that hang and fold."""
    def pin(p):
        seam = max(0.0, 1 - max(abs(p[2]) - .05, 0.0) / .10) * max(0.0, min(1.0, (p[1] - 2.35) / .3))
        return 1.0 if p[1] > top else min(1.0, seam)
    return pin


def crotch(o):
    settle(o, 3)
    settle(o, 10, lambda P: np.clip(1 - (np.abs(P[:, 2]) - .06) / .16, 0, 1) * np.clip((3.3 - P[:, 1]) / .3, 0, 1))


def shorts(J, leglen=1.93):
    # a seat that rounds off between two legs that stand clear of each other
    P = [loft('p', [(0.0, 2.60, 0, .20, .26, .10, .10, 2), (0, 2.74, 0, .38, .46, .34, .34, 2.2), (0, 2.95, 0, .47, .56, .62, .62, 2.5), (0, 3.3, 0, .52, .62, .80, .80, 2.5), (0, 3.7, 0, .50, .54, .76, .76, 2.4), (0, 4.05, 0, .48, .47, .70, .70, 2.3)], n=36)]
    for s in (-1, 1):
        P.append(loft('l', [(0, 3.3, s * .38, .50, .58, .46, .32, 2.3), (.02, 2.7, s * .45, .53, .58, .48, .37, 2.2), (.04, 2.2, s * .49, .53, .54, .50, .37, 2.1), (.05, 1.6, s * .51, .54, .55, .52, .36, 2.1)], side=s, n=28))
    o = remesh(join(P, 'shorts'), .04, 4)
    vol = copy(o, 'vol')
    cut_off(o, (0, 3.92, 0), (0, 1, 0))
    cut_off(o, (0, leglen, 0), (0, -1, 0))
    keep_pre(o)
    col = legroom()
    cloth(o, col, waist(3.62), frames=40, bend=9, tens=15, comp=8, shrink=-.055)
    bpy.data.objects.remove(col)
    crotch(o)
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
                    (.04, 5.13, 0, .66, .65, 1.01, 1.01, 2.3), (.03, 5.35, 0, .57, .60, .91, .91, 2.2), (.02, 5.51, 0, .46, .51, .70, .70, 2.1), (.01, 5.65, 0, .37, .43, .51, .51, 2), (.01, 5.80, 0, .30, .35, .36, .36, 2), (.01, 5.92, 0, .22, .26, .26, .26, 2)], n=44)]
    for s in (-1, 1):
        sh, el = mir(J['sh'], s), mir(J['el'], s)
        P.append(loft('s', [(*lerp(sh, el, .02), .36, .36, .20, .26), (*lerp(sh, el, .16), .44, .44, .31, .36), (*lerp(sh, el, .38), .435, .435, .375, .39), (*lerp(sh, el, sleeve - .05), .41, .41, .395, .40), (*lerp(sh, el, sleeve + .06), .415, .415, .40, .405)], side=s, n=30))
        P.append(ball('p', (0.0, 5.20, s * .79), (.50, .29, .49)))
        P.append(ball('q', lerp(sh, el, .15), (.42, .27, .33)))
    o = remesh(join(P, 'jersey'), .045, 3)
    cut_off(o, (0, hem, 0), (0, -1, 0))
    neckline(o)
    for s in (-1, 1):
        sh, el = mir(J['sh'], s), mir(J['el'], s)
        d = tuple(el[k] - sh[k] for k in range(3))
        ce = lerp(sh, el, sleeve)
        cut_off(o, ce, d, near=lambda p, ce=ce: math.dist(p, ce) < .5)
    keep_pre(o)
    # the yoke lies still on the pads (left free it only crumples there); the rest hangs from it
    cloth(o, col, lambda p: max(0.0, min(1.0, (p[1] - 5.08) / .24)), frames=50, bend=6, tens=14, comp=7, shrink=-.06)
    bpy.data.objects.remove(col)
    settle(o, 2)
    return o


NECK = (5.745, .30)              # how high the neckline is at the sides, and how much it drops toward the front


def neckline(o, high=0.0):
    """Cut the neck open along one clean slope: over the collarbones in front, a little higher behind."""
    cut_off(o, (0, NECK[0] + high, 0), (NECK[1], 1, 0), near=lambda p: p[1] > 5.2 and abs(p[2]) < .75)


def collar(o, n=96, prof=None):
    """A flat ribbed neckband standing on the edge of the jersey's neck hole. Its points come n to a ring, ring by ring along `prof`."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    ring = [v for v in bm.verts if v.is_boundary and v.co.z > 5.35 and abs(v.co.y) < .8]
    P = np.array([tuple(v.co) for v in ring]); bm.free()
    # round by angle about the middle, evened out
    ce = np.array([(P[:, 0].max() + P[:, 0].min()) / 2, 0, 0])
    a = np.arctan2(P[:, 1], P[:, 0] - ce[0]); r = np.hypot(P[:, 1], P[:, 0] - ce[0])
    q = np.argsort(a); a, r, h = a[q], r[q], P[q, 2]
    A = np.arange(720) / 720 * 2 * math.pi - math.pi
    f = lambda v: np.interp(A, np.concatenate([a - 2 * math.pi, a, a + 2 * math.pi]), np.tile(v, 3))
    def soft(v, w=26):
        k = np.exp(-(np.arange(-3 * w, 3 * w + 1) / w) ** 2 / 2); k /= k.sum()
        return np.convolve(np.concatenate([v[-3 * w:], v, v[:3 * w]]), k, 'valid')
    r, h = soft(f(r)), soft(f(h))
    # out from the neck, up (the band leans in with the slope of the neck): tucked under the cloth, over the top, and down inside
    prof = prof or [(.018, -.045), (.028, -.018), (.028, .008), (.021, .036), (.010, .056), (-.004, .066), (-.018, .060), (-.026, .042), (-.026, .006), (-.020, -.045)]
    V, F = [], []
    for k in range(n):
        g = k / n * 720; i = int(g) % 720; t = g - int(g); i2 = (i + 1) % 720
        rr, hh, an = r[i] * (1 - t) + r[i2] * t, h[i] * (1 - t) + h[i2] * t, -math.pi + k / n * 2 * math.pi
        for dx, dy in prof:
            R = rr + dx - dy * .45
            V.append((ce[0] + math.cos(an) * R, math.sin(an) * R, hh + dy))
    m = len(prof)
    for k in range(n):
        k2 = (k + 1) % n
        for j in range(m - 1): F.append((k * m + j, k2 * m + j, k2 * m + j + 1, k * m + j + 1))
    me = bpy.data.meshes.new('collar'); me.from_pydata(V, [], F)
    c = bpy.data.objects.new('collar', me); bpy.context.scene.collection.objects.link(c)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    fix_normals(c)
    return c


NECKROWS = [(0, 5.26, 0, .42, .46, .66, .66), (0, 5.46, 0, .37, .43, .51, .51), (.01, 5.61, 0, .305, .37, .40, .40), (.025, 5.75, 0, .262, .31, .305, .305), (.05, 5.92, 0, .236, .264, .252, .252), (.06, 6.03, 0, .13, .262, .222, .222), (.09, 6.25, 0, .07, .25, .19, .19)]     # (up inside his head it keeps clear of the back of his mouth, and of his cheeks)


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
    for k, x in enumerate((.2, 0, -.2)):
        parts.append(block(x, -.130, .198, .087, .062, .060, .16))
        parts.append(block(x, -.293, .190, .087, .058, .056, .0))
    # the cuff: three flared plates round the outside, a strap, and an open bell
    parts.append(loft('cuff', [(*W(0, -.36, .01), .2, .2, .2, .19, 2.2), (*W(0, -.46, .012), .245, .245, .235, .215, 2.2), (*W(0, -.60, .015), .272, .272, .258, .232, 2.2), (*W(0, -.665, .02), .280, .280, .268, .238, 2.2), (*W(0, -.70, .02), .300, .300, .288, .256, 2.2), (*W(0, -.735, .02), .296, .296, .284, .252, 2.2), (*W(0, -.75, .02), .262, .262, .252, .218, 2.2)], axis_x=X, n=32))
    for k, x in enumerate((.178, 0, -.178)):
        parts.append(block(x, -.545, .245 - abs(x) * .25, .076, .098, .05, -.12))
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


# ------------------------------------------------------------------ arm pads

GUARD = (.80, 1.74)            # from up inside the sleeve to a hand's width short of the glove


def guard(J, along=170, n=120):
    """An arm pad (right arm): a thin sleeve with a hard cup over the point of the elbow, stitched plates above and below it
    on the outside, and two straps across the inside. It's drawn as a height over the skin, so the same function gives the
    fine one and, with a few chosen rings (`along` = where), the light one. Its points come n to a ring.
    The point of the elbow is always at the back of the mesh (-x): that's the way the game bends an arm."""
    sh, el, hd = (np.array(J[k], float) for k in ('sh', 'el', 'hand'))
    rows = [(math.dist(sh, el) * t if not k else UA + FA * t, *r) for k, t, *r in
            ((0, .42, .275, .275, .265, .255), (0, .62, .245, .25, .235, .235), (0, .8, .212, .22, .222, .212), (0, .93, .2, .222, .222, .208),
             (1, .03, .2, .222, .22, .205), (1, .14, .21, .222, .238, .212), (1, .27, .212, .212, .232, .21), (1, .42, .19, .188, .195, .185))]
    T = [r[0] for r in rows]
    st = lambda x, a, b: float(smooth01(x, a, b))
    def height(b, a):
        """Over the skin at b feet down the arm and angle a from the point of the elbow, outside positive."""
        h = .030 - .022 * (1 - st(b, GUARD[0], GUARD[0] + .02)) - .022 * st(b, GUARD[1] - .02, GUARD[1])
        h += .012 * math.exp(-((b - GUARD[1] + .035) / .02) ** 2)                      # a rolled end
        x, y = a * .27, b - UA
        def plate(x0, y0, w, l, up, soft=.035):
            """A pad with rounded corners, its middle at (x0, y0)."""
            qx, qy = abs(x - x0) - w + .06, abs(y - y0) - l + .06
            d = math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - .06
            return up * (1 - st(d, -soft, 0))
        top = plate(.13, -.335, .26, .125, .046) * (1 - .55 * math.exp(-((x - .13) / .013) ** 2))
        bot = plate(.13, .285, .25, .098, .044) * (1 - .55 * max(math.exp(-((x - .055) / .012) ** 2), math.exp(-((x - .205) / .012) ** 2)))
        r = math.hypot(x / 1.06, y)
        cup = .036 * (1 - st(r, .172, .192)) + (.062 * math.sqrt(max(0.0, 1 - (r / .150) ** 2)) if r < .150 else 0) - .016 * math.exp(-((r - .153) / .008) ** 2)
        h += max(top, bot, cup, 0.0)
        # straps
        for c, w in ((-.31, .034), (.285, .032)):
            h += .013 * (1 - st(abs(y - c), w - .008, w)) * st(abs(x - .13), .27, .30)
        return h
    B_ = np.linspace(*GUARD, along) if isinstance(along, int) else np.array(along)
    V = []
    for b in B_:
        k = st(b, UA - .16, UA + .16)
        d = np.array(unit(tuple((1 - k) * (el - sh) / UA + k * (hd - el) / FA)))
        c = sh + (el - sh) * b / UA if b < UA else el + (hd - el) * (b - UA) / FA
        c = c + np.array([.012, 0, 0]) * math.exp(-((b - UA) / .12) ** 2)             # round the corner, not through it
        e1 = np.array([-1.0, 0, 0]); e1 -= d * (e1 @ d); e1 /= np.linalg.norm(e1)
        e2 = np.cross(d, e1); e2 = e2 if e2[2] > 0 else -e2
        rf, rb, ro, ri = (float(np.interp(b, T, [r[j] for r in rows])) for j in range(1, 5))
        for i in range(n):
            a = 2 * math.pi * i / n
            ca, sa = math.cos(a), math.sin(a)
            rx, rz = (rb if ca > 0 else rf), (ro if sa > 0 else ri)
            r = 1 / math.sqrt((ca / rx) ** 2 + (sa / rz) ** 2)
            V.append(tuple(c + (e1 * ca + e2 * sa) * (r + height(b, a if a < math.pi else a - 2 * math.pi))))
    m = len(B_)
    F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m - 1) for i in range(n)]
    o = mesh_ob('guard', [B(v) for v in V], F); fix_normals(o)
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
        guard(J)
        sh = shoe(J); print('shoe', sum(len(o.data.vertices) for o in sh.values()), round(time.time() - t0, 1))
        for s in (1,):
            leg(s).name = 'skin'
            arm(J, s).name = 'skin'
    else:
        bd = under(J)
        h, vol = shorts(J)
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
