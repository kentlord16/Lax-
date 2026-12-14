# Lacrosse stick head: local frame x across, y along the stick (0 = throat), z out of the face.
import bpy, bmesh, math, sys, json
from mathutils import Vector
HEADP, STRING = 14, 15
def outline(n=40):
    pts = []
    def w(y):  # half width along the sidewall
        t = max(0, min(1, y / 0.78)); t = t * t * (3 - 2 * t)
        return 0.075 + 0.33 * t
    # right sidewall up, scoop across, left sidewall down
    for i in range(n // 2 + 1):
        y = 0.8 * i / (n // 2)
        pts.append((w(y), y, 0.0))
    for i in range(1, 12):
        a = math.pi * i / 12
        pts.append((0.405 * math.cos(a), 0.8 + 0.2 * math.sin(a), 0.07 * math.sin(a) ** 2))
    for i in range(n // 2, -1, -1):
        y = 0.8 * i / (n // 2)
        pts.append((-w(y), y, 0.0))
    return pts
def curve_obj(pts, cyclic, extrude, bevel, res=1, name='c'):
    cd = bpy.data.curves.new(name, 'CURVE'); cd.dimensions = '3D'
    cd.extrude = extrude; cd.bevel_depth = bevel; cd.bevel_resolution = res
    sp = cd.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts): sp.points[k].co = (*p, 1)
    sp.use_cyclic_u = cyclic
    o = bpy.data.objects.new(name, cd); bpy.context.scene.collection.objects.link(o)
    for q in bpy.context.selected_objects: q.select_set(False)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.shade_smooth()
    return o
def build():
    objs = []
    ol = outline()
    side = curve_obj(ol, False, 0.05, 0.026, 1, 'side'); side['zone'] = HEADP; objs.append(side)
    # throat: short tapered collar where the shaft goes in
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.085, radius2=0.07, depth=0.22, location=(0, -0.05, 0), rotation=(math.pi / 2, 0, 0))
    th = bpy.context.active_object; bpy.ops.object.shade_smooth(); th['zone'] = HEADP; objs.append(th)
    # pocket strings: sag back (-z) toward the middle, deepest a bit above centre
    def depth(x, y):
        hw = max(0.06, 0.075 + 0.33 * min(1, y / 0.78))
        u = max(0, 1 - (x / hw) ** 2)
        v = math.sin(math.pi * min(1, y / 0.95))
        return -0.22 * u * v ** 1.3
    for xi in (-0.6, -0.3, 0.0, 0.3, 0.6):
        pts = []
        for k in range(13):
            y = 0.04 + 0.9 * k / 12
            hw = 0.075 + 0.33 * min(1, (y / 0.78)) if y < 0.8 else 0.405 * math.sqrt(max(0, 1 - ((y - 0.8) / 0.2) ** 2))
            x = xi * hw
            pts.append((x, y, depth(x, y)))
        o = curve_obj(pts, False, 0.0, 0.009, 0, 's'); o['zone'] = STRING; objs.append(o)
    for y in (0.15, 0.3, 0.45, 0.6, 0.72, 0.84):
        hw = 0.075 + 0.33 * min(1, (y / 0.78)) if y < 0.8 else 0.405 * math.sqrt(max(0, 1 - ((y - 0.8) / 0.2) ** 2))
        pts = [(hw * (2 * k / 10 - 1) * 0.96, y, depth(hw * (2 * k / 10 - 1) * 0.96, y)) for k in range(11)]
        o = curve_obj(pts, False, 0.0, 0.008, 0, 's'); o['zone'] = STRING; objs.append(o)
    return objs
