# Rink-side props: team benches, penalty-box stools, bottle crates and the timekeeper's table.
# Game local frame: x toward the rink, y up, z along the boards. Blender: (x, -z, y).
# Each mesh is rigid; zones: 0 metal, 1 team colour, 2 dark rubber, 3 white plastic, 4 team trim, 5 wood, 6 lamp glass (drawn unlit).
import bpy, bmesh, math
from mathutils import Vector

METAL, TEAM, DARK, WHITE, TRIM, WOOD, LIGHT = range(7)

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

def cone(a, b, r1, r2, zone, n=8):
    """Tapered tube from a (radius r1) to b (radius r2), game coords."""
    a = Vector(B(a)); b = Vector(B(b)); d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r1, radius2=r2, depth=d.length, end_fill_type='NOTHING')
    o = bpy.context.active_object
    o.location = (a + b) / 2
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(location=True, rotation=True)
    bpy.ops.object.shade_smooth()
    o['zone'] = zone
    return o

def tilt(objs, pivot, ang):
    """Pitch objects about the game z axis through pivot (positive tips the front, +x, down)."""
    import mathutils
    P = Vector(B(pivot))
    R = mathutils.Matrix.Rotation(-ang, 4, Vector(B((0, 0, 1))) - Vector(B((0, 0, 0))))
    M = mathutils.Matrix.Translation(P) @ R @ mathutils.Matrix.Translation(-P)
    for o in objs:
        o.data.transform(M)
    return objs

def lamp():
    """Floodlight mast: footing, tapered pole with a ladder up the back, a service deck and a bank of eight lamps pitched down at the floor."""
    objs = []
    H = 45.0
    objs.append(box((0, 0.6, 0), (1.3, 0.6, 1.3), WHITE, 0.12, 1))            # concrete footing
    objs.append(box((0, 1.28, 0), (0.85, 0.08, 0.85), METAL, 0.03, 1))        # base plate
    objs.append(cone((0, 1.2, 0), (0, H, 0), 0.62, 0.34, METAL, 10))           # pole
    objs.append(box((0.62, 5.5, 0), (0.12, 0.7, 0.45), DARK, 0.04, 1))        # junction box
    objs.append(cyl((0.5, 6.2, 0.0), (0.42, H - 0.5, 0.0), 0.07, DARK, 5, False))  # conduit
    # ladder up the back
    for zz in (-0.42, 0.42):
        objs.append(cyl((-0.82, 7.0, zz), (-0.62, H - 0.6, zz), 0.06, METAL, 5, False))
    y = 7.6
    while y < H - 1:
        t = (y - 7.0) / (H - 7.6)
        xx = -0.82 + 0.2 * t
        objs.append(cyl((xx, y, -0.42), (xx, y, 0.42), 0.045, METAL, 4, False))
        y += 1.25
    # service deck with a guard rail
    objs.append(box((-0.1, H - 0.1, 0), (1.5, 0.1, 4.6), DARK, 0.03, 1))
    for zz in (-4.5, 4.5):
        objs.append(cyl((-1.5, H, zz), (-1.5, H + 3.0, zz), 0.06, METAL, 5))
    objs.append(cyl((-1.5, H + 3.0, -4.5), (-1.5, H + 3.0, 4.5), 0.06, METAL, 5))
    objs.append(cyl((-1.5, H + 1.6, -4.5), (-1.5, H + 1.6, 4.5), 0.05, METAL, 5))
    objs.append(box((-1.5, H + 0.25, 0), (0.04, 0.25, 4.5), TRIM))           # safety-yellow kick plate
    # lamp frame: two rails and the uprights holding them
    for yy in (H + 1.0, H + 3.6):
        objs.append(cyl((0.35, yy, -4.4), (0.35, yy, 4.4), 0.09, METAL, 6))
    for zz in (-4.4, 0.0, 4.4):
        objs.append(cyl((0.35, H, zz), (0.35, H + 4.4, zz), 0.08, METAL, 6))
    # eight lamp heads, two rows, pitched down toward the floor
    for yy in (H + 1.0, H + 3.6):
        for zz in (-3.3, -1.1, 1.1, 3.3):
            head = [box((0.95, yy, zz), (0.5, 0.55, 0.92), TEAM, 0.12, 1),
                    box((1.47, yy, zz), (0.04, 0.46, 0.8), LIGHT, 0.02, 1),
                    box((1.5, yy + 0.58, zz), (0.16, 0.04, 0.96), METAL),     # visor
                    cyl((0.35, yy, zz), (0.5, yy, zz), 0.12, METAL, 6)]
            objs += tilt(head, (0.35, yy, zz), 0.55)
    return objs

