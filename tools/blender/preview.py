# render an exported json mesh with zone colours (kit preview)
import bpy, sys, json, math
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
D = json.load(open(args[0]))
d = {'v': [], 'i': []}
for part in args[1].split('+'):
    base = len(d['v']); d['v'] += D[part]['v']; d['i'] += [x + base for x in D[part]['i']]
out = args[2]
pose = args[3] if len(args) > 3 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
cols = [(0.78,0.55,0.4),(0.1,0.35,0.85),(0.95,0.95,0.95),(0.08,0.2,0.6),(0.95,0.95,0.95),(0.08,0.08,0.1),(0.9,0.9,0.88),(0.08,0.08,0.1),(0.1,0.35,0.85),(0.8,0.82,0.85),(0.93,0.93,0.9),(0.1,0.1,0.1),(0.1,0.35,0.85),(0.1,0.35,0.85),(0.95,0.95,0.95),(0.85,0.85,0.8)]
V = d['v']; I = d['i']
me = bpy.data.meshes.new('m')
me.from_pydata([Vector((v[0], -v[2], v[1])) for v in V], [], [tuple(I[k:k+3]) for k in range(0, len(I), 3)])
ob = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(ob)
mats = []
for c in cols:
    m = bpy.data.materials.new('z'); m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
    me.materials.append(m)
for k, p in enumerate(me.polygons):
    p.material_index = V[I[k*3]][9]; p.use_smooth = True
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16
sc.render.resolution_x = 1000; sc.render.resolution_y = 700
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.4, 0.42, 0.46, 1)
L = bpy.data.lights.new('sun', 'SUN'); L.energy = 3.5
lo = bpy.data.objects.new('sun', L); sc.collection.objects.link(lo); lo.rotation_euler = (0.6, 0.3, 0.9)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = float(args[4]) if len(args) > 4 else 8.5
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
tgt = Vector((0, 0, float(args[5]) if len(args) > 5 else 3.2))
for nm, p in {'front': (12, 0, 0.3), 'side': (0, -12, 0.3), 'q': (-8, -8, 3)}.items():
    co.location = tgt + Vector(p)
    co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{out}_{nm}.png'
    bpy.ops.render.render(write_still=True)
