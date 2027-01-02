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

def cord(pts, r, zone, n=5):
    """Thin round cord through a list of points (game coords), closed at the far end (the near one starts inside something)."""
    P = [B(p) for p in pts]
    bm = bmesh.new()
    rings = []
    up = Vector((0.31, 0.17, 0.93)).normalized()
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        u = (up - d * up.dot(d)).normalized(); w = d.cross(u)
        up = u
        rings.append([bm.verts.new(p + (u * math.cos(k / n * math.tau) + w * math.sin(k / n * math.tau)) * r) for k in range(n)])
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])).smooth = True
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('cord'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('cord', me)
    bpy.context.collection.objects.link(o)
    o['zone'] = zone
    return o

def goal():
    """The net frame: posts and crossbar bent from one pipe, a swept-back base and stays, foot plates, and the rail the net's
    laced to. Local x points out of the mouth toward the floor; z runs across the mouth."""
    W, H, D = 3.3, 4.9, 3.6
    BW = W * 0.55
    objs = []
    objs.append(pipe(rounded([(0, 0.02, -W), (0, H, -W), (0, H, W), (0, 0.02, W)], 0.42), 0.16, TEAM, 12))
    objs.append(pipe(rounded([(0, 0.12, -W), (-D, 0.12, -BW), (-D, 0.12, BW), (0, 0.12, W)], 0.5), 0.11, TEAM, 8))
    for sz in (-1, 1):
        objs.append(pipe([(0, H - 0.1, sz * (W - 0.1)), (-D, 0.16, sz * BW)], 0.07, TEAM, 8))
        objs.append(box((0, 0.025, sz * W), (0.34, 0.025, 0.34), DARK, 0.02, 1))   # foot plate
        objs.append(box((-0.3, 0.12, sz * (W - 0.2)), (0.22, 0.05, 0.08), TEAM, 0.02, 1))  # base gusset
    # a thin rail stands off the back of the posts and the bar on studs, and the net's laced to it: a turn and a half of cord
    # round the rail at every knot, and the end of it off into the net. (A replay can stand right behind it)
    def rail(a, b, out, net):
        """From a to b along the pipe's middle; `out`: which way it stands off; `net`: which way the net goes from it."""
        a, b, out, net = Vector(a), Vector(b), Vector(out).normalized(), Vector(net).normalized()
        d = (b - a).normalized(); side = d.cross(out)
        off = out * 0.245
        objs.append(cord([a + off, b + off], 0.034, TEAM, 7))
        n = round((b - a).length / 0.62)
        for i in range(n + 1):
            p = a + (b - a) * (i / n)
            objs.append(cyl(p + out * 0.13, p + off, 0.034, TEAM, 8, False))
            if i == n: break
            m = p + (b - a) * (0.5 / n) + off
            turn = []
            for k in range(12):
                t = k / 11
                an = t * 1.6 * math.tau
                turn.append(m + (net * math.cos(an) + side * math.sin(an)) * (0.062 if k else 0.02) + d * (t - 0.5) * 0.12)
            turn.append(turn[-1] + (net * 1.3 + (turn[-1] - turn[-2]).normalized()).normalized() * 0.1)
            turn.append(m + net * 0.3 + d * 0.1)
            objs.append(cord(turn, 0.023, WHITE, 5))
    for sz in (-1, 1):
        rail((0, 0.42, sz * W), (0, H - 0.5, sz * W), (-1, 0, -sz * 0.12), (-1, 0, -sz * 0.4))
    rail((0, H, -W + 0.5), (0, H, W - 0.5), (-1, -0.75, 0), (-0.6, -0.8, 0))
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

def lathe(prof, zone, n=28, out=False):
    """Surface of revolution round the game's y axis from a (radius, height) profile, smooth shaded. `out` turns it to face outward
    whichever way the profile was drawn."""
    bm = bmesh.new()
    vs = [bm.verts.new(B((r, h, 0))) for r, h in prof]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=n, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    if out:
        bm.normal_update()
        c = sum((q.calc_center_median() for q in bm.faces), Vector()) / len(bm.faces)
        if sum((q.calc_center_median() - c).dot(q.normal) * q.calc_area() for q in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('lathe'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('lathe', me)
    bpy.context.collection.objects.link(o)
    _sel(o)
    bpy.ops.object.shade_smooth()
    o['zone'] = zone
    return o

def turned(f, n, m, zone, smooth=True):
    """A skin round the y axis: f(u, v) -> (radius, height) for u once round, v up; n round, m up."""
    bm = bmesh.new()
    rows = []
    for j in range(m + 1):
        row = []
        for i in range(n):
            a = i / n * math.tau
            r, y = f(i / n, j / m)
            row.append(bm.verts.new(B((r * math.cos(a), y, r * math.sin(a)))))
        rows.append(row)
    for j in range(m):
        for i in range(n):
            k = (i + 1) % n
            bm.faces.new((rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for q in bm.faces: q.smooth = smooth
    me = bpy.data.meshes.new('turned'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('turned', me)
    bpy.context.collection.objects.link(o)
    o['zone'] = zone
    return o

def cup():
    """The Street Cup: a trash can, plated, with the dents left in. It stands on a lump of kerb with the winners' plates
    screwed to it and a chain round its neck; big looped handles, a lid that never sat straight, a lacrosse ball for a
    knob and the holder's colour on the shield. Origin at its foot, 2.3 ft tall; the handles span 1.5 ft and close on a
    player's hands at the belly (y 1.3) in a hoist. Zones: 0 the can's metal, 1 the fittings' metal, 2 dark, 3 white, 4 the
    holder's colour, 5 concrete."""
    ST = 5
    objs = []
    # the kerb: a rough-cut block, corners knocked off, two stubs of rebar left in it
    import random
    rnd = random.Random(8)
    k = box((0, 0.19, 0), (0.42, 0.19, 0.42), ST, 0.05, 1)
    bpy.context.view_layer.objects.active = k
    bm = bmesh.new(); bm.from_mesh(k.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    for v in bm.verts:
        p = G(v.co)
        o = 0.022 if p[1] > 0.02 else 0.0
        v.co += Vector((rnd.uniform(-o, o), rnd.uniform(-o, o), rnd.uniform(-o, o) * 0.7))
    bm.to_mesh(k.data); bm.free()
    for q in k.data.polygons: q.use_smooth = False
    objs.append(k)
    for z, t in ((0.24, 0.5), (-0.3, 0.2)):
        objs.append(cyl((-0.3, 0.26, z), (-0.36 - t * 0.14, 0.52, z + 0.05), 0.022, DARK, 5))
    # the plates, one to a side, with a screw in each corner
    for a in range(4):
        c, s_ = round(math.cos(a * math.pi / 2)), round(math.sin(a * math.pi / 2))
        half = (0.012, 0.085, 0.26) if c else (0.26, 0.085, 0.012)
        objs.append(box((c * 0.436, 0.2, s_ * 0.436), half, TEAM))
        half = (0.012, 0.05, 0.2) if c else (0.2, 0.05, 0.012)
        objs.append(box((c * 0.447, 0.2, s_ * 0.447), half, DARK, 0.0))
        half = (0.012, 0.012, 0.15) if c else (0.15, 0.012, 0.012)
        for y in (0.222, 0.178):
            objs.append(box((c * 0.453, y, s_ * 0.453), half, TEAM, 0.0))
    # foot and stem
    objs.append(lathe([(0.0, 0.375), (0.27, 0.375), (0.29, 0.4), (0.27, 0.43), (0.17, 0.47), (0.12, 0.54), (0.11, 0.62), (0.12, 0.68), (0.2, 0.73), (0.3, 0.75), (0.0, 0.75)], TEAM, 24, True))
    # a chain slung round it
    n = 15
    for i in range(n):
        a = i / n * math.tau
        y = 0.585 + 0.028 * math.sin(a * 2 + 0.6)
        r = 0.185
        c, sn = math.cos(a), math.sin(a)
        t = (-sn, 0.0, c)
        u = (c * 0.25, 1.0, sn * 0.25) if i % 2 else (c, 0.12, sn)
        L = math.sqrt(sum(q * q for q in u)); u = tuple(q / L for q in u)
        pts = []
        for j in range(7):
            q = j / 7 * math.tau
            e, f = math.cos(q) * 0.054, math.sin(q) * 0.034
            pts.append((r * c + t[0] * e + u[0] * f, y + t[1] * e + u[1] * f, r * sn + t[2] * e + u[2] * f))
        objs.append(pipe(pts, 0.0125, TEAM, 4, True))
    # the can: ribs pressed into it, two hoops, wider at the top, and three good dents
    dents = [(0.13, 0.36, 0.16, 0.075), (0.62, 0.62, 0.13, 0.06), (0.84, 0.22, 0.12, 0.05)]
    def body(u, v):
        y = 0.75 + v * 1.0
        r = 0.31 + 0.115 * v
        rib = min(1, max(0, (v - 0.1) / 0.05)) * min(1, max(0, (0.88 - v) / 0.05))
        hoop = math.exp(-((v - 0.5) / 0.022) ** 2)
        r += 0.011 * math.cos(u * math.tau * 18) * rib * (1 - hoop) + 0.02 * hoop
        for du, dv, w, k in dents:
            x = abs(u - du); x = min(x, 1 - x)
            r -= k * math.exp(-((x * 2.3 / w) ** 2 + ((v - dv) / (w * 1.25)) ** 2))
        return r, y
    objs.append(turned(body, 72, 20, METAL))
    # rolled rims top and bottom, and the dark inside showing under the lid
    objs.append(lathe([(0.3, 0.74), (0.33, 0.745), (0.345, 0.775), (0.325, 0.805), (0.3, 0.8)], TEAM, 28, True))
    objs.append(lathe([(0.415, 1.72), (0.45, 1.725), (0.468, 1.755), (0.45, 1.787), (0.415, 1.785), (0.4, 1.74)], TEAM, 32, True))
    objs.append(lathe([(0.41, 1.70), (0.0, 1.70)], DARK, 16))
    # the lid, never quite on straight: a dome with a pressed ring, and the ball for a knob
    lid = lathe([(0.478, 1.775), (0.488, 1.79), (0.478, 1.812), (0.44, 1.83), (0.37, 1.87), (0.33, 1.878), (0.3, 1.9), (0.22, 1.945), (0.1, 1.975), (0.0, 1.98)], METAL, 32, True)
    skirt = lathe([(0.47, 1.73), (0.478, 1.775)], TEAM, 32, True)
    neck = lathe([(0.13, 1.965), (0.09, 1.99), (0.075, 2.03), (0.1, 2.05)], TEAM, 12, True)
    top = lathe([(0.0, 2.02)] + [(0.135 * math.sin(i / 9 * math.pi), 2.155 - 0.135 * math.cos(i / 9 * math.pi)) for i in range(1, 9)] + [(0.0, 2.29)], WHITE, 16, True)
    tilt([lid, skirt, neck, top], (0, 1.79, 0), 0.075)
    objs += [lid, skirt, neck, top]
    # handles: out from under the rim, round, curling back in to the belly
    for s_ in (-1, 1):
        pts = [(0, 1.62, s_ * 0.415), (0, 1.74, s_ * 0.56), (0, 1.72, s_ * 0.72), (0, 1.5, s_ * 0.755), (0, 1.26, s_ * 0.66), (0, 1.1, s_ * 0.5), (0, 1.14, s_ * 0.365)]
        objs.append(pipe(rounded(pts, 0.12, 3), 0.048, TEAM, 8))
        for y, z in ((1.62, 0.418), (1.14, 0.362)):
            objs.append(cyl((0, y, s_ * (z - 0.02)), (0, y, s_ * (z + 0.03)), 0.085, TEAM, 10))
    # the holder's shield on the front, bolted on, a star on it
    sh = [(-0.17, 0.2), (0.17, 0.2), (0.18, 0.0), (0.12, -0.15), (0.0, -0.24), (-0.12, -0.15), (-0.18, 0.0)]
    def plate(pts, x0, x1, zone):
        bm = bmesh.new()
        A = [bm.verts.new(B((x0, 1.4 + y, z))) for z, y in pts]
        C = [bm.verts.new(B((x1, 1.4 + y, z))) for z, y in pts]
        bm.faces.new(C); bm.faces.new(list(reversed(A)))
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            bm.faces.new((A[i], A[j], C[j], C[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        me = bpy.data.meshes.new('plate'); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new('plate', me); bpy.context.collection.objects.link(o)
        o['zone'] = zone
        return o
    objs.append(plate([(z * 1.16, y * 1.13) for z, y in sh], 0.36, 0.432, TEAM))
    objs.append(plate(sh, 0.40, 0.447, TRIM))
    st = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        r = 0.118 if i % 2 == 0 else 0.05
        st.append((r * math.cos(a), r * math.sin(a) + 0.01))
    objs.append(plate(st, 0.44, 0.462, WHITE))
    return objs

def spool():
    """A cable reel stood on end, the street's idea of a plinth: two ends of rough planks on a slatted core, bolts through
    them, the last few turns of cable still on it. Origin on the floor, 2.05 ft tall, 2.7 ft across."""
    import random
    rnd = random.Random(4)
    objs = []
    R, T = 1.35, 0.15
    for y0, lay in ((0.0, 0.2), (1.9, 1.1)):
        # planks: a disc cut in five, each its own height, edges knocked about
        w = 2 * R / 5
        for i in range(5):
            z0, z1 = -R + i * w + 0.012, -R + (i + 1) * w - 0.012
            dy = rnd.uniform(-0.012, 0.012)
            pts = []
            m = 7
            for k in range(m):
                z = z0 + (z1 - z0) * k / (m - 1)
                pts.append((math.sqrt(max(0.0, R * R - z * z)) + rnd.uniform(-0.02, 0.012), z))
            loop = pts + [(-x + rnd.uniform(-0.012, 0.012), z) for x, z in reversed(pts)]
            ca, sa = math.cos(lay), math.sin(lay)
            bm = bmesh.new()
            lo = [bm.verts.new(B((x * ca - z * sa, y0 + dy, x * sa + z * ca))) for x, z in loop]
            hi = [bm.verts.new(B((x * ca - z * sa, y0 + T + dy, x * sa + z * ca))) for x, z in loop]
            bm.faces.new(hi); bm.faces.new(list(reversed(lo)))
            n = len(loop)
            for k in range(n):
                j = (k + 1) % n
                bm.faces.new((lo[k], lo[j], hi[j], hi[k]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            me = bpy.data.meshes.new('plank'); bm.to_mesh(me); bm.free()
            o = bpy.data.objects.new('plank', me); bpy.context.collection.objects.link(o)
            o['zone'] = WOOD
            objs.append(o)
        # bolts and their washers
        for k in range(4):
            a = 0.5 + k * math.pi / 2
            x, z = math.cos(a) * 0.5, math.sin(a) * 0.5
            y = y0 + (T if y0 > 1 else -0.02)
            objs.append(cyl((x, y - 0.02, z), (x, y + 0.045, z), 0.075, METAL, 6))
    # the core, in staves
    for k in range(12):
        a = k / 12 * math.tau
        o = box((0.66, 1.02, 0), (0.05, 0.88, 0.155), WOOD)
        o.rotation_euler = (0, 0, a)
        _sel(o)
        bpy.ops.object.transform_apply(location=True, rotation=True)
        objs.append(o)
    # what's left of the cable
    for k in range(4):
        pts = [(math.cos(q / 20 * math.tau) * 0.78, 0.25 + k * 0.155 + 0.02 * math.sin(q / 20 * math.tau * 2 + k), math.sin(q / 20 * math.tau) * 0.78) for q in range(20)]
        objs.append(pipe(pts, 0.078, DARK, 6, True))
    pts = [(math.cos(q / 11 * 2.6) * (0.86 + q * 0.012), 0.66 - q * 0.05, math.sin(q / 11 * 2.6) * (0.86 + q * 0.012)) for q in range(12)]
    objs.append(pipe(pts, 0.078, DARK, 6))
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

def bottle():
    """A squeeze bottle for the top of the cage: soft body pinched at the grip, a band in the team's colour, screw cap, pull spout.
    Stands on its foot at the origin, a foot tall."""
    n = 18
    body = [(0.0, 0.012), (0.10, 0.0), (0.148, 0.012), (0.166, 0.045), (0.168, 0.33), (0.158, 0.37), (0.138, 0.405), (0.132, 0.44),
            (0.138, 0.475), (0.158, 0.51), (0.168, 0.55), (0.166, 0.62), (0.148, 0.68), (0.118, 0.715), (0.112, 0.72)]
    cap = [(0.112, 0.712), (0.136, 0.716), (0.140, 0.73), (0.140, 0.80), (0.130, 0.818), (0.085, 0.845), (0.058, 0.852)]
    spout = [(0.052, 0.848), (0.046, 0.90), (0.046, 0.93), (0.062, 0.945), (0.062, 0.985), (0.048, 1.0), (0.0, 1.0)]
    band = [(0.1695, 0.095), (0.1725, 0.10), (0.1725, 0.285), (0.1695, 0.29)]
    return [lathe(body, WHITE, n), lathe(band, TEAM, n), lathe(cap, TEAM, n), lathe(spout, TRIM, 12)]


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

ALL = ('bench', 'stool', 'crate', 'table', 'lamp', 'goal', 'bleach', 'sclock', 'glight', 'cup', 'spool', 'barrel', 'speaker', 'woofer', 'bottle')