def rounded(pts, rad, n=5):
    """Polyline with each inside corner replaced by an arc of radius rad (game coords in and out)."""
    P = [Vector(p) for p in pts]
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]
        u = (a - b).normalized(); w = (c - b).normalized()
        ang = u.angle(w)
        t = min(rad / math.tan(ang / 2), (a - b).length * 0.45, (c - b).length * 0.45)
        p0 = b + u * t; p1 = b + w * t
        # quadratic bezier through the corner reads as a weld bend at this size
        for k in range(n + 1):
            s = k / n
            out.append(p0 * (1 - s) ** 2 + b * 2 * (1 - s) * s + p1 * s * s)
    out.append(P[-1])
    return [tuple(v) for v in out]

def pipe(pts, r, zone, res=8, closed=False):
    """Round tube swept along a polyline (game coords), capped."""
    cu = bpy.data.curves.new('pipe', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = max(1, res // 4 - 1)
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        v = B(p); sp.points[i].co = (v.x, v.y, v.z, 1)
    sp.use_cyclic_u = closed
    sp.use_smooth = True
    o = bpy.data.objects.new('pipe', cu)
    bpy.context.collection.objects.link(o)
    o['zone'] = zone
    return o

def goal():
    """The net frame: posts and crossbar bent from one pipe, a swept-back base and stays, foot plates and net hooks.
    Local x points out of the mouth toward the floor; z runs across the mouth."""
    W, H, D = 3.3, 4.9, 3.6
    BW = W * 0.55
    objs = []
    objs.append(pipe(rounded([(0, 0.02, -W), (0, H, -W), (0, H, W), (0, 0.02, W)], 0.42), 0.16, TEAM, 12))
    objs.append(pipe(rounded([(0, 0.12, -W), (-D, 0.12, -BW), (-D, 0.12, BW), (0, 0.12, W)], 0.5), 0.11, TEAM, 8))
    for sz in (-1, 1):
        objs.append(pipe([(0, H - 0.1, sz * (W - 0.1)), (-D, 0.16, sz * BW)], 0.07, TEAM, 8))
        objs.append(box((0, 0.025, sz * W), (0.34, 0.025, 0.34), DARK, 0.02, 1))   # foot plate
        objs.append(box((-0.3, 0.12, sz * (W - 0.2)), (0.22, 0.05, 0.08), TEAM, 0.02, 1))  # base gusset
    # white net hooks along the posts, crossbar and base
    hooks = []
    k = 0.5
    while k < H - 0.4:
        for sz in (-1, 1): hooks.append((-0.17, k, sz * W))
        k += 0.62
    k = -W + 0.45
    while k < W - 0.4:
        hooks.append((-0.17, H, k)); k += 0.62
    for (x, y, z) in hooks:
        objs.append(box((x, y, z), (0.05, 0.08, 0.05), WHITE))
    return objs

def plank(x0, x1, top, thick, zh, zone, grooves=2):
    """Extruded aluminium plank along z (game coords): ribbed top, closed ends."""
    w = x1 - x0
    prof = [(x0, top - thick), (x0, top)]
    for k in range(1, grooves + 1):
        c = x0 + w * k / (grooves + 1)
        prof += [(c - 0.04, top), (c - 0.03, top - 0.035), (c + 0.03, top - 0.035), (c + 0.04, top)]
    prof += [(x1, top), (x1, top - thick)]
    me = bpy.data.meshes.new('plank')
    bm = bmesh.new()
    A = [bm.verts.new(B((x, y, -zh))) for (x, y) in prof]
    Bv = [bm.verts.new(B((x, y, zh))) for (x, y) in prof]
    n = len(prof)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((A[i], A[j], Bv[j], Bv[i]))
    bm.faces.new(list(reversed(A)))
    bm.faces.new(Bv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('plank', me)
    bpy.context.collection.objects.link(o)
    o['zone'] = zone
    return o

def bleach():
    """One 20 ft run of a bleacher row: two ribbed foot planks with a painted nosing, a seat plank on brackets
    and the riser sheet down to the row below. Origin: middle of the row at deck height, x toward the rink."""
    L = 10.0
    objs = [plank(-0.6, 0.33, 0.0, 0.14, L, METAL), plank(0.37, 1.3, 0.0, 0.14, L, METAL),
            box((1.32, -0.07, 0), (0.035, 0.075, L), TRIM),                    # painted nosing
            box((1.355, -0.95, 0), (0.02, 0.8, L), DARK),                      # riser sheet
            plank(-1.33, -0.6, 1.45, 0.14, L, METAL, 1)]
    for z in (-L + 0.6, 0.0, L - 0.6):
        objs.append(box((-0.97, 0.66, z), (0.05, 0.66, 0.05), DARK))          # seat bracket
        objs.append(box((-0.97, 1.27, z), (0.36, 0.04, 0.05), DARK))          # seat cleat
    return objs

def sclock():
    """Shot clock: a bevelled housing on two brackets, a bezel round a recessed black face (the digits are drawn live), a horn on top.
    Faces +x. Origin at the foot of the brackets, which sit on the glass rail."""
    objs = []
    W, Hh, D = 1.55, 0.95, 0.4                      # half width (z), half height, half depth
    cy = 0.85 + Hh                                   # housing centre height
    for z in (-0.9, 0.9):
        objs.append(box((-0.05, 0.42, z), (0.12, 0.42, 0.08), DARK))          # bracket legs
        objs.append(box((-0.05, 0.03, z), (0.32, 0.03, 0.2), METAL))          # foot clamp on the rail
    objs.append(box((-0.05, 0.86, 0), (0.18, 0.05, 1.05), METAL))             # cross bar under the housing
    objs.append(box((0, cy, 0), (D, Hh, W), DARK, 0.1, 2))                    # housing
    objs.append(box((D - 0.02, cy, 0), (0.05, Hh - 0.1, W - 0.1), TRIM, 0.03, 1))   # bezel
    objs.append(box((D + 0.02, cy, 0), (0.03, Hh - 0.2, W - 0.2), DARK))     # recessed face
    objs.append(box((0, cy + Hh + 0.05, 0), (D - 0.05, 0.05, W - 0.15), METAL))    # top cap
    objs.append(cyl((0.0, cy + Hh + 0.08, 0.95), (0.0, cy + Hh + 0.35, 0.95), 0.12, METAL, 10))   # horn stem
    objs.append(cone((0.0, cy + Hh + 0.35, 0.95), (0.35, cy + Hh + 0.42, 0.95), 0.1, 0.24, METAL, 12))  # horn bell
    return objs

def glight():
    """Goal light: a base on the rail, a short neck, a red dome in a wire cage. Origin at the base."""
    objs = []
    objs.append(box((0, 0.08, 0), (0.42, 0.08, 0.42), DARK, 0.04, 1))        # base plate
    objs.append(cyl((0, 0.16, 0), (0, 0.4, 0), 0.24, METAL, 12))             # neck
    objs.append(cyl((0, 0.4, 0), (0, 0.52, 0), 0.4, DARK, 16))               # collar
    objs.append(cyl((0, 0.52, 0), (0, 1.05, 0), 0.34, LIGHT, 16))            # lens
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=6, radius=0.34)
    o = bpy.context.active_object
    o.location = B((0, 1.05, 0))
    bpy.ops.object.transform_apply(location=True)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < B((0, 1.04, 0)).z], context='VERTS')
    bm.to_mesh(o.data); bm.free()
    bpy.ops.object.shade_smooth()
    o['zone'] = LIGHT
    objs.append(o)
    # cage: four ribs over the dome and a ring at the waist
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        c, sn = math.cos(a), math.sin(a)
        pts = [(c * 0.4, 0.52, sn * 0.4), (c * 0.4, 1.05, sn * 0.4), (c * 0.28, 1.3, sn * 0.28), (0, 1.42, 0)]
        objs.append(pipe(pts, 0.025, METAL, 4))
    ring = [(math.cos(a) * 0.4, 0.8, math.sin(a) * 0.4) for a in [i * math.pi / 8 for i in range(16)]]
    objs.append(pipe(ring, 0.025, METAL, 4, closed=True))
    return objs

