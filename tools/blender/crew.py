# Turns the sculpts (skater.py, goalie.py, lids.py) into the game's players: light meshes in three detail levels,
# weighted to the game's bones, and one normal + shade map per kind of player baked from the sculpts.
#   python crew.py -- sculpt <work dir> [sk|gk]      simulate the cloth and save the sculpts (a minute each)
#   python crew.py -- lid <work dir> [sk|gk]         only the helmet's been cut again: put it into the sculpts that are there (seconds)
#   python crew.py -- game <work dir> [sk|gk]        light meshes, unwrap, bake (about a minute each)
#   python crew.py -- again <work dir> [sk|gk]       weights only, from the last bake (seconds)
#   python crew.py -- extras <work dir>              sticks
#   (python heads.py -- build <work dir>/mesh_h0.npz 0 4, and 1 2 3: bare heads and what goes on them)
#   python crew.py -- pack <work dir> <out.bin>      write the game's file
import json, math, os, struct, sys, time
from collections import Counter
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from shape import *
import skater, lids

BONES = ['pel', 'spine', 'head', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'uarmL', 'uarmR', 'farmL', 'farmR', 'handL', 'handR', 'stick',
         'capL', 'capR', 'slvL', 'slvR',   # the shoulder of the jersey (halfway round to the arm) and its sleeve
         'cufL', 'cufR']                   # the cuff of a glove: it goes the way the forearm goes, but round with the hand
BI = {n: i for i, n in enumerate(BONES)}
# palette slots (the renderer fills these per player)
SKIN, JER, TRIM, SHORTS, SOCK, SHOE, SOLE, GLOVE, HELM, CAGE, PAD, DARK, LACE, PLATE = range(14)
ARMC, THIRD, HAIR, EYE, IRIS, BROW, LIPS, BLACK, HEAD, STRING, SHAFT, TAPE = range(14, 26)
# what the shader paints on a part: 0 flat colour, then designs in (a, b) coordinates
FLAT, FRONT, BACK, SLEEVE, LEGS, SOCKS, LID, ARM = range(8)
MAP = 1024


def code(zone, part=0):
    return zone | part << 5


def paint(ob, c):
    """Give a mesh one zone/part code (kept in the material slot so it survives decimation and joins)."""
    ob['code'] = c
    ob.data.materials.clear()
    while len(ob.data.materials) <= 0: ob.data.materials.append(None)
    at = ob.data.attributes.get('code') or ob.data.attributes.new('code', 'INT', 'FACE')
    at.data.foreach_set('value', [c] * len(ob.data.polygons))
    return ob


def codes(ob):
    a = np.empty(len(ob.data.polygons), 'i')
    ob.data.attributes['code'].data.foreach_get('value', a)
    return a


# ------------------------------------------------------------------ stage 1: sculpts

def sculpt(work, kind):
    fresh()
    if kind == 'gk':
        import goalie
        hi = goalie.build()
    else:
        J = skater.joints()
        bd = skater.under(J)
        sh, vol = skater.shorts(J)
        je = skater.jersey(J, bd, vol)
        co = skater.collar(je)
        bpy.data.objects.remove(vol); bpy.data.objects.remove(bd)
        hi = {'jersey': je, 'shorts': sh, 'collar': co, 'leg': skater.leg(1), 'arm': skater.arm(J, 1), 'glove': skater.glove(J), 'guard': skater.guard(J)}
        for k, o in skater.shoe(J).items(): hi['shoe_' + k] = o
        hi['neck'] = loft('neck', skater.NECKROWS, n=28)
        ob, li, _ = lids.helmet()
        hi['shell'], hi['liner'] = ob, li
    for k, o in hi.items(): o.name = 'hi_' + k
    bpy.ops.wm.save_as_mainfile(filepath=f'{work}/hi_{kind}.blend')
    print(kind, {k: len(o.data.vertices) for k, o in hi.items()})


def lid(work, kind):
    bpy.ops.wm.open_mainfile(filepath=f'{work}/hi_{kind}.blend')
    for k in ('shell', 'liner'): bpy.data.objects.remove(bpy.data.objects['hi_' + k])
    ob, li, _ = (lids.helmet if kind == 'sk' else lids.mask)()
    ob.name, li.name = 'hi_shell', 'hi_liner'
    bpy.ops.wm.save_as_mainfile(filepath=f'{work}/hi_{kind}.blend')
    print(kind, 'lid', len(ob.data.vertices))


# ------------------------------------------------------------------ stage 2: game meshes

def unwrap_split(ob, plane_x, near=None):
    """Cut a garment into front and back along x = const and unwrap each half flat, like a pattern."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    pc, pn = B((plane_x, 0, 0)), Vector((1, 0, 0))
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=pc, plane_no=pn, dist=.004)
    for e in bm.edges:
        e.seam = all(abs(v.co.x - plane_x) < .0045 for v in e.verts)
    bmesh.ops.dissolve_degenerate(bm, dist=.002, edges=bm.edges[:])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(ob.data); bm.free()
    uvs(ob)
    only(ob)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.001)
    bpy.ops.object.mode_set(mode='OBJECT')


def uvs(ob):
    if not ob.data.uv_layers: ob.data.uv_layers.new(name='uv')
    ob.data.uv_layers.active_index = 0


def unwrap_smart(ob, ang=60):
    uvs(ob); only(ob)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(ang), island_margin=.002)
    bpy.ops.object.mode_set(mode='OBJECT')


def unwrap_lid(ob, f):
    """A shell's outside (where f is nought) in one piece, so no seam runs through what's drawn on it, and none opens up when it's thinned.
    Its rims and whatever's inside go as they come."""
    me = ob.data; n = len(me.polygons)
    P, N = faces(me)
    P -= np.array(lids.HC)[:, None]
    g = [f(*(P + d[:, None])) - f(*(P - d[:, None])) for d in np.eye(3) * 1e-3]
    out = (f(*P) > -.02) & (sum(N[k] * g[k] for k in range(3)) > .2 * np.sqrt(sum(q * q for q in g)))
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    # (only what hangs together: the rest of it would come loose)
    left, best = set(np.nonzero(out)[0].tolist()), []
    while left:
        st, got = [left.pop()], []
        while st:
            i = st.pop(); got.append(i)
            for e in bm.faces[i].edges:
                for q in e.link_faces:
                    if q.index in left: left.discard(q.index); st.append(q.index)
        best = max(best, got, key=len)
    out[:] = False; out[best] = True
    for e in bm.edges: e.seam = len({bool(out[q.index]) for q in e.link_faces}) > 1
    bm.to_mesh(me); bm.free()
    uvs(ob); only(ob)
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    for part in (~out, out):
        for a in (me.vertices, me.edges): a.foreach_set('select', np.zeros(len(a), '?'))
        me.polygons.foreach_set('select', part)
        bpy.ops.object.mode_set(mode='EDIT')
        if part is out: bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=.001)
        else: bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.002)
        bpy.ops.object.mode_set(mode='OBJECT')
        true_scale(ob, 1.0, part)
    print('  lid', n, 'in one piece', len(best))


def faces(me):
    """The middle of every face and the way it looks, in the game's space."""
    n = len(me.polygons); P, N = np.empty(n * 3, 'f'), np.empty(n * 3, 'f')
    me.polygons.foreach_get('center', P); me.polygons.foreach_get('normal', N)
    return [np.stack([q[0::3], q[2::3], -q[1::3]]).astype('f8') for q in (P, N)]


