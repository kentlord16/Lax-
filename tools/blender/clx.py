# Reading and writing the model pack (public/models/player.bin).
# CLX3: 'CLX3', u32 meta length, JSON meta, then per mesh 16-byte vertices (pos i16x3 /2048, normal i8x3 /127,
# bone0, bone1, weight, zone, u, v, occlusion) and u16 indices, padded to 4 bytes.
# CLX2 (what pack.py writes) is the same without the occlusion byte; it reads back as fully lit.
import json, struct


def read(path):
    buf = open(path, 'rb').read()
    magic = buf[:4]
    assert magic in (b'CLX2', b'CLX3'), 'not a model pack'
    st = 16 if magic == b'CLX3' else 15
    ml = struct.unpack('<I', buf[4:8])[0]
    meta = json.loads(buf[8:8 + ml])
    o = 8 + ml
    out = []
    for e in meta['meshes']:
        v = []
        for i in range(e['nv']):
            q = struct.unpack_from('<3h3b6B', buf, o)
            v.append(list(q) + [buf[o + 15] if st == 16 else 255])
            o += st
        if o % 2:
            o += 1
        idx = list(struct.unpack_from('<%dH' % e['ni'], buf, o))
        o += e['ni'] * 2
        if o % 4:
            o += 4 - o % 4
        out.append({'name': e['name'], 'v': v, 'i': idx})
    return meta, out


def write(path, meta, meshes):
    meta = dict(meta)
    meta['meshes'] = [{'name': m['name'], 'nv': len(m['v']), 'ni': len(m['i'])} for m in meshes]
    blob = bytearray()
    for m in meshes:
        for q in m['v']:
            blob += struct.pack('<3h3b7B', *q)
        blob += struct.pack('<%dH' % len(m['i']), *m['i'])
        if len(blob) % 4:
            blob += b'\0' * (4 - len(blob) % 4)
    mj = json.dumps(meta, separators=(',', ':')).encode()
    mj += b' ' * ((4 - len(mj) % 4) % 4)
    open(path, 'wb').write(b'CLX3' + struct.pack('<I', len(mj)) + mj + bytes(blob))
    return 8 + len(mj) + len(blob)
