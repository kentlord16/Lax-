# Hair that shows under the helmet: "flow" out the back (short, long) and a beard behind the cage.
# Game local frame: x forward, y up, z right. Rigid on the head bone; one colour zone (0).
import bpy, bmesh, math
from mathutils import Vector

def B(p): return Vector((p[0], -p[2], p[1]))

def lock(pts, radii, res=0):
    cd = bpy.data.curves.new('lk', 'CURVE'); cd.dimensions = '3D'
    cd.bevel_depth = 1.0; cd.bevel_resolution = res; cd.use_fill_caps = True
    sp = cd.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts):
        sp.points[k].co = (*B(p), 1); sp.points[k].radius = radii[k]
    o = bpy.data.objects.new('lk', cd); bpy.context.scene.collection.objects.link(o)
    for q in bpy.context.selected_objects: q.select_set(False)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.shade_smooth()
    o['zone'] = 0
    return o

def flow(hc, length, lo=False):
    """Locks fanned round the back of the head, falling from under the shell and flicking out."""
    objs = []
    n = 7 if lo else 11
    for i in range(n):
        th = -1.25 + 2.5 * i / (n - 1)          # around the back
        a = math.pi + th
        cx, cz = math.cos(a), math.sin(a)
        L = length * (0.75 + 0.25 * math.cos(th * 1.1)) * (0.92 + 0.16 * ((i * 37) % 5) / 4)
        r0 = 0.44
        root = (hc[0] + 0.02 + cx * r0, hc[1] - 0.3, cz * r0 * 1.06)
        mid = (hc[0] + 0.02 + cx * (r0 + 0.05), hc[1] - 0.3 - L * 0.6, cz * (r0 + 0.05) * 1.06)
        end = (hc[0] + 0.02 + cx * (r0 + 0.17 + L * 0.12), hc[1] - 0.3 - L * 0.9, cz * (r0 + 0.17 + L * 0.12) * 1.06)
        tip = (hc[0] + 0.02 + cx * (r0 + 0.27 + L * 0.15), hc[1] - 0.3 - L * 0.82, cz * (r0 + 0.27 + L * 0.15) * 1.06)
        objs.append(lock([root, mid, end, tip], [0.085, 0.08, 0.06, 0.02], 0 if lo else 1))
    return objs

def beard(hipy):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=9, radius=1)
    o = bpy.context.active_object
    bm = bmesh.new(); bm.from_mesh(o.data)
    for v in bm.verts:
        v.co.x *= 0.24; v.co.y *= 0.29; v.co.z *= 0.2
    # keep the front-lower shell: jaw, chin and a moustache line
    kill = [f for f in bm.faces if not (f.calc_center_median().x > 0.06 and f.calc_center_median().z < 0.06)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(o.data); bm.free()
    so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = 0.04
    o.location = B((0.27, hipy + 2.74, 0))
    bpy.ops.object.transform_apply(location=True)
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.shade_smooth()
    o['zone'] = 0
    return [o]
