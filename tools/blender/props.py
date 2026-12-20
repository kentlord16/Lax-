# Rink-side props: team benches, penalty-box stools, bottle crates and the timekeeper's table.
# Game local frame: x toward the rink, y up, z along the boards. Blender: (x, -z, y).
# Each mesh is rigid; zones: 0 metal, 1 team colour, 2 dark rubber, 3 white plastic, 4 team trim, 5 wood.
import bpy, bmesh, math
from mathutils import Vector

METAL, TEAM, DARK, WHITE, TRIM, WOOD = range(6)

def B(p): return Vector((p[0], -p[2], p[1]))
def G(v): return (v.x, v.z, -v.y)

def _sel(o):
    for q in bpy.context.selected_objects: q.select_set(False)
    bpy.context.view_layer.objects.active = o; o.select_set(True)

def box(c, half, zone, bevel=0.0, segs=1):
    """Axis-aligned box in game coords, centre c, half extents half (x, y, z)."""
    bpy.ops.mesh.primitive_cube_add(size=2)
    o = bpy.context.active_object
    o.scale = (half[0], half[2], half[1])
    o.location = B(c)
    bpy.ops.object.transform_apply(location=True, scale=True)
    if bevel > 0:
        m = o.modifiers.new('bv', 'BEVEL'); m.width = bevel; m.segments = segs; m.limit_method = 'NONE'
    o['zone'] = zone
    return o

def cyl(a, b, r, zone, n=8, cap=True):
    """Cylinder from a to b (game coords)."""
    a = Vector(B(a)); b = Vector(B(b)); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=d.length, end_fill_type='NGON' if cap else 'NOTHING')
    o = bpy.context.active_object
    o.location = (a + b) / 2
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(location=True, rotation=True)
    bpy.ops.object.shade_smooth()
    o['zone'] = zone
    return o

def bench(length=22.0):
    """Team bench: padded seat and backrest in the team colour on a steel frame, a rubber mat underfoot."""
    objs = []
    L = length / 2
    seat_y = 1.5
    # rubber floor mat the bench stands on
    objs.append(box((0.6, 0.04, 0), (2.4, 0.04, L + 0.8), DARK))
    # steel frame: legs every few feet, a rail under the seat and up the back
    n = max(2, int(length / 5.5) + 1)
    for i in range(n):
        z = -L + 0.5 + (length - 1.0) * i / (n - 1)
        objs.append(cyl((0.45, 0.0, z), (0.45, seat_y - 0.12, z), 0.07, METAL, 6))
        objs.append(cyl((-0.55, 0.0, z), (-0.55, 3.4, z), 0.07, METAL, 6))
        objs.append(cyl((-0.55, seat_y - 0.12, z), (0.45, seat_y - 0.12, z), 0.06, METAL, 6))
    objs.append(cyl((0.45, seat_y - 0.14, -L), (0.45, seat_y - 0.14, L), 0.07, METAL, 6))
    # seat pad and backrest pad, rounded
    objs.append(box((0.0, seat_y, 0), (0.62, 0.11, L), TEAM, 0.07, 2))
    objs.append(box((-0.62, 2.75, 0), (0.1, 0.55, L), TEAM, 0.06, 2))
    # a trim stripe along the backrest
    objs.append(box((-0.5, 3.05, 0), (0.02, 0.08, L - 0.2), TRIM))
    return objs

def stool():
    """Penalty-box stool: short bench, no back, on a mat."""
    objs = [box((0.4, 0.04, 0), (2.0, 0.04, 3.4), DARK)]
    for z in (-2.2, 2.2):
        objs.append(cyl((0.0, 0.0, z), (0.0, 1.38, z), 0.08, METAL, 6))
    objs.append(box((0.0, 1.5, 0), (0.55, 0.1, 2.6), WOOD, 0.05, 2))
    return objs

def crate():
    """A carrier of six water bottles."""
    objs = [box((0, 0.35, 0), (0.42, 0.35, 0.62), DARK, 0.04, 1)]
    for i in range(3):
        for j in range(2):
            x = -0.2 + j * 0.4; z = -0.4 + i * 0.4
            objs.append(cyl((x, 0.5, z), (x, 1.35, z), 0.15, WHITE, 8))
            objs.append(cyl((x, 1.35, z), (x, 1.5, z), 0.08, TRIM, 6))
    return objs

def table():
    """Timekeeper's table between the boxes, with a goal horn on it."""
    objs = [box((0, 0.04, 0), (1.6, 0.04, 4.0), DARK)]
    for x in (-0.6, 0.6):
        for z in (-3.2, 3.2):
            objs.append(cyl((x, 0, z), (x, 2.4, z), 0.06, METAL, 6))
    objs.append(box((0, 2.5, 0), (0.85, 0.08, 3.6), WOOD, 0.04, 1))
    objs.append(box((0, 2.95, 1.6), (0.4, 0.38, 0.5), DARK, 0.05, 1))       # scoreboard console
    objs.append(cyl((0.1, 2.6, -1.4), (0.1, 3.4, -1.4), 0.22, METAL, 10))  # horn body
    objs.append(cyl((0.1, 3.4, -1.4), (0.1, 3.55, -1.4), 0.36, TRIM, 12))
    return objs

def export(objs):
    """Evaluated (modifiers applied), triangulated, flat list in the game's vertex layout: rigid bone 0."""
    dg = bpy.context.evaluated_depsgraph_get()
    verts, idx = [], []
    for o in objs:
        z = o['zone']
        ev = o.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.normal_update()
        base = len(verts)
        # flat-ish props: split normals per face for crisp edges on boxes, smooth on round parts
        smooth = any(f.smooth for f in bm.faces)
        if smooth:
            for v in bm.verts:
                p = G(v.co); n = G(v.normal)
                verts.append([round(x, 4) for x in p] + [round(x, 3) for x in n] + [0, 0, 1.0, z, 0.0, 0.0])
            for f in bm.faces: idx += [base + lv.index for lv in f.verts]
        else:
            for f in bm.faces:
                n = G(f.normal)
                for lv in f.verts:
                    p = G(lv.co)
                    idx.append(len(verts))
                    verts.append([round(x, 4) for x in p] + [round(x, 3) for x in n] + [0, 0, 1.0, z, 0.0, 0.0])
        bm.free()
    return verts, idx

def build_all():
    out = {}
    for name, f in (('bench', bench), ('stool', stool), ('crate', crate), ('table', table)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        v, i = export(f())
        out['prop_' + name] = {'v': v, 'i': i}
        print('prop', name, len(v), len(i) // 3)
    return out
