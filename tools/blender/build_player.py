# Builds the Concrete Lax player body + helmet in Blender and exports a rigged, zoned mesh for the game.
# Game local frame: x forward, y up, z right. Blender: (x, -z, y).
import bpy, bmesh, math, sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stick as stickmod
import crowd as crowdmod
import props as propsmod
import hair as hairmod
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
def B(p): return Vector((p[0], -p[2], p[1]))
def G(v): return (v.x, v.z, -v.y)
def lerp(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
HIPY = 3.45
# zones
SKIN, JER, TRIM, SHORTS, SOCK, SHOE, SOLE, GLOVE, HELM, CAGE, PAD, DARK, NUMF, NUMB, ARM = range(15)
HEM0, HEM1 = 0.58, 0.66   # skater shorts: the hem band, as a fraction down the thigh
NUM_Y, NUM_H = HIPY + 0.15 + 0.56 * (2.12 - 0.15), 0.56

def skeleton(gk):
    J, R, E, BN = {}, {}, [], {}
    g = 1.18 if gk else 1.0
    def j(n, p, r, bone, t=None):
        J[n] = p; R[n] = r if isinstance(r, tuple) else (r, r); BN[n] = bone
    hy = HIPY
    j('pel', (0, hy, 0), (0.66 * g, 0.46), 'pel')
    j('waist', (0.01, hy + 0.15, 0), (0.6 * g, 0.41), 'spine')
    j('belly', (0.04, hy + 0.75, 0), (0.63 * g, 0.43 * g), 'spine')
    j('chest', (0.06, hy + 1.4, 0), (0.86 * (1.1 if gk else 1), 0.53 * (1.25 if gk else 1)), 'spine')
    j('upper', (0.03, hy + 1.88, 0), (0.92 * (1.12 if gk else 1), 0.5 * (1.2 if gk else 1)), 'spine')
    j('C', (0, hy + 2.12, 0), (0.36, 0.3), 'spine')
    j('neck', (0.06, hy + 2.36, 0), 0.2, 'head')
    j('jaw', (0.2, hy + 2.68, 0), (0.24, 0.27), 'head')
    j('skull', (0.13, hy + 2.95, 0), (0.33, 0.36), 'head')
    j('crown', (0.1, hy + 3.22, 0), 0.16, 'head')
    if not gk:
        # loose shorts hang between the legs instead of hugging each thigh
        j('seat', (-0.03, hy - 0.74, 0), (0.6, 0.4), 'pel')
        E.append(('pel', 'seat'))
    E.extend([('pel', 'waist'), ('waist', 'belly'), ('belly', 'chest'), ('chest', 'upper'), ('upper', 'C'), ('C', 'neck'), ('neck', 'jaw'), ('jaw', 'skull'), ('skull', 'crown')])
    for s, n in ((-1, 'L'), (1, 'R')):
        hip = (0, hy - 0.05, s * 0.36)
        knee = (0.04, hy - 0.05 - 1.75, s * 0.37)
        ank = (0, knee[1] - 1.75, s * 0.38)
        # box shorts: long and loose on a runner, down near the knee with a wide hem
        j('hip' + n, hip, 0.42 * g if gk else 0.45, 'thigh' + n)
        j('hem' + n, lerp(hip, knee, HEM1 if not gk else 0.6), 0.4 * g if gk else 0.47, 'thigh' + n)
        j('thg' + n, lerp(hip, knee, HEM1 + 0.04 if not gk else 0.64), 0.29 if not gk else 0.36, 'thigh' + n)
        j('knee' + n, knee, 0.23 if not gk else 0.38, 'shin' + n)
        j('calf' + n, (knee[0] - 0.05, knee[1] - 0.55, knee[2]), (0.25, 0.27) if not gk else 0.4, 'shin' + n)
        j('ank' + n, ank, 0.16 if not gk else 0.3, 'shin' + n)
        j('stub' + n, (ank[0] + 0.02, ank[1] - 0.22, ank[2]), 0.14 if not gk else 0.26, 'shin' + n)
        E.extend([('pel', 'hip' + n), ('hip' + n, 'hem' + n), ('hem' + n, 'thg' + n), ('thg' + n, 'knee' + n), ('knee' + n, 'calf' + n), ('calf' + n, 'ank' + n), ('ank' + n, 'stub' + n)])
        sh = (0, hy + 1.96, s * 0.83 * g)
        a = math.radians(30)
        el = (-0.04, sh[1] - 1.32 * math.cos(a), sh[2] + s * 1.32 * math.sin(a))
        hand = (0.2, el[1] - 1.28 * math.cos(a), el[2] + s * 1.28 * math.sin(a))
        # a box goalie is mostly padding: shoulders, chest and arms all built up
        j('clav' + n, (0.02, hy + 1.98 + (0.06 if gk else 0), s * 0.56 * g), (0.44 * (1.16 if gk else 1), 0.4 * (1.14 if gk else 1)), 'spine')
        j('sh' + n, sh, 0.4 * (1.22 if gk else 1), 'uarm' + n)
        j('bic' + n, lerp(sh, el, 0.4), 0.255 * g * (1.12 if gk else 1), 'uarm' + n)
        j('el' + n, el, (0.235 if not gk else 0.25) * g, 'farm' + n)
        j('fa' + n, lerp(el, hand, 0.22), (0.212 if not gk else 0.235) * g, 'farm' + n)
        j('wr' + n, lerp(el, hand, 0.45), 0.16, 'farm' + n)
        j('gl' + n, lerp(el, hand, 0.52), 0.25, 'farm' + n)
        j('hand' + n, hand, 0.25, 'farm' + n)
        j('fist' + n, lerp(el, hand, 1.13), 0.17, 'farm' + n)
        E.extend([('upper', 'clav' + n), ('clav' + n, 'sh' + n), ('sh' + n, 'bic' + n), ('bic' + n, 'el' + n), ('el' + n, 'fa' + n), ('fa' + n, 'wr' + n),
                  ('wr' + n, 'gl' + n), ('gl' + n, 'hand' + n), ('hand' + n, 'fist' + n)])
    return J, R, E, BN

def bones(J):
    # bone segments in rest (game coords): name -> (head, tail)
    b = {'pel': (J['pel'], J['waist']), 'spine': (J['waist'], J['C']), 'head': ((J['C'][0] + 0.05, J['C'][1] + 0.1, 0), (0.14, HIPY + 2.12 + 0.8, 0))}
    for n in 'LR':
        b['thigh' + n] = (J['hip' + n], J['knee' + n]); b['shin' + n] = (J['knee' + n], J['ank' + n])
        b['foot' + n] = (J['ank' + n], (J['ank' + n][0] + 0.5, J['ank' + n][1] - 0.32, J['ank' + n][2]))
        b['uarm' + n] = (J['sh' + n], J['el' + n]); b['farm' + n] = (J['el' + n], J['hand' + n])
    return b
BONES = ['pel', 'spine', 'head', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'uarmL', 'uarmR', 'farmL', 'farmR']
ADJ = {'pel': ['spine', 'thighL', 'thighR'], 'spine': ['pel', 'head', 'uarmL', 'uarmR'], 'head': ['spine']}
for n in 'LR':
    ADJ['thigh' + n] = ['pel', 'shin' + n]; ADJ['shin' + n] = ['thigh' + n, 'foot' + n]; ADJ['foot' + n] = ['shin' + n]
    ADJ['uarm' + n] = ['spine', 'farm' + n]; ADJ['farm' + n] = ['uarm' + n]

def segdist(p, a, b):
    ab = [b[i] - a[i] for i in range(3)]; ap = [p[i] - a[i] for i in range(3)]
    L2 = sum(x * x for x in ab) or 1e-9
    t = max(0, min(1, sum(ab[i] * ap[i] for i in range(3)) / L2))
    q = [a[i] + ab[i] * t for i in range(3)]
    return math.dist(p, q), sum(ab[i] * ap[i] for i in range(3)) / L2

def build_body(gk, subs):
    J, R, E, BN = skeleton(gk)
    names = list(J)
    me = bpy.data.meshes.new('body')
    me.from_pydata([B(J[k]) for k in names], [(names.index(a), names.index(b)) for a, b in E], [])
    ob = bpy.data.objects.new('body', me); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    sk = ob.modifiers.new('skin', 'SKIN'); sk.use_smooth_shade = True
    for i, k in enumerate(names):
        r = R[k]; me.skin_vertices[0].data[i].radius = (r[1], r[0])
    me.skin_vertices[0].data[names.index('pel')].use_root = True
    s = ob.modifiers.new('sub', 'SUBSURF'); s.levels = subs; s.render_levels = subs
    bpy.ops.object.convert(target='MESH')
    ob.select_set(False)
    cut(ob, J, gk)
    return ob, J

def nearest_bone(p, BB):
    return min(((segdist(p, *BB[b])[0], b) for b in BONES))[1]

SHORT_STRIPE = 0.68
SOCK_BAND = (0.56, 0.63)  # a team band round the top of each sock
SLV0, SLV1 = 0.12, 0.47   # shoulder number: from just under the shoulder to above the sleeve stripe

def sleeve(p, bone, J):
    """Where a point sits on the shoulder-number patch of its upper arm: (outwardness, u, v)."""
    n = bone[-1]
    sh, el = J['sh' + n], J['el' + n]
    a = tuple(el[i] - sh[i] for i in range(3)); L = math.sqrt(sum(c * c for c in a)); a = tuple(c / L for c in a)
    o = (0, a[2], -a[1]) if a[2] > 0 else (0, -a[2], a[1])     # up-and-out from the arm, in the frontal plane
    d = tuple(p[i] - sh[i] for i in range(3)); tt = sum(d[i] * a[i] for i in range(3)) / L
    r = tuple(d[i] - a[i] * tt * L for i in range(3)); rl = math.sqrt(sum(c * c for c in r)) or 1
    out = sum(r[i] * o[i] for i in range(3)) / rl
    u = 0.5 + (r[0] / 0.56) * (1 if n == 'R' else -1)
    v = (tt - SLV0) / (SLV1 - SLV0)
    return out, max(0.0, min(1.0, u)), max(0.0, min(1.0, v)), tt
PAD_STRIPE = 0.075
GLOVE_RIM = 0.565
GLOVE_SEAMS = (0.8, 0.9)
SEAM_W = 0.012

def pad(p):
    """Goalie pad, with the stripe down its front."""
    return JER if abs(abs(p[2]) - 0.37) < PAD_STRIPE and p[0] > 0.12 else PAD

def cut(ob, J, gk):
    BB = bones(J)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    cuts = []
    def along(bone, t):
        a, b = BB[bone]
        co = lerp(a, b, t); no = tuple(b[i] - a[i] for i in range(3))
        cuts.append(({bone} | set(ADJ[bone]), co, no, 0.7))
    for n in 'LR':
        if gk: along('thigh' + n, 0.52); along('thigh' + n, 0.6)
        else: along('thigh' + n, HEM0); along('thigh' + n, HEM1)
        if gk: along('shin' + n, 0.28); along('shin' + n, 0.36)
        else:
            along('shin' + n, 0.5); along('shin' + n, 0.97)
            along('shin' + n, SOCK_BAND[0]); along('shin' + n, SOCK_BAND[1])
        along('uarm' + n, 0.74)
        # a sleeve stripe above the cuff, and the shoulder-number patch above that
        along('uarm' + n, 0.5); along('uarm' + n, 0.6)
        along('uarm' + n, SLV0); along('uarm' + n, SLV1)
        if gk: along('farm' + n, 0.5)
        else: along('farm' + n, 0.42)
        along('farm' + n, 0.53)
        if not gk:
            # glove: a dark rim at the cuff and seams between the finger rolls
            for tt in (GLOVE_RIM,) + tuple(x for a in GLOVE_SEAMS for x in (a - SEAM_W, a + SEAM_W)):
                along('farm' + n, tt)
    # goalie pads: a team stripe down the front of each
    if gk:
        for sg in (-1, 1):
            for off in (-PAD_STRIPE, PAD_STRIPE):
                cuts.append(({'thighL', 'thighR', 'shinL', 'shinR'}, (0, 0, sg * 0.37 + off), (0, 0, 1), 9))
    # a stripe down the outside of each leg of the shorts
    for sg in (-1, 1):
        cuts.append(({'pel', 'thighL', 'thighR'}, (0, 0, sg * SHORT_STRIPE * (1.18 if gk else 1)), (0, 0, 1), 9))
    for yy in (J['waist'][1] - 0.04, J['waist'][1] + 0.12):
        cuts.append(({'pel', 'spine', 'thighL', 'thighR'}, (0, yy, 0), (0, 1, 0), 9))
    for yy in (J['C'][1] + 0.1, J['C'][1] + 0.2):
        cuts.append(({'spine', 'head'}, (0, yy, 0), (0, 1, 0), 9))
    for n in 'LR': along('farm' + n, 0.05)
    for sg in (-1, 1):
        cuts.append(({'spine'}, (0, 0, sg * 0.6 * (1.18 if gk else 1)), (0, 0, 1), 9))
        cuts.append(({'spine'}, (0, 0, sg * NUM_H), (0, 0, 1), 9))
        cuts.append(({'spine'}, (0, NUM_Y + sg * NUM_H, 0), (0, 1, 0), 9))
    for bset, co, no, rad in cuts:
        bm.faces.ensure_lookup_table()
        sel = [f for f in bm.faces if nearest_bone(G(f.calc_center_median()), BB) in bset]
        if not sel: continue
        vs = set(); es = set()
        for f in sel:
            vs.update(f.verts); es.update(f.edges)
        bmesh.ops.bisect_plane(bm, geom=list(vs) + list(es) + sel, plane_co=B(co), plane_no=B(no).normalized() if False else Vector((no[0], -no[2], no[1])).normalized())
    bm.to_mesh(ob.data); bm.free()

def zone_body(p, bone, t, J, gk):
    y = p[1]
    if bone in ('pel', 'spine') or (bone.startswith('thigh') and t < 0.25):
        if J['waist'][1] - 0.04 < y < J['waist'][1] + 0.12: return TRIM
        if y < J['waist'][1]: return TRIM if abs(p[2]) > SHORT_STRIPE * (1.18 if gk else 1) else SHORTS
    rad = math.hypot(p[0] - 0.04, p[2])
    if bone in ('spine', 'head') and rad < 0.42 and y > J['C'][1] + 0.1:
        return TRIM if y < J['C'][1] + 0.2 else SKIN
    if bone == 'spine' and abs(p[2]) < NUM_H and abs(y - NUM_Y) < NUM_H:
        return NUMF if p[0] > 0.04 else NUMB
    if bone == 'spine':
        if abs(p[2]) > 0.6 * (1.18 if gk else 1) and y < J['upper'][1]: return TRIM
        return JER
    if bone == 'head': return SKIN if y > J['C'][1] + 0.1 else JER
    if bone.startswith('thigh'):
        h0, h1 = (0.52, 0.6) if gk else (HEM0, HEM1)
        if t < h0: return TRIM if abs(p[2]) > SHORT_STRIPE * (1.18 if gk else 1) else SHORTS
        if t < h1: return TRIM
        return pad(p) if gk else SKIN
    if bone.startswith('shin'):
        if gk: return TRIM if 0.28 < t < 0.36 else (SOCK if t > 1.0 else pad(p))
        if SOCK_BAND[0] < t < SOCK_BAND[1]: return JER
        return SOCK if t > 0.5 else SKIN
    if bone.startswith('foot'):
        return SOCK
        return SOLE if y < J['ankL'][1] - 0.36 else (TRIM if p[0] < J['ankL'][0] - 0.12 and y > J['ankL'][1] - 0.3 else SHOE)
    if bone.startswith('uarm'):
        if SLV0 < t < SLV1 and sleeve(p, bone, J)[0] > 0.45: return NUMF
        return TRIM if t > 0.74 or 0.5 < t < 0.6 else JER
    if bone.startswith('farm'):
        if t < 0.05: return TRIM
        if gk and t < 0.5: return JER
        if t < 0.42: return ARM   # arm guard (or bare forearm: the renderer picks per player)
        if t < 0.53: return JER
        if not gk and (t < GLOVE_RIM or any(abs(t - a) < SEAM_W for a in GLOVE_SEAMS)): return DARK
        return GLOVE
    return SKIN

def export(ob, J, zonef, rigid=None):
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update()
    BB = bones(J)
    verts, idx, key = [], [], {}
    winfo = {}
    for v in bm.verts:
        p = G(v.co)
        if rigid is not None:
            winfo[v.index] = (rigid, rigid, 1.0, 0.0); continue
        ds = sorted((segdist(p, *BB[b]) + (b,) for b in BONES), key=lambda x: x[0])
        b0 = ds[0][2]
        cand = [d for d in ds[1:] if d[2] in ADJ[b0]]
        if cand:
            d0, d1 = ds[0][0], cand[0][0]
            w0 = (1 / max(d0, 1e-3) ** 4); w1 = (1 / max(d1, 1e-3) ** 4)
            w = w0 / (w0 + w1)
            w = min(1.0, max(0.0, (w - 0.5) * 1.6 + 0.5))
            winfo[v.index] = (BONES.index(b0), BONES.index(cand[0][2]), w, ds[0][1])
        else:
            winfo[v.index] = (BONES.index(b0), BONES.index(b0), 1.0, ds[0][1])
    for f in bm.faces:
        c = G(f.calc_center_median())
        ds = sorted((segdist(c, *BB[b]) + (b,) for b in BONES), key=lambda x: x[0])
        z = zonef(c, ds[0][2], ds[0][1], f)
        for lv in f.verts:
            k = (lv.index, z)
            if k not in key:
                key[k] = len(verts)
                p = G(lv.co); n = G(lv.normal)
                b0, b1, w, _ = winfo[lv.index]
                u = vv = 0.0
                if z in (NUMF, NUMB) and ds[0][2].startswith('uarm'):
                    _, u, vv, _ = sleeve(p, ds[0][2], J)
                elif z in (NUMF, NUMB):
                    zn = max(-1, min(1, p[2] / NUM_H)); yn = max(-1, min(1, (p[1] - NUM_Y) / NUM_H))
                    u = (1 - zn) / 2 if z == NUMF else (1 + zn) / 2
                    vv = (1 - yn) / 2
                verts.append([round(x, 4) for x in p] + [round(x, 3) for x in n] + [b0, b1, round(w, 3), z, round(u, 3), round(vv, 3)])
            idx.append(key[k])
    bm.free()
    return verts, idx

def shoe(J, n, lo=False):
    # lofted sneaker: superellipse plan, sole band, upper arc, side stripe; rigid on the foot bone
    ank = J['ank' + n]
    zc = ank[2]                 # under its own leg (it used to sit on the centre line, both shoes in one place)
    gy = ank[1] - 0.41          # floor under a planted foot
    sole_t = 0.075
    x0, x1 = ank[0] - 0.24, ank[0] + 0.58
    NS, NA = (7, 4) if lo else (16, 10)   # sections along, points over the upper arc per side
    verts, faces, zones_v = [], [], []
    rings = []
    for si in range(NS + 1):
        u = si / NS
        x = x0 + (x1 - x0) * u
        e = abs(2 * u - 1)
        half = 0.19 * (1 - e ** 2.6) ** (1 / 2.6) * (0.92 + 0.12 * u)  # wider across the ball of the foot
        half = max(half, 0.012)
        # top line: collar at the heel, dropping over the instep to a low, round toe box
        hp = [(0, 0.3), (0.18, 0.39), (0.34, 0.41), (0.55, 0.29), (0.78, 0.19), (1.0, 0.13)]
        for (ua, ha), (ub, hb) in zip(hp, hp[1:]):
            if ua <= u <= ub:
                k_ = (u - ua) / (ub - ua); k_ = k_ * k_ * (3 - 2 * k_); hh = ha + (hb - ha) * k_
        hh *= max(0.25, (1 - e ** 7)) ** 0.3
        top = gy + sole_t + hh
        ring = []
        pts = []
        for k in range(NA + 1):  # right side bottom -> over top -> left side bottom
            a = math.pi * k / NA
            c, s_ = math.cos(a), math.sin(a)
            # superellipse arc of the upper
            cz = math.copysign(abs(c) ** 0.7, c)
            sy = abs(s_) ** 0.38
            pts.append((x, gy + sole_t + (top - gy - sole_t) * sy, zc + half * cz))
        # sole: straight walls down to the floor and a flat bottom
        sole_pts = [(x, gy, zc - half * 1.04), (x, gy, zc + half * 1.04), (x, gy + sole_t, zc + half * 1.04)]
        ring = [sole_pts[1], sole_pts[2]] + pts[:] + [(x, gy + sole_t, zc - half * 1.04), sole_pts[0]]
        rings.append(ring)
    RN = len(rings[0])
    for r in rings: verts += [B(p) for p in r]
    zf = []
    for si in range(NS):
        for k in range(RN):
            a = si * RN + k; b2 = si * RN + (k + 1) % RN; c = (si + 1) * RN + (k + 1) % RN; d = (si + 1) * RN + k
            faces.append((a, d, c, b2))
            # zone by ring slot: 0..1 sole wall, top arc upper, stripe slots 3-4 on each side mid-length
            if k in (0, RN - 1, RN - 2) or k == 1 and False: z = SOLE
            elif k == 0 + 1 and False: z = SOLE
            else: z = SHOE
            if k in (0, 1, RN - 2, RN - 1): z = SOLE
            mid = 0.3 < si / NS < 0.82
            if mid and k in (3, RN - 4): z = TRIM
            if si / NS < 0.16 and 6 <= k <= RN - 7: z = TRIM   # heel tab
            zf.append(z)
    # caps at heel and toe
    for si, rev in ((0, True), (NS, False)):
        cx = sum(p[0] for p in rings[si]) / RN; cy = sum(p[1] for p in rings[si]) / RN
        ci = len(verts); verts.append(B((cx, cy, zc)))
        for k in range(RN):
            a = si * RN + k; b2 = si * RN + (k + 1) % RN
            faces.append((ci, b2, a) if rev else (ci, a, b2)); zf.append(SHOE)
    me = bpy.data.meshes.new('shoe'); me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new('shoe' + n, me); bpy.context.scene.collection.objects.link(ob)
    for k, p in enumerate(me.polygons): p.material_index = 0; p.use_smooth = True
    ob['zones'] = zf
    return ob

def export_zoned(ob, J, zf, bone):
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    bm.faces.ensure_lookup_table()
    fz = {f.index: zf[f.index] for f in bm.faces}
    res = bmesh.ops.triangulate(bm, faces=bm.faces[:])
    fm = res['face_map']
    verts, idx, key = [], [], {}
    for f in bm.faces:
        z = fz[fm[f].index] if f in fm else fz[f.index]
        for lv in f.verts:
            k = (lv.index, z)
            if k not in key:
                key[k] = len(verts)
                p = G(lv.co); nn = G(lv.normal)
                verts.append([round(x, 4) for x in p] + [round(x, 3) for x in nn] + [bone, bone, 1.0, z, 0.0, 0.0])
            idx.append(key[k])
    bm.free()
    return verts, idx

def goalie_mask(lo=False):
    """A box goalie's mask: a long shell down over the jaw, a cat-eye cage, a stripe and a throat guard."""
    objs = []
    hc = Vector((0.09, HIPY + 2.12 + 0.88, 0))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14 if lo else 24, ring_count=10 if lo else 16, radius=0.5)
    sh = bpy.context.active_object
    bm = bmesh.new(); bm.from_mesh(sh.data)
    for v in bm.verts:
        v.co.x *= 1.08; v.co.y *= 0.94
        if v.co.z < 0: v.co.z *= 1.5                       # long, down over the jaw and chin
        if v.co.z < -0.1 and v.co.x < 0: v.co.x -= (-0.1 - v.co.z) * 0.18
        if v.co.x > 0 and v.co.z < -0.2: v.co.x += (-0.2 - v.co.z) * 0.12   # chin juts a touch
    # the window: eyes down to the mouth, the shell kept over the brow and round the chin
    kill = [f for f in bm.faces if (lambda c: c.x > 0.2 and -0.5 < c.z < 0.1 and abs(c.y) < 0.33)(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(sh.data); bm.free()
    so = sh.modifiers.new('so', 'SOLIDIFY'); so.thickness = 0.05; so.offset = 1
    bpy.ops.object.shade_smooth()
    sh.location = B(tuple(hc)); bpy.ops.object.transform_apply(location=True)
    bpy.ops.object.convert(target='MESH')
    sh['zone'] = HELM; objs.append(sh)
    # centre stripe over the crown
    bpy.ops.curve.primitive_bezier_circle_add(radius=0.54)
    cu = bpy.context.active_object
    cu.data.bevel_depth = 0.07; cu.data.bevel_resolution = 0 if lo else 1; cu.data.resolution_u = 3 if lo else 6
    cu.rotation_euler = (math.pi / 2, 0, 0); cu.scale = (1.1, 1, 1)
    cu.location = B(tuple(hc)); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.convert(target='MESH')
    bm = bmesh.new(); bm.from_mesh(cu.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < hc.y + 0.12 or v.co.x > hc.x + 0.44], context='VERTS')
    bm.to_mesh(cu.data); bm.free()
    cu['zone'] = TRIM; objs.append(cu)
    def wire(pts, r=0.022):
        cd = bpy.data.curves.new('w', 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = r * (1.3 if lo else 1); cd.bevel_resolution = 0 if lo else 1
        sp = cd.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for k, p in enumerate(pts): sp.points[k].co = (*B(p), 1)
        o = bpy.data.objects.new('w', cd); bpy.context.scene.collection.objects.link(o)
        for q in bpy.context.selected_objects: q.select_set(False)
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.convert(target='MESH'); bpy.ops.object.shade_smooth()
        o['zone'] = CAGE; objs.append(o)
    def shell_x(dv, z, gap=0.075):
        # the shell's front at this height and width, plus clearance: the cage hugs the mask the whole way down
        vs = dv / 1.5 if dv < 0 else dv
        ys_ = z / 0.94
        xs = math.sqrt(max(0.0, 0.25 - vs * vs - ys_ * ys_)) * 1.08
        if dv < -0.2: xs += (-0.2 - dv) * 0.12
        return hc.x + xs + gap
    dvs = [0.12 - k * 0.0975 for k in range(8)] if not lo else [0.12 - k * 0.195 for k in range(4)]
    # cat-eye: bars run straight down over the window, rails across at the eyes and the mouth
    for z in ((-0.24, -0.12, 0, 0.12, 0.24) if not lo else (-0.2, 0, 0.2)):
        wire([(shell_x(dv, z), hc.y + dv, z) for dv in dvs])
    for dv in (-0.08, -0.36):
        zs = [-0.32 + k * (0.64 / 8) for k in range(9)] if not lo else [-0.3, -0.15, 0, 0.15, 0.3]
        wire([(shell_x(dv, z, 0.08), hc.y + dv, z) for z in zs])
    if lo:
        return objs
    # throat guard hanging under the chin
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object; o.scale = (0.025, 0.34, 0.2)
    o.rotation_euler = (0, 0.35, 0)
    o.location = B((hc.x + 0.3, hc.y - 0.84, 0)); bpy.ops.object.transform_apply(location=True, scale=True, rotation=True)
    o['zone'] = CAGE; objs.append(o)
    # eyes and brows behind the cage
    for sg in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=1)
        o = bpy.context.active_object; o.scale = (0.022, 0.038, 0.026)
        o.location = B((0.452, HIPY + 2.9, sg * 0.13)); bpy.ops.object.transform_apply(location=True, scale=True); bpy.ops.object.shade_smooth()
        o['zone'] = DARK; objs.append(o)
    return objs

def helmet(lo=False):
    # shell, visor, back flare, stripe, ear bolts and a wire cage, built around the head joint
    objs = []
    hc = Vector((0.09, HIPY + 2.12 + 0.88, 0))   # game coords of the shell centre
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12 if lo else 20, ring_count=8 if lo else 12, radius=0.5)
    sh = bpy.context.active_object
    bm = bmesh.new(); bm.from_mesh(sh.data)
    # delete faces of the face opening (front, below brow)
    kill = [f for f in bm.faces if (lambda c: c.x > 0.2 and c.z < 0.08)(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    for v in bm.verts:
        v.co.x *= 1.08; v.co.y *= 0.92
        if v.co.z < -0.1 and v.co.x < 0: v.co.x -= (-0.1 - v.co.z) * 0.35  # back flare over the neck
    bm.to_mesh(sh.data); bm.free()
    so = sh.modifiers.new('so', 'SOLIDIFY'); so.thickness = 0.05; so.offset = 1
    bpy.ops.object.shade_smooth()
    sh.location = B(tuple(hc)); bpy.ops.object.transform_apply(location=True)
    bpy.ops.object.convert(target='MESH')
    sh['zone'] = HELM; objs.append(sh)
    # visor brim
    bpy.ops.mesh.primitive_cylinder_add(vertices=10 if lo else 16, radius=0.5, depth=0.06, end_fill_type='NGON')
    vb = bpy.context.active_object
    bm = bmesh.new(); bm.from_mesh(vb.data)
    kill = [f for f in bm.faces if f.calc_center_median().x < 0.25 and len(f.verts) == 4]
    for v in bm.verts:
        v.co.x *= 1.15
    bm.to_mesh(vb.data); bm.free()
    vb.location = B((hc.x + 0.08, hc.y + 0.1, 0)); vb.rotation_euler = (0, -0.25, 0)
    bpy.ops.object.transform_apply(location=True, rotation=True)
    # keep only the front lip: intersect by deleting rear verts
    bm = bmesh.new(); bm.from_mesh(vb.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x < hc.x + 0.3], context='VERTS')
    bm.to_mesh(vb.data); bm.free()
    vb['zone'] = HELM; objs.append(vb)
    # centre stripe
    bpy.ops.curve.primitive_bezier_circle_add(radius=0.535)
    cu = bpy.context.active_object
    cu.data.bevel_depth = 0.06; cu.data.bevel_resolution = 0 if lo else 1; cu.data.resolution_u = 3 if lo else 6
    cu.rotation_euler = (math.pi / 2, 0, 0); cu.scale = (1.08, 1, 1)
    cu.location = B(tuple(hc)); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.convert(target='MESH')
    bm = bmesh.new(); bm.from_mesh(cu.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < hc.y + 0.12 or v.co.x > hc.x + 0.42], context='VERTS')
    bm.to_mesh(cu.data); bm.free()
    cu['zone'] = TRIM; objs.append(cu)
    # cage: bevelled poly curves
    def wire(pts, r=0.026):
        cd = bpy.data.curves.new('w', 'CURVE'); cd.dimensions = '3D'; cd.bevel_depth = r * (1.25 if lo else 1); cd.bevel_resolution = 0 if lo else 1
        sp = cd.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for k, p in enumerate(pts): sp.points[k].co = (*B(p), 1)
        o = bpy.data.objects.new('w', cd); bpy.context.scene.collection.objects.link(o)
        for q in bpy.context.selected_objects: q.select_set(False)
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.convert(target='MESH'); bpy.ops.object.shade_smooth()
        o['zone'] = CAGE; objs.append(o)
    def arc(yy, r, a0, a1, n=5 if lo else 9):
        return [(hc.x + 0.06 + math.cos(a0 + (a1 - a0) * i / (n - 1)) * r, yy, math.sin(a0 + (a1 - a0) * i / (n - 1)) * r) for i in range(n)]
    wire(arc(hc.y - 0.02, 0.52, -1.2, 1.2))
    wire(arc(hc.y - 0.22, 0.5, -1.1, 1.1))
    wire(arc(hc.y - 0.42, 0.4, -0.95, 0.95))
    wire([(hc.x + 0.58, hc.y + 0.06, 0), (hc.x + 0.56, hc.y - 0.22, 0), (hc.x + 0.46, hc.y - 0.46, 0)])
    for sg in (-1, 1):
        wire([(hc.x + 0.06 + math.cos(0.62) * 0.52, hc.y - 0.02, sg * math.sin(0.62) * 0.52), (hc.x + 0.06 + math.cos(0.62) * 0.5, hc.y - 0.22, sg * math.sin(0.62) * 0.5), (hc.x + 0.06 + math.cos(0.62) * 0.4, hc.y - 0.42, sg * math.sin(0.62) * 0.4)])
    # chin cup and ear bolts
    if lo:
        return objs
    for p, r, z in (((hc.x + 0.44, hc.y - 0.5, 0), (0.1, 0.17, 0.08), HELM), ((hc.x + 0.12, hc.y - 0.1, -0.5), (0.1, 0.1, 0.05), CAGE), ((hc.x + 0.12, hc.y - 0.1, 0.5), (0.1, 0.1, 0.05), CAGE)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=1)
        o = bpy.context.active_object; o.scale = (r[0], r[1], r[2]) if z == HELM else (r[0], r[2], r[1])
        o.location = B(p); bpy.ops.object.transform_apply(location=True, scale=True); bpy.ops.object.shade_smooth()
        o['zone'] = z; objs.append(o)
    # face: eyes, brows and a nose so close-ups through the cage read as a person
    for sg in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=1)
        o = bpy.context.active_object; o.scale = (0.022, 0.038, 0.026)
        o.location = B((0.452, HIPY + 2.9, sg * 0.13)); bpy.ops.object.transform_apply(location=True, scale=True); bpy.ops.object.shade_smooth()
        o['zone'] = DARK; objs.append(o)
        bpy.ops.mesh.primitive_cube_add(size=1)
        o = bpy.context.active_object; o.scale = (0.03, 0.13, 0.03)
        o.rotation_euler = (sg * 0.15, 0, 0)
        o.location = B((0.455, HIPY + 2.99, sg * 0.13)); bpy.ops.object.transform_apply(location=True, scale=True, rotation=True)
        o['zone'] = DARK; objs.append(o)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=1)
    o = bpy.context.active_object; o.scale = (0.07, 0.05, 0.1)
    o.location = B((0.475, HIPY + 2.8, 0)); bpy.ops.object.transform_apply(location=True, scale=True); bpy.ops.object.shade_smooth()
    o['zone'] = SKIN; objs.append(o)
    return objs

