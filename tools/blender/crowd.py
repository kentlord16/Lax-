# Crowd fans: three poses, local frame x toward the rink, y up, z right. Zones: 0 shirt, 1 skin, 2 pants, 3 hair/hat.
import bpy, bmesh, math
from mathutils import Vector
SHIRT, SKIN, PANTS, HAIR = 0, 1, 2, 3
def B(p): return Vector((p[0], -p[2], p[1]))
def G(v): return (v.x, v.z, -v.y)
POSES = {
    'A': {'el': (-0.02, 1.72, 0.5), 'ha': (0.14, 1.32, 0.44)},
    'B': {'el': (0.06, 2.8, 0.62), 'ha': (0.12, 3.35, 0.68)},
    'C': {'el': (0.16, 1.86, 0.46), 'ha': (0.44, 2.16, 0.09)},
}
FULL, LIGHT = 0.22, 0.1  # share of triangles kept: near rows, back rows
def fan(pose, subs, decim):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    J, R, E = {}, {}, []
    def j(n, p, r): J[n] = p; R[n] = r if isinstance(r, tuple) else (r, r)
    j('hip', (0, 1.25, 0), (0.34, 0.25)); j('waist', (0.01, 1.45, 0), (0.33, 0.24)); j('chest', (0.03, 2.0, 0), (0.4, 0.27))
    j('neck', (0.03, 2.4, 0), 0.13)
    E += [('hip', 'waist'), ('waist', 'chest'), ('chest', 'neck')]
    P = POSES[pose]
    for s, n in ((-1, 'L'), (1, 'R')):
        j('kn' + n, (0.03, 0.64, s * 0.17), 0.15); j('an' + n, (0.0, 0.1, s * 0.18), 0.12); j('to' + n, (0.22, 0.04, s * 0.18), 0.1)
        j('sh' + n, (0.0, 2.18, s * 0.44), 0.15)
        el = P['el']; ha = P['ha']
        j('el' + n, (el[0], el[1], s * el[2]), 0.11); j('ha' + n, (ha[0], ha[1], s * ha[2]), 0.1)
        E += [('hip', 'kn' + n), ('kn' + n, 'an' + n), ('an' + n, 'to' + n), ('chest', 'sh' + n), ('sh' + n, 'el' + n), ('el' + n, 'ha' + n)]
    names = list(J)
    me = bpy.data.meshes.new('fan')
    me.from_pydata([B(J[k]) for k in names], [(names.index(a), names.index(b)) for a, b in E], [])
    ob = bpy.data.objects.new('fan', me); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    sk = ob.modifiers.new('skin', 'SKIN'); sk.use_smooth_shade = True
    for i, k in enumerate(names):
        r = R[k]; me.skin_vertices[0].data[i].radius = (r[1], r[0])
    me.skin_vertices[0].data[names.index('hip')].use_root = True
    if subs:
        sb = ob.modifiers.new('sub', 'SUBSURF'); sb.levels = subs
    if decim < 1:
        d = ob.modifiers.new('dec', 'DECIMATE'); d.ratio = decim
    bpy.ops.object.convert(target='MESH')
    bm = bmesh.new(); bm.from_mesh(ob.data)
    # a proper round head (decimated skin heads went boxy), a touch taller than wide, chin forward
    lo = decim < 0.15
    from mathutils import Matrix
    hm = Matrix.Translation(B((0.07, 2.72, 0))) @ Matrix.Diagonal((0.29, 0.27, 0.33, 1))
    bmesh.ops.create_uvsphere(bm, u_segments=7 if lo else 10, v_segments=5 if lo else 7, radius=1.0, matrix=hm)
    # crisp cuts: waist line, wrists, neck, hair line
    for co, no in (((0, 1.36, 0), (0, 1, 0)), ((0, 2.44, 0), (0, 1, 0)), ((0, 2.78, 0), (0, 1, 0))):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=B(co), plane_no=Vector((no[0], -no[2], no[1])))
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update()
    verts, idx, key = [], [], {}
    el = P['el']; ha = P['ha']
    for f in bm.faces:
        c = G(f.calc_center_median())
        y = c[1]
        if y > 2.44 and abs(c[2]) < 0.36:
            z = HAIR if (y > 2.8 or (c[0] < -0.1 and y > 2.66)) else SKIN
        elif y > 2.32 and abs(c[2]) < 0.24:
            z = SKIN
        elif y > 2.32 and abs(c[2]) < 0.2:
            z = SKIN
        elif y < 1.36:
            z = PANTS if y > 0.16 else HAIR  # shoes share the dark hair zone
        else:
            # forearms and hands are skin
            sgn = 1 if c[2] >= 0 else -1
            hand = Vector((ha[0], ha[1], sgn * ha[2])); elb = Vector((el[0], el[1], sgn * el[2]))
            pv = Vector((c[0], c[1], c[2]))
            t = (pv - elb).dot(hand - elb) / max(1e-6, (hand - elb).length_squared)
            dist = (pv - (elb + (hand - elb) * max(0, min(1, t)))).length
            z = SKIN if (t > 0.3 and dist < 0.15 and (abs(c[2]) > 0.32 or c[0] > 0.3)) else SHIRT
        for lv in f.verts:
            k = (lv.index, z)
            if k not in key:
                key[k] = len(verts)
                p = G(lv.co); n = G(lv.normal)
                verts.append([round(x, 4) for x in p] + [round(x, 3) for x in n] + [0, 0, 1.0, z, 0.0, 0.0])
            idx.append(key[k])
    bm.free()
    return verts, idx