def tube_uv(ob, n, m, cut=0):
    """A loft's own grid as its map: around by along, in real size. It's cut open at point `cut` of a ring (0 is the front)."""
    uvs(ob)
    P = verts(ob)
    R = P.reshape(m, n, 3)
    per = np.linalg.norm(R - np.roll(R, -1, 1), axis=2).sum(1)
    al = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(R.mean(1), axis=0), axis=1))])
    w = per.max()
    lay = ob.data.uv_layers[0].data
    for poly in ob.data.polygons:
        ks = [((ob.data.loops[l].vertex_index - cut) % n, ob.data.loops[l].vertex_index // n) for l in poly.loop_indices]
        wrap = max(k for k, _ in ks) - min(k for k, _ in ks) > n // 2
        for l, (k, i) in zip(poly.loop_indices, ks):
            kk = k + n if wrap and k < n // 2 else k
            lay[l].uv = (kk / n * w, al[i])


def hem(ob, depth=.05):
    """Fold open edges in and back up, so cloth has thickness where it ends. (Its points come last: see `hung`.)"""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    ed = [e for e in bm.edges if e.is_boundary]
    inward = {}
    for e in ed:
        f = e.link_faces[0]
        t = (e.verts[1].co - e.verts[0].co)
        o = f.normal.cross(t).normalized()
        if o.dot(f.calc_center_median() - e.verts[0].co) < 0: o = -o
        for v in e.verts: inward.setdefault(v, []).append((o, f.normal.copy()))
    r = bmesh.ops.extrude_edge_only(bm, edges=ed)
    nv = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]
    src = {}
    for v in inward: src[tuple(round(c, 6) for c in v.co)] = inward[v]
    for v in nv:
        q = src.get(tuple(round(c, 6) for c in v.co))
        if not q: continue
        o = sum((a for a, _ in q), Vector()).normalized(); n = sum((b for _, b in q), Vector()).normalized()
        v.co += o * depth * .9 - n * depth * .55
    bm.to_mesh(ob.data); bm.free()


def sample(hi, names):
    """Read point attributes of a sculpt at any place (nearest surface point)."""
    me = hi.data
    me.calc_loop_triangles()
    V = [Vector(p) for p in verts(hi)]
    T = [tuple(t.vertices) for t in me.loop_triangles]
    tree = BVHTree.FromPolygons(V, T)
    A = []
    for nm in names:
        a = np.empty(len(V), 'f'); me.attributes[nm].data.foreach_get('value', a); A.append(a)
    A = np.stack(A, 1)
    VN = np.array([tuple(v) for v in V])
    def at(p):
        loc, _, i, _ = tree.find_nearest(Vector(p))
        a, b, c = (VN[k] for k in T[i])
        v0, v1, v2 = b - a, c - a, np.array(loc) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        dn = d00 * d11 - d01 * d01
        if abs(dn) < 1e-14: return A[T[i][0]]
        v = (d11 * d20 - d01 * d21) / dn; w = (d00 * d21 - d01 * d20) / dn
        return A[T[i][0]] * (1 - v - w) + A[T[i][1]] * v + A[T[i][2]] * w
    return at


def island_scale(ob, k):
    lay = ob.data.uv_layers[0].data
    a = np.empty(len(lay) * 2, 'f'); lay.foreach_get('uv', a); lay.foreach_set('uv', a * k)


def true_scale(ob, boost=1.0, of=None):
    """Size a part's islands to its real area (times a boost for what the eye goes to), or only the islands of some of its faces."""
    me = ob.data; me.calc_loop_triangles()
    lay = me.uv_layers[0].data
    P = verts(ob); A3 = A2 = 0.0
    for t in me.loop_triangles:
        if of is not None and not of[t.polygon_index]: continue
        a, b, c = (P[i] for i in t.vertices)
        A3 += np.linalg.norm(np.cross(b - a, c - a)) / 2
        u, v, w = (np.array(lay[l].uv) for l in t.loops)
        A2 += abs((v - u)[0] * (w - u)[1] - (v - u)[1] * (w - u)[0]) / 2
    k = math.sqrt(A3 / max(A2, 1e-9)) * boost
    if of is None: return island_scale(ob, k)
    for p in me.polygons:
        if of[p.index]:
            for l in p.loop_indices: lay[l].uv = lay[l].uv * k


def game(work, kind):
    t0 = time.time()
    bpy.ops.wm.open_mainfile(filepath=f'{work}/hi_{kind}.blend')
    hi = {o.name[3:]: o for o in bpy.data.objects if o.name.startswith('hi_')}
    J = skater.joints()
    if kind == 'gk':
        import goalie
        low, pairs, J = goalie.low(hi)
    else:
        low, pairs = low_skater(hi, J)
    print('low', {k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in low.items()}, round(time.time() - t0, 1))
    # one map for all of it
    boost = {'shell': 1.15, 'glove': 1.1, 'leg': .8, 'arm': .7, 'neck': .6, 'far': .5}
    parts = [k for k in low if low[k].data.uv_layers]
    for k in parts: true_scale(low[k], boost.get(k, 1.0))
    for q in list(bpy.context.selected_objects): q.select_set(False)
    for k in parts: low[k].select_set(True)
    bpy.context.view_layer.objects.active = low[parts[0]]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    # (far enough apart that the smaller copies of the map a card makes for itself don't run one part's shade into another's edge)
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='ADD', margin=.0075, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    bake(work, kind, low, hi, pairs)
    print('baked', round(time.time() - t0, 1))
    for k, o in low.items(): o.name = 'lo_' + k
    export(work, kind, low, hi, J)
    bpy.ops.wm.save_as_mainfile(filepath=f'{work}/game_{kind}.blend')
    print(kind, 'done', round(time.time() - t0, 1))


def again(work, kind):
    """Only the weights, looseness or paint coordinates changed: write the meshes again from the saved bake."""
    bpy.ops.wm.open_mainfile(filepath=f'{work}/game_{kind}.blend')
    hi = {o.name[3:]: o for o in bpy.data.objects if o.name.startswith('hi_')}
    low = {o.name[3:]: o for o in bpy.data.objects if o.name.startswith('lo_')}
    export(work, kind, low, hi, skater.joints(kind == 'gk'))
    print(kind, 'done')


def rows_loft(rows, n, side=1):
    """A loft with exactly the rings given (no smoothing between), for clean bends at the joints."""
    o = loft('l', rows, side=side, n=n, sub=1, cap=False)
    return o, len(rows)


def tuck(rows):
    """Thighs draw in where the shorts hide them, so a lifted knee never shows skin through the cloth."""
    out = []
    for x, y, z, f, b, o, i, p in rows:
        k = 1 - .34 * float(smooth01(np.array(y), 1.98, 2.35))
        out.append((x, y, z, f * k, b * k, o * k, i * k, p))
    return out


def plug(ob, most=9):
    """Close the pinholes thinning can leave in cloth (never the real openings, which are far longer)."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-4)
    left, seen = [e for e in bm.edges if e.is_boundary], set()
    for e in left:
        if e in seen: continue
        ring, st = [], [e]
        while st:
            q = st.pop()
            if q in seen: continue
            seen.add(q); ring.append(q)
            for v in q.verts: st += [x for x in v.link_edges if x.is_boundary and x not in seen]
        if len(ring) <= most: bmesh.ops.holes_fill(bm, edges=ring, sides=most)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(ob.data); bm.free()


def low_skater(hi, J, tj=2300, ts=1000, tg=1500):
    low, pairs = {}, {}
    # jersey and shorts: thinned sculpts, cut front from back
    o = copy(hi['jersey'], 'jersey'); decimate(o, tj); plug(o)
    unwrap_split(o, .02); seams(o, J)
    paint(o, code(JER, FRONT))
    c = []
    for p in o.data.polygons:
        g = G(p.center)
        c.append(code(JER, SLEEVE if is_sleeve(g, J) else FRONT if g[0] > .02 else BACK))
    o.data.attributes['code'].data.foreach_set('value', c)
    low['jersey'] = o; pairs['jersey'] = ['jersey', 'collar']
    o = copy(hi['shorts'], 'shorts'); decimate(o, ts)
    unwrap_split(o, -.02); paint(o, code(SHORTS, LEGS)); low['shorts'] = o; pairs['shorts'] = ['shorts']
    low_neck(low, pairs, hi, J)
    # limbs: clean rings, closest together where they bend
    L = [list(s) for s in skater.LEG]
    R = [crom(L, y) for y in (1.6, 2.0, 2.4, 2.8, 3.2, 3.6, 4.1, 4.55, 5.0, 5.5, 6.1, 6.9, 7.8, 8.7, 9.5, 10.4, 11.4, 12.5)]
    R = tuck(R)
    o, m = rows_loft(R, 16); tube_uv(o, 16, m, 12); paint(o, code(SKIN, SOCKS)); low['leg'] = o; pairs['leg'] = ['leg']
    A = [list(s) for s in skater.arm_rows(J, 1)]
    R = [round_off(crom(A, .1), .5), crom(A, .6)] + [crom(A, y) for y in (1.5, 2.4, 3.2, 3.9, 4.5, 5.0, 5.5, 6.0, 6.6, 7.4, 8.4, 9.5, 10.6)]
    o, m = rows_loft(R, 14); tube_uv(o, 14, m, 10); paint(o, code(SKIN, ARM)); low['arm'] = o; pairs['arm'] = ['arm']
    # the arm pad again, from a few rings: on every edge it has, and round the cup
    R = [.80, .822, .88, 1.10, 1.125, 1.165, 1.22, 1.28, 1.34, 1.40, 1.45, 1.488, 1.52, 1.69, 1.722, 1.74]
    o = skater.guard(J, R, 16); o.name = 'guard'; tube_uv(o, 16, len(R), 8); paint(o, code(ARMC, ARM)); low['guard'] = o; pairs['guard'] = ['guard']
    low['glove'], pairs['glove'] = low_glove(hi['glove'], tg), ['glove']
    low_shoe(low, pairs, hi)
    low_lid(low, pairs, hi, lids.outside)
    return low, pairs


def strip(o, bad):
    """Drop faces that never show (they'd only take room on the map)."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if bad(G(f.calc_center_median()), G(f.normal))], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data); bm.free()


def low_neck(low, pairs, hi, J, high=0.0):
    """His neck down to the collarbones, and the neckband on the shirt: both from clean rings."""
    o, m = rows_loft(skater.NECKROWS, 14); tube_uv(o, 14, m, 7); paint(o, code(SKIN)); low['neck'] = o; pairs['neck'] = ['neck']
    o = skater.collar(hi['jersey'], 36, [(.022, -.045), (.028, .008), (.012, .056), (-.018, .060), (-.024, -.045)])
    o.name = 'collar'; paint(o, code(TRIM)); low['collar'] = o


def low_glove(h, t):
    o = copy(h, 'glove'); decimate(o, t); unwrap_smart(o, 78); paint(o, code(GLOVE))
    return o


def low_shoe(low, pairs, hi):
    for k, t, z in (('up', 300, SHOE), ('mid', 170, SOLE), ('out', 90, DARK), ('collar', 110, SHOE), ('tongue', 60, SHOE)):
        o = copy(hi['shoe_' + k], 'shoe_' + k); decimate(o, t)
        if k in ('mid', 'up'): strip(o, lambda p, n: abs(n[1]) > .97 and (p[1] < -.36 or k == 'mid'))
        if k != 'out': unwrap_smart(o, 66)
        paint(o, code(z)); low['shoe_' + k] = o
        if k != 'out': pairs['shoe_' + k] = ['shoe_' + k]
    o = copy(hi['shoe_lace'], 'shoe_lace'); decimate(o, 170); paint(o, code(LACE)); low['shoe_lace'] = o


def low_lid(low, pairs, hi, f, t=1050):
    # half a shell: the other side is its mirror
    half = copy(hi['shell'], 'shell')
    bm = bmesh.new(); bm.from_mesh(half.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 1, 0), clear_outer=True, dist=1e-5)
    bm.to_mesh(half.data); bm.free()          # Blender y = -game z: keeps the right side
    # (the inner wall goes before he's thinned, so it doesn't cost anything: behind a cage that's the dark liner's job)
    me = half.data
    P, N = faces(me)
    P -= np.array(lids.HC)[:, None]
    up = sum(N[k] * (f(*(P + d[:, None])) - f(*(P - d[:, None]))) for k, d in enumerate(np.eye(3) * 1e-3))
    gone = set(np.nonzero((f(*P) < -.042) & (up < 0))[0].tolist())
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.index in gone], context='FACES')
    bm.to_mesh(me); bm.free()
    decimate(half, t)
    bm = bmesh.new(); bm.from_mesh(half.data)
    for v in bm.verts:
        # (only the edge down the middle: the rim of the window has an open edge too, and isn't to be drawn across his mouth)
        if abs(v.co.y) < (.03 if v.is_boundary else .004): v.co.y = 0
    bm.to_mesh(half.data); bm.free()
    unwrap_lid(half, f)
    paint(half, code(HELM, LID)); low['shell'] = half; pairs['shell'] = ['shell']
    li = copy(hi['liner'], 'liner'); decimate(li, 260); paint(li, code(DARK)); low['liner'] = li


