# Reading and writing the prop packs (public/models/props.bin, bag.bin).
# CLX4: 'CLX4', then gzip of: u32 meta length, JSON meta, then per mesh its 16-byte vertices (pos i16x3 /2048, normal
# i8x3 /127, bone0, bone1, weight, zone, u, v, occlusion) stored a byte plane at a time, and its u16 indices as steps
# from one to the next, low bytes then high. A mesh too big for that range is stored small, with its scale as 'k'. (CLX3 was the same laid out plainly; it still reads.)
import gzip, json, struct


def read(path):
    buf = open(path, 'rb').read()
    magic = buf[:4]
    if magic == b'CLX4':
        raw = gzip.decompress(buf[4:])
        ml = struct.unpack('<I', raw[:4])[0]
        meta = json.loads(raw[4:4 + ml])
        o, out = 4 + ml, []
        for e in meta['meshes']:
            nv, ni = e['nv'], e['ni']
            p = [raw[o + k * nv:o + (k + 1) * nv] for k in range(16)]
            o += 16 * nv
            v = [list(struct.unpack('<3h3b7B', bytes(p[k][i] for k in range(16)))) for i in range(nv)]
            idx, at = [], 0
            for i in range(ni):
                at = (at + raw[o + i] + (raw[o + ni + i] << 8)) & 65535
                idx.append(at)
            o += 2 * ni
            out.append({'name': e['name'], 'v': v, 'i': idx, **({'k': e['k']} if 'k' in e else {})})
        return meta, out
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
    meta['meshes'] = [{'name': m['name'], 'nv': len(m['v']), 'ni': len(m['i']), **({'k': m['k']} if 'k' in m else {})} for m in meshes]
    blob = bytearray()
    for m in meshes:
        rec = b''.join(struct.pack('<3h3b7B', *q) for q in m['v'])
        for k in range(16): blob += rec[k::16]
        lo, hi, at = bytearray(), bytearray(), 0
        for q in m['i']:
            d = (q - at) & 65535
            at = q
            lo.append(d & 255)
            hi.append(d >> 8)
        blob += lo + hi
    mj = json.dumps(meta, separators=(',', ':')).encode()
    z = gzip.compress(struct.pack('<I', len(mj)) + mj + bytes(blob), 9, mtime=0)
    open(path, 'wb').write(b'CLX4' + z)
    return 4 + len(z)
