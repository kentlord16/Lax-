# The app icon: one of our own players, helmet on, snarling, stick up with the ball in it. Rendered with Cycles
# from the same face and stick the game uses (the helmet is rebuilt finer here), over a burst drawn by icon_pack.py.
#   bl/bin/python tools/blender/icon.py -- /tmp/icon.png [size] [samples]
import bpy, bmesh, math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import face as facemod
import stick as stickmod

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
SIZE = int(args[1]) if len(args) > 1 else 1024
SAMP = int(args[2]) if len(args) > 2 else 48
PAD = 1.25   # drawn wider than the icon, so the Android one can pull back without running out of shoulder

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mat(name, col, rough=0.5, metal=0.0, coat=0.0, emit=0.0, sss=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(col), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.08
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (0.05, 0.02, 0.01)
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(col), 1)
        b.inputs['Emission Strength'].default_value = emit
    return m


SHELL = mat('shell', '#1b62ff', 0.28, 0, 1.0)
WHITE = mat('white', '#ffffff', 0.35, 0, 0.6)
CAGE = mat('cage', '#f4f6fa', 0.22, 0.25, 0.6)
DARK = mat('dark', '#0b0c10', 0.5)
SKIN = mat('skin', '#c98153', 0.5, sss=0.12)
LIP = mat('lip', '#a4513d', 0.45)
BLACK = mat('black', '#101114', 0.7)
EYE = mat('eye', '#ffffff', 0.12, 0, 1.0, 0.25)
IRIS = mat('iris', '#150c06', 0.1, 0, 1.0)
BROW = mat('brow', '#1c100a', 0.8)
MOUTH = mat('mouth', '#4a0d0d', 0.6)
TOOTH = mat('tooth', '#ffffff', 0.2, 0, 0.8, 0.15)
JERSEY = mat('jersey', '#1b62ff', 0.75)
HEAD = mat('head', '#ffffff', 0.3, 0, 0.7)
STR = mat('string', '#ffd21f', 0.6)
BALL = mat('ball', '#ffffff', 0.4, 0, 0.3, 0.2)
SHAFT = mat('shaft', '#14161b', 0.25, 0.7)

rig = bpy.data.objects.new('head', None)
sc.collection.objects.link(rig)


def put(o, m, parent=rig, smooth=True):
    o.data.materials.clear()
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.material_index = 0
        p.use_smooth = smooth
    if parent:
        o.parent = parent
    return o