def round_off(st, k):
    """A limb's first ring pulled in, so its end reads as a shoulder if it ever shows."""
    return tuple(st[:3]) + tuple(r * k for r in st[3:7]) + tuple(st[7:])


def seams(o, J):
    """Cut the cloth exactly along the armhole, so a sleeve in another colour has a clean edge."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for s in (1, -1):
        sh, el = mir_(J['sh'], s), mir_(J['el'], s)
        d = tuple(el[k] - sh[k] for k in range(3)); L2 = sum(q * q for q in d)
        for at, n in ((tuple(sh[k] + .16 * d[k] for k in range(3)), d),
                      ((sh[0], sh[1], sh[2] + s * .02), (-.1 * d[0] / L2, -.1 * d[1] / L2, s - .1 * d[2] / L2))):
            near = [f for f in bm.faces if G(f.calc_center_median())[2] * s > .5]
            geom = list({v for f in near for v in f.verts}) + list({e for f in near for e in f.edges}) + near
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=B(at), plane_no=Vector((n[0], -n[2], n[1])).normalized(), dist=.012)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(o.data); bm.free()


def true_up(o, J):
    """Set the points along the armhole exactly on the planes it was cut in. (Cutting takes what's within a hair of a plane as lying on
    it, and with an arm up the cloth stretches so far there that the stripes would end in teeth.)"""
    bm = bmesh.new(); bm.from_mesh(o.data); k = bm.faces.layers.int['code']
    sh, d = np.array(J['sh']), np.array(J['el']) - np.array(J['sh']); L2 = d @ d
    line = [v for v in bm.verts if len({f[k] >> 5 == SLEEVE for f in v.link_faces}) > 1]
    for v in line:
        p = np.array(G(v.co)); s = 1 if p[2] > 0 else -1; p[2] *= s
        t = (p - sh) @ d / L2; off = p[2] - sh[2] - .02 - .1 * t
        if abs(off) < .03: p[2] -= off / (1 - .1 * d[2] / L2)
        elif abs(t - .16) < .03: p -= d * (t - .16)
        v.co = B((p[0], p[1], p[2] * s))
    bmesh.ops.remove_doubles(bm, verts=line, dist=.022)
    bm.to_mesh(o.data); bm.free()


def stiff(o, J, at=.065):
    """A line of points round each cuff where its hem is stitched: up to there it's two layers of cloth, and `weights` has it keep its
    shape (left to stretch with the rest of the sleeve, the stitching ran in a zigzag as soon as an arm went up)."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.index_update(); bm.verts.ensure_lookup_table()
    P = np.array([G(v.co) for v in bm.verts])
    E = np.array([(e.verts[0].index, e.verts[1].index) for e in bm.edges if e.is_boundary]); M = (P[E[:, 0]] + P[E[:, 1]]) / 2
    cuff = (np.abs(M[:, 2]) > J['sh'][2] + .08) & (M[:, 1] > 3.3) & (M[:, 1] < 5)
    for s in (1, -1):
        on = P[:, 2] * s > 0; D = np.full(len(P), 9.0); D[on] = from_edge(P, E[cuff & (M[:, 2] * s > 0)])[on]
        line = {v for v in bm.verts if v.index < len(P) and abs(D[v.index] - at) < .018}
        for e in [e for e in bm.edges if max(v.index for v in e.verts) < len(P)]:
            a, b = e.verts
            if a in line or b in line or (D[a.index] - at) * (D[b.index] - at) > 0: continue
            _, v = bmesh.utils.edge_split(e, a, (at - D[a.index]) / (D[b.index] - D[a.index])); v.index = len(P); line.add(v)
        bmesh.ops.connect_verts(bm, verts=list(line))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(o.data); bm.free()


