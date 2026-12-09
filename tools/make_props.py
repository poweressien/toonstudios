# Procedural realistic-style props and places (original work, CC0). Metre scale, Y up, origin at floor centre.
# Textures are generated with numpy (tileable noise), geometry is built from boxes/cylinders/spheres with real-world UVs.
import bpy, bmesh, numpy as np, math, os, sys, json
from PIL import Image
OUT = sys.argv[1]; TEX = sys.argv[2]; os.makedirs(OUT, exist_ok=True); os.makedirs(TEX, exist_ok=True)
rng = np.random.default_rng(11)

# ---------------- textures
def pnoise(n, cells, rs):
    g = rs.random((cells, cells)); xs = np.linspace(0, cells, n, endpoint=False); i = xs.astype(int); f = xs - i; f = f * f * (3 - 2 * f)
    a = g[i][:, i]; b = g[i][:, (i + 1) % cells]; c = g[(i + 1) % cells][:, i]; d = g[(i + 1) % cells][:, (i + 1) % cells]
    fx = f[None, :]; fy = f[:, None]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
def fbm(n=512, base=4, octs=5, seed=1):
    rs = np.random.default_rng(seed); t = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(octs): t += amp * pnoise(n, base * 2 ** o, rs); tot += amp; amp *= 0.5
    return t / tot
def tint(gray, c1, c2):
    c1 = np.array(c1) / 255; c2 = np.array(c2) / 255; return (c1[None, None, :] * (1 - gray[..., None]) + c2[None, None, :] * gray[..., None])
def save_tex(name, arr): Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).save(f'{TEX}/{name}.webp', quality=85)
N = 512
def wood(name, c1, c2, seed):
    x = np.linspace(0, 1, N)[None, :]; y = np.linspace(0, 1, N)[:, None]
    warp = fbm(N, 3, 4, seed) * 6; g = 0.5 + 0.5 * np.sin((x * 14 + warp * 1.4) * 2 * math.pi * 0.5 + fbm(N, 8, 3, seed + 1) * 5)
    g = 0.6 * g + 0.4 * fbm(N, 16, 3, seed + 2); save_tex(name, tint(g, c1, c2))