out = {}
for variant, gk in (('sk', False), ('gk', True)):
    for lod, subs in (('hi', 2), ('lo', 1)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ob, J = build_body(gk, subs)
        v, i = export(ob, J, lambda c, b, t, f: zone_body(c, b, t, J, gk))
        out[variant + '_' + lod] = {'v': v, 'i': i}
        print(variant, lod, 'verts', len(v), 'tris', len(i) // 3)
bpy.ops.wm.read_factory_settings(use_empty=True)
J = skeleton(False)[0]
v, i = [], []
for h in helmet():
    hv, hi_ = export(h, J, lambda c, b, t, f, z=h['zone']: z, rigid=BONES.index('head'))
    base = len(v); v += hv; i += [x + base for x in hi_]
out['helm'] = {'v': v, 'i': i}
bpy.ops.wm.read_factory_settings(use_empty=True)
v, i = [], []
for h in helmet(True):
    hv, hi_ = export(h, J, lambda c, b, t, f, z=h['zone']: z, rigid=BONES.index('head'))
    base = len(v); v += hv; i += [x + base for x in hi_]
out['helm_lo'] = {'v': v, 'i': i}
print('helm_lo verts', len(v), 'helm verts', len(out['helm']['v']))
for name, lo in (('helm_gk', False), ('helm_gk_lo', True)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    v, i = [], []
    for h in goalie_mask(lo):
        hv, hi_ = export(h, J, lambda c, b, t, f, z=h['zone']: z, rigid=BONES.index('head'))
        base = len(v); v += hv; i += [x + base for x in hi_]
    out[name] = {'v': v, 'i': i}
    print(name, 'verts', len(v))
bpy.ops.wm.read_factory_settings(use_empty=True)
v, i = [], []
for o in stickmod.build():
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update()
    base = len(v)
    for vv in bm.verts:
        # stick frame is its own: x across, y along, z out of the face (no Blender axis swap)
        v.append([round(vv.co.x, 4), round(vv.co.y, 4), round(vv.co.z, 4), round(vv.normal.x, 3), round(vv.normal.y, 3), round(vv.normal.z, 3), 0, 0, 1.0, o['zone'], 0.0, 0.0])
    for f in bm.faces: i += [base + lv.index for lv in f.verts]
    bm.free()
out['stick'] = {'v': v, 'i': i}
for pose in 'ABC':
    v_, i_ = crowdmod.fan(pose, 1, 0.22)
    out['fan' + pose] = {'v': v_, 'i': i_}
    print('fan', pose, len(v_), len(i_) // 3)
    # back rows: same pose, fewer triangles
    v_, i_ = crowdmod.fan(pose, 1, 0.1)
    out['fan' + pose + 'lo'] = {'v': v_, 'i': i_}
    print('fan lo', pose, len(v_), len(i_) // 3)
print('stick verts', len(v))
for variant, gk in (('sk', False), ('gk', True)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    J = skeleton(gk)[0]
    v, i = [], []
    for n in 'LR':
        o = shoe(J, n)
        hv, hi_ = export_zoned(o, J, list(o['zones']), BONES.index('foot' + n))
        base = len(v); v += hv; i += [x + base for x in hi_]
    out['shoes_' + variant] = {'v': v, 'i': i}
    print('shoes', variant, len(v))
    v, i = [], []
    for n in 'LR':
        o = shoe(J, n, True)
        hv, hi_ = export_zoned(o, J, list(o['zones']), BONES.index('foot' + n))
        base = len(v); v += hv; i += [x + base for x in hi_]
    out['shoes_' + variant + '_lo'] = {'v': v, 'i': i}
    print('shoes lo', variant, len(v))
print('helm verts', len(v))
out.update(propsmod.build_all())
HC = (0.09, HIPY + 2.12 + 0.88, 0)
Jh = skeleton(False)[0]
for name, make in (('hair_short', lambda: hairmod.flow(HC, 0.42)), ('hair_long', lambda: hairmod.flow(HC, 0.85)), ('hair_beard', lambda: hairmod.beard(HIPY))):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    v, i = [], []
    for h in make():
        hv, hi_ = export(h, Jh, lambda c, b, t, f, z=h['zone']: z, rigid=BONES.index('head'))
        base = len(v); v += hv; i += [x + base for x in hi_]
    out[name] = {'v': v, 'i': i}
    print(name, len(v), len(i) // 3)
_, J = skeleton(False)[0], None
J = skeleton(False)[0]
out['bones'] = {k: [list(a), list(b)] for k, (a, b) in bones(J).items()}
out['bonesGk'] = {k: [list(a), list(b)] for k, (a, b) in bones(skeleton(True)[0]).items()}
out['order'] = BONES
json.dump(out, open(OUT + '.json', 'w'), separators=(',', ':'))