def finer(o, J, most=.13, bend=.2, least=.09):
    """More points where a raised arm stretches the cloth most, and where it bends at his waist. (With too few, hoops and sashes came out
    in teeth there.)"""
    for _ in range(2):
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.index_update()
        W = weights(verts(o), 'jersey', J, 0, np.array([[v.index for v in f.verts] for f in bm.faces]))
        goes = sum(k * (W[:, BI[b + 'L']] + W[:, BI[b + 'R']]) for b, k in (('cap', .5), ('slv', 1), ('farm', 1)))
        far = lambda a, b: abs(goes[a] - goes[b]) > most or np.abs(W[a] - W[b]).sum() / 2 > bend
        cut = [e for e in bm.edges if e.calc_length() > least and far(e.verts[0].index, e.verts[1].index)]
        bmesh.ops.subdivide_edges(bm, edges=cut, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=.003)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        bm.to_mesh(o.data); bm.free()


def is_sleeve(p, J):
    s = 1 if p[2] > 0 else -1
    sh, el = mir_(J['sh'], s), mir_(J['el'], s)
    d = tuple(el[k] - sh[k] for k in range(3)); L = math.sqrt(sum(q * q for q in d))
    t = sum((p[k] - sh[k]) * d[k] for k in range(3)) / L / L
    return t > .16 and abs(p[2]) > J['sh'][2] + .02 + .1 * max(0, t)


def mir_(p, s):
    return (p[0], p[1], p[2] * s)


# ------------------------------------------------------------------ baking

def bake(work, kind, low, hi, pairs):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    S = MAP * 2
    nm = bpy.data.images.new('nm', S, S, float_buffer=True, alpha=False); nm.colorspace_settings.name = 'Non-Color'
    ao = bpy.data.images.new('ao', MAP, MAP, float_buffer=True, alpha=False); ao.colorspace_settings.name = 'Non-Color'
    for im, s in ((nm, S), (ao, MAP)): im.pixels.foreach_set(np.full(s * s * 4, EMPTY, 'f'))
    w = bpy.data.worlds.new('w'); sc.world = w
    w.light_settings.distance = .9
    m = bpy.data.materials.new('bake'); m.use_nodes = True
    nt = m.node_tree
    tx = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tx; tx.select = True
    for o in low.values():
        o.data.materials.clear(); o.data.materials.append(m); o.hide_render = True
        tri_normals(o)
    plain = bpy.data.materials.new('plain')
    for o in hi.values(): o.data.materials.clear(); o.data.materials.append(plain)
    # the other side's limbs and gear, so shade between the legs and under the arms is right
    extra = []
    for k, o in hi.items():
        if k in ('leg', 'arm', 'glove', 'guard') or k.startswith('shoe_') or k == 'board':
            q = copy(o, 'mx_' + k); set_verts(q, verts(o) * np.array([1, 1, -1])); fix_normals(q); extra.append(q)
    for k, src in pairs.items():
        o = low[k]
        o.hide_render = False
        # (not everybody wears arm pads: they may only shade themselves)
        # (and the way he's modelled, never the way he plays, a goalie's leg guards stand in each other, in his legs and up his shorts)
        for h in bpy.data.objects:
            if h.name in ('hi_guard', 'mx_guard'): h.hide_render = k != 'guard'
            elif h.name[:3] in ('hi_', 'mx_'): h.hide_render = k in ('board', 'far') and h.name != 'hi_board'
        for typ, img, smp in (('NORMAL', nm, 1), ('AO', ao, 128)):
            tx.image = img
            for q in list(bpy.context.selected_objects): q.select_set(False)
            for h in src: hi[h].select_set(True)
            o.select_set(True); bpy.context.view_layer.objects.active = o
            sc.cycles.samples = smp
            ext = {'jersey': .055, 'shorts': .035, 'board': .07, 'far': .09}.get(k, .05)
            bpy.ops.object.bake(type=typ, use_selected_to_active=True, cage_extrusion=ext, max_ray_distance=ext * 2.4, margin=0, use_clear=False, normal_space='TANGENT')
        o.hide_render = True
    for q in extra: bpy.data.objects.remove(q)
    from skimage.restoration import denoise_bilateral
    a = np.empty(S * S * 4, 'f'); nm.pixels.foreach_get(a); a = a.reshape(S, S, 4)[:, :, :3]
    b = np.empty(MAP * MAP * 4, 'f'); ao.pixels.foreach_get(b); b = b.reshape(MAP, MAP, 4)[:, :, 0]
    for k in pairs:
        T = nicks(low[k], b)
        if len(T): print('  mended', k, len(T)); wipe(a, T * 2); wipe(b, T)
    fa, fb = a[:, :, 0] < EMPTY, b < EMPTY
    a = spread(a, fa) * 2 - 1
    b = denoise_bilateral(spread(b, fb).astype('f8'), win_size=5, sigma_color=.09, sigma_spatial=1.1)
    vents(low['shell'], kind, a, b)
    # (and once more round the edges: where a seam crosses a vent there'd be a crack in it)
    a, b = spread(a, fa), spread(b, fb)
    a = a.reshape(MAP, 2, MAP, 2, 3).mean((1, 3))
    a /= np.maximum(1e-6, np.linalg.norm(a, axis=2, keepdims=True))
    np.savez_compressed(f'{work}/map_{kind}.npz', n=a[::-1], ao=np.maximum(b, .1)[::-1].astype('f'))


EMPTY = 2.0           # a place on the map nothing's been baked to


def spread(a, full):
    """What's empty takes after the nearest place that isn't. (Blender's own margins go over the edge of whatever lies next to a part.)"""
    from scipy.ndimage import distance_transform_edt
    return a[tuple(distance_transform_edt(~full, return_distances=False, return_indices=True))]


def nicks(o, ao):
    """Triangles the bake saw from the inside, where thinning bridged a gap in the sculpt: pitch dark in the middle of something light."""
    me = o.data; n = len(me.polygons)
    F = np.empty(n * 3, 'i'); me.polygons.foreach_get('vertices', F); F = F.reshape(-1, 3)
    U = np.empty(n * 6, 'f'); me.uv_layers[0].data.foreach_get('uv', U); T = U.reshape(-1, 3, 2) * ao.shape[0]
    P = verts(o)[F]; size = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
    at = np.einsum('bk,tkc->tbc', np.array([(1, 1, 1), (1.8, .6, .6), (.6, 1.8, .6), (.6, .6, 1.8), (1.35, 1.35, .3), (.3, 1.35, 1.35), (1.35, .3, 1.35)]) / 3, T)
    i = np.clip(at.astype(int), 0, ao.shape[0] - 1)
    A = ao[i[..., 1], i[..., 0]]; ok = A < EMPTY; A = np.where(ok, A, 0).sum(1) / np.maximum(1, ok.sum(1)); has = ok.any(1)
    E = {}
    for t, (a, b, c) in enumerate(F):
        for e in ((a, b), (b, c), (c, a)): E.setdefault((min(e), max(e)), []).append(t)
    by = [set() for _ in F]
    for ts in E.values():
        for t in ts: by[t].update(u for u in ts if u != t and has[u])
    bad = []
    for t in range(n):
        m = list((by[t] | {v for u in by[t] for v in by[u]}) - {t})
        if not has[t] or len(m) < 3 or A[t] > .45: continue
        if min((A[m] * size[m]).sum() / max(1e-9, size[m].sum()), np.median(A[m]) + .05) - A[t] > .3: bad.append(t)
    return T[bad]