def ball(loc, scale, m, seg=40, parent=rig, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = scale
    return put(o, m, parent)


def tube(pts, r, m, parent=rig, cyclic=False, taper=None):
    cd = bpy.data.curves.new('t', 'CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = r
    cd.bevel_resolution = 5
    cd.resolution_u = 12
    cd.use_fill_caps = True
    sp = cd.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
        sp.points[i].radius = taper[i] if taper else 1
    sp.order_u = 3
    sp.use_endpoint_u = not cyclic
    sp.use_cyclic_u = cyclic
    o = bpy.data.objects.new('t', cd)
    sc.collection.objects.link(o)
    o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


# ---- face: the game's own sculpt, pushed toward a snarl
H = -2.92
for o in facemod.face(H):
    z = o['zone']
    if z in (1, 2, 3):   # eyes and brows are remade bigger below
        o.hide_render = True
        continue
    if z == 0 and len(o.data.vertices) < 200:   # the small upper lids
        o.hide_render = True
        continue
    put(o, {0: SKIN, 4: LIP, 5: BLACK}[z])
    s = o.modifiers.new('s', 'SUBSURF')
    s.levels = s.render_levels = 1
cx = 0.12
for sg in (-1, 1):
    y = sg * 0.138
    ball((cx + 0.305, y, 0.022), (0.07, 0.098, 0.074), EYE)
    ball((cx + 0.366, y * 0.86, 0.016), (0.024, 0.04, 0.042), IRIS, 24)
    ball((cx + 0.389, y * 0.86 + 0.014, 0.034), (0.006, 0.011, 0.011), EYE, 12)
    # upper lid cuts the eye off at an angle: angry
    ball((cx + 0.3, y, 0.066), (0.086, 0.115, 0.05), SKIN, 32, rot=(sg * 0.42, 0.12, 0))
    # brow, down hard at the nose
    tube([(cx + 0.405, sg * 0.03, 0.045), (cx + 0.4, sg * 0.1, 0.098), (cx + 0.365, sg * 0.19, 0.142), (cx + 0.29, sg * 0.262, 0.138)], 0.03, BROW, taper=[1.15, 1.2, 1.0, 0.5])
# the mouth: open, teeth top and bottom
ball((cx + 0.285, 0, -0.262), (0.09, 0.142, 0.078), MOUTH, 40)
ring = []
for i in range(16):
    a = 2 * math.pi * i / 16
    c, s = math.cos(a), math.sin(a)
    ring.append((cx + 0.372 - 0.06 * c * c, 0.152 * c * (1 + 0.08 * s), -0.262 + 0.078 * s * (1 + 0.16 * c * c)))
tube(ring, 0.021, LIP, cyclic=True)
for k in range(-3, 4):
    y = k * 0.034
    x = cx + 0.366 - 1.6 * y * y
    ball((x, y, -0.216 - abs(k) * 0.0025), (0.013, 0.0165, 0.024), TOOTH, 16)
    if abs(k) < 3:
        ball((x - 0.006, y * 0.95, -0.309), (0.013, 0.0155, 0.018), TOOTH, 16)

# ---- helmet, finer than the game's
hc = Vector((0.09, 0, 0.08))
bpy.ops.mesh.primitive_uv_sphere_add(segments=72, ring_count=48, radius=0.5)
sh = bpy.context.active_object
bm = bmesh.new()
bm.from_mesh(sh.data)
kill = [f for f in bm.faces if (lambda c: (c.x > 0.13 + 0.25 * max(0, -c.z - 0.2) and c.z < 0.125) or c.z < -0.44)(f.calc_center_median())]
bmesh.ops.delete(bm, geom=kill, context='FACES')
for v in bm.verts:
    v.co.x *= 1.1
    v.co.y *= 0.95
    if v.co.z < -0.1 and v.co.x < 0:
        v.co.x -= (-0.1 - v.co.z) * 0.35
    # two raised ridges front to back
    r = math.exp(-((abs(v.co.y) - 0.15) / 0.035) ** 2) * max(0, min(1, (v.co.z - 0.2) * 6))
    v.co *= 1 + 0.045 * r
bm.to_mesh(sh.data)
bm.free()
so = sh.modifiers.new('so', 'SOLIDIFY')
so.thickness = 0.06
so.offset = 1
bv = sh.modifiers.new('bv', 'BEVEL')
bv.width = 0.014
bv.segments = 3
bv.limit_method = 'ANGLE'
bv.angle_limit = math.radians(50)
sh.location = hc
put(sh, SHELL)


def over(a0, a1, r, half, n=26):
    """A band laid front to back over the crown."""
    vs, fs = [], []
    for i in range(n):
        a = a0 + (a1 - a0) * i / (n - 1)
        for s in (-1, 1):
            vs.append((math.cos(a) * r * 1.1, s * half * (1 - 0.25 * i / n), math.sin(a) * r))
    for i in range(n - 1):
        fs.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    me = bpy.data.meshes.new('band')
    me.from_pydata(vs, [], fs)
    o = bpy.data.objects.new('band', me)
    sc.collection.objects.link(o)
    s = o.modifiers.new('s', 'SOLIDIFY')
    s.thickness = 0.02
    o.location = hc
    return put(o, WHITE)


over(0.42, 2.9, 0.575, 0.085)
# brim
brim = []
for i in range(15):
    a = -1.22 + 2.44 * i / 14
    brim.append((hc.x + math.cos(a) * 0.62, math.sin(a) * 0.535, hc.z + 0.135 - 0.05 * math.cos(a)))
tube(brim, 0.05, WHITE)
for sg in (-1, 1):
    ball((hc.x + 0.1, sg * 0.535, hc.z - 0.05), (0.075, 0.035, 0.075), WHITE, 32)
    # cheek guards
    ball((hc.x + 0.2, sg * 0.44, hc.z - 0.27), (0.16, 0.06, 0.19), SHELL, 36, rot=(0, 0.3, sg * -0.3))


def arc(z, r, a, n=13, dz=0.0):
    return [(hc.x + 0.05 + math.cos(-a + 2 * a * i / (n - 1)) * r, math.sin(-a + 2 * a * i / (n - 1)) * r * 0.93, z + dz * math.cos(-a + 2 * a * i / (n - 1))) for i in range(n)]


# cage: eyes clear between the top two bars, the mouth between the next two
R = 0.027
tube(arc(hc.z - 0.17, 0.615, 1.15), R, CAGE)
tube(arc(hc.z - 0.44, 0.555, 1.05), R, CAGE)
tube(arc(hc.z - 0.545, 0.47, 0.95), R, CAGE)
for sg in (-1, 1):
    a = 0.56
    pts = [(hc.x + 0.05 + math.cos(a) * r, sg * math.sin(a) * r * 0.93, z) for r, z in ((0.6, hc.z + 0.07), (0.615, hc.z - 0.17), (0.6, hc.z - 0.31), (0.555, hc.z - 0.44), (0.47, hc.z - 0.545))]
    tube(pts, R, CAGE)
ball((hc.x + 0.415, 0, hc.z - 0.55), (0.07, 0.16, 0.08), SHELL, 48)

# ---- neck and shoulders
ball((0.0, 0, -0.46), (0.25, 0.24, 0.32), SKIN)
ball((-0.06, 0, -1.1), (0.52, 1.02, 0.55), JERSEY, 56, None)
tube([(0.26 * math.cos(a) + 0.0, 0.31 * math.sin(a), -0.63 - 0.05 * math.cos(a)) for a in [2 * math.pi * i / 16 for i in range(16)]], 0.05, WHITE, None, True)

# ---- the stick, up beside his head with the ball in it
st = bpy.data.objects.new('stick', None)
sc.collection.objects.link(st)
for o in stickmod.build():
    z = o['zone']
    put(o, HEAD if z == stickmod.HEADP else STR, st)
    if z == stickmod.HEADP and len(o.data.vertices) > 60:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = 0.012
        b.segments = 3
    if z == stickmod.STRING:   # chunkier netting: it has to read at 60 pixels
        d = o.modifiers.new('d', 'DISPLACE')
        d.strength = 0.012
        d.mid_level = 0
tube([(0, -0.05, 0), (0, -1.2, 0), (0, -2.6, 0)], 0.055, SHAFT, st)
ball((0, 0.55, 0.07), (0.235, 0.235, 0.235), BALL, 48, st)
st.scale = (1.0, 1.0, 1.0)

# ---- pose, lens, light
rig.rotation_euler = (math.radians(-8), math.radians(1), math.radians(-13))
st.location = (-0.16, 0.6, 0.06)
st.rotation_euler = (math.radians(90 - 4), math.radians(-17), math.radians(80))
cam = bpy.data.cameras.new('c')
cam.lens = 62 / PAD
co = bpy.data.objects.new('c', cam)
sc.collection.objects.link(co)
sc.camera = co
co.location = (3.3, 0.0, -0.4)
tgt = Vector((0.0, 0.1, 0.05))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()


def area(loc, size, power, col, at=(0.1, 0, 0)):
    L = bpy.data.lights.new('a', 'AREA')
    L.size = size
    L.energy = power
    L.color = lin(col)
    o = bpy.data.objects.new('a', L)
    sc.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


area((3.0, -2.2, 2.6), 1.6, 215, '#fff3e0')      # key, up front
area((2.6, 2.6, -0.6), 2.4, 40, '#ffd9b0')       # soft fill
area((-1.8, 2.6, 1.4), 1.4, 230, '#ffc24a')      # hot rims either side
area((-1.8, -2.6, 1.0), 1.4, 230, '#ff7a2a')
area((1.6, 0, -2.4), 2.0, 26, '#ff9a4a')         # bounce
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.55, 0.7, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.35
sc.render.engine = 'CYCLES'
sc.cycles.samples = SAMP
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = int(SIZE * PAD)
sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
