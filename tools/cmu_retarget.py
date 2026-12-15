"""Retarget CMU mocap BVH clips onto the Rocketbox Bip01 skeleton and write anim_{m,f}_4.glb.
usage: python cmu_retarget.py <set m|f> <template anim glb> <out glb> <pick.json> <bvh_dir>
Method: world-space retarget. Torso/neck/head copy the world rotation delta from the rest pose; limbs match the
bone DIRECTION (swing) and copy the source twist; hands/feet/toes copy their rotation relative to their parent.
Horizontal root travel is removed (the engine moves actors), vertical bounce is kept and the feet are fitted to the floor."""
import sys, json, struct, re, math
import numpy as np
from scipy.spatial.transform import Rotation as Rot

# ---------------- BVH ----------------
def parse_bvh(path):
    toks = open(path, errors='ignore').read().split()
    i = 0; joints = []; stack = []
    def nxt():
        nonlocal i; t = toks[i]; i += 1; return t
    assert nxt() == 'HIERARCHY'
    cur = None
    while i < len(toks):
        t = nxt()
        if t in ('ROOT', 'JOINT'):
            name = nxt(); joints.append(dict(name=name, parent=stack[-1] if stack else -1, offset=None, ch=[]))
            stack.append(len(joints) - 1)
        elif t == 'End':
            nxt(); nxt()  # Site {
            nxt(); nxt(); nxt(); nxt()  # OFFSET x y z
            nxt()  # }
        elif t == 'OFFSET':
            joints[stack[-1]]['offset'] = np.array([float(nxt()), float(nxt()), float(nxt())])
        elif t == 'CHANNELS':
            n = int(nxt()); joints[stack[-1]]['ch'] = [nxt() for _ in range(n)]
        elif t == '}':
            stack.pop()
            if not stack: break
        elif t == '{':
            pass
    assert nxt() == 'MOTION'
    assert nxt() == 'Frames:'; F = int(nxt()); assert nxt() == 'Frame'; nxt(); ft = float(nxt())
    ncols = sum(len(j['ch']) for j in joints)
    data = np.array(toks[i:i + F * ncols], dtype=np.float64).reshape(F, ncols)
    return joints, data, ft

def bvh_fk(joints, data):
    F = data.shape[0]; col = 0; G = [None] * len(joints); P = [None] * len(joints)
    for k, j in enumerate(joints):
        n = len(j['ch']); vals = data[:, col:col + n]; col += n
        rot_ch = [(c[0], vals[:, q]) for q, c in enumerate(j['ch']) if c.endswith('rotation')]
        seq = ''.join(c for c, _ in rot_ch)
        L = Rot.from_euler(seq, np.stack([v for _, v in rot_ch], 1), degrees=True).as_matrix()
        pos = np.zeros((F, 3))
        for q, c in enumerate(j['ch']):
            if c.endswith('position'): pos[:, 'XYZ'.index(c[0])] = vals[:, q]
        if j['parent'] < 0:
            G[k] = L; P[k] = pos + j['offset']
        else:
            p = j['parent']; G[k] = G[p] @ L; P[k] = P[p] + np.einsum('fij,j->fi', G[p], j['offset'])
    return G, P

# ---------------- target skeleton (template GLB) ----------------
def load_glb(p):
    d = open(p, 'rb').read(); l = struct.unpack('<I', d[12:16])[0]
    return json.loads(d[20:20 + l])

def qm(q):  # xyzw -> matrix
    return Rot.from_quat(q).as_matrix()

