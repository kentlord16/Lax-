# Build the prop pack, or add, replace or drop single meshes in it. Occlusion is baked for new meshes on the way in.
#   bl/bin/python tools/blender/append.py -- public/models/props.bin all       every prop from scratch
#   bl/bin/python tools/blender/append.py -- public/models/props.bin cup       -> prop_cup
#   bl/bin/python tools/blender/append.py -- public/models/props.bin -barrel   takes prop_barrel out
#   bl/bin/python tools/blender/append.py -- public/models/bag.bin bag         the gear bag, in a file of its own: only fetched once there's one to open
#   bl/bin/python tools/blender/append.py -- public/models/bag.bin drop        THE DROP's crate in with it, prop_drop, and the lid that comes off it, prop_droplid
#   bl/bin/python tools/blender/append.py -- public/models/belt.bin belt       and the league belt: prop_belt, round a man, and prop_beltup, over his head
import os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import bpy
import bag, belt, clx, drop, props

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
path, names = args[0], args[1:]
meta, meshes = clx.read(path) if os.path.exists(path) else ({}, [])
if names == ['all']:
    meshes, names = [], list(props.ALL)
new = []


def put(nm, v, i):
    global meshes
    q8 = lambda x, m: max(-m, min(m, round(x)))
    vv = [[q8(x * 2048, 32767) for x in q[0:3]] + [q8(x * 127, 127) for x in q[3:6]] + [q[6], q[7], max(0, min(255, round(q[8] * 255))), q[9], round(q[10] * 255), round(q[11] * 255), 255] for q in v]
    meshes = [m for m in meshes if m['name'] != nm] + [{'name': nm, 'v': vv, 'i': i}]
    new.append(nm)
    print(nm, len(v), 'verts', len(i) // 3, 'tris')


for k in names:
    if k[0] == '-':
        meshes = [m for m in meshes if m['name'] not in (k[1:], 'prop_' + k[1:])]
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if k == 'bag':
        # zipped and open: the same points twice, so the game can pull one into the other
        for nm, (v, i) in zip(('prop_bag', 'prop_bago'), bag.build()): put(nm, v, i)
        continue
    if k == 'belt':
        for nm, (v, i) in zip(('prop_belt', 'prop_beltup'), belt.build()): put(nm, v, i)
        continue
    if k == 'drop':
        put('prop_drop', *props.export(drop.body()))
        bpy.ops.wm.read_factory_settings(use_empty=True)
        put('prop_droplid', *props.export(drop.lid()))
        continue
    v, i = props.export(getattr(props, k)())
    if k == 'lamp':
        # the pack format holds positions within 16 ft: ship the mast at quarter scale, drawn at 4x
        for q in v: q[0:3] = [round(x * 0.25, 4) for x in q[0:3]]
    put('prop_' + k, v, i)
clx.write(path, meta, meshes)
if new: subprocess.check_call([sys.executable, os.path.join(here, 'ao.py'), '--', path] + new)
