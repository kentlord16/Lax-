# A sculpted head for close-ups (replays, goal cams, portraits): it slips over the plain skull inside the
# helmet. Game local frame: x forward, y up, z right. Rigid on the head bone.
# Zones: 0 skin, 1 eye white, 2 iris, 3 brow, 4 lips, 5 eye black (the grease strip under each eye).
import bpy, bmesh, math

def _g(x, m, s): return math.exp(-((x - m) / s) ** 2)

def _add(o, zone):
    o['zone'] = zone
    return o

def face(hipy):
    cx, cy = 0.12, hipy + 2.92
    objs = []
    # the skull and face: a fine ball pushed about by a few soft bumps
    bpy.ops.mesh.primitive_uv_sphere_add(segments=52, ring_count=46, radius=1)
    o = bpy.context.active_object
    bm = bmesh.new(); bm.from_mesh(o.data)
    # crowd the grid into the face: rings toward eyes-to-mouth, columns toward the front
    for v in bm.verts:
        dy = v.co.z; lon = math.atan2(v.co.y, v.co.x); r = math.hypot(v.co.x, v.co.y)
        if r < 1e-5: continue
        lat = math.asin(max(-1, min(1, dy)))
        c = -0.26
        k = (lat - c) / (math.pi / 2 - c) if lat > c else (lat - c) / (math.pi / 2 + c)
        k = math.copysign(abs(k) ** 1.35 * 0.72 + abs(k) * 0.28, k)
        lat = c + k * ((math.pi / 2 - c) if k > 0 else (math.pi / 2 + c))
        lon = math.copysign((abs(lon) / math.pi) ** 1.5 * math.pi, lon)
        v.co = (math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))
    # the helmet hides the back
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x < -0.12], context='FACES')
    zone = {}
    for v in bm.verts:
        dx, dz, dy = v.co.x, -v.co.y, v.co.z          # game axes: forward, right, up
        x, y, z = dx * 0.385, dy * 0.49, dz * 0.345
        f = max(0.0, dx)                                # how much this faces forward
        az = abs(z)
        # flatten the face plane a little, pull the jaw in and square it off
        x -= 0.03 * f ** 3
        if y < 0:
            t = min(1, -y / 0.46)
            u = min(0.995, -dy)
            sq = (1 - u ** 2.9) ** (1 / 2.9) / math.sqrt(1 - u * u)   # squarer than a ball toward the jaw
            z *= sq * (1 - 0.3 * t ** 1.3)
            x *= (sq if dx > 0 else 1) * (1 - 0.1 * t ** 2)
            if dx < 0: x *= 1 - 0.5 * t                 # back of the neck
        x += 0.03 * _g(y, -0.375, 0.06) * _g(az, 0, 0.1) * f             # chin
        z += math.copysign(0.022, z) * _g(y, -0.27, 0.08) * _g(az, 0.2, 0.09) * (1 if dx > -0.3 else 0)  # jaw corners
        x += 0.03 * _g(y, -0.055, 0.055) * _g(az, 0.2, 0.065) * f          # cheekbones
        x += 0.032 * _g(y, 0.105, 0.04) * _g(az, 0.11, 0.1) * f            # brow ridge
        x -= 0.058 * _g(y, 0.03, 0.042) * _g(az, 0.125, 0.062) * f         # eye sockets
        x -= 0.018 * _g(y, -0.16, 0.06) * _g(az, 0.17, 0.05) * f           # hollow of the cheek
        # nose: a bridge that grows into a tip with two wings
        br = max(0.0, min(1.0, (0.075 - y) / 0.17)) if y > -0.125 else max(0.0, 1 - (-0.125 - y) / 0.03)
        x += (0.035 + 0.075 * br) * _g(az, 0, 0.032 + 0.02 * br) * (1 if y > -0.16 and y < 0.1 else 0) * f * min(1, br * 4)
        x += 0.03 * _g(y, -0.105, 0.026) * _g(az, 0.052, 0.022) * f
        # mouth: two lips with a line between
        w = max(0.0, 1 - (az / 0.11) ** 2)
        x += (0.024 * _g(y, -0.208, 0.017) + 0.03 * _g(y, -0.25, 0.02) - 0.03 * _g(y, -0.228, 0.007)) * w * f
        x -= 0.014 * _g(y, -0.3, 0.025) * _g(az, 0, 0.09) * f
        v.co.x, v.co.y, v.co.z = cx + x, -z, cy + y
    bm.to_mesh(o.data)
    # paint: split the lips and eye black off by face
    parts = {0: [], 4: [], 5: []}
    bm.faces.ensure_lookup_table()
    for fc in bm.faces:
        c = fc.calc_center_median()
        y, z = c.z - cy, abs(c.y)
        k = 0
        if c.x > cx + 0.2 and z < 0.102 and -0.228 - 0.044 * math.sqrt(1 - (z / 0.102) ** 2) < y < -0.228 + 0.03 * (1 - (z / 0.102) ** 2) - 0.006 * _g(z, 0, 0.018): k = 4
        elif c.x > cx + 0.15 and -0.075 - 0.02 * (z - 0.07) < y < -0.034 and 0.08 < z < 0.2: k = 5
        parts[k].append(fc.index)
    bm.free()
    for k, keep in parts.items():
        me = o.data.copy()
        b2 = bmesh.new(); b2.from_mesh(me); b2.normal_update()
        nm = {v.index: v.normal.copy() for v in b2.verts}
        b2.faces.ensure_lookup_table()
        ks = set(keep)
        # keep whole-head normals so the seams between colours don't show
        lay = b2.verts.layers.float_vector.new('n0')
        for v in b2.verts: v[lay] = nm[v.index]
        bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.index not in ks], context='FACES')
        b2.to_mesh(me); b2.free()
        q = bpy.data.objects.new('face%d' % k, me); bpy.context.scene.collection.objects.link(q)
        for p in me.polygons: p.use_smooth = True
        objs.append(_add(q, k))
    bpy.data.objects.remove(o)
    for sg in (-1, 1):
        ex, ey, ez = cx + 0.315, cy + 0.028, sg * 0.125
        # eyeball, iris, upper lid
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.056)
        e = bpy.context.active_object; e.location = (ex, -ez, ey); e.scale = (0.95, 1.12, 0.74)
        bpy.ops.object.transform_apply(location=True, scale=True); bpy.ops.object.shade_smooth()
        objs.append(_add(e, 1))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.03)
        e = bpy.context.active_object; e.location = (ex + 0.034, -ez * 0.97, ey + 0.004); e.scale = (0.75, 1, 1)
        bpy.ops.object.transform_apply(location=True, scale=True); bpy.ops.object.shade_smooth()
        objs.append(_add(e, 2))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.063)
        e = bpy.context.active_object
        b = bmesh.new(); b.from_mesh(e.data)
        bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().z < 0.024], context='FACES')
        b.to_mesh(e.data); b.free()
        e.scale = (0.97, 1.13, 0.78); e.rotation_euler = (sg * 0.12, 0.1, 0); e.location = (ex, -ez, ey)
        bpy.ops.object.transform_apply(location=True, scale=True, rotation=True); bpy.ops.object.shade_smooth()
        objs.append(_add(e, 0))
        # brow: a tapered bar, low at the nose (game face)
        n = 6
        pts = []
        for i in range(n):
            t = i / (n - 1)
            z = 0.045 + t * 0.15
            pts.append((cx + 0.385 - 0.09 * t ** 2.2, cy + 0.088 + 0.042 * math.sin(min(1, t * 1.25) * math.pi * 0.62) - 0.02 * t ** 3, sg * z))
        cd = bpy.data.curves.new('b', 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = 0.017; cd.bevel_resolution = 1; cd.use_fill_caps = True
        sp = cd.splines.new('POLY'); sp.points.add(n - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (p[0], -p[2], p[1], 1); sp.points[i].radius = 1.0 - 0.55 * (i / (n - 1)) ** 2
        bo = bpy.data.objects.new('b', cd); bpy.context.scene.collection.objects.link(bo)
        for q in bpy.context.selected_objects: q.select_set(False)
        bpy.context.view_layer.objects.active = bo; bo.select_set(True)
        bpy.ops.object.convert(target='MESH'); bpy.ops.object.shade_smooth()
        objs.append(_add(bo, 3))
    return objs