class Target:
    def __init__(s, j):
        s.j = j; s.nodes = j['nodes']; s.names = [n.get('name') for n in s.nodes]
        s.idx = {}
        for i, n in enumerate(s.names): s.idx[n] = i   # last wins (root 'Bip01' is node 80)
        s.parent = {c: i for i, n in enumerate(s.nodes) for c in n.get('children', [])}
        s.G = {}; s.P = {}
        root = s.idx['Bip01']; s.root = root
        def rec(i, Gp, Pp, sp):
            n = s.nodes[i]; q = np.array(n.get('rotation', [0, 0, 0, 1.0])); t = np.array(n.get('translation', [0, 0, 0.0]))
            sc = float(np.mean(n.get('scale', [1, 1, 1])))
            G = Gp @ qm(q); P = Pp + Gp @ (t * sp) if i != root else np.zeros(3)
            s.G[i] = G; s.P[i] = P
            for c in n.get('children', []): rec(c, G, P, sp * sc if i != root else 1.0)
        rec(root, np.eye(3), np.zeros(3), 1.0)
    def g(s, name): return s.G[s.idx[name]]
    def p(s, name): return s.P[s.idx[name]]
    def t_local(s, name): return np.array(s.nodes[s.idx[name]].get('translation', [0, 0, 0.0]))

def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def swing(d0, ds):
    """rotation matrices (F,3,3) taking unit vector d0 (3,) onto each ds (F,3), shortest arc."""
    ax = np.cross(np.broadcast_to(d0, ds.shape), ds); s = np.linalg.norm(ax, axis=1); c = ds @ d0
    ang = np.arctan2(s, c); ax = ax / np.maximum(s[:, None], 1e-9)
    flip = (s < 1e-6) & (c < 0)
    r = Rot.from_rotvec(ax * ang[:, None]).as_matrix()
    if flip.any(): r[flip] = Rot.from_rotvec(np.array([0, 1, 0]) * np.pi).as_matrix()
    return r

def twist_angle(Ds, axis):
    q = Rot.from_matrix(Ds).as_quat()  # xyzw
    v = q[:, :3] @ axis; w = q[:, 3]
    th = 2 * np.arctan2(v, w)
    return (th + np.pi) % (2 * np.pi) - np.pi

def rot_about(axis, th):
    return Rot.from_rotvec(axis[None, :] * th[:, None]).as_matrix()

# CMU joint -> Bip01 bone
SIDES = (('Left', 'L'), ('Right', 'R'))
def build_map():
    m = dict(pelvis=('Hips', 'Bip01 Pelvis'), spine=('LowerBack', 'Bip01 Spine'), spine1=('Spine', 'Bip01 Spine1'), spine2=('Spine1', 'Bip01 Spine2'),
             neck=('Neck', 'Bip01 Neck'), head=('Head', 'Bip01 Head'))
    for S, s in SIDES:
        m[s + 'clav'] = (S + 'Shoulder', f'Bip01 {s} Clavicle'); m[s + 'arm'] = (S + 'Arm', f'Bip01 {s} UpperArm')
        m[s + 'fore'] = (S + 'ForeArm', f'Bip01 {s} Forearm'); m[s + 'hand'] = (S + 'Hand', f'Bip01 {s} Hand')
        m[s + 'thigh'] = (S + 'UpLeg', f'Bip01 {s} Thigh'); m[s + 'calf'] = (S + 'Leg', f'Bip01 {s} Calf')
        m[s + 'foot'] = (S + 'Foot', f'Bip01 {s} Foot'); m[s + 'toe'] = (S + 'ToeBase', f'Bip01 {s} Toe0')
    return m
MAP = build_map()
SWING = {'Lclav': 'Larm', 'Rclav': 'Rarm', 'Larm': 'Lfore', 'Rarm': 'Rfore', 'Lfore': 'Lhand', 'Rfore': 'Rhand', 'Lthigh': 'Lcalf', 'Rthigh': 'Rcalf', 'Lcalf': 'Lfoot', 'Rcalf': 'Rfoot'}
REL = {'Lhand': 'Lfore', 'Rhand': 'Rfore', 'Lfoot': 'Lcalf', 'Rfoot': 'Rcalf', 'Ltoe': 'Lfoot', 'Rtoe': 'Rfoot'}
ABS = ['pelvis', 'spine', 'spine1', 'spine2', 'neck', 'head']
ORDER = ABS + ['Lclav', 'Rclav', 'Larm', 'Rarm', 'Lfore', 'Rfore', 'Lhand', 'Rhand', 'Lthigh', 'Rthigh', 'Lcalf', 'Rcalf', 'Lfoot', 'Rfoot', 'Ltoe', 'Rtoe']

