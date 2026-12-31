# Shared modelling helpers for the player builder: lofted limbs, unions, cloth, decimation.
# Game local frame: x forward, y up, z to the player's right. Blender: (x, -z, y).
import math
import bpy, bmesh
import numpy as np
from mathutils import Vector


def B(p):
    return Vector((p[0], -p[2], p[1]))


def G(v):
    return (v.x, v.z, -v.y)


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(len(a)))


def unit(a):
    l = math.sqrt(sum(x * x for x in a)) or 1
    return tuple(x / l for x in a)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def smooth01(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def crom(P, t):
    """Catmull-Rom through rows of numbers; t in 0..len-1."""
    n = len(P)
    i = min(n - 2, max(0, int(t)))
    f = t - i
    p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(n - 1, i + 2)]
    return [0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3) for a, b, c, d in zip(p0, p1, p2, p3)]


def sup(c, s, rf, rb, ro, ri, p):
    """A point on a four-quadrant superellipse: rf/rb front and back, ro/ri outer (+z) and inner."""
    rx = rf if c >= 0 else rb
    rz = ro if s >= 0 else ri
    k = 2.0 / p
    return (rx * math.copysign(abs(c) ** k, c), rz * math.copysign(abs(s) ** k, s))


def mesh_ob(name, V, F, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in V], [], F)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return ob


def loft(name, st, axis_x=(1, 0, 0), n=24, sub=4, cap=True, side=1):
    """
    A limb from rows of stations: (x, y, z, front, back, outer, inner, power).
    `side` flips outer and inner for the left limbs. Rings run square to the path.
    """
    m = (len(st) - 1) * sub + 1
    rows = [crom([list(s) for s in st], i / sub) for i in range(m)]
    V, F = [], []
    for i, r in enumerate(rows):
        a = rows[max(0, i - 1)]
        b = rows[min(m - 1, i + 1)]
        d = unit((b[0] - a[0], b[1] - a[1], b[2] - a[2]))
        X = axis_x
        X = unit(tuple(X[k] - d[k] * dot(X, d) for k in range(3)))
        Z = cross(X, d)
        if Z[2] * side < 0:
            Z = tuple(-q for q in Z)
        for k in range(n):
            an = 2 * math.pi * k / n
            x, z = sup(math.cos(an), math.sin(an), r[3], r[4], r[5], r[6], r[7] if len(r) > 7 else 2)
            V.append(B((r[0] + X[0] * x + Z[0] * z, r[1] + X[1] * x + Z[1] * z, r[2] + X[2] * x + Z[2] * z)))
    for i in range(m - 1):
        for k in range(n):
            k2 = (k + 1) % n
            F.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
    if cap:
        F.append(tuple(range(n)))
        F.append(tuple((m - 1) * n + k for k in range(n)))
    ob = mesh_ob(name, V, F)
    fix_normals(ob)
    return ob


def fix_normals(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)
    bm.free()


def ball(name, c, r, seg=24, rings=16, rot=None):
    """Ellipsoid at a game-space centre with game-space radii (x, y, z)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1)
    o = bpy.context.active_object
    o.name = name
    o.scale = (r[0], r[2], r[1])
    if rot:
        o.rotation_euler = rot
    o.location = B(c)
    bpy.ops.object.transform_apply(location=True, scale=True, rotation=True)
    bpy.ops.object.shade_smooth()
    return o


def rbox(name, c, h, r=0.3, rot=None, seg=3):
    """A box with rounded edges: game-space centre and half sizes, r = share of the smallest side that is rounded."""
    bpy.ops.mesh.primitive_cube_add(size=2)
    o = bpy.context.active_object
    o.name = name
    o.scale = (h[0], h[2], h[1])
    bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new('b', 'BEVEL')
    b.width = min(h) * r * 2 if r < 1 else r
    b.segments = seg
    b.limit_method = 'NONE'
    if rot:
        o.rotation_euler = rot
    o.location = B(c)
    apply(o)
    bpy.ops.object.transform_apply(location=True, rotation=True)
    bpy.ops.object.shade_smooth()
    return o


def only(ob):
    for q in list(bpy.context.selected_objects):
        q.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply(ob):
    """Bake an object's modifiers into its mesh."""
    only(ob)
    bpy.ops.object.convert(target='MESH')
    return ob


