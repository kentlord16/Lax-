# Bake soft contact shading (ambient occlusion) into every vertex of the pack: rays from each vertex over the
# hemisphere against the mesh and whatever is worn with it, using Blender's BVH tree.
#   bl/bin/python tools/blender/ao.py -- public/models/player.bin [mesh ...]
import math, os, sys
import bpy  # noqa: F401  (mathutils comes with it)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(__file__))
import clx

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
path, only = args[0], set(args[1:])
meta, meshes = clx.read(path)
M = {m['name']: m for m in meshes}

# what sits next to what when it's worn
WITH = {
    'sk_hi': ['helm_lo', 'shoes_sk_lo'], 'sk_lo': ['helm_lo', 'shoes_sk_lo'],
    'gk_hi': ['helm_gk_lo', 'shoes_gk_lo'], 'gk_lo': ['helm_gk_lo', 'shoes_gk_lo'],
    'helm': ['sk_lo'], 'helm_lo': ['sk_lo'], 'helm_gk': ['gk_lo'], 'helm_gk_lo': ['gk_lo'],
    'shoes_sk': ['sk_lo'], 'shoes_sk_lo': ['sk_lo'], 'shoes_gk': ['gk_lo'], 'shoes_gk_lo': ['gk_lo'],
    'face': ['helm'], 'hair_short': ['helm_lo', 'sk_lo'], 'hair_long': ['helm_lo', 'sk_lo'], 'hair_beard': ['helm_lo', 'sk_lo'],
}
FLOOR = {'prop_bench', 'prop_stool', 'prop_crate', 'prop_table', 'prop_barrel', 'prop_speaker', 'fanA', 'fanB', 'fanC', 'fanAlo', 'fanBlo', 'fanClo'}
# how far shade reaches, in feet
REACH = {'stick': 0.3, 'face': 0.16, 'helm': 0.7, 'helm_lo': 0.7, 'helm_gk': 0.7, 'helm_gk_lo': 0.7}
N = 96


def tris(m, base=0):
    P = [Vector((q[0] / 2048, q[1] / 2048, q[2] / 2048)) for q in m['v']]
    T = [(m['i'][k] + base, m['i'][k + 1] + base, m['i'][k + 2] + base) for k in range(0, len(m['i']), 3)]
    return P, [t for t in T if len(set(t)) == 3]


# cosine-weighted directions about +z
dirs = []
for k in range(N):
    u = (k + 0.5) / N
    r = math.sqrt(u)
    a = k * 2.399963
    dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))

for m in meshes:
    n = m['name']
    if only and n not in only:
        continue
    P, T = tris(m)
    np = len(P)
    for w in WITH.get(n, []):
        if w in M:
            p2, t2 = tris(M[w], len(P))
            P += p2
            T += t2
    if n in FLOOR:
        b = len(P)
        P += [Vector((-60, 0, -60)), Vector((60, 0, -60)), Vector((60, 0, 60)), Vector((-60, 0, 60))]
        T += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    tree = BVHTree.FromPolygons(P, T)
    reach = REACH.get(n, 1.5 if not n.startswith('prop_') else 1.8)
    lo = 1
    for i in range(np):
        q = m['v'][i]
        nn = Vector((q[3], q[4], q[5]))
        if nn.length < 1:
            continue
        nn.normalize()
        t = nn.orthogonal().normalized()
        b = nn.cross(t)
        o = P[i] + nn * 0.012
        occ = 0.0
        for d in dirs:
            v = t * d[0] + b * d[1] + nn * d[2]
            hit = tree.ray_cast(o, v, reach)
            if hit[0] is not None:
                f = 1 - hit[3] / reach
                occ += f * (2 - f)
        ao = 1 - occ / N
        ao = max(0.0, min(1.0, ao)) ** 1.15
        lo = min(lo, ao)
        q[12] = round(255 * ao)
    print(n, np, 'darkest %.2f' % lo)
print('bytes', clx.write(path, meta, meshes))
