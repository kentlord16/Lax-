# The people in the stands -> public/models/crowd.bin.
#   bl/bin/python tools/blender/crowd.py -- public/models/crowd.bin
# Each is sculpted as a handful of soft solids (sdf.py) stood with his arms out, thinned to a few hundred points, then
# bent on a little skeleton into two pictures of the same mesh: sat on the bleachers, and up with his arms in the air.
# The game slides every fan between the two on the card (src/game/crowd3.ts).
# Local frame: x toward the rink, y up from the deck he's stood on, z to his right. Units are the game's (1.2 to a foot).
# File: 'CRWD', then gzip of: u32 header length, JSON header, then per mesh 24 byte planes (see write) and its indices.
import gzip, json, math, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from skimage.measure import marching_cubes
from sdf import ell, cap, su, ss, box
from shape import B, G

# what a point is: his top, skin, trousers, hair or hat, the other colour (scarf, foam finger), shoes, the sign's face, eyes and mouth, beard
TOP, SKIN, LEGS, HAIR, ACC, SHOE, SIGN, EYE, BEARD = range(9)
# where a jersey's stripes go: heights across the chest, and how far out along the sleeves
CHEST, CUFF = (4.34, 4.72), (1.2, 1.4)

# ---------------------------------------------------------------- the skeleton, arms out
REST = {
    'pel': (0, 3.25, 0), 'chest': (0, 4.55, 0), 'neck': (0.0, 5.42, 0), 'top': (0.06, 6.7, 0),
    'shR': (0, 5.0, 0.72), 'elR': (0, 4.72, 1.86), 'wrR': (0, 4.46, 2.9), 'haR': (0, 4.38, 3.22),
    'hipR': (0, 3.1, 0.34), 'knR': (0.05, 1.72, 0.4), 'anR': (0, 0.36, 0.44), 'toR': (0.62, 0.12, 0.5),
}
# (from, to, the bone it hangs off)
BONES = [('pel', 'chest', None), ('chest', 'neck', 0), ('neck', 'top', 1)]
for _s in 'RL':
    _k = len(BONES)
    BONES += [('sh' + _s, 'el' + _s, None), ('el' + _s, 'wr' + _s, _k), ('wr' + _s, 'ha' + _s, _k + 1),
              ('hip' + _s, 'kn' + _s, None), ('kn' + _s, 'an' + _s, _k + 3), ('an' + _s, 'to' + _s, _k + 4)]
IDX = {(a, b): k for k, (a, b, _) in enumerate(BONES)}


def both(j):
    """The left side, mirrored from the right wherever it isn't given."""
    out = {}
    for k, p in j.items():
        out[k] = p
        if k[-1] == 'R' and k[:-1] + 'L' not in j:
            out[k[:-1] + 'L'] = (p[0], p[1], -p[2])
    return out


REST = both(REST)

SEAT = {'pel': (-0.95, 1.95, 0), 'hipR': (-0.9, 1.82, 0.36), 'knR': (0.42, 1.98, 0.5), 'anR': (0.36, 0.5, 0.52), 'toR': (0.98, 0.14, 0.62)}
STAND = {'pel': (-0.05, 3.25, 0), 'hipR': (-0.05, 3.1, 0.34), 'knR': (0.08, 1.72, 0.46), 'anR': (-0.02, 0.36, 0.54), 'toR': (0.58, 0.12, 0.66)}


def sat(lean, **kw):
    """Sat down, leaning `lean` forward from the hips."""
    c, s = math.cos(lean), math.sin(lean)
    P = SEAT['pel']
    up = lambda d: (P[0] + s * d, P[1] + c * d, 0)
    n = up(2.17)
    q = up(1.75)
    j = dict(SEAT, chest=up(1.3), neck=n, top=(n[0] + 0.2 + s * 0.4, n[1] + 1.27, 0), shR=(q[0], q[1], 0.72))
    j.update(kw)
    return both(j)