def stucco(name, c1, c2, seed, base=24): save_tex(name, tint(0.5 * fbm(N, 8, 5, seed) + 0.5 * fbm(N, base, 2, seed + 1), c1, c2))
def brick(name, seed):
    img = np.zeros((N, N, 3)); rs = np.random.default_rng(seed); bh, bw = N // 8, N // 4
    n1 = fbm(N, 16, 4, seed)
    for r in range(8):
        off = (bw // 2) if r % 2 else 0
        for c in range(-1, 5):
            col = np.array([150, 70, 52]) * (0.75 + 0.5 * rs.random()) / 255
            x0 = c * bw + off; y0 = r * bh
            for xx in range(x0 + 3, x0 + bw - 3):
                img[y0 + 3:y0 + bh - 3, xx % N] = col
    mortar = (img.sum(2) == 0); img[mortar] = np.array([190, 185, 175]) / 255
    save_tex(name, np.clip(img * (0.8 + 0.4 * n1[..., None]), 0, 1))
def zinc(name, seed):
    x = np.linspace(0, 1, N)[None, :]; ridge = 0.65 + 0.35 * np.sin(x * 2 * math.pi * 10) * np.ones((N, 1))
    rust = np.clip(fbm(N, 6, 5, seed) * 1.6 - 0.55, 0, 1)[..., None]
    base = ridge[..., None] * np.array([150, 156, 160]) / 255; save_tex(name, base * (1 - rust) + rust * np.array([140, 80, 45]) / 255 * ridge[..., None])
def tiles(name, c1, c2, n=4, seed=3):
    img = np.zeros((N, N, 3)); s = N // n; g = fbm(N, 8, 3, seed)
    for i in range(n):
        for j in range(n): img[i * s + 3:(i + 1) * s - 3, j * s + 3:(j + 1) * s - 3] = np.array(c1 if (i + j) % 2 == 0 else c2) / 255
    gr = (img.sum(2) == 0); img[gr] = np.array([120, 120, 120]) / 255; save_tex(name, np.clip(img * (0.92 + 0.12 * g[..., None]), 0, 1))
def fabric(name, c, seed):
    x = np.arange(N)[None, :]; y = np.arange(N)[:, None]; w = 0.5 + 0.25 * np.sin(x * 2 * math.pi / 4) + 0.25 * np.sin(y * 2 * math.pi / 4)
    g = 0.78 + 0.22 * w * (0.7 + 0.3 * fbm(N, 32, 2, seed)); save_tex(name, np.clip(np.array(c)[None, None, :] / 255 * g[..., None], 0, 1))
def foliage(name, c1, c2, seed): g = fbm(N, 32, 4, seed); save_tex(name, tint(g, c1, c2))
def bark(name, seed):
    x = np.linspace(0, 1, N)[None, :]; g = 0.5 + 0.5 * np.sin(x * 2 * math.pi * 12 + fbm(N, 6, 4, seed) * 9); save_tex(name, tint(0.6 * g + 0.4 * fbm(N, 16, 3, seed + 1), (60, 45, 35), (125, 100, 80)))
def metal(name, c1, c2, seed): save_tex(name, tint(0.7 * fbm(N, 64, 2, seed) + 0.3 * fbm(N, 4, 3, seed + 1), c1, c2))
def concrete(name, c1, c2, seed): save_tex(name, tint(0.6 * fbm(N, 6, 6, seed) + 0.4 * fbm(N, 64, 2, seed + 1), c1, c2))
def paint(name, c, seed): save_tex(name, np.clip(np.array(c)[None, None, :] / 255 * (0.9 + 0.12 * fbm(N, 8, 4, seed))[..., None], 0, 1))

TX = {  # key -> (builder args)
 'oak': lambda: wood('oak', (110, 70, 40), (190, 140, 90), 1), 'walnut': lambda: wood('walnut', (50, 30, 20), (110, 70, 45), 2), 'pine': lambda: wood('pine', (190, 150, 100), (235, 205, 150), 3),
 'plaster': lambda: stucco('plaster', (222, 218, 208), (246, 243, 236), 4), 'cream': lambda: stucco('cream', (214, 196, 160), (240, 226, 192), 5), 'green_wall': lambda: stucco('green_wall', (92, 135, 100), (130, 170, 135), 6),
 'concrete': lambda: concrete('concrete', (110, 110, 108), (178, 176, 170), 7), 'brick': lambda: brick('brick', 8), 'zinc': lambda: zinc('zinc', 9),
 'tile_white': lambda: tiles('tile_white', (236, 236, 232), (226, 226, 222), 4, 10), 'tile_floor': lambda: tiles('tile_floor', (190, 175, 150), (170, 154, 128), 2, 11), 'tile_dark': lambda: tiles('tile_dark', (70, 72, 78), (56, 58, 64), 2, 12),
 'fab_grey': lambda: fabric('fab_grey', (120, 124, 130), 13), 'fab_brown': lambda: fabric('fab_brown', (118, 82, 58), 14), 'fab_blue': lambda: fabric('fab_blue', (44, 70, 120), 15), 'fab_red': lambda: fabric('fab_red', (150, 40, 44), 16),
 'fab_cream': lambda: fabric('fab_cream', (222, 210, 186), 17), 'leaf': lambda: foliage('leaf', (30, 80, 30), (70, 140, 60), 18), 'bark': lambda: bark('bark', 19),
 'steel': lambda: metal('steel', (110, 112, 116), (190, 192, 196), 20), 'darkmetal': lambda: metal('darkmetal', (32, 34, 38), (70, 72, 78), 21),
 'yellowpaint': lambda: paint('yellowpaint', (232, 190, 30), 22), 'whitepaint': lambda: paint('whitepaint', (238, 238, 234), 23), 'redpaint': lambda: paint('redpaint', (170, 30, 30), 24),
 'bluepaint': lambda: paint('bluepaint', (30, 80, 150), 25), 'greenpaint': lambda: paint('greenpaint', (30, 110, 60), 26), 'blackpaint': lambda: paint('blackpaint', (30, 30, 32), 27),
 'rubber': lambda: paint('rubber', (36, 36, 38), 28), 'asphalt': lambda: concrete('asphalt', (52, 52, 54), (92, 92, 94), 29), 'grass': lambda: foliage('grass', (60, 105, 40), (110, 160, 70), 30),
 'plastic_white': lambda: paint('plastic_white', (240, 240, 238), 31), 'soil': lambda: concrete('soil', (96, 62, 40), (150, 105, 70), 32),
}
for k, f in TX.items(): f()
# material table: key -> (texture, tile metres, roughness, metallic, alpha)
MAT = {k: (k, 0.6, 0.8, 0.0, 1.0) for k in TX}
MAT.update({'steel': ('steel', 0.5, 0.35, 0.9, 1.0), 'darkmetal': ('darkmetal', 0.5, 0.45, 0.8, 1.0), 'zinc': ('zinc', 1.0, 0.5, 0.6, 1.0), 'plaster': ('plaster', 1.2, 0.9, 0, 1), 'cream': ('cream', 1.2, 0.9, 0, 1),
  'green_wall': ('green_wall', 1.2, 0.9, 0, 1), 'concrete': ('concrete', 1.5, 0.95, 0, 1), 'brick': ('brick', 0.6, 0.9, 0, 1), 'tile_white': ('tile_white', 0.6, 0.3, 0, 1), 'tile_floor': ('tile_floor', 1.0, 0.45, 0, 1), 'tile_dark': ('tile_dark', 1.0, 0.4, 0, 1),
  'asphalt': ('asphalt', 2.0, 0.95, 0, 1), 'grass': ('grass', 2.0, 1.0, 0, 1), 'soil': ('soil', 1.5, 1.0, 0, 1), 'plastic_white': ('plastic_white', 1, 0.35, 0, 1), 'rubber': ('rubber', 1, 0.9, 0, 1), 'leaf': ('leaf', 0.8, 0.85, 0, 1),
  'glass': (None, 1, 0.05, 0, 0.35), 'screen': (None, 1, 0.1, 0, 1), 'lamp': (None, 1, 0.3, 0, 1)})
FLAT = {'glass': (0.6, 0.78, 0.9, 0.35), 'screen': (0.02, 0.03, 0.05, 1), 'lamp': (1.0, 0.95, 0.8, 1)}

# ---------------- geometry builder (y-up metres)
class B:
    def __init__(s): s.faces = {}  # mat -> list of (verts[3d], uvs)
    def _add(s, mat, quad_or_tri, uvs): s.faces.setdefault(mat, []).append((quad_or_tri, uvs))
    def _rot(s, p, c, ry):
        if not ry: return p
        x, z = p[0] - c[0], p[2] - c[2]; ca, sa = math.cos(ry), math.sin(ry); return (c[0] + x * ca + z * sa, p[1], c[2] - x * sa + z * ca)
    def box(s, c, sz, mat, ry=0, bottom=True):
        tile = MAT[mat][1]; hx, hy, hz = sz[0] / 2, sz[1] / 2, sz[2] / 2; x, y, z = c
        P = lambda dx, dy, dz: s._rot((x + dx * hx, y + dy * hy, z + dz * hz), (x, y, z), ry)
        faces = [((1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1), 'x'), ((-1, -1, 1), (-1, 1, 1), (-1, 1, -1), (-1, -1, -1), 'x'),
                 ((-1, 1, -1), (-1, 1, 1), (1, 1, 1), (1, 1, -1), 'y'), ((-1, -1, 1), (-1, -1, -1), (1, -1, -1), (1, -1, 1), 'y'),
                 ((-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1), 'z'), ((1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1), 'z')]
        for f in faces:
            if f[4] == 'y' and f[0][1] == -1 and not bottom: continue
            vs = [P(*q) for q in f[:4]]
            ax = f[4]; uv = []
            for q in f[:4]:
                a, b = (q[2] * sz[2], q[1] * sz[1]) if ax == 'x' else (q[0] * sz[0], q[2] * sz[2]) if ax == 'y' else (q[0] * sz[0], q[1] * sz[1])
                uv.append((a / 2 / tile + x * 0.37, b / 2 / tile + y * 0.21))
            s._add(mat, vs, uv)
    def cyl(s, c, r, h, mat, seg=20, rtop=None, axis='y', cap=True):
        tile = MAT[mat][1]; rt = r if rtop is None else rtop; x, y, z = c
        def Pt(a, rr, t):
            ca, sa = math.cos(a), math.sin(a); p = (rr * ca, t, rr * sa)
            if axis == 'y': return (x + p[0], y + p[1] - h / 2 + h / 2, z + p[2]) if False else (x + p[0], y - h / 2 + t, z + p[2])
            if axis == 'x': return (x - h / 2 + t, y + p[0], z + p[2])
            return (x + p[0], y + p[2], z - h / 2 + t)
        for i in range(seg):
            a0, a1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
            v = [Pt(a0, r, 0), Pt(a1, r, 0), Pt(a1, rt, h), Pt(a0, rt, h)]
            u0, u1 = a0 * r / tile, a1 * r / tile; s._add(mat, v, [(u0, 0), (u1, 0), (u1, h / tile), (u0, h / tile)])
            if cap:
                if rt > 0: s._add(mat, [Pt(a0, rt, h), Pt(a1, rt, h), Pt(0, 0, h)], [(math.cos(a0) * rt / tile, math.sin(a0) * rt / tile), (math.cos(a1) * rt / tile, math.sin(a1) * rt / tile), (0, 0)])
                s._add(mat, [Pt(a1, r, 0), Pt(a0, r, 0), Pt(0, 0, 0)], [(math.cos(a1) * r / tile, math.sin(a1) * r / tile), (math.cos(a0) * r / tile, math.sin(a0) * r / tile), (0, 0)])
    def sph(s, c, r, mat, sx=1, sy=1, sz=1, seg=16, rings=10):
        tile = MAT[mat][1]
        def P(i, j): a = 2 * math.pi * i / seg; b = math.pi * j / rings; return (c[0] + r * sx * math.sin(b) * math.cos(a), c[1] + r * sy * math.cos(b), c[2] + r * sz * math.sin(b) * math.sin(a))
        for j in range(rings):
            for i in range(seg):
                v = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]; uv = [((i) / seg * 2 * math.pi * r / tile, j / rings * math.pi * r / tile), ((i + 1) / seg * 2 * math.pi * r / tile, j / rings * math.pi * r / tile), ((i + 1) / seg * 2 * math.pi * r / tile, (j + 1) / rings * math.pi * r / tile), (i / seg * 2 * math.pi * r / tile, (j + 1) / rings * math.pi * r / tile)]
                if j == 0: v = [v[0], v[2], v[3]]; uv = [uv[0], uv[2], uv[3]]
                s._add(mat, v, uv)
    def wheel(s, c, r, w, axis='z'): s.cyl(c, r, w, 'rubber', 20, axis=axis); s.cyl(c, r * 0.55, w + 0.01, 'steel', 14, axis=axis)

