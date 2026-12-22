# Add (or replace) meshes in the shipped pack without rebuilding the players: new meshes go at the end.
# Occlusion is baked for them on the way in.
#   bl/bin/python tools/blender/append.py -- public/models/player.bin cup       -> prop_cup
#   bl/bin/python tools/blender/append.py -- public/models/player.bin face      -> face (on the head bone)
import subprocess, sys, os
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import bpy
import clx, props, face as facemod

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
path, names = args[0], args[1:]
HIPY = 3.45
meta, meshes = clx.read(path)
new = []
for k in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if k == 'face':
        v, i = props.export(facemod.face(HIPY))
        for q in v: q[6] = q[7] = meta['order'].index('head')
        nm = 'face'
    else:
        v, i = props.export(getattr(props, k)())
        nm = 'prop_' + k
    q8 = lambda x, m: max(-m, min(m, round(x)))
    vv = [[q8(x * 2048, 32767) for x in q[0:3]] + [q8(x * 127, 127) for x in q[3:6]] + [q[6], q[7], max(0, min(255, round(q[8] * 255))), q[9], round(q[10] * 255), round(q[11] * 255), 255] for q in v]
    meshes = [m for m in meshes if m['name'] != nm] + [{'name': nm, 'v': vv, 'i': i}]
    new.append(nm)
    print(nm, len(v), 'verts', len(i) // 3, 'tris')
clx.write(path, meta, meshes)
subprocess.check_call([sys.executable, os.path.join(here, 'ao.py'), '--', path] + new)