def stood(**kw):
    P = STAND['pel']
    j = dict(STAND, chest=(P[0] - 0.02, 4.56, 0), neck=(P[0] - 0.06, 5.43, 0), top=(-0.03, 6.72, 0), shR=(P[0] - 0.05, 5.05, 0.72))
    j.update(kw)
    return both(j)


FANS = {
    # hoodie, forearms on his knees; both fists up
    'A': dict(kind='hood', hair='crop',
              sit=sat(0.5, elR=(0.12, 2.62, 0.82), wrR=(0.86, 2.3, 0.3), haR=(1.1, 2.16, 0.16)),
              up=stood(elR=(0.12, 5.86, 1.38), wrR=(0.2, 6.86, 1.56), haR=(0.22, 7.18, 1.58))),
    # parka, beanie and scarf, hands in his lap; one fist up, the other on its way
    'B': dict(kind='parka', hair='beanie',
              sit=sat(0.12, elR=(-0.55, 2.6, 1.02), wrR=(0.2, 2.42, 0.5), haR=(0.42, 2.34, 0.3)),
              up=stood(elR=(0.1, 5.9, 1.26), wrR=(0.16, 6.92, 1.12), haR=(0.18, 7.24, 1.08), elL=(0.5, 4.3, -1.22), wrL=(1.16, 5.02, -1.06), haL=(1.34, 5.28, -1.0))),
    # long hair and a jersey, chin on her hands; clapping over her head
    'C': dict(kind='jersey', hair='long', thin=0.9,
              sit=sat(0.42, elR=(0.24, 2.66, 0.6), wrR=(0.66, 3.44, 0.26), haR=(0.7, 3.7, 0.18)),
              up=stood(elR=(0.16, 5.9, 1.16), wrR=(0.36, 6.94, 0.52), haR=(0.4, 7.2, 0.24))),
    # a big fella in a cap with a beard, arms folded; arms spread wide
    'D': dict(kind='jersey', hair='cap', beard=1, thin=1.18,
              sit=sat(-0.06, elR=(-0.42, 2.9, 1.12), wrR=(0.32, 3.12, 0.2), haR=(0.36, 3.2, -0.14), elL=(-0.42, 2.84, -1.12), wrL=(0.4, 2.98, -0.2), haL=(0.5, 3.0, 0.14)),
              up=stood(elR=(0.2, 5.5, 1.76), wrR=(0.34, 6.4, 2.16), haR=(0.36, 6.7, 2.28))),
    # foam finger on his right hand, cap on backwards: stood up by his shoulder while he's sat, over his head when he isn't
    'E': dict(kind='tee', hair='back', finger=1,
              sit=sat(0.2, elR=(-0.02, 2.62, 1.14), wrR=(0.52, 3.46, 1.2), haR=(0.6, 3.77, 1.2), elL=(-0.1, 2.56, -0.94), wrL=(0.62, 2.32, -0.54), haL=(0.86, 2.24, -0.46)),
              up=stood(elR=(0.1, 5.96, 1.1), wrR=(0.14, 7.0, 1.06), haR=(0.16, 7.34, 1.05), elL=(0.4, 4.42, -1.44), wrL=(0.98, 5.2, -1.62), haL=(1.12, 5.48, -1.66))),
    # a sign stood on the knees, for the floor to read; held up over the head in two hands
    'F': dict(kind='hood', hair='pony', sign=1, thin=0.94,
              sit=sat(0.02, elR=(-0.34, 2.66, 1.16), wrR=(0.42, 2.7, 1.42), haR=(0.7, 2.76, 1.42)),
              up=stood(elR=(0.24, 5.74, 1.26), wrR=(0.36, 6.78, 1.14), haR=(0.38, 7.1, 1.12))),
}

# points to spend on each part, for the front rows and for the back
NEAR = {'top': 132, 'legs': 76, 'head': 60, 'hair': 44, 'hand': 12, 'shoe': 14, 'acc': 30}
FAR = {'top': 44, 'legs': 26, 'head': 18, 'hair': 14, 'hand': 5, 'shoe': 6, 'acc': 12}