def vents(o, kind, a, b, lip=.026):
    """A lid's vents, drawn onto the map from their shape: a lip that leans in, and next to no light behind it. (`lids.SLOTS`)"""
    S = len(a); me = o.data; n = len(me.polygons)
    F = np.empty(n * 3, 'i'); me.polygons.foreach_get('vertices', F); V = verts(o)[F.reshape(-1, 3)] - np.array(lids.HC)
    U = np.empty(n * 6, 'f'); me.uv_layers[0].data.foreach_get('uv', U)
    # where on the shell each dot of the map lies, and how far that is from a vent
    P = np.full((S, S, 3), np.nan)
    for i, w, k, u, v in dots(U.reshape(-1, 3, 2) * S, P.shape): P[w][k] = (V[i][0] + u[..., None] * (V[i][1] - V[i][0]) + v[..., None] * (V[i][2] - V[i][0]))[k]
    on = np.isfinite(P[:, :, 0]); d = np.ones((S, S)); d[on] = lids.slots(kind, *P[on].T)
    near = on & (d < .05); P, d = spread(P, on), spread(d, on)
    # which way is in: downhill, as it runs across the map
    step = [np.linalg.norm(np.gradient(P, axis=k), axis=2) for k in (1, 0)]
    g = np.stack([-np.gradient(d, axis=k) / q for k, q in zip((1, 0), step)], 2)
    g = np.nan_to_num(g / np.maximum(1e-6, np.linalg.norm(g, axis=2, keepdims=True)))
    lean = np.where(d > 0, np.clip(1 - d / lip, 0, 1) * .8, 0) * near
    a[:, :, :2] += g * lean[..., None]; a[:, :, 2] *= np.sqrt(1 - lean ** 2)
    a /= np.maximum(1e-6, np.linalg.norm(a, axis=2, keepdims=True))
    a[near & (d < 0)] = (0, 0, 1)
    # (not a hard edge but how far off it is: the shader draws its line through that, and it's round from as near as anybody gets)
    dot = np.median(step[0][near]) * 2
    k = np.clip(.31 + d / (4 * dot), .1, 1).reshape(len(b), 2, len(b), 2).mean((1, 3))
    b *= k
    print('  vents', int((near & (d < 0)).sum()), 'dot', round(float(dot), 4))


def dots(T, shape):
    """The dots of a map that each of these triangles covers: which one it is, its window, what's in it, and how far along its two sides."""
    for i, t in enumerate(T):
        lo, hi = np.maximum(0, np.floor(t.min(0)).astype(int)), np.ceil(t.max(0)).astype(int) + 1
        x, y = np.meshgrid(np.arange(lo[0], min(hi[0], shape[1])) + .5, np.arange(lo[1], min(hi[1], shape[0])) + .5)
        (ax, ay), (bx, by), (cx, cy) = t
        k = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(k) < 1e-6: continue
        u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / k; v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / k
        yield i, (slice(lo[1], lo[1] + x.shape[0]), slice(lo[0], lo[0] + x.shape[1])), (u > -.02) & (v > -.02) & (u + v < 1.02), u, v


def wipe(a, T):
    """Empty these triangles of the map again."""
    for _, w, k, _, _ in dots(T, a.shape): a[w][k] = EMPTY


def tri_normals(o):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(o.data); bm.free()
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))


# ------------------------------------------------------------------ weights and export

GLOVES = 1.16         # how much bigger a goalie's are


def is_gk(J):
    return J['sh'][2] > skater.SHZ * 1.05


def seg_t(P, a, b):
    a, b = np.array(a), np.array(b)
    d = b - a; L = np.linalg.norm(d)
    return ((P - a) @ d) / L / L, L


def edges(F):
    """Every edge of these triangles, and whether it's an open one (only one of them has it)."""
    n = Counter(tuple(sorted(e)) for t in np.asarray(F).tolist() for e in (t[:2], t[1:], t[::2]))
    return [(a, b, k == 1) for (a, b), k in n.items()]


def from_cuff(P, E, J):
    """How far each point of a jersey is from the nearer sleeve opening, over the cloth, and how far down the arm that is."""
    import heapq
    n = len(P)
    nb = [[] for _ in range(n)]
    for a, b, open_ in E:
        L = float(np.linalg.norm(P[a] - P[b]))
        nb[a].append((b, L)); nb[b].append((a, L))
    rim = sorted({int(v) for a, b, open_ in E if open_ for v in (a, b)})
    # the openings that sit out on the arms are the cuffs (the others are the neck and the hem)
    sh, el = np.array(J['sh']), np.array(J['el'])
    PR = P * np.array([1, 1, 1]); PR[:, 2] = np.abs(PR[:, 2])
    t, L = seg_t(PR, J['sh'], J['el'])
    cuff = [v for v in rim if t[v] > .45 and PR[v, 2] > sh[2] + .08 and P[v, 1] > 3.3]
    d = np.full(n, 9.0); q = [(0.0, v) for v in cuff]
    for _, v in q: d[v] = 0
    heapq.heapify(q)
    while q:
        c, v = heapq.heappop(q)
        if c > d[v]: continue
        for w, L_ in nb[v]:
            if c + L_ < d[w]: d[w] = c + L_; heapq.heappush(q, (d[w], w))
    return d, float(np.mean(t[cuff]) * L), nb


def evenly(P, F, held, val, hard, calm):
    """The evenest spread over a cloth of something that's given where `held`: by the cloth's own shape, however the mesh happens to run.
    Where it's `hard` (1: like the rest of it) it gives that much less, and how `calm` it is pulls it back to nothing (0: not at all)."""
    n = len(P); A = np.zeros((n, n)); own = np.zeros(n)
    np.add.at(own, F, np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1)[:, None] / 6)
    for i in range(3):
        a, b, c = F[:, i], F[:, (i + 1) % 3], F[:, (i + 2) % 3]; u, v = P[a] - P[c], P[b] - P[c]
        w = np.clip((u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-6), -3, 9) / 2 * hard[F].mean(1)
        np.add.at(A, (a, b), w); np.add.at(A, (b, a), w)
    L = np.diag(A.sum(1) + own * calm + 1e-9) - A
    free = ~held; x = np.array(val, float)
    x[free] = np.linalg.solve(L[np.ix_(free, free)], -L[np.ix_(free, held)] @ x[held])
    return np.clip(x, 0, 1)


