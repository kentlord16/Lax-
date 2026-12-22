# pack player.json -> compact binary for the game
import json, struct, sys
d = json.load(open(sys.argv[1]))
names = ['sk_hi', 'sk_lo', 'gk_hi', 'gk_lo', 'helm', 'shoes_sk', 'shoes_gk', 'stick', 'helm_lo', 'shoes_sk_lo', 'shoes_gk_lo', 'prop_bench', 'prop_stool', 'prop_crate', 'prop_table', 'prop_lamp', 'prop_goal', 'prop_bleach', 'hair_short', 'hair_long', 'hair_beard', 'fanA', 'fanB', 'fanC', 'fanAlo', 'fanBlo', 'fanClo', 'prop_sclock', 'prop_glight', 'helm_gk', 'helm_gk_lo', 'prop_cup', 'prop_barrel', 'prop_speaker', 'prop_woofer']
meta = {'order': d['order'], 'bones': d['bones'], 'bonesGk': d['bonesGk'], 'meshes': []}
blob = b''
for n in names:
    v, i = d[n]['v'], d[n]['i']
    meta['meshes'].append({'name': n, 'nv': len(v), 'ni': len(i)})
    for q in v:
        blob += struct.pack('<3h3b6B', *[max(-32767, min(32767, round(x * 2048))) for x in q[0:3]], *[max(-127, min(127, round(x * 127))) for x in q[3:6]], q[6], q[7], max(0, min(255, round(q[8] * 255))), q[9], round(q[10] * 255), round(q[11] * 255))
    if len(blob) % 2: blob += b'\0'
    blob += struct.pack('<%dH' % len(i), *i)
    if len(blob) % 4: blob += b'\0' * (4 - len(blob) % 4)
mj = json.dumps(meta, separators=(',', ':')).encode()
mj += b' ' * ((4 - len(mj) % 4) % 4)
open(sys.argv[2], 'wb').write(b'CLX2' + struct.pack('<I', len(mj)) + mj + blob)
print('bytes', 8 + len(mj) + len(blob))