# ---------------------------------------------------------------- sculpting

def rcap(x, y, z, a, b, ra, rb):
    """A limb: a capsule that changes girth on the way down."""
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / (ab @ ab), 0, 1)
    return np.sqrt((x - a[0] - ab[0] * t) ** 2 + (y - a[1] - ab[1] * t) ** 2 + (z - a[2] - ab[2] * t) ** 2) - (ra + (rb - ra) * t)


def mid(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def parts(f):
    """{name: (zone, distance function, low corner, high corner, budget key)} for one fan."""
    J = REST
    th = f.get('thin', 1.0)
    kind = f['kind']
    long_ = kind in ('hood', 'parka')
    puff = {'parka': 0.07, 'hood': 0.035}.get(kind, 0.0)
    P = {}

    def torso(x, y, z):
        zz = np.abs(z)
        d = ell(x, y, z, (0.0, 4.72, 0), (0.46 * th + puff, 0.86, 0.76 * th + puff))
        d = su(d, ell(x, y, z, (0.05, 3.72, 0), ((0.47 if th > 1.1 else 0.41) * th + puff, 0.74, 0.62 * th + puff)), 0.34)
        # the shoulders, and the hang of the hem
        d = su(d, rcap(x, y, zz, (0, 5.08, 0.2), J['shR'], 0.3, 0.27 + puff), 0.22)
        d = su(d, box(x, y, z, (0.02, 3.2, 0), (0.42 * th + puff, 0.22, 0.6 * th + puff), 0.2), 0.16)
        end = J['wrR'] if long_ else mid(J['shR'], J['elR'], 0.78)
        ra = 0.28 * th + puff
        if long_:
            arm = su(rcap(x, y, zz, J['shR'], J['elR'], ra, 0.225 * th + puff), rcap(x, y, zz, J['elR'], end, 0.225 * th + puff, 0.17 + puff), 0.08)
        else:
            # a short sleeve, cut square
            arm = np.maximum(rcap(x, y, zz, J['shR'], J['elR'], ra, 0.29 * th), zz - end[2] + (y - end[1]) * 0.24)
        d = su(d, arm, 0.2)
        d = ss(d, ell(x, y, z, (0.05, 5.62, 0), (0.24, 0.3, 0.26)), 0.05)
        if kind == 'hood':
            # the hood hanging down his back
            d = su(d, ell(x, y, z, (-0.42, 5.12, 0), (0.24, 0.36, 0.42)), 0.12)
        return d
    P['top'] = (TOP, torso, (-1.0, 2.8, -3.35), (0.9, 5.8, 3.35), 'top')

    def legs(x, y, z):
        zz = np.abs(z)
        d = ell(x, y, z, (-0.02, 3.18, 0), (0.42 * th, 0.42, 0.56 * th))
        d = su(d, rcap(x, y, zz, J['hipR'], J['knR'], 0.36 * th, 0.25), 0.14)
        return su(d, rcap(x, y, zz, J['knR'], (0, 0.42, 0.44), 0.25, 0.2), 0.1)
    P['legs'] = (LEGS, legs, (-0.8, 0.1, -1.1), (0.8, 3.8, 1.1), 'legs')

    H = (0.08, 6.04, 0)

    def head(x, y, z):
        zz = np.abs(z)
        d = ell(x, y, z, H, (0.38, 0.45, 0.33))
        d = su(d, ell(x, y, z, (0.17, 5.78, 0), (0.24, 0.24, 0.23)), 0.14)          # jaw
        d = su(d, ell(x, y, zz, (0.47, 5.99, 0.0), (0.09, 0.13, 0.055)), 0.05)      # nose
        d = ss(d, ell(x, y, zz, (0.47, 6.12, 0.15), (0.1, 0.065, 0.1)), 0.06)       # eye sockets
        d = su(d, ell(x, y, zz, (0.02, 6.02, 0.34), (0.08, 0.13, 0.05)), 0.03)      # ears
        return su(d, cap(x, y, z, (0.0, 5.75, 0), (-0.02, 5.2, 0), 0.19), 0.08)
    P['head'] = (SKIN, head, (-0.7, 4.9, -0.7), (0.9, 6.8, 0.7), 'head')

    hair = f['hair']

    def crown(x, y, z, g=0.05):
        return ell(x, y, z, (H[0] - 0.04, H[1] + 0.05, 0), (0.41 + g, 0.47 + g, 0.36 + g))

    def hairs(x, y, z):
        if hair == 'crop':
            return np.maximum(crown(x, y, z, 0.03), -(y - 6.2 + (x - 0.1) * -0.62))
        if hair == 'beanie':
            d = np.maximum(crown(x, y, z, 0.07), 6.18 - y)
            d = su(d, np.maximum(np.maximum(crown(x, y, z, 0.12), 6.16 - y), y - 6.36), 0.03)
            return su(d, ell(x, y, z, (0.0, 6.74, 0), (0.15, 0.14, 0.15)), 0.03)
        if hair in ('cap', 'back'):
            s = 1 if hair == 'cap' else -1
            d = np.maximum(crown(x, y, z, 0.055), 6.2 - y)
            brim = np.maximum(ell(x, y, z, (H[0] + s * 0.42, 6.23, 0), (0.44, 0.06, 0.33)), -(s * (x - H[0]) - 0.1))
            return su(d, brim, 0.03)
        if hair == 'long':
            d = np.maximum(crown(x, y, z, 0.06), -(y - 6.16 + (x - 0.1) * -1.1))
            return su(d, ell(x, y, z, (-0.2, 5.62, 0), (0.24, 0.74, 0.38)), 0.12)
        # pulled back into a tail
        d = np.maximum(crown(x, y, z, 0.035), -(y - 6.18 + (x - 0.1) * -0.9))
        return su(d, rcap(x, y, z, (-0.42, 6.26, 0), (-0.72, 5.5, 0), 0.15, 0.07), 0.05)
    P['hair'] = (HAIR, hairs, (-1.1, 4.6, -0.8), (1.1, 7.0, 0.8), 'hair')
    if f.get('beard'):
        P['beard'] = (BEARD, lambda x, y, z: np.maximum(ell(x, y, z, (0.2, 5.76, 0), (0.29, 0.29, 0.28)), np.maximum(y - 5.93, 0.02 - x)), (-0.3, 5.3, -0.5), (0.7, 6.1, 0.5), 'acc')

    for s, n in ((1, 'R'), (-1, 'L')):
        w, h = J['wr' + n], J['ha' + n]
        if not long_:
            # bare from the sleeve down
            e, sh = J['el' + n], J['sh' + n]
            P['arm' + n] = (SKIN, lambda x, y, z, e=e, w=w, sh=sh: su(rcap(x, y, z, mid(sh, e, 0.55), e, 0.18, 0.155), rcap(x, y, z, e, w, 0.155, 0.11), 0.05),
                            (-0.5, 4.0, min(s * 1.0, s * 3.2)), (0.5, 5.3, max(s * 1.0, s * 3.2)), 'hand')
        if f.get('finger') and n == 'R':
            def foam(x, y, z):
                d = box(x, y, z, (0, 4.3, 3.36), (0.17, 0.42, 0.42), 0.16)
                d = su(d, box(x, y, z, (0, 4.38, 4.2), (0.15, 0.17, 0.66), 0.13), 0.06)
                return su(d, box(x, y, z, (0, 4.8, 3.36), (0.14, 0.24, 0.15), 0.1), 0.05)
            P['foam'] = (ACC, foam, (-0.4, 3.7, 2.7), (0.4, 5.3, 5.1), 'acc')
        else:
            P['hand' + n] = (SKIN, lambda x, y, z, h=h, s=s: su(ell(x, y, z, h, (0.1, 0.17, 0.25)), ell(x, y, z, (h[0] + 0.12, h[1] + 0.05, h[2] - s * 0.07), (0.1, 0.07, 0.1)), 0.04),
                             (-0.4, 4.0, h[2] - 0.5), (0.5, 4.8, h[2] + 0.5), 'hand')
        a, t = J['an' + n], J['to' + n]
        P['shoe' + n] = (SHOE, lambda x, y, z, a=a, t=t: np.maximum(su(rcap(x, y, z, (a[0] - 0.08, 0.2, a[2]), (t[0] - 0.05, 0.17, t[2]), 0.2, 0.17), rcap(x, y, z, a, (a[0], 0.6, a[2]), 0.17, 0.18), 0.1), 0.02 - y),
                         (-0.5, -0.1, a[2] - 0.5), (1.1, 0.9, a[2] + 0.6), 'shoe')
    if kind == 'parka':
        # a scarf in his crew's colour, one end down the front
        def scarf(x, y, z):
            q = np.sqrt((x / 0.42) ** 2 + (z / 0.44) ** 2)
            ring = np.sqrt(((q - 0.86) * 0.42) ** 2 + ((y - 5.5) * 0.72) ** 2) - 0.13
            return su(ring, box(x, y, z, (0.5, 4.86, 0.16), (0.07, 0.62, 0.15), 0.06), 0.06)
        P['scarf'] = (ACC, scarf, (-0.8, 4.0, -0.8), (0.9, 5.9, 0.8), 'acc')
    return P


def surface(d, lo, hi, h):
    # (off the round numbers, so no flat cut lands exactly on the grid)
    lo = [q - h * k for q, k in zip(lo, (0.37, 0.41, 0.31))]
    ax = [lo[k] + np.arange(int(math.ceil((hi[k] - lo[k]) / h)) + 1) * h for k in range(3)]
    v, f, _, _ = marching_cubes(d(*np.meshgrid(*ax, indexing='ij')), 0.0, spacing=(h,) * 3)
    return v + np.array(lo), f


def grad(d, p):
    e = 0.02
    o = []
    for k in range(3):
        q = [p[:, 0].copy(), p[:, 1].copy(), p[:, 2].copy()]
        q[k] += e
        a = d(*q)
        q[k] -= 2 * e
        o.append(a - d(*q))
    n = np.stack(o, 1)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)