IMG = {}
def get_mat(key):
    if key in bpy.data.materials: return bpy.data.materials[key]
    tex, tile, rough, metal_, alpha = MAT[key]
    m = bpy.data.materials.new(key); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value = rough; bs.inputs['Metallic'].default_value = metal_
    if tex:
        if tex not in IMG: IMG[tex] = bpy.data.images.load(f'{TEX}/{tex}.webp'); IMG[tex].colorspace_settings.name = 'sRGB'
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = IMG[tex]; m.node_tree.links.new(t.outputs['Color'], bs.inputs['Base Color'])
    else:
        c = FLAT[key]; bs.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1)
        if key == 'lamp': bs.inputs['Emission Color'].default_value = (1, 0.92, 0.75, 1); bs.inputs['Emission Strength'].default_value = 3.0
        if alpha < 1: bs.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    return m
def export(name, b):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
    objs = []
    for mat, fl in b.faces.items():
        me = bpy.data.meshes.new(name + mat); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UV')
        for verts, uvs in fl:
            vs = [bm.verts.new((v[0], -v[2], v[1])) for v in verts]
            try: f = bm.faces.new(vs)
            except ValueError: continue
            for lp, uv in zip(f.loops, uvs): lp[uvl].uv = (uv[0], -uv[1])
            f.smooth = False
        bm.normal_update(); bm.to_mesh(me); bm.free(); me.materials.append(get_mat(mat))
        o = bpy.data.objects.new(name + '_' + mat, me); bpy.context.scene.collection.objects.link(o); objs.append(o)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_yup=True, export_image_format='WEBP', export_materials='EXPORT', export_apply=False)
    print('ok', name, sum(len(v) for v in b.faces.values()), 'faces', flush=True)