def weights(P, key, J, side=0, F=None):
    """(n, 16) bone weights from where a point sits. Cloth follows the limb inside it with room to slide."""
    n = len(P); W = np.zeros((n, len(BONES)))
    y, z = P[:, 1], P[:, 2]
    # paired parts belong to their own side, even where they cross the middle (a goalie's boards do)
    R = z > 0 if not side else np.full(n, side > 0)
    sd = lambda l, r: np.where(R, BI[r], BI[l])
    idx = np.arange(n)
    if key in ('shell', 'liner', 'cage', 'dang', 'face', 'hair'):
        W[:, BI['head']] = 1; return W
    if key == 'neck':
        k = smooth01(y, 5.45, 5.95); W[:, BI['head']] = k; W[:, BI['spine']] = 1 - k; return W
    if key == 'collar':
        W[:, BI['spine']] = 1; return W
    if key.startswith('shoe'):
        W[idx, sd('footL', 'footR')] = 1; return W
    az = np.abs(z) if not side else z * side
    PR = np.stack([P[:, 0], y, az], 1)
    if key == 'glove':
        t, L = seg_t(PR, J['el'], J['hand'])
        k = smooth01(1 - (1 - t) / (GLOVES if is_gk(J) else 1), .56, .80)
        W[idx, sd('handL', 'handR')] = k; W[idx, sd('cufL', 'cufR')] = 1 - k; return W
    if key in ('arm', 'guard'):
        t, L = seg_t(PR, J['sh'], J['el'])
        k = smooth01(t, .84, 1.16)
        W[idx, sd('uarmL', 'uarmR')] = 1 - k; W[idx, sd('farmL', 'farmR')] = k; return W
    if key in ('leg', 'board'):
        t, L = seg_t(PR, J['hip'], J['knee'])
        # (a goalie's boards hinge at the break over the knee, each panel stiff; his leg bends over more of itself behind them)
        k = smooth01(t, .795, .875) if key == 'board' else smooth01(t, .80, 1.02) if is_gk(J) else smooth01(t, .86, 1.14)
        t2, _ = seg_t(PR, J['knee'], J['ank'])
        f = smooth01(t2, .95, 1.08)
        W[idx, sd('thighL', 'thighR')] = 1 - k; W[idx, sd('shinL', 'shinR')] = k * (1 - f); W[idx, sd('footL', 'footR')] = k * f; return W
    # cloth on the hips: the waistband rides the pelvis, below it each side follows its own thigh
    leg = 1 - smooth01(y, 2.75, 3.65)
    # (the legs of the shorts are two tubes: only the seat is shared between them)
    wide = .05 + .15 * smooth01(y, 2.5, 3.0)
    side = smooth01(z / wide, -1, 1)
    pelT, pelS = np.zeros(n), np.zeros(n)
    if key == 'shorts':
        W[:, BI['pel']] = 1 - leg
        W[:, BI['thighR']] = leg * side; W[:, BI['thighL']] = leg * (1 - side)
        return W
    if key == 'jersey':
        # how far round with the arm each bit of it goes: all the way at the cuff, not at all over his chest, his back and his
        # waist, and in between it's shared out evenly. Over the shoulder it gets there by way of the cap (round the joint);
        # under the arm straight across, pulled tight from his ribs to the cuff
        t, L = seg_t(PR, J['sh'], J['el'])
        d, reach, nb = from_cuff(P, edges(F), J)
        soft = lambda q, k: soft(np.array([.5 * q[v] + .5 * np.mean([q[w] for w, _ in nb[v]]) if nb[v] else q[v] for v in range(n)]), k - 1) if k else q
        ax = np.array(J['el']) - np.array(J['sh']); ax /= np.linalg.norm(ax)
        over = (PR - np.array(J['sh'])) @ np.array([0, -ax[2], ax[1]]) * (-1 if ax[1] < 0 else 1)
        over = soft(smooth01(over, -.22, .16), 2)                 # 1 on top of the arm, 0 on its underside and the ribs
        cuff = d < max(.1, reach - 1.22)
        # (it gives at the armpit rather than out by the hem, where the stripes are; and it comes to rest gently, or what's printed
        # across the line where it does is torn)
        rest = np.maximum(1 - smooth01(az / J['sh'][2], .6, 1), 1 - smooth01(y, 3.5, 4.6))
        u = evenly(P, F, cuff, cuff, 1 + 3 * (1 - smooth01(d - max(0, reach - 1.22), .1, .7)), 150 * rest ** 2)
        slv = np.clip(2 * u - 1, 0, 1) * over + u ** 1.5 * (1 - over)
        cap = (1 - np.abs(2 * u - 1)) * over
        low = 1 - smooth01(y, 3.35, 4.45)
        # all but the back of it lies on his thighs, so there it goes with them just as the shorts under it do: in the crouch they
        # all play in, they'd stick out through it
        thigh = leg * (.62 + .38 * smooth01(P[:, 0], -.6, .1))
        body = np.clip(1 - slv - cap, 0, 1)
        fore = smooth01(t, .84, 1.2)      # a goalie's sleeves run on past the elbow
        W[idx, sd('slvL', 'slvR')] = slv * (1 - fore)
        W[idx, sd('farmL', 'farmR')] = slv * fore
        W[idx, sd('capL', 'capR')] = cap
        W[:, BI['spine']] = body * (1 - low)
        W[:, BI['pel']] = body * low * (1 - thigh)
        W[:, BI['thighR']] = body * low * thigh * side; W[:, BI['thighL']] = body * low * thigh * (1 - side)
        return W
    raise KeyError(key)


def loose(P, key, J):
    """How freely the cloth swings: nothing where it's held, most at the open hems."""
    y = P[:, 1]
    if key == 'jersey':
        a = 1 - smooth01(y, 3.2, 4.7)
        PR = np.stack([P[:, 0], y, np.abs(P[:, 2])], 1)
        t, _ = seg_t(PR, J['sh'], J['el'])
        s = smooth01(t, .3, .85) * (np.abs(P[:, 2]) > J['sh'][2] + .1)
        return np.maximum(a * a * .9, s * .55)
    if key == 'shorts':
        a = 1 - smooth01(y, 1.9, 3.3); return a * a
    if key == 'dang': return np.full(len(P), .5)
    return np.zeros(len(P))


def from_edge(P, E):
    """How far each point is from the nearest of these edges."""
    a, d = P[E[:, 0]], P[E[:, 1]] - P[E[:, 0]]
    t = np.clip(((P[:, None] - a) * d).sum(2) / (d * d).sum(1), 0, 1)
    return np.linalg.norm(P[:, None] - a - t[..., None] * d, axis=2).min(1)


def with_hem(b, P, E, sgn):
    """What runs along a cloth toward a hem (edges E), made to run with the hem for the last half foot of it: it has slid about on him since
    it was cut, and stripes and stitching that didn't would look crooked."""
    d = from_edge(P, E); k = 1 - smooth01(d, .5, .66)
    return b * (1 - k) + (b[np.unique(E)].mean() + sgn * d) * k


def coords(P, pre, key, J, back=None):
    """(a, b): where on its part a point sits, in the units the shader's designs are drawn in."""
    x, y, z = pre[:, 0], pre[:, 1], pre[:, 2]
    if key == 'jersey':
        return np.stack([z, y], 1)
    if key == 'shorts':
        cz = np.interp(y, [2.2, 3.3], [.47, .38])
        ang = np.arctan2(x, np.abs(z) - cz)
        return np.stack([ang * .52, y], 1)
    if key in ('leg', 'board'):
        left = np.where(z < 0, 4.0, 0.0)
        return np.stack([np.arctan2(x, np.abs(z) - .375) * .27 + left, y], 1) if key == 'leg' else np.stack([np.abs(z) - .40, y], 1)
    if key == 'arm':
        PR = np.stack([x, y, np.abs(z)], 1)
        t, L = seg_t(PR, J['sh'], J['el'])
        t2, L2 = seg_t(PR, J['el'], J['hand'])
        return np.stack([x + np.where(z < 0, 4.0, 0.0), np.where(t < 1, np.minimum(t, 1) * L, L + np.maximum(t2, 0) * L2)], 1)
    if key in ('shell', 'mask'):
        return np.stack([z, y - lids.HC[1]], 1)
    return np.zeros((len(P), 2))


def sleeve_coords(P, J):
    """Round and along the upper arm: a is 0 on the outside line, b runs from the shoulder down."""
    s = np.where(P[:, 2] > 0, 1, -1)
    PR = np.stack([P[:, 0], P[:, 1], np.abs(P[:, 2])], 1)
    sh, el = np.array(J['sh']), np.array(J['el'])
    d = (el - sh); L = np.linalg.norm(d); d /= L
    o = np.array([0, -d[2], d[1]]);  o = o if o[2] > 0 else -o          # out and up, square to the arm
    f = np.cross(o, d); f = f if f[0] > 0 else -f
    q = PR - sh; b = q @ d
    r = q - b[:, None] * d
    a = np.arctan2(r @ f, r @ o) * .43
    # (the left arm's is filed 4 along, so the kit can tell the two apart)
    return np.stack([a * s + (s < 0) * 4, b], 1)


def hung(P, F, n, W):
    """Weights for the points from n on (a hem's turned-in lip), from the cloth each of them lies behind. (If they went their own way
    they'd come out through it, where a hem goes all the way with the arm and the cloth right above it doesn't.)"""
    T = F[(F < n).all(1)]
    tree = BVHTree.FromPolygons([tuple(p) for p in P[:n]], T.tolist())
    out = [W]
    for p in P[n:]:
        q, _, i, _ = tree.find_nearest(tuple(p))
        a, b, c = P[T[i]]; e, f, g = b - a, c - a, np.array(q) - a
        d = (e @ e) * (f @ f) - (e @ f) ** 2
        u, v = ((f @ f) * (g @ e) - (e @ f) * (g @ f)) / d, ((e @ e) * (g @ f) - (e @ f) * (g @ e)) / d
        out.append(((1 - u - v) * W[T[i, 0]] + u * W[T[i, 1]] + v * W[T[i, 2]])[None])
    return np.concatenate(out)