def thin(v, f, want, cuts=()):
    """Down to about `want` points, keeping the shape, then cut along each (point, normal)."""
    me = bpy.data.meshes.new('t')
    me.from_pydata([B(p) for p in v], [], [tuple(int(i) for i in t) for t in f])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.002)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=0.002)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('t', me)
    bpy.context.scene.collection.objects.link(ob)
    if len(me.vertices) > want:
        m = ob.modifiers.new('d', 'DECIMATE')
        m.ratio = want / len(me.vertices)
    e = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new()
    bm.from_mesh(e)
    for co, no in cuts:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=B(co), plane_no=B(no))
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.index_update()
    V = np.array([G(q.co) for q in bm.verts])
    F = [[q.index for q in t.verts] for t in bm.faces]
    bm.free()
    bpy.data.objects.remove(ob)
    return V, F


# ---------------------------------------------------------------- bending

def arc(a, b):
    """The shortest turn that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), float(a @ b)
    if c < -0.9999:
        return np.diag([-1.0, 1.0, -1.0])
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def pose(V, W, J):
    """Every point carried by the bones that own it."""
    out, M, R = np.zeros_like(V), np.zeros((len(V), 3, 3)), []
    for k, (a, b, up) in enumerate(BONES):
        base = R[up] if up is not None else np.eye(3)
        r = arc(base @ (np.array(REST[b]) - np.array(REST[a])), np.array(J[b], float) - np.array(J[a], float)) @ base
        R.append(r)
        w = W[:, k]
        out += w[:, None] * ((V - np.array(REST[a])) @ r.T + np.array(J[a]))
        M += w[:, None, None] * r
    return out, M


def own(V, only=None):
    """Who carries each point: the nearest bones on his side, shared near the joints."""
    d = np.zeros((len(V), len(BONES)))
    for k, (a, b, _) in enumerate(BONES):
        A, Q = np.array(REST[a]), np.array(REST[b])
        ab = Q - A
        t = np.clip(((V - A) @ ab) / (ab @ ab), 0, 1)
        r = np.linalg.norm(V - A - t[:, None] * ab, axis=1)
        if a[-1] == 'R': r = np.where(V[:, 2] < -0.02, 9, r)
        if a[-1] == 'L': r = np.where(V[:, 2] > 0.02, 9, r)
        # the trunk is fat: its bone counts from nearer its skin
        if a in ('pel', 'chest'): r = np.maximum(r - 0.42, 0.04)
        if a == 'neck': r = np.maximum(r - 0.2, 0.03)
        if a[:3] == 'hip': r = np.maximum(r - 0.12, 0.04)
        if only is not None and k not in only: r = np.full(len(V), 99.0)
        d[:, k] = r
    w = 1 / (d + 0.05) ** 5
    return w / w.sum(1, keepdims=True)


NECK = IDX['neck', 'top']
RIGID = {'head': [NECK, IDX['chest', 'neck']], 'hair': [NECK], 'beard': [NECK], 'scarf': [IDX['chest', 'neck']], 'foam': [IDX['wrR', 'haR']],
         'handR': [IDX['wrR', 'haR']], 'handL': [IDX['wrL', 'haL']], 'shoeR': [IDX['anR', 'toR']], 'shoeL': [IDX['anL', 'toL']]}


class Mesh:
    """One fan at one distance: points, normals and shade for both pictures; zone, how much the head turns it, u, v."""
    def __init__(self, name, piv):
        self.name, self.piv = name, piv
        self.p, self.n, self.q, self.i = ([], []), ([], []), [], []


def fan(k, want):
    f = FANS[k]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P = parts(f)
    J = (f['sit'], f['up'])
    m = Mesh(k + ('' if want is NEAR else '-'), [round(x, 3) for j in J for x in j['neck'][:2]])
    for nm, (zone, d, lo, hi, key) in P.items():
        v, t = surface(d, lo, hi, 0.05 if key in ('top', 'legs') else 0.032)
        band = f['kind'] == 'jersey' and nm == 'top' and want is NEAR
        V, F = thin(v, t, want[key], [((0, y, 0), (0, 1, 0)) for y in CHEST] + [((0, 0, s * z), (0, 0, 1)) for s in (1, -1) for z in CUFF] if band else ())
        N = grad(d, V)
        # throw away what's buried in the next piece
        deep = np.zeros(len(V), bool)
        for n2, q in P.items():
            if n2 != nm: deep |= q[1](V[:, 0], V[:, 1], V[:, 2]) < (-0.015 if n2 == 'hair' else -0.07)
        F = [q for q in F if not (deep[q[0]] and deep[q[1]] and deep[q[2]])]
        # facing out
        F = [q if np.dot(np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]), N[q[0]] + N[q[1]] + N[q[2]]) > 0 else [q[0], q[2], q[1]] for q in F]
        # the stripes are the other colour: points on the edge of one are there twice, once in each
        zf = [zone] * len(F)
        if band:
            for a, q in enumerate(F):
                c = V[q].mean(0)
                if abs(c[2]) < CUFF[0] and CHEST[0] < c[1] < CHEST[1] or CUFF[0] < abs(c[2]) < CUFF[1]: zf[a] = ACC
        used = sorted({(i, z) for q, z in zip(F, zf) for i in q})
        re = {i: len(m.q) + n for n, i in enumerate(used)}
        F = [[(i, z) for i in q] for q, z in zip(F, zf)]
        zs = [z for _, z in used]
        used = [i for i, _ in used]
        V, N = V[used], N[used]
        W = own(V, RIGID.get(nm))
        for side in (0, 1):
            p, M = pose(V, W, J[side])
            n = np.einsum('nij,nj->ni', M, N)
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
            m.p[side].extend(p.tolist())
            m.n[side].extend(n.tolist())
        m.q += [(z, float(w), 0, 0) for z, w in zip(zs, W[:, NECK])]
        m.i += [re[i] for q in F for i in q]
    features(m, J, want is NEAR)
    if f.get('sign'):
        # a board between the hands: stood on the knees leaning back a bit, then over the head face out
        hw, hh = 1.42, 0.86
        n0 = len(m.q)
        for side, (c, tilt) in enumerate((((0.72, 2.96, 0), 0.42), ((0.44, 7.86, 0), 0.08))):
            U, X = np.array([-math.sin(tilt), math.cos(tilt), 0]), np.array([math.cos(tilt), math.sin(tilt), 0])
            for face in (1, -1):
                for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
                    m.p[side].append((np.array(c) + np.array([0, 0, a * hw]) + U * b * hh + X * 0.05 * face).tolist())
                    m.n[side].append((X * face).tolist())
        # read from the rink his right hand is on the left
        for face in (1, -1):
            for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1)): m.q.append((SIGN if face > 0 else ACC, 0, (1 - a) // 2, (1 - b) // 2))
        m.i += [n0, n0 + 2, n0 + 1, n0, n0 + 3, n0 + 2, n0 + 4, n0 + 5, n0 + 6, n0 + 4, n0 + 6, n0 + 7]
    return m


def features(m, J, near):
    """Eyes under a pair of brows, and a mouth: shut when he's sat, wide open when he's up. (From across the floor, two eyes.)"""
    flat = lambda y, z: 0.08 + 0.38 * math.sqrt(max(0.0, 1 - ((y - 6.04) / 0.45) ** 2 - (z / 0.33) ** 2))
    SIX = ((0, -1), (0.8, -0.55), (0.8, 0.55), (0, 1), (-0.8, 0.55), (-0.8, -0.55))
    bits = []
    for s in (1, -1):
        bits.append((SIX if near else ((1, -1), (1, 1), (-1, 1), (-1, -1)), ((6.1, 0.135 * s, 0.062, 0.05),) * 2, 0.035))
        # (the outside end sits lower; up go the brows with the rest of him)
        if near: bits.append((((1, -1), (1, 1), (-1, 1), (-1, -1)), ((6.205, 0.14 * s, 0.014, 0.078), (6.235, 0.14 * s, 0.014, 0.078)), 0.05))
    if near: bits.append((SIX, ((5.79, 0, 0.012, 0.1), (5.79, 0, 0.1, 0.085)), 0.075))
    for ring, at, out in bits:
        n0 = len(m.q)
        for side in (0, 1):
            y, z, h, w = at[side]
            drop = 0.2 if len(ring) == 4 and near else 0
            V = np.array([(flat(y, z) + out, y + a * h - drop * max(0.0, b * (1 if z > 0 else -1)) * w, z + b * w) for a, b in ring])
            W = np.zeros((len(ring), len(BONES)))
            W[:, NECK] = 1
            p, M = pose(V, W, J[side])
            m.p[side].extend(p.tolist())
            m.n[side].extend((M @ np.array([1.0, 0.1, 0])).tolist())
        m.q += [(EYE, 1.0, 0, 0)] * len(ring)
        for k in range(1, len(ring) - 1): m.i += [n0, n0 + k, n0 + k + 1]


def shade(m, N=64, reach=1.6):
    """Soft contact shade for both pictures: rays off every point against the fan himself and the deck."""
    dirs = []
    for k in range(N):
        u, a = (k + 0.5) / N, k * 2.399963
        dirs.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))
    T = [tuple(m.i[k:k + 3]) for k in range(0, len(m.i), 3)]
    m.ao = []
    for p, n in zip(m.p, m.n):
        b = len(p)
        tree = BVHTree.FromPolygons([Vector(q) for q in p] + [Vector((-60, 0, -60)), Vector((60, 0, -60)), Vector((60, 0, 60)), Vector((-60, 0, 60))], T + [(b, b + 1, b + 2), (b, b + 2, b + 3)])
        ao = []
        for q, nn in zip(p, n):
            nn = Vector(nn)
            t = nn.orthogonal().normalized()
            s = nn.cross(t)
            o = Vector(q) + nn * 0.02
            occ = 0.0
            for d in dirs:
                hit = tree.ray_cast(o, t * d[0] + s * d[1] + nn * d[2], reach)
                if hit[0] is not None:
                    g = 1 - hit[3] / reach
                    occ += g * (2 - g)
            ao.append(max(0.0, min(1.0, 1 - occ / N)))
        m.ao.append(ao)


def flag():
    """A big flag on a pole, flying along z: head weight and u say how far out from the pole a point is."""
    m = Mesh('flag', [0, 0, 0, 0])
    def quad(pts, n, z, us=(0, 0, 0, 0)):
        o = len(m.q)
        for p, u in zip(pts, us):
            for s in (0, 1):
                m.p[s].append(list(p))
                m.n[s].append(list(n))
            m.q.append((z, 0, u, 0))
        m.i.extend([o, o + 1, o + 2, o, o + 2, o + 3])
    r = 0.07
    for a in range(5):
        t0, t1 = a * math.tau / 5, (a + 1) * math.tau / 5
        c = lambda t, y: (r * math.cos(t), y, r * math.sin(t))
        g = (t0 + t1) / 2
        quad((c(t0, 0), c(t0, 7.9), c(t1, 7.9), c(t1, 0)), (math.cos(g), 0, math.sin(g)), SHOE)
    # three bands of cloth, the middle one in the other colour
    nx = 9
    for band in range(3):
        y1 = 7.8 - band * 0.95
        for a in range(nx):
            z0, z1 = a / nx, (a + 1) / nx
            quad(((0, y1, z0 * 4.4), (0, y1 - 0.95, z0 * 4.4), (0, y1 - 0.95, z1 * 4.4), (0, y1, z1 * 4.4)), (1, 0, 0), ACC if band == 1 else TOP, (z0, z0, z1, z1))
    m.ao = ([1.0] * len(m.q), [1.0] * len(m.q))
    return m


def write(path, meshes):
    """Each point is 24 bytes on the card, stored here plane by plane: where he is sat and stood (i16 x3 /2048 each),
    the normal of each (i8 x3), zone, head weight, u, v, shade sat, shade stood."""
    out = bytearray()
    for m in meshes:
        rec = bytearray()
        for k, q in enumerate(m.q):
            for s in (0, 1): rec += struct.pack('<3h', *(max(-32767, min(32767, round(x * 2048))) for x in m.p[s][k]))
            for s in (0, 1): rec += struct.pack('<3b', *(max(-127, min(127, round(x * 127))) for x in m.n[s][k]))
            rec += struct.pack('<6B', q[0], round(q[1] * 255), round(q[2] * 255), round(q[3] * 255), round(m.ao[0][k] * 255), round(m.ao[1][k] * 255))
        for c in range(24): out += rec[c::24]
        out += bytes(q & 255 for q in m.i) + bytes(q >> 8 for q in m.i)
    mj = json.dumps([{'name': m.name, 'nv': len(m.q), 'ni': len(m.i), 'piv': m.piv} for m in meshes], separators=(',', ':')).encode()
    z = gzip.compress(struct.pack('<I', len(mj)) + mj + bytes(out), 9, mtime=0)
    open(path, 'wb').write(b'CRWD' + z)
    print(len(meshes), 'meshes', sum(len(m.q) for m in meshes), 'points', len(z) + 4, 'bytes')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    out = []
    for k in FANS:
        for want in (NEAR, FAR):
            m = fan(k, want)
            shade(m)
            print(m.name, len(m.q), 'points', len(m.i) // 3, 'tris')
            out.append(m)
    out.append(flag())
    write(args[0], out)