# ---------------- props
P = {}
def prop(name, kind, **kw):
    def deco(f): P[name] = (kind, f, kw); return f
    return deco
def chair(b, x, z, ry=0, wood='oak', seat='fab_brown', h=0.46):
    c = (x, 0, z); R = lambda dx, dz: (x + dx * math.cos(ry) + dz * math.sin(ry), 0, z - dx * math.sin(ry) + dz * math.cos(ry))
    for dx, dz in ((-0.19, -0.19), (0.19, -0.19), (-0.19, 0.19), (0.19, 0.19)): p = R(dx, dz); b.box((p[0], h / 2, p[2]), (0.045, h, 0.045), wood, ry)
    b.box((x, h + 0.025, z), (0.46, 0.06, 0.46), seat, ry)
    p = R(0, -0.2); b.box((p[0], h + 0.3, p[2]), (0.44, 0.5, 0.035), wood, ry)
@prop('sofa-3seat', 'furniture')
def _(b):
    b.box((0, 0.2, 0), (2.0, 0.4, 0.9), 'fab_grey'); b.box((0, 0.5, -0.38), (2.0, 0.5, 0.16), 'fab_grey')
    for sx in (-0.9, 0.9): b.box((sx, 0.35, 0), (0.2, 0.3, 0.9), 'fab_grey')
    for i in (-0.6, 0, 0.6): b.box((i, 0.48, 0.05), (0.58, 0.14, 0.64), 'fab_grey')
    for sx in (-0.9, 0.9): b.box((sx, 0.08, 0.35), (0.06, 0.16, 0.06), 'darkmetal'); b.box((sx, 0.08, -0.35), (0.06, 0.16, 0.06), 'darkmetal')
@prop('armchair', 'furniture')
def _(b):
    b.box((0, 0.2, 0), (0.85, 0.4, 0.85), 'fab_brown'); b.box((0, 0.55, -0.36), (0.85, 0.55, 0.14), 'fab_brown')
    for sx in (-0.38, 0.38): b.box((sx, 0.4, 0), (0.12, 0.3, 0.85), 'fab_brown')
    b.box((0, 0.48, 0.05), (0.6, 0.12, 0.62), 'fab_brown')
@prop('dining-table', 'furniture')
def _(b):
    b.box((0, 0.74, 0), (1.6, 0.05, 0.9), 'walnut')
    for dx, dz in ((-0.72, -0.37), (0.72, -0.37), (-0.72, 0.37), (0.72, 0.37)): b.box((dx, 0.36, dz), (0.07, 0.72, 0.07), 'walnut')
@prop('dining-chair', 'furniture')
def _(b): chair(b, 0, 0, 0, 'walnut', 'fab_cream')
@prop('plastic-chair', 'furniture')
def _(b):
    for dx, dz in ((-0.2, -0.18), (0.2, -0.18), (-0.2, 0.2), (0.2, 0.2)): b.cyl((dx, 0.22, dz), 0.022, 0.44, 'plastic_white', 8)
    b.box((0, 0.46, 0.02), (0.48, 0.035, 0.44), 'plastic_white'); b.box((0, 0.73, -0.21), (0.46, 0.5, 0.03), 'plastic_white')
    for sx in (-0.23, 0.23): b.box((sx, 0.6, -0.04), (0.03, 0.03, 0.4), 'plastic_white')
@prop('coffee-table', 'furniture')
def _(b):
    b.box((0, 0.42, 0), (1.1, 0.04, 0.6), 'oak'); b.box((0, 0.2, 0), (1.0, 0.03, 0.5), 'oak')
    for dx, dz in ((-0.5, -0.25), (0.5, -0.25), (-0.5, 0.25), (0.5, 0.25)): b.box((dx, 0.2, dz), (0.05, 0.4, 0.05), 'oak')
@prop('tv-stand-tv', 'furniture')
def _(b):
    b.box((0, 0.25, 0), (1.5, 0.5, 0.42), 'walnut'); b.box((0, 0.5, 0), (1.5, 0.03, 0.42), 'blackpaint')
    b.box((0, 0.98, 0), (1.25, 0.72, 0.05), 'blackpaint'); b.box((0, 0.98, 0.03), (1.2, 0.67, 0.01), 'screen'); b.box((0, 0.56, 0), (0.3, 0.1, 0.2), 'darkmetal')
@prop('bed-double', 'furniture')
def _(b):
    b.box((0, 0.2, 0), (1.6, 0.25, 2.0), 'oak'); b.box((0, 0.42, 0.02), (1.5, 0.22, 1.9), 'fab_cream'); b.box((0, 0.65, -1.0), (1.65, 0.9, 0.08), 'oak')
    for sx in (-0.4, 0.4): b.box((sx, 0.58, -0.78), (0.55, 0.12, 0.35), 'whitepaint')
    b.box((0, 0.56, 0.35), (1.52, 0.04, 1.2), 'fab_blue')