def retarget(T, joints, data, ft, drift_free, max_s=12.0, fps=30):
    stride = max(1, int(round((1.0 / fps) / ft)))
    data = data[::stride]; ft2 = ft * stride
    nmax = int(max_s * fps); data = data[:nmax]; F = len(data)
    jn = {j['name']: k for k, j in enumerate(joints)}
    G, P = bvh_fk(joints, data)
    # rest (all-zero rotation) source positions
    zero = np.zeros((1, data.shape[1])); Gr, Pr = bvh_fk(joints, zero)
    Pr = [p[0] for p in Pr]
    # heading
    fwd = G[jn['Hips']] @ np.array([0, 0, 1.0]); yaw = np.arctan2(fwd[:, 0], fwd[:, 2])
    ang = yaw if drift_free else np.full(F, yaw[0])
    Ry = Rot.from_euler('y', -ang[:, None]).as_matrix()
    Gs = {k: Ry @ G[jn[v[0]]] for k, v in MAP.items()}
    def dirs(a, b): return unit(np.einsum('fij,fj->fi', Ry, P[jn[MAP[b][0]]] - P[jn[MAP[a][0]]]))
    # target rest data
    Gt0 = {k: T.g(v[1]) for k, v in MAP.items()}
    def tdir(a, b): return unit(T.p(MAP[b][1]) - T.p(MAP[a][1]))
    Gt = {}
    for k in ORDER:
        if k in ABS:
            Gt[k] = Gs[k] @ Gt0[k]            # source rest is identity, so Gs is the world delta
        elif k in SWING:
            c = SWING[k]; d0t = tdir(k, c)
            ds = dirs(k, c)
            d0s = unit(Pr[jn[MAP[c][0]]] - Pr[jn[MAP[k][0]]])
            th = twist_angle(Gs[k], d0s)
            Gt[k] = swing(d0t, ds) @ rot_about(d0t, th) @ Gt0[k]
        else:   # relative to parent bone, in world delta form
            par = REL[k]
            Dpar_s = Gs[par]; Dk_s = Gs[k]
            Dpar_t = Gt[par] @ np.linalg.inv(Gt0[par])
            Dk_t = (Dk_s @ np.swapaxes(Dpar_s, 1, 2)) @ Dpar_t
            Gt[k] = Dk_t @ Gt0[k]
    # local rotations
    parent_of = {}
    for k, (_, bn) in MAP.items():
        pn = T.names[T.parent[T.idx[bn]]]
        parent_of[k] = next((kk for kk, vv in MAP.items() if vv[1] == pn), None)
    loc = {}
    for k in ORDER:
        pk = parent_of[k]
        Gp = Gt[pk] if pk else np.broadcast_to(T.G[T.root], (F, 3, 3))
        loc[k] = np.swapaxes(Gp, 1, 2) @ Gt[k]
    # ground fit: world y of foot/toe from target FK (cm, local to root, root rot included)
    def pos_chain(side):
        p = np.broadcast_to(T.P[T.root], (F, 3)); chain = ['pelvis', 'spine', side + 'thigh', side + 'calf', side + 'foot', side + 'toe']
        out = {}
        for k in chain:
            pk = parent_of[k]; Gp = Gt[pk] if pk else np.broadcast_to(T.G[T.root], (F, 3, 3))
            pp = out[pk] if pk else p
            out[k] = pp + np.einsum('fij,j->fi', Gp, T.t_local(MAP[k][1]))
        return out
    low = []
    for s in ('L', 'R'):
        o = pos_chain(s); low += [o[s + 'foot'][:, 1], o[s + 'toe'][:, 1]]
    low_rel = np.minimum.reduce(low) * 0.01   # metres, relative to root
    # scale: metres per source unit from leg length
    src_leg = np.linalg.norm(Pr[jn['LeftFoot']] - Pr[jn['Hips']])
    tgt_leg = np.linalg.norm(T.p('Bip01 L Foot') - T.p('Bip01 Pelvis')) * 0.01
    k_m = tgt_leg / src_leg
    raw = P[jn['Hips']][:, 1] * k_m
    rest_low = min(T.p('Bip01 L Toe0')[1], T.p('Bip01 R Toe0')[1], T.p('Bip01 L Foot')[1], T.p('Bip01 R Foot')[1]) * 0.01
    rest_root_y = float(T.nodes[T.root]['translation'][1])
    c = (rest_root_y + rest_low) - (raw + low_rel).min()
    root_y = raw + c
    # speed (ground speed in m/s from the source root travel, before heading removal)
    hp = P[jn['Hips']][:, [0, 2]] * k_m
    path = float(np.linalg.norm(np.diff(hp, axis=0), axis=1).sum()); dur = (F - 1) * ft2
    speed = path / dur if dur > 0 else 0.0
    return dict(loc=loc, root_y=root_y, F=F, dt=ft2, speed=speed, rest_root=T.nodes[T.root]['translation'])