def gather(ob, key, J, pre_at, side=1, lip=0):
    """Corner-split vertices of one part: position, normal, tangent, map uv, code, weights, looseness, paint coordinates.
    `lip`: from which point on they're a hem's, if it has one."""
    me = ob.data
    has = bool(me.uv_layers)
    P = verts(ob)
    if side < 0: P = P * np.array([1, 1, -1])
    nl = len(me.loops)
    vi = np.empty(nl, 'i'); me.loops.foreach_get('vertex_index', vi)
    N = np.empty(nl * 3, 'f'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3)
    N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
    if has:
        me.calc_tangents(uvmap=me.uv_layers[0].name)
        T = np.empty(nl * 3, 'f'); me.loops.foreach_get('tangent', T); T = T.reshape(-1, 3)
        T = np.stack([T[:, 0], T[:, 2], -T[:, 1]], 1)
        sg = np.empty(nl, 'f'); me.loops.foreach_get('bitangent_sign', sg)
        U = np.empty(nl * 2, 'f'); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)
    else:
        T = np.zeros((nl, 3), 'f'); sg = np.zeros(nl, 'f'); U = np.zeros((nl, 2), 'f') - 1
    if side < 0:
        N = N * np.array([1, 1, -1]); T = T * np.array([1, 1, -1]); sg = -sg
    cd = codes(ob)
    tris = np.empty(len(me.polygons) * 3, 'i'); me.polygons.foreach_get('vertices', tris)
    lc = np.repeat(cd, 3)
    F = np.arange(nl).reshape(-1, 3)
    if side < 0: F = F[:, ::-1]
    m = lip or len(P); own = vi[F]; own = own[own.max(1) < m]
    W = np.concatenate([weights(P[:m], key, J, side if key in MIR or key.startswith('shoe') else 0, own), loose(P[:m], key, J)[:, None]], 1)
    if lip: W = hung(P, vi[F], lip, W)
    W, LO = W[:, :-1], W[:, -1]
    pre = np.array([pre_at(p if side > 0 else p * np.array([1, 1, -1])) for p in P]) if pre_at else P
    AB = coords(P, pre, key, J)
    if key == 'jersey':
        SC = sleeve_coords(pre, J)
        R = np.array([(a, b) for a, b, k in edges(own) if k]); M = (P[R[:, 0]] + P[R[:, 1]]) / 2
        cuff = (np.abs(M[:, 2]) > J['sh'][2] + .08) & (M[:, 1] > 3.3) & (M[:, 1] < 5)
        for s in (1, -1):
            on = P[:, 2] * s > 0
            SC[on, 1] = with_hem(SC[:, 1], P, R[cuff & (M[:, 2] * s > 0)], -1)[on]
        AB[:, 1] = with_hem(AB[:, 1], P, R[~cuff & (M[:, 1] < 4)], 1)
        AB_l = np.where((lc >> 5 == SLEEVE)[:, None], SC[vi], AB[vi])
    else: AB_l = AB[vi]
    # what's measured round a limb starts again on the inside of it: a triangle across that line goes on counting
    turn = {'jersey': .43, 'shorts': .52, 'leg': .27}.get(key)
    if turn:
        a = AB_l[:, 0].reshape(-1, 3)
        if key == 'jersey': a = np.where((cd >> 5 == SLEEVE)[:, None], a, 0)
        AB_l = AB_l.copy(); AB_l[:, 0] += np.where(a < a.max(1, keepdims=True) - turn * math.pi, turn * 2 * math.pi, 0).reshape(-1)
    V = np.concatenate([P[vi], N, T, sg[:, None], U, lc[:, None], LO[vi][:, None], AB_l, W[vi]], 1)
    return V, F


def weld(V, F):
    """Merge identical corners."""
    q = np.round(V * np.array([2048] * 3 + [90] * 3 + [40] * 3 + [1] + [8192] * 2 + [1, 200, 512, 512] + [250] * len(BONES))).astype('i8')
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    # keep first-seen order: it draws faster and packs smaller
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
    return V[first[order]], rank[inv.reshape(-1)][F.reshape(-1)].reshape(-1, 3)


def lod(ob, ratio, key):
    o = copy(ob, 'lod'); t = len(o.data.polygons)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True
    apply(o); tri_normals(o)
    return o


MIR = ('leg', 'arm', 'glove', 'shell', 'board', 'guard')


def export(work, kind, low, hi, J):
    pre = {}
    for k in ('jersey', 'shorts'):
        if k in hi: pre[k] = sample(hi[k], ('px', 'py', 'pz'))
    groups = {'body': [k for k in low if k not in ('shell', 'liner', 'cage', 'dang')], 'lid': [k for k in low if k in ('shell', 'liner', 'dang')]}
    rate = {'body': (1.0, .36, .15), 'lid': (1.0, .42, .16)}
    drop = {0: ('far',), 1: ('shoe_lace', 'shoe_tongue'), 2: ('shoe_lace', 'shoe_tongue', 'shoe_collar', 'neck', 'liner', 'shoe_out', 'board')}
    out = {}
    for g, keys in groups.items():
        for lv in range(3):
            Vs, Fs, base = [], [], 0
            for k in keys:
                if k in drop.get(lv, ()): continue
                r = rate[g][lv]
                if k in ('leg', 'arm') and lv: r = (.5, .26)[lv - 1]
                if k == 'glove' and lv: r = (.22, .09)[lv - 1]
                if k in ('neck', 'far'): r = 1
                if k == 'jersey' and not lv: few = len(low[k].data.polygons); true_up(low[k], J); stiff(low[k], J); finer(low[k], J)
                elif k == 'jersey': r *= few / len(low[k].data.polygons)      # (from further off nobody sees any of that)
                if k == 'board' and lv: import goalie; o = goalie.belts(low[k])
                else: o = low[k] if r == 1 else lod(low[k], r, k)
                lip = 0
                if lv == 0 and k in ('jersey', 'shorts'): o = copy(o, 'hem'); lip = len(o.data.vertices); hem(o); tri_normals(o)
                q = 'board' if k == 'far' else k
                for s in ((1, -1) if q in MIR or k.startswith('shoe') else (1,)):
                    V, F = gather(o, q, J, pre.get(k), s, lip)
                    Vs.append(V); Fs.append(F + base); base += len(V)
                if o is not low[k]: bpy.data.objects.remove(o)
            if g == 'lid':
                c = (lids.cage if kind == 'sk' else lids.mask_cage)(lv); paint(c, code(CAGE)); tri_normals(c)
                V, F = gather(c, 'cage', J, None); Vs.append(V); Fs.append(F + base); base += len(V)
                bpy.data.objects.remove(c)
            V, F = weld(np.concatenate(Vs), np.concatenate(Fs))
            out[f'{kind}_{g}{2 - lv}'] = (V, F)
            print(f'{kind}_{g}{2 - lv}', len(V), 'verts', len(F), 'tris')
    np.savez_compressed(f'{work}/mesh_{kind}.npz', **{k + '_v': v for k, (v, f) in out.items()}, **{k + '_f': f for k, (v, f) in out.items()})


# ------------------------------------------------------------------ stage 3: the file

def rest_bones(J):
    HYP = 3.45
    b = {'pel': ((0, HYP, 0), (.01, HYP + .15, 0)), 'spine': ((.01, HYP + .15, 0), (0, HYP + 2.12, 0)), 'head': ((.05, HYP + 2.30, 0), (.14, HYP + 3.00, 0))}     # (it sits this much lower in the game than it was sculpted: his neck shows now)
    for s, n in ((-1, 'L'), (1, 'R')):
        h, k, a, sh, el, hd = (mir_(J[q], s) for q in ('hip', 'knee', 'ank', 'sh', 'el', 'hand'))
        b['thigh' + n], b['shin' + n] = (h, k), (k, a)
        b['foot' + n] = (a, (a[0] + .5, a[1] - .32, a[2]))
        b['uarm' + n], b['farm' + n] = (sh, el), (el, hd)
        b['cap' + n] = b['slv' + n] = (sh, el)
        b['cuf' + n] = (el, hd)
    return {k: [list(p), list(q)] for k, (p, q) in b.items()}