@prop('wardrobe', 'furniture')
def _(b):
    b.box((0, 1.0, 0), (1.2, 2.0, 0.55), 'walnut'); b.box((0, 1.0, 0.28), (0.01, 1.95, 0.01), 'blackpaint')
    for sx in (-0.05, 0.05): b.box((sx, 1.0, 0.285), (0.02, 0.2, 0.02), 'steel')
@prop('bookshelf', 'furniture')
def _(b):
    b.box((0, 0.9, 0), (0.9, 1.8, 0.3), 'pine')
    cols = ['redpaint', 'bluepaint', 'greenpaint', 'whitepaint', 'yellowpaint']
    for r in range(4):
        b.box((0, 0.35 + r * 0.42, 0.01), (0.84, 0.025, 0.28), 'oak')
        for i in range(9): b.box((-0.36 + i * 0.09, 0.5 + r * 0.42, 0.02), (0.07, 0.25, 0.2), cols[(i + r) % 5])
@prop('office-desk', 'furniture')
def _(b):
    b.box((0, 0.74, 0), (1.4, 0.04, 0.7), 'oak'); b.box((-0.6, 0.37, 0), (0.04, 0.72, 0.65), 'oak'); b.box((0.6, 0.37, 0), (0.04, 0.72, 0.65), 'oak')
    b.box((0.4, 0.55, 0), (0.4, 0.45, 0.6), 'oak'); b.box((0, 0.5, -0.3), (1.2, 0.5, 0.02), 'oak')
@prop('office-chair', 'furniture')
def _(b):
    b.cyl((0, 0.25, 0), 0.025, 0.4, 'steel', 10)
    for i in range(5): a = i * 2 * math.pi / 5; b.box((math.cos(a) * 0.2, 0.05, math.sin(a) * 0.2), (0.4, 0.03, 0.04), 'blackpaint', -a); b.wheel((math.cos(a) * 0.3, 0.03, math.sin(a) * 0.3), 0.03, 0.02, 'x')
    b.box((0, 0.47, 0), (0.5, 0.08, 0.48), 'blackpaint'); b.box((0, 0.78, -0.22), (0.46, 0.55, 0.06), 'blackpaint')
@prop('stool', 'furniture')
def _(b):
    b.cyl((0, 0.62, 0), 0.17, 0.05, 'oak', 16)
    for dx, dz in ((-0.1, -0.1), (0.1, -0.1), (-0.1, 0.1), (0.1, 0.1)): b.cyl((dx, 0.3, dz), 0.02, 0.6, 'oak', 8)
@prop('kitchen-counter', 'furniture')
def _(b):
    b.box((0, 0.43, 0), (2.4, 0.86, 0.62), 'whitepaint'); b.box((0, 0.88, 0), (2.44, 0.04, 0.66), 'concrete')
    b.box((0, 1.85, -0.18), (2.4, 0.7, 0.3), 'whitepaint')
    b.box((0.6, 0.9, 0.03), (0.5, 0.02, 0.4), 'steel'); b.box((0.6, 1.0, -0.24), (0.04, 0.2, 0.04), 'steel')
@prop('fridge', 'appliance')
def _(b):
    b.box((0, 0.9, 0), (0.7, 1.8, 0.68), 'steel'); b.box((0, 1.15, 0.345), (0.68, 0.01, 0.01), 'blackpaint'); b.box((0.28, 1.45, 0.36), (0.025, 0.4, 0.03), 'darkmetal'); b.box((0.28, 0.85, 0.36), (0.025, 0.5, 0.03), 'darkmetal')
@prop('gas-cooker', 'appliance')
def _(b):
    b.box((0, 0.45, 0), (0.6, 0.9, 0.6), 'whitepaint'); b.box((0, 0.5, 0.305), (0.5, 0.35, 0.01), 'glass'); b.box((0, 0.915, 0), (0.6, 0.03, 0.6), 'blackpaint')
    for dx, dz in ((-0.14, -0.14), (0.14, -0.14), (-0.14, 0.14), (0.14, 0.14)): b.cyl((dx, 0.935, dz), 0.07, 0.015, 'darkmetal', 14)
@prop('standing-fan', 'appliance')
def _(b):
    b.cyl((0, 0.01, 0), 0.22, 0.03, 'blackpaint', 18); b.cyl((0, 0.55, 0), 0.02, 1.1, 'steel', 8)
    b.cyl((0, 1.15, 0.05), 0.25, 0.04, 'steel', 20, axis='z'); b.cyl((0, 1.15, 0.0), 0.06, 0.12, 'blackpaint', 12, axis='z')
@prop('floor-lamp', 'appliance')
def _(b):
    b.cyl((0, 0.01, 0), 0.15, 0.02, 'blackpaint', 16); b.cyl((0, 0.8, 0), 0.015, 1.6, 'darkmetal', 8); b.cyl((0, 1.5, 0), 0.19, 0.28, 'cream', 18, rtop=0.12, cap=False); b.sph((0, 1.55, 0), 0.07, 'lamp')