# ---------------- GLB writer ----------------
class Buf:
    def __init__(s): s.b = bytearray(); s.views = []; s.acc = []
    def add(s, arr, typ, comp=5126, minmax=False):
        arr = np.ascontiguousarray(arr, dtype=np.float32); off = len(s.b); s.b += arr.tobytes()
        while len(s.b) % 4: s.b.append(0)
        s.views.append(dict(buffer=0, byteOffset=off, byteLength=arr.nbytes))
        a = dict(bufferView=len(s.views) - 1, componentType=comp, count=int(arr.shape[0]), type=typ)
        if minmax: a['min'] = [float(arr.min())]; a['max'] = [float(arr.max())]
        s.acc.append(a); return len(s.acc) - 1

def write_glb(T, clips, out):
    j = T.j; nj = dict(asset=j['asset'], scene=j.get('scene', 0), scenes=j['scenes'], nodes=j['nodes'])
    B = Buf(); anims = []
    for name, r in clips:
        t = np.arange(r['F']) / 30.0; tin = B.add(t, 'SCALAR', minmax=True); ch = []; sm = []
        def chan(node, path, arr, typ):
            o = B.add(arr, typ); sm.append(dict(input=tin, output=o, interpolation='LINEAR')); ch.append(dict(sampler=len(sm) - 1, target=dict(node=node, path=path)))
        for k in ORDER:
            q = Rot.from_matrix(r['loc'][k]).as_quat()
            for f in range(1, len(q)):
                if q[f] @ q[f - 1] < 0: q[f] = -q[f]
            chan(T.idx[MAP[k][1]], 'rotation', q, 'VEC4')
        tr = np.tile(np.array(r['rest_root'], dtype=np.float64), (r['F'], 1)); tr[:, 1] = r['root_y']
        chan(T.root, 'translation', tr, 'VEC3')
        anims.append(dict(name=name, channels=ch, samplers=sm))
    nj['animations'] = anims; nj['accessors'] = B.acc; nj['bufferViews'] = B.views; nj['buffers'] = [dict(byteLength=len(B.b))]
    js = json.dumps(nj, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    bn = bytes(B.b)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bn)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bn), 0x004E4942)); f.write(bn)

def slug(s):
    s = re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_'); return s[:30].strip('_')

if __name__ == '__main__':
    st, tpl, out, pickf, bdir = sys.argv[1:6]
    T = Target(load_glb(tpl)); pick = json.load(open(pickf)); clips = []; speeds = {}; report = []
    for k, d, cat, _ in pick:
        try:
            joints, data, ft = parse_bvh(f'{bdir}/{k}.bvh')
            drift_free = cat in ('walk', 'run', 'sneak_limp')
            r = retarget(T, joints, data, ft, drift_free)
            if r['F'] < 8: continue
            name = f'cmu_{cat}_{slug(d)}_{k}'
            clips.append((name, r))
            if cat in ('walk', 'run', 'sneak_limp') and r['speed'] > 0.1: speeds[name] = round(r['speed'], 2)
            report.append((name, r['F'], round(r['speed'], 2)))
        except Exception as e:
            print('FAIL', k, d, repr(e)[:120])
    write_glb(T, clips, out)
    json.dump(speeds, open(out + '.speeds.json', 'w'))
    print(st, len(clips), 'clips ->', out)
