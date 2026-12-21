# Add (or replace) meshes in an existing pack without rebuilding the players: the new meshes go at the end,
# which is where pack.py's name list puts them, so a full rebuild gives the same file.
#   bl/bin/python tools/blender/append.py -- public/models/player.bin cup
import json, struct, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import props

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
path, names = args[0], args[1:]
buf = open(path, 'rb').read()
assert buf[:4] == b'CLX2'
ml = struct.unpack('<I', buf[4:8])[0]
meta = json.loads(buf[8:8 + ml])
blob = bytearray(buf[8 + ml:])

def size(nv, ni):
    n = nv * 15
    n += n % 2
    n += ni * 2
    n += (4 - n % 4) % 4
    return n

# cut out any mesh we're replacing
off = 0
keep = []
out = bytearray()
for e in meta['meshes']:
    n = size(e['nv'], e['ni'])
    if e['name'] not in ['prop_' + k for k in names]:
        keep.append(e)
        out += blob[off:off + n]
    off += n
meta['meshes'] = keep
import bpy
for k in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    v, i = props.export(getattr(props, k)())
    meta['meshes'].append({'name': 'prop_' + k, 'nv': len(v), 'ni': len(i)})
    b = b''
    for q in v:
        b += struct.pack('<3h3b6B', *[max(-32767, min(32767, round(x * 2048))) for x in q[0:3]], *[max(-127, min(127, round(x * 127))) for x in q[3:6]], q[6], q[7], max(0, min(255, round(q[8] * 255))), q[9], round(q[10] * 255), round(q[11] * 255))
    if len(b) % 2: b += b'\0'
    b += struct.pack('<%dH' % len(i), *i)
    if len(b) % 4: b += b'\0' * (4 - len(b) % 4)
    out += b
    print('prop', k, len(v), 'verts', len(i) // 3, 'tris')
mj = json.dumps(meta, separators=(',', ':')).encode()
mj += b' ' * ((4 - len(mj) % 4) % 4)
open(path, 'wb').write(b'CLX2' + struct.pack('<I', len(mj)) + mj + bytes(out))
print('bytes', 8 + len(mj) + len(out))