@prop('rug', 'furniture')
def _(b): b.box((0, 0.008, 0), (2.4, 0.016, 1.7), 'fab_red'); b.box((0, 0.012, 0), (2.1, 0.016, 1.4), 'fab_cream'); b.box((0, 0.016, 0), (1.9, 0.016, 1.2), 'fab_red')
@prop('door-frame', 'building')
def _(b): b.box((0, 1.0, 0), (0.9, 2.0, 0.05), 'walnut'); b.box((0.36, 1.0, 0.04), (0.05, 0.08, 0.04), 'steel'); b.box((0, 2.04, 0), (1.0, 0.08, 0.12), 'plaster'); b.box((-0.48, 1.0, 0), (0.06, 2.0, 0.12), 'plaster'); b.box((0.48, 1.0, 0), (0.06, 2.0, 0.12), 'plaster')
@prop('window-frame', 'building')
def _(b):
    b.box((0, 1.5, 0), (1.3, 1.1, 0.04), 'glass'); b.box((0, 0.93, 0), (1.4, 0.06, 0.12), 'whitepaint'); b.box((0, 2.07, 0), (1.4, 0.06, 0.12), 'whitepaint')
    for sx in (-0.67, 0, 0.67): b.box((sx, 1.5, 0), (0.05 if sx else 0.06, 1.2, 0.1), 'whitepaint')
@prop('room-shell-4x5', 'building', note='Floor, three walls and a doorway, no ceiling (camera-friendly). Tile floor, painted plaster.')
def _(b):
    W, D, Ht, T = 5.0, 4.0, 2.8, 0.15
    b.box((0, -0.05, 0), (W + 0.3, 0.1, D + 0.3), 'tile_floor'); b.box((0, Ht / 2, -D / 2), (W, Ht, T), 'cream'); b.box((-W / 2, Ht / 2, 0), (T, Ht, D), 'cream')
    b.box((W / 2 - 0.0, Ht / 2, -1.2), (T, Ht, 1.6), 'cream'); b.box((W / 2, Ht / 2, 1.3), (T, Ht, 1.4), 'cream'); b.box((W / 2, 2.4, 0.1), (T, 0.8, 1.2), 'cream')
    b.box((0, 0.05, -D / 2 + 0.09), (W, 0.1, 0.03), 'whitepaint'); b.box((-W / 2 + 0.09, 0.05, 0), (0.03, 0.1, D), 'whitepaint')
@prop('wall-plain-4m', 'building')
def _(b): b.box((0, 1.4, 0), (4, 2.8, 0.15), 'cream')
@prop('wall-window-4m', 'building')
def _(b):
    b.box((0, 0.5, 0), (4, 1.0, 0.15), 'cream'); b.box((0, 2.5, 0), (4, 0.6, 0.15), 'cream'); b.box((-1.5, 1.7, 0), (1.0, 1.8, 0.15), 'cream'); b.box((1.5, 1.7, 0), (1.0, 1.8, 0.15), 'cream'); b.box((0, 1.7, 0), (2.0, 1.8, 0.03), 'glass')
    b.box((0, 1.0, 0.06), (2.1, 0.05, 0.12), 'whitepaint'); b.box((0, 2.62, 0.0), (2.1, 0.04, 0.1), 'whitepaint')
@prop('floor-tile-4x4', 'building')
def _(b): b.box((0, -0.025, 0), (4, 0.05, 4), 'tile_floor')
@prop('bungalow-zinc', 'building', note='Nigerian-style bungalow: painted block walls, corrugated zinc roof, porch.')
def _(b):
    b.box((0, 1.4, 0), (9, 2.8, 6), 'cream'); b.box((0, 0.1, 3.02), (9.1, 0.2, 0.06), 'concrete')
    for sx in (-2.8, 2.8): b.box((sx, 1.7, 3.01), (1.3, 1.1, 0.06), 'glass'); b.box((sx, 1.7, 3.04), (1.45, 1.25, 0.04), 'whitepaint')
    b.box((0, 1.05, 3.04), (1.0, 2.1, 0.08), 'walnut')
    # gable roof (two slabs)
    for sg in (-1, 1):
        a = math.atan2(1.6, 3.4); L = math.hypot(1.6, 3.4) + 0.5
        b.faces.setdefault('zinc', []); cx, cy, cz = 0, 2.8 + 0.8 + 0.02, sg * 1.75
        ang = sg * a
        hl = L / 2; hw = 5.0
        pts = lambda dz, dx: (cx + dx, cy + math.sin(-ang) * dz * 0 + (-abs(dz) * math.tan(a) * 0) , cz + dz)
        # build slab manually
        yv = lambda zz: 2.8 + 1.6 * (1 - abs(zz) / 3.4) + 0.05
        z0, z1 = (0.0, sg * 3.7)
        quad = [(-hw / 1, yv(z0), z0), (hw, yv(z0), z0), (hw, yv(z1) , z1), (-hw, yv(z1), z1)]
        uv = [(0, 0), (hw * 2, 0), (hw * 2, L), (0, L)]
        b._add('zinc', quad if sg > 0 else quad[::-1], uv)
        b._add('zinc', (quad if sg < 0 else quad[::-1]), uv)
    b.box((0, 2.82, 0), (9.0, 0.08, 6.2), 'concrete', bottom=False) if False else None
    b.box((0, 0.12, 3.9), (3.0, 0.24, 1.8), 'concrete');
    for sx in (-1.3, 1.3): b.cyl((sx, 1.4, 4.6), 0.06, 2.8, 'whitepaint', 10)
    b.box((0, 2.85, 4.2), (3.2, 0.1, 2.4), 'zinc')