def lathe(prof, zone, n=28):
    """Surface of revolution round the game's y axis from a (radius, height) profile, smooth shaded."""
    bm = bmesh.new()
    vs = [bm.verts.new(B((r, h, 0))) for r, h in prof]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=n, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    me = bpy.data.meshes.new('lathe'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('lathe', me)
    bpy.context.collection.objects.link(o)
    _sel(o)
    bpy.ops.object.shade_smooth()
    o['zone'] = zone
    return o

def cup():
    """The Street Cup: a gold bowl with a rolled lip on a knotted stem, two looping handles, on a stepped
    octagonal plinth with a white name band. Origin at the foot of the plinth, 2.3 ft tall; the handles
    span 1.4 ft so a player's hands close on them in a hoist."""
    objs = []
    # plinth: dark, two steps, a white band between them (zone 3) for the engraving
    objs.append(cyl((0, 0, 0), (0, 0.16, 0), 0.4, DARK, 8))
    objs.append(cyl((0, 0.16, 0), (0, 0.27, 0), 0.34, WHITE, 8))
    objs.append(cyl((0, 0.27, 0), (0, 0.38, 0), 0.3, DARK, 8))
    # the metal: foot, stem with a knot, the bowl flaring to a rolled lip, back down inside to a floor
    prof = [(0.0, 0.38), (0.25, 0.38), (0.27, 0.41), (0.2, 0.46), (0.12, 0.52), (0.085, 0.62), (0.085, 0.72),
            (0.15, 0.77), (0.15, 0.82), (0.085, 0.87), (0.09, 0.98), (0.17, 1.06), (0.3, 1.16), (0.4, 1.3),
            (0.46, 1.48), (0.49, 1.68), (0.52, 1.84), (0.56, 1.9), (0.54, 1.94), (0.5, 1.92), (0.45, 1.78),
            (0.4, 1.56), (0.25, 1.4), (0.0, 1.38)]
    objs.append(lathe(prof, METAL, 32))
    # a band round the bowl's belly in team trim
    band = [(0.465, 1.5), (0.475, 1.54), (0.48, 1.6), (0.47, 1.64)]
    objs.append(lathe([(r + 0.012, h) for r, h in band], TRIM, 32))
    # handles: a loop each side, out from the upper bowl, round and back in low
    for sgn in (-1, 1):
        pts = [(0, 1.76, sgn * 0.49), (0, 1.8, sgn * 0.64), (0, 1.66, sgn * 0.72), (0, 1.42, sgn * 0.66), (0, 1.3, sgn * 0.42)]
        objs.append(pipe(rounded(pts, 0.1, 4), 0.045, METAL, 8))
    return objs

def barrel():
    """A 55-gallon drum turned burn barrel: rolled ribs, a painted band, open top with charred logs poking out.
    Origin at its foot, 2.9 ft tall, 1.9 ft across. The fire itself is drawn live by the game."""
    objs = []
    R0 = 0.95
    # the drum wall: out and up with two rolling hoops, over the lip and down inside to the fire bed
    prof = [(0.0, 0.0), (R0 - 0.05, 0.0), (R0, 0.05), (R0, 0.9), (R0 + 0.04, 0.95), (R0, 1.0), (R0, 1.9),
            (R0 + 0.04, 1.95), (R0, 2.0), (R0, 2.84), (R0 + 0.03, 2.9), (R0 - 0.04, 2.9), (R0 - 0.06, 2.84),
            (R0 - 0.06, 2.3), (0.0, 2.3)]
    objs.append(lathe(prof, METAL, 18))
    # a band of old paint between the hoops
    band = [(R0 + 0.008, 1.25), (R0 + 0.008, 1.65)]
    objs.append(lathe(band, TRIM, 18))
    # the fire bed: charred and dark
    objs.append(cyl((0, 2.3, 0), (0, 2.42, 0), R0 - 0.1, DARK, 10))
    # split logs and pallet slats leaning out of the top
    for ang, lean, ln in ((0.3, 0.35, 1.5), (2.3, 0.5, 1.3), (4.1, 0.28, 1.6), (5.4, 0.6, 1.1)):
        x0, z0 = math.cos(ang) * 0.35, math.sin(ang) * 0.35
        x1, z1 = x0 + math.cos(ang) * lean, z0 + math.sin(ang) * lean
        objs.append(cyl((x0, 2.35, z0), (x1, 2.35 + ln, z1), 0.11, WOOD, 6))
    return objs

def speaker():
    """A street sound-system stack: a big bass bin with two woofer holes, a mid-top with a horn, corner caps.
    Faces +x (toward the floor). Origin at its foot, 5 ft tall. The woofer cones are a separate mesh so they can pump."""
    objs = []
    # bass bin and the top box
    objs.append(box((0, 1.4, 0), (0.85, 1.4, 1.0), DARK, 0.06, 2))
    objs.append(box((0, 3.65, 0), (0.75, 0.85, 0.9), DARK, 0.06, 2))
    # baffles a shade off the cabinet (zone 2 again, but stepped out so they catch light differently)
    objs.append(box((0.86, 1.4, 0), (0.02, 1.3, 0.9), METAL))
    objs.append(box((0.76, 3.65, 0), (0.02, 0.78, 0.82), METAL))
    # the top's horn: a flared mouth
    objs.append(cone((0.78, 3.9, 0), (0.6, 3.9, 0), 0.5, 0.18, DARK, 12))
    objs.append(cyl((0.78, 3.35, 0), (0.8, 3.35, 0), 0.24, TRIM, 12))
    # metal corner caps on the bin
    for y in (0.05, 2.75):
        for z in (-0.95, 0.95):
            for x in (-0.8, 0.8):
                objs.append(box((x, y, z), (0.09, 0.09, 0.09), WHITE))
    # a stripe of the crew's colour across the bin's top edge
    objs.append(box((0.0, 2.72, 0), (0.86, 0.05, 1.01), TEAM))
    return objs

def woofer():
    """One woofer: a steel ring, rubber surround, paper cone and dust cap, facing +x, 1.2 ft across.
    Origin on the back of the cone, so it mounts flush on a baffle."""
    objs = []
    objs.append(cone((0.0, 0, 0), (0.1, 0, 0), 0.62, 0.6, METAL, 18))
    objs.append(cyl((0.08, 0, 0), (0.1, 0, 0), 0.62, METAL, 18, cap=False))
    objs.append(cone((0.1, 0, 0), (0.06, 0, 0), 0.6, 0.5, DARK, 18))
    objs.append(cone((0.06, 0, 0), (0.0, 0, 0), 0.5, 0.15, TRIM, 18))
    objs.append(cyl((0.0, 0, 0), (0.05, 0, 0), 0.15, DARK, 12))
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
    for name, f in (('bench', bench), ('stool', stool), ('crate', crate), ('table', table), ('lamp', lamp), ('goal', goal), ('bleach', bleach), ('sclock', sclock), ('glight', glight), ('cup', cup), ('barrel', barrel), ('speaker', speaker), ('woofer', woofer)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        v, i = export(f())
        if name == 'lamp':
            # the pack format holds positions within 16 ft: ship the mast at quarter scale, drawn at 4x
            for q in v: q[0:3] = [round(x * 0.25, 4) for x in q[0:3]]
        out['prop_' + name] = {'v': v, 'i': i}
        print('prop', name, len(v), len(i) // 3)
    return out