def join(obs, name):
    for q in list(bpy.context.selected_objects):
        q.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    obs[0].name = name
    return obs[0]


def remesh(ob, voxel, smooth=0, adapt=0.0):
    """One watertight skin over overlapping pieces."""
    only(ob)
    ob.data.remesh_voxel_size = voxel
    ob.data.remesh_voxel_adaptivity = adapt
    bpy.ops.object.voxel_remesh()
    if smooth:
        s = ob.modifiers.new('s', 'SMOOTH')
        s.factor = 0.5
        s.iterations = smooth
        apply(ob)
    ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons))
    return ob


def cut_off(ob, co, no, near=None, keep_edge=True):
    """Remove everything past a plane (game coords). `near(p)` limits which faces the cut may touch."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    faces = [f for f in bm.faces if near is None or near(G(f.calc_center_median()))]
    vs, es = set(), set()
    for f in faces:
        vs.update(f.verts)
        es.update(f.edges)
    pc, pn = B(co), B(no).normalized()
    bmesh.ops.bisect_plane(bm, geom=list(vs) + list(es) + faces, plane_co=pc, plane_no=pn)
    kill = [f for f in bm.faces if (f.calc_center_median() - pc).dot(pn) > 0 and (near is None or near(G(f.calc_center_median())))]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()


def verts(ob):
    """(n, 3) game-space positions."""
    n = len(ob.data.vertices)
    a = np.empty(n * 3)
    ob.data.vertices.foreach_get('co', a)
    a = a.reshape(-1, 3)
    return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)


def set_verts(ob, P):
    a = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).reshape(-1)
    ob.data.vertices.foreach_set('co', a)
    ob.data.update()


def copy(ob, name):
    o = ob.copy()
    o.data = ob.data.copy()
    o.name = name
    bpy.context.scene.collection.objects.link(o)
    return o


def cloth(ob, body, pins, frames=40, scale=0.257, bend=0.6, tens=12, comp=8, shrink=0.0, thick=0.006, wind=None, quality=7, mass=0.35, selfc=False, grav=1.0):
    """
    Drape `ob` over `body`. The sim runs at life size (the model is about seven units tall). `pins(p)` gives
    each vertex 0 free .. 1 held. Negative `shrink` makes the cloth a little too big, which is where folds come from.
    """
    P = verts(ob)
    vg = ob.vertex_groups.new(name='pin')
    for i, p in enumerate(P):
        w = pins(p)
        if w > 0.001:
            vg.add([i], min(1.0, w), 'REPLACE')
    for o in (ob, body):
        o.scale = (scale,) * 3
        only(o)
        bpy.ops.object.transform_apply(scale=True)
    cm = body.modifiers.new('col', 'COLLISION')
    body.collision.thickness_outer = thick
    body.collision.thickness_inner = 0.05
    body.collision.cloth_friction = 12
    c = ob.modifiers.new('cloth', 'CLOTH')
    s = c.settings
    s.quality = quality
    s.mass = mass
    s.air_damping = 2.0
    s.tension_stiffness = tens
    s.compression_stiffness = comp
    s.shear_stiffness = tens * 0.5
    s.bending_stiffness = bend
    s.tension_damping = 5
    s.compression_damping = 5
    s.shear_damping = 5
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1.0
    s.shrink_min = shrink
    s.effector_weights.gravity = grav
    c.collision_settings.distance_min = thick
    c.collision_settings.collision_quality = 3
    c.collision_settings.use_self_collision = selfc
    c.collision_settings.self_distance_min = 0.004
    c.point_cache.frame_start = 1
    c.point_cache.frame_end = frames
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    apply(ob)
    body.modifiers.remove(cm)
    for o in (ob, body):
        o.scale = (1 / scale,) * 3
        only(o)
        bpy.ops.object.transform_apply(scale=True)
    ob.vertex_groups.clear()
    sc.frame_set(1)
    return ob


def decimate(ob, tris, sym=False):
    only(ob)
    t = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if t <= tris:
        return ob
    d = ob.modifiers.new('d', 'DECIMATE')
    d.ratio = tris / t
    d.use_collapse_triangulate = True
    if sym:
        d.use_symmetry = True
        d.symmetry_axis = 'Y'
    apply(ob)
    return ob


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