@prop('compound-wall-4m', 'outdoor')
def _(b): b.box((0, 1.1, 0), (4, 2.2, 0.22), 'plaster'); b.box((0, 2.25, 0), (4.05, 0.1, 0.3), 'concrete'); [b.box((x, 1.1, 0), (0.28, 2.3, 0.3), 'plaster') for x in (-2, 2)]
@prop('metal-gate', 'outdoor')
def _(b):
    b.box((-2.2, 1.3, 0), (0.4, 2.6, 0.4), 'plaster'); b.box((2.2, 1.3, 0), (0.4, 2.6, 0.4), 'plaster')
    for sx in (-1, 1):
        b.box((sx * 0.9, 1.2, 0), (1.8, 0.06, 0.05), 'darkmetal') ; b.box((sx * 0.9, 0.2, 0), (1.8, 0.06, 0.05), 'darkmetal'); b.box((sx * 0.9, 2.05, 0), (1.8, 0.06, 0.05), 'darkmetal')
        for i in range(8): b.box((sx * (0.1 + i * 0.22), 1.1, 0), (0.035, 2.0, 0.035), 'darkmetal')
@prop('water-tank-stand', 'outdoor')
def _(b):
    for dx, dz in ((-0.9, -0.9), (0.9, -0.9), (-0.9, 0.9), (0.9, 0.9)): b.box((dx, 1.6, dz), (0.18, 3.2, 0.18), 'concrete')
    b.box((0, 3.1, 0), (2.1, 0.15, 2.1), 'concrete'); b.cyl((0, 3.25, 0), 0.8, 1.4, 'blackpaint', 24); b.cyl((0, 4.65, 0), 0.82, 0.08, 'bluepaint', 24)
@prop('generator-small', 'outdoor')
def _(b):
    b.box((0, 0.35, 0), (0.7, 0.55, 0.5), 'redpaint'); b.box((0, 0.1, 0), (0.75, 0.08, 0.55), 'darkmetal'); b.box((0.2, 0.65, 0), (0.3, 0.1, 0.3), 'blackpaint'); b.cyl((-0.15, 0.7, 0.1), 0.04, 0.25, 'steel', 10); b.box((0.36, 0.35, 0.26), (0.12, 0.2, 0.01), 'blackpaint')
@prop('market-stall-umbrella', 'outdoor')
def _(b):
    b.box((0, 0.75, 0), (1.8, 0.05, 0.9), 'pine'); [b.box((dx, 0.37, dz), (0.06, 0.74, 0.06), 'pine') for dx in (-0.85, 0.85) for dz in (-0.4, 0.4)]
    b.cyl((0, 1.4, -0.6), 0.025, 2.8, 'steel', 8); b.cyl((0, 2.5, -0.6), 1.4, 0.3, 'redpaint', 20, rtop=0.02, cap=False)
    for i in range(5): b.sph((-0.6 + i * 0.3, 0.87, 0), 0.1, 'redpaint' if i % 2 else 'yellowpaint', 1, 0.9, 1)
@prop('kiosk-shop', 'outdoor')
def _(b):
    b.box((0, 1.1, 0), (2.4, 2.2, 2.0), 'bluepaint'); b.box((0, 1.3, 1.02), (1.6, 0.9, 0.04), 'glass'); b.box((0, 0.9, 1.15), (1.8, 0.05, 0.4), 'whitepaint'); b.box((0, 2.3, 0.2), (2.7, 0.08, 2.5), 'zinc'); b.box((0, 2.05, 1.05), (1.4, 0.3, 0.03), 'yellowpaint')
@prop('palm-tree', 'outdoor')
def _(b):
    b.cyl((0, 3.0, 0), 0.2, 6.0, 'bark', 12, rtop=0.12)
    for i in range(10):
        a = i * 2 * math.pi / 10; b.box((math.cos(a) * 1.0, 6.1 - 0.15, math.sin(a) * 1.0), (2.1, 0.03, 0.35), 'leaf', -a)
@prop('mango-tree', 'outdoor')
def _(b):
    b.cyl((0, 1.4, 0), 0.28, 2.8, 'bark', 10, rtop=0.2); [b.sph(c, r, 'leaf', 1, 0.85, 1, 14, 9) for c, r in (((0, 3.9, 0), 1.9), ((1.3, 3.4, 0.4), 1.3), ((-1.2, 3.5, -0.5), 1.4), ((0.2, 4.6, 0.6), 1.2))]
@prop('concrete-bench', 'outdoor')
def _(b): b.box((0, 0.42, 0), (1.6, 0.08, 0.45), 'concrete'); [b.box((dx, 0.19, 0), (0.1, 0.38, 0.42), 'concrete') for dx in (-0.65, 0.65)]; b.box((0, 0.75, -0.2), (1.6, 0.4, 0.06), 'concrete')
@prop('street-lamp', 'outdoor')
def _(b): b.cyl((0, 3.5, 0), 0.07, 7.0, 'darkmetal', 10, rtop=0.045); b.box((0.6, 7.0, 0), (1.3, 0.06, 0.06), 'darkmetal'); b.box((1.2, 6.95, 0), (0.55, 0.1, 0.25), 'steel'); b.box((1.2, 6.89, 0), (0.45, 0.02, 0.2), 'lamp')
@prop('danfo-bus', 'vehicle', note='Yellow minibus (danfo style) with black stripe.')
def _(b):
    b.box((0, 1.0, 0), (1.9, 1.3, 4.6), 'yellowpaint'); b.box((0, 0.55, 0), (1.92, 0.12, 4.62), 'blackpaint'); b.box((0, 1.8, -0.2), (1.8, 0.35, 4.0), 'yellowpaint')
    b.box((0.96, 1.5, 0.2), (0.02, 0.6, 3.4), 'glass'); b.box((-0.96, 1.5, 0.2), (0.02, 0.6, 3.4), 'glass'); b.box((0, 1.55, 2.31), (1.6, 0.7, 0.03), 'glass'); b.box((0, 0.4, 2.35), (1.9, 0.18, 0.1), 'steel')
    for sx in (-1, 1):
        for z in (1.5, -1.5): b.wheel((sx * 0.9, 0.36, z), 0.36, 0.22, 'x')
    for sx in (-0.7, 0.7): b.box((sx, 0.75, 2.31), (0.25, 0.12, 0.04), 'lamp')