def rec(V):
    """32 bytes a vertex: pos i16x3, loose u8, shade u8, normal i8x3, code u8, tangent i8x4, bones u8x4, weights u8x4, map uv u16x2, paint i16x2."""
    n = len(V)
    W = V[:, 16:16 + len(BONES)]
    top = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, top, 1); w = w / np.maximum(1e-6, w.sum(1, keepdims=True))
    wq = np.round(w * 255).astype('i'); wq[:, 0] += 255 - wq.sum(1)
    top = np.where(wq > 0, top, 0)
    a = np.zeros(n, dtype=[('p', '<i2', 3), ('l', 'u1'), ('o', 'u1'), ('n', 'i1', 3), ('c', 'u1'), ('t', 'i1', 4), ('b', 'u1', 4), ('w', 'u1', 4), ('u', '<u2', 2), ('ab', '<i2', 2)])
    a['p'] = np.clip(np.round(V[:, :3] * 2048), -32767, 32767)
    a['l'] = np.round(np.clip(V[:, 13], 0, 1) * 255)
    # (bare heads bring their own shade in one more column; the rest have theirs in a map)
    a['o'] = np.round(np.clip(V[:, 16 + len(BONES)], 0, 1) * 255) if V.shape[1] > 16 + len(BONES) else 255
    a['n'] = np.round(V[:, 3:6] * 127); a['c'] = V[:, 12]
    a['t'][:, :3] = np.round(V[:, 6:9] * 127); a['t'][:, 3] = np.where(V[:, 9] < 0, -127, np.where(V[:, 9] > 0, 127, 0))
    a['b'], a['w'] = top, wq
    a['u'][:, 0] = np.round(np.clip(V[:, 10], 0, 1) * 65535); a['u'][:, 1] = np.round(np.clip(1 - V[:, 11], 0, 1) * 65535)
    a['ab'] = np.clip(np.round(V[:, 14:16] * 4096), -32767, 32767)
    return a.tobytes()


def rigid(obs, bone, table):
    """Loose pieces that ride one bone whole, coloured by their own zone tag."""
    Vs, Fs, base = [], [], 0
    for o in obs:
        tri_normals(o)
        paint(o, code(table[o['zone']]))
        me = o.data; P = verts(o)
        nl = len(me.loops); vi = np.empty(nl, 'i'); me.loops.foreach_get('vertex_index', vi)
        N = np.empty(nl * 3, 'f'); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3)
        N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
        V = np.zeros((nl, 16 + len(BONES)))
        V[:, :3] = P[vi]; V[:, 3:6] = N; V[:, 10:12] = (0, 1); V[:, 12] = np.repeat(codes(o), 3)
        if bone == 'stick': V[:, 14:16] = P[vi][:, :2]
        V[:, 16 + BI[bone]] = 1
        Vs.append(V); Fs.append(np.arange(nl).reshape(-1, 3) + base); base += nl
    return weld(np.concatenate(Vs), np.concatenate(Fs))


def extras(work):
    """Both kinds of stick."""
    import stick as stickmod
    out = {}
    for nm, gk in (('stick_sk', False), ('stick_gk', True)):
        for lv in (1, 0):
            fresh(); out[nm + str(lv)] = rigid(stickmod.stick(gk, lv), 'stick', {'head': HEAD, 'string': STRING, 'shaft': SHAFT, 'tape': TAPE, 'dark': DARK})
    np.savez_compressed(f'{work}/mesh_x.npz', **{k + '_v': v for k, (v, f) in out.items()}, **{k + '_f': f for k, (v, f) in out.items()})
    print({k: (len(v), len(f)) for k, (v, f) in out.items()})


def planes(b, st):
    """Bytes regrouped by their place in the record: the same data, but it squeezes far better."""
    return np.frombuffer(b, 'u1').reshape(-1, st).T.tobytes()


def lost(M):
    """
    What's gone missing from the meshes for further away: any paint zone that's a good part of somebody up close and hardly there from
    across the floor. (Thinning that can't get rid of the small bits takes the big ones: a goalie's guards went like that, and an afro.)
    """
    bad = []
    for k, (V, F) in M.items():
        near = next((M[k[:-1] + n] for n in '21' if k[:-1] + n in M and n > k[-1]), None) if k[-1] in '01' else None
        if near is None: continue
        def zones(V, F):
            P = V[:, :3][F]; a = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
            return np.bincount(V[F[:, 0], 12].astype(int), a, 256)
        a, b = zones(*near), zones(V, F)
        bad += [f'{k} zone {c}: {b[c] / a[c]:.0%} left' for c in np.nonzero(a > .2 * a.sum())[0] if b[c] < .6 * a[c] and c != code(DARK)]
    return bad


def pack(work, out):
    """'CREW', length of the JSON, JSON, length of the squeezed meshes, the meshes (gzip), then the map pictures.
    Each mesh is its vertices in byte planes, then its indices as steps from the one before, in two byte planes."""
    from PIL import Image
    import gzip, io
    meta = {'order': BONES, 'bones': rest_bones(skater.joints()), 'bonesGk': rest_bones(skater.joints(True)), 'meshes': [], 'maps': []}
    blob, pics = b'', b''
    for kind in ('sk', 'gk', 'x', 'h0', 'h1', 'h2', 'h3', 'h4', 'h5'):
        if not os.path.exists(f'{work}/mesh_{kind}.npz'): sys.exit(f'no mesh_{kind}.npz in {work} yet: nothing written')
        d = np.load(f'{work}/mesh_{kind}.npz')
        M = {q[:-2]: (d[q], d[q[:-2] + '_f']) for q in d.files if q.endswith('_v')}
        # (sticks, hats and what's on a mask are built for every distance by hand, not thinned)
        gone = lost(M) if kind not in ('x', 'h4', 'h5') else []
        if gone: sys.exit('\n'.join(gone + ['nothing written']))
        for k, (V, F) in M.items():
            meta['meshes'].append({'name': k, 'nv': len(V), 'ni': F.size, 'o': len(blob)})
            blob += planes(rec(V), 32)
            i = F.reshape(-1).astype('i4')
            blob += planes(((i - np.concatenate([[0], i[:-1]])) & 65535).astype('<u2').tobytes(), 2)
        if kind not in ('sk', 'gk'): continue
        m = np.load(f'{work}/map_{kind}.npz')
        n, ao = m['n'], m['ao']
        q = lambda a: np.clip(np.round(a * 255), 0, 255).astype('u1')
        im = np.concatenate([q(n[:, :, 0] * .5 + .5), q(n[:, :, 1] * .5 + .5), q(ao)], 0)
        f = io.BytesIO(); Image.fromarray(im, 'L').convert('RGB').save(f, 'WEBP', quality=82, method=6)
        meta['maps'].append({'name': kind, 'o': len(pics), 'n': f.tell(), 's': n.shape[0]})
        pics += f.getvalue()
        print(kind, 'map', f.tell())
    mj = json.dumps(meta, separators=(',', ':')).encode(); mj += b' ' * (-len(mj) % 4)
    z = gzip.compress(blob, 9, mtime=0)
    open(out, 'wb').write(b'CREW' + struct.pack('<I', len(mj)) + mj + struct.pack('<I', len(z)) + z + pics)
    print('bytes', 12 + len(mj) + len(z) + len(pics), 'meshes', len(z), 'maps', len(pics))


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    os.makedirs(a[1], exist_ok=True)
    if a[0] == 'pack': pack(a[1], a[2])
    elif a[0] == 'extras': extras(a[1])
    else: {'sculpt': sculpt, 'lid': lid, 'game': game, 'again': again}[a[0]](a[1], a[2] if len(a) > 2 else 'sk')