@prop('sedan-car', 'vehicle')
def _(b):
    b.box((0, 0.65, 0), (1.8, 0.55, 4.4), 'bluepaint'); b.box((0, 1.15, -0.2), (1.6, 0.5, 2.3), 'bluepaint'); b.box((0, 1.15, -0.2), (1.62, 0.38, 2.0), 'glass')
    for sx in (-1, 1):
        for z in (1.4, -1.35): b.wheel((sx * 0.85, 0.32, z), 0.32, 0.22, 'x')
    for sx in (-0.65, 0.65): b.box((sx, 0.7, 2.21), (0.3, 0.12, 0.03), 'lamp')
@prop('keke-tricycle', 'vehicle', note='Three-wheeler (keke napep style), yellow with green roof.')
def _(b):
    b.box((0, 0.85, -0.2), (1.2, 0.9, 1.9), 'yellowpaint'); b.box((0, 1.65, -0.35), (1.3, 0.06, 1.7), 'greenpaint'); [b.box((dx, 1.25, dz), (0.05, 0.8, 0.05), 'darkmetal') for dx in (-0.6, 0.6) for dz in (-1.1, 0.4)]
    b.box((0, 0.7, 0.9), (0.5, 0.5, 0.5), 'yellowpaint'); b.wheel((0, 0.27, 1.25), 0.27, 0.12, 'x'); b.wheel((-0.6, 0.27, -0.7), 0.27, 0.14, 'x'); b.wheel((0.6, 0.27, -0.7), 0.27, 0.14, 'x')
@prop('okada-motorbike', 'vehicle')
def _(b):
    b.box((0, 0.65, 0), (0.28, 0.35, 1.0), 'redpaint'); b.box((0, 0.82, -0.3), (0.3, 0.1, 0.7), 'blackpaint'); b.wheel((0, 0.32, 0.75), 0.32, 0.1, 'x'); b.wheel((0, 0.32, -0.75), 0.32, 0.1, 'x'); b.box((0, 1.0, 0.55), (0.7, 0.04, 0.04), 'darkmetal')
@prop('road-asphalt-10m', 'outdoor', note='10 m asphalt road piece with white dashes.')
def _(b):
    b.box((0, -0.02, 0), (7, 0.04, 10), 'asphalt'); [b.box((0, 0.003, z), (0.15, 0.01, 2.0), 'whitepaint') for z in (-4, -0.5, 3)]
    b.box((-4.0, 0.05, 0), (1.0, 0.1, 10), 'concrete'); b.box((4.0, 0.05, 0), (1.0, 0.1, 10), 'concrete')
@prop('grass-patch-10m', 'outdoor')
def _(b): b.box((0, -0.025, 0), (10, 0.05, 10), 'grass')
@prop('dirt-patch-10m', 'outdoor')
def _(b): b.box((0, -0.025, 0), (10, 0.05, 10), 'soil')
@prop('blue-bucket', 'household')
def _(b): b.cyl((0, 0.0, 0), 0.17, 0.3, 'bluepaint', 16, rtop=0.2, cap=False); b.cyl((0, 0.0, 0), 0.17, 0.01, 'bluepaint', 16)
@prop('cooking-pot-stove', 'household')
def _(b):
    b.cyl((0, 0.15, 0), 0.22, 0.3, 'darkmetal', 14, rtop=0.2); [b.box((dx, 0.04, dz), (0.04, 0.08, 0.04), 'steel') for dx in (-0.2, 0.2) for dz in (-0.2, 0.2)]
    b.cyl((0, 0.42, 0), 0.2, 0.22, 'steel', 18); b.cyl((0, 0.55, 0), 0.21, 0.03, 'steel', 18)
@prop('table-lamp-desk', 'household')
def _(b): b.cyl((0, 0.01, 0), 0.08, 0.02, 'blackpaint', 14); b.cyl((0, 0.17, 0), 0.01, 0.34, 'darkmetal', 6); b.cyl((0, 0.35, 0), 0.1, 0.15, 'cream', 14, rtop=0.05, cap=False)
@prop('laptop-open', 'household')
def _(b): b.box((0, 0.01, 0), (0.34, 0.02, 0.24), 'darkmetal'); b.box((0, 0.13, -0.12), (0.34, 0.24, 0.015), 'darkmetal'); b.box((0, 0.13, -0.11), (0.31, 0.21, 0.005), 'screen')

kinds = {}
for name, (kind, f, kw) in P.items():
    b = B(); f(b); export(name, b); kinds[name] = dict(kind=kind, **kw)
json.dump(kinds, open(f'{OUT}/_kinds.json', 'w'), indent=1)
print('props', len(P))
