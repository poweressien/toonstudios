"""Textured environment sets for story films (houses, cobbles, rock, workshop, stone interiors), so the
surroundings match the realistic people. Procedural PBR textures: colour + roughness + normal, packed as JPEG.
usage: python3 tools/make_env.py            (writes site/props/env-*.glb and adds them to site/catalog.json)
Coordinates below are glTF style, in metres: x right, y up, z towards the front of the asset."""
import bpy, bmesh, math, json, os, sys, tempfile
import numpy as np
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'site', 'props'); TMP = tempfile.mkdtemp(); N = 512; TAU = math.tau
rng = np.random.default_rng(11)

def fbm(o=6, base=4):
    out = np.zeros((N, N)); amp = 1; tot = 0
    for i in range(o):
        f = base * 2 ** i; g = rng.random((f, f)); x = np.arange(N) * f / N; i0 = x.astype(int) % f; i1 = (i0 + 1) % f
        t = x - x.astype(int); t = t * t * (3 - 2 * t)
        a = g[i0][:, i0] * (1 - t) + g[i0][:, i1] * t; b = g[i1][:, i0] * (1 - t) + g[i1][:, i1] * t
        out += amp * (a * (1 - t[:, None]) + b * t[:, None]); tot += amp; amp *= .55
    return out / tot

def voronoi(cells):                                      # tiling cells: (distance to the joint, random tone per cell)
    pts = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1) + .2 + .6 * rng.random((cells, cells, 2))) / cells
    y, x = np.mgrid[0:N, 0:N] / N
    d1 = np.full((N, N), 9.0); d2 = np.full((N, N), 9.0); who = np.zeros((N, N), int)
    for i, (px, py) in enumerate(pts.reshape(-1, 2)):
        dx = np.abs(x - px); dx = np.minimum(dx, 1 - dx); dy = np.abs(y - py); dy = np.minimum(dy, 1 - dy); d = np.hypot(dx, dy)
        near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); who = np.where(near, i, who); d1 = np.minimum(d1, d)
    return (d2 - d1) * cells, rng.random(cells * cells)[who]

def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])

def img(name, rgb, data=False):
    im = bpy.data.images.new(name, N, N, alpha=False)
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pixels = np.dstack([np.clip(rgb, 0, 1), np.ones((N, N))]).astype(np.float32).ravel()
    im.filepath_raw = os.path.join(TMP, name + '.png'); im.file_format = 'PNG'; im.save(); im.pack(); return im

M = {}; UVS = {}
def mat(name, color, kind='flat', rough=.8, metal=0., emit=None, es=2.0, per=.5, bump=4.0):
    """per = texture repeats per metre"""
    if name in M: return M[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; c = hexc(color)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    UVS[name] = per; M[name] = m
    if emit:
        b.inputs['Emission Color'].default_value = (*(hexc(emit) ** 2.2), 1); b.inputs['Emission Strength'].default_value = es
    if kind == 'flat':
        b.inputs['Base Color'].default_value = (*(c ** 2.2), 1); return m
    n1 = fbm(); n2 = fbm(5, 16); y, x = np.mgrid[0:N, 0:N] / N; h = n2 * .25; col = c * (.82 + .36 * n1[..., None])
    if kind == 'stone':                                  # coursed stone blocks with deep mortar joints
        row = (y * 6).astype(int); u = x * 3 + (row % 2) * .5 + (n1 - .5) * .12; v = (y * 6 + (n2 - .5) * .14) % 1
        joint = (v < .09) | ((u % 1) < .05); tone = rng.random((7, 7))[row % 6, u.astype(int) % 3]
        col = c * (.68 + .5 * tone[..., None] + .45 * (n2[..., None] - .5) + .25 * (n1[..., None] - .5)); col[joint] = c * .48
        h = np.where(joint, 0, .55 + n1 * .5 + n2 * .45)
    elif kind == 'wood':                                 # planks with grain and gaps
        k = (x * 6).astype(int); tone = rng.random(6)[k]; grain = np.sin((x * 42 + n1 * 5 + np.sin(y * TAU * 2 + tone * 9) * .5) * TAU) * .5 + .5
        gap = (x * 6) % 1 < .025; col = c * (.62 + .38 * tone[..., None] + .2 * grain[..., None] + .35 * (n2[..., None] - .5)); col[gap] = c * .25
        h = np.where(gap, 0, .5 + grain * .12)
    elif kind == 'plaster':                              # lime wash: mottling, damp stains, fine grit
        stain = np.clip((fbm(5, 3) - .52) * 3, 0, 1)[..., None]
        col = c * (.9 + .2 * n1[..., None] + .16 * (n2[..., None] - .5)) * (1 - .16 * stain); h = n2 * .35 + n1 * .25
    elif kind == 'roof':                                 # overlapping clay / slate tiles
        row = (y * 8).astype(int); u = x * 8 + (row % 2) * .5; fy = (y * 8) % 1; fx = u % 1
        tone = rng.random((8, 8))[row % 8, u.astype(int) % 8]
        col = c * (.66 + .55 * tone[..., None] + .3 * (n2[..., None] - .5)) * (.55 + .45 * np.clip(fy * 2.2, 0, 1))[..., None]; col[fx < .05] *= .5
        h = (1 - fy) * .9 + np.sin(fx * math.pi) * .35
    elif kind == 'cobble':
        j, tone = voronoi(11); stone = np.clip(j * 4.5, 0, 1)
        col = c * (.6 + .55 * tone[..., None] + .4 * (n2[..., None] - .5)); col = col * stone[..., None] + c * .34 * (1 - stone[..., None])
        h = np.sqrt(stone) * .9 + n2 * .2
    elif kind == 'rock':
        j, tone = voronoi(5); crack = np.clip(j * 6, 0, 1)
        col = c * (.55 + .7 * n1[..., None] + .2 * tone[..., None] + .35 * (n2[..., None] - .5)) * (.55 + .45 * crack[..., None])
        h = n1 * 1.4 + n2 * .5 + crack * .4
    elif kind == 'soil':
        col = c * (.6 + .8 * n1[..., None] + .5 * (n2[..., None] - .5)); h = n2 * .8 + n1
    elif kind == 'cloth':                                # striped awning canvas
        stripe = ((x * 6).astype(int) % 2)[..., None]; col = (c * (1 - stripe) + hexc('#e8e0cc') * stripe) * (.85 + .25 * n2[..., None]); h = n2 * .15
    elif kind == 'metal':
        patina = np.clip((fbm(5, 6) - .55) * 5, 0, 1)[..., None]
        col = c * (.85 + .3 * n2[..., None]) * (1 - patina * .5) + hexc('#35564a') * patina * .5; h = n2 * .12
    gy, gx = np.gradient(h); nrm = np.dstack([-gx * bump, -gy * bump, np.ones((N, N))]); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    def tex(im):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; return t
    nt.links.new(tex(img(name + '_c', col)).outputs['Color'], b.inputs['Base Color'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tex(img(name + '_n', nrm * .5 + .5, True)).outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

# ---------------- geometry
def finish(bm, m, bevel=0, smooth=False, uvscale=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); uv = bm.loops.layers.uv.new('UVMap'); s = uvscale or UVS[m.name]
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i])); a, b = [i for i in range(3) if i != ax]
        for l in f.loops: l[uv].uv = (l.vert.co[a] * s, l.vert.co[b] * s)
        f.smooth = smooth
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.materials.append(m)
    o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
    if bevel:
        d = o.modifiers.new('b', 'BEVEL'); d.width = bevel; d.segments = 2; d.limit_method = 'ANGLE'
    return o

def B(x0, x1, y0, y1, z0, z1, m, bevel=.012):
    bm = bmesh.new(); r = bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x1 - x0, z1 - z0, y1 - y0), verts=r['verts'])
    bmesh.ops.translate(bm, vec=((x0 + x1) / 2, -(z0 + z1) / 2, (y0 + y1) / 2), verts=r['verts'])
    return finish(bm, m, bevel=min(bevel, min(x1 - x0, y1 - y0, z1 - z0) * .3))

def poly(pts, m, thick=None, axis='z', at=0):
    """flat polygon [(a,b)] in the x-y plane (axis z) or z-y plane (axis x), extruded by thick"""
    bm = bmesh.new()
    co = [(a, -at, b) if axis == 'z' else (at, -a, b) for a, b in pts]
    f = bm.faces.new([bm.verts.new(c) for c in co])
    e = bmesh.ops.extrude_face_region(bm, geom=[f])['geom']
    bmesh.ops.translate(bm, vec=(0, -thick, 0) if axis == 'z' else (thick, 0, 0), verts=[v for v in e if isinstance(v, bmesh.types.BMVert)])
    return finish(bm, m)

def quad(p, m, thick=.08):
    """a slab from four corner points (x,y,z), thickened downwards"""
    bm = bmesh.new(); vs = [bm.verts.new((x, -z, y)) for x, y, z in p]; f = bm.faces.new(vs)
    e = bmesh.ops.extrude_face_region(bm, geom=[f])['geom']
    bmesh.ops.translate(bm, vec=(0, 0, -thick), verts=[v for v in e if isinstance(v, bmesh.types.BMVert)])
    return finish(bm, m)

def cyl(x, y, z, r, h, m, r2=None, seg=20, rot=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = finish(bm, m, smooth=True); o.location = (x, -z, y)
    if rot: o.rotation_euler = [math.radians(a) for a in rot]
    if hasattr(o.data, 'set_sharp_from_angle'): o.data.set_sharp_from_angle(angle=math.radians(40))
    return o

def rock(x, y, z, sx, sy, sz, m, rough=.28, sub=5, seed=0):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        p = v.co.copy(); k = 1 + rough * noise.fractal(p * 1.6 + Vector((seed, 2 * seed, 0)), 1, 2.1, 5) + rough * .5 * noise.cell(p * 3.1 + Vector((seed, 0, 0)))
        v.co = Vector((p.x * k * sx, p.y * k * sz, p.z * k * sy))
    o = finish(bm, m, smooth=False); o.location = (x, -z, y); return o

def mats():
    M.clear(); UVS.clear()
    g = globals()
    g['STONE'] = mat('stone', '#8f877a', 'stone', .9, per=.55, bump=6)
    g['STONE2'] = mat('stone_dark', '#6e675d', 'stone', .92, per=.55, bump=6)
    g['CREAM'] = mat('plaster_cream', '#cdb995', 'plaster', per=.35)
    g['SAGE'] = mat('plaster_sage', '#9aa58a', 'plaster', per=.35)
    g['ROSE'] = mat('plaster_rose', '#b9876f', 'plaster', per=.35)
    g['BLUEW'] = mat('plaster_blue', '#8397a6', 'plaster', per=.35)
    g['TIMBER'] = mat('timber', '#4a3121', 'wood', .7, per=.8)
    g['PLANK'] = mat('plank', '#7a5535', 'wood', .65, per=.55)
    g['DOOR'] = mat('doorwood', '#5d3b24', 'wood', .6, per=1.0)
    g['REDROOF'] = mat('roof_clay', '#8e4532', 'roof', .75, per=.55, bump=7)
    g['SLATE'] = mat('roof_slate', '#47525e', 'roof', .6, per=.6, bump=6)
    g['BROWNROOF'] = mat('roof_brown', '#5f4436', 'roof', .8, per=.55, bump=7)
    g['COBBLE'] = mat('cobble', '#837a6e', 'cobble', .85, per=.4, bump=5)
    g['ROCK'] = mat('cliffrock', '#59544d', 'rock', .95, per=.14, bump=5)
    g['GRASS'] = mat('turf', '#3f5231', 'soil', .97, per=.3, bump=5)
    g['AWNING'] = mat('awning', '#8c2f2a', 'cloth', .9, per=.6)
    g['IRON'] = mat('iron', '#41454c', 'metal', .5, .8, per=1.0)
    g['RUG'] = mat('rug_edge', '#4a2a22', 'plaster', .95, per=1.2); g['RUG2'] = mat('rug_field', '#6d3a2c', 'plaster', .95, per=1.5)
    g['BRASS'] = mat('brass', '#b28d4a', 'metal', .35, .85, per=1.2)
    g['TRIM'] = mat('trim', '#d8cdb6', 'flat', .7)
    g['GLASS'] = mat('glass_day', '#1d2b38', 'flat', .08, .35)
    g['LIT'] = mat('glass_lit', '#6b4a20', 'flat', .2, emit='#ffc264', es=2.6)
    g['NIGHTSKY'] = mat('night_window', '#0b1730', 'flat', .15, emit='#1c3566', es=1.0)
    g['MOON'] = mat('moon', '#dfe7ff', 'flat', .9, emit='#dfe7ff', es=2.0)
    g['LEAF'] = mat('leaf', '#3d5c2b', 'soil', .9, per=3)
    g['FLOWER'] = mat('flower', '#c4473b', 'flat', .8)
    g['PAPER'] = mat('paper', '#cbb78c', 'flat', .95)
    g['BOOKR'] = mat('book_red', '#7a2b25', 'flat', .7); g['BOOKB'] = mat('book_blue', '#263f5c', 'flat', .7); g['BOOKG'] = mat('book_green', '#2f4a33', 'flat', .7)
    g['JAR'] = mat('jar', '#5f8b86', 'flat', .12, .2); g['CLAY'] = mat('pot', '#8a5236', 'plaster', per=2)

# ---------------- houses
def window(x, y, z, w, h, glass, shutters=True, box=False):
    B(x - w / 2 - .07, x + w / 2 + .07, y - .07, y + h + .07, z - .02, z + .05, TIMBER)
    B(x - w / 2, x + w / 2, y, y + h, z + .03, z + .07, glass, 0)
    B(x - .025, x + .025, y, y + h, z + .06, z + .095, TIMBER, 0); B(x - w / 2, x + w / 2, y + h * .55, y + h * .55 + .05, z + .06, z + .095, TIMBER, 0)
    B(x - w / 2 - .12, x + w / 2 + .12, y - .14, y - .06, z, z + .18, STONE)
    B(x - w / 2 - .12, x + w / 2 + .12, y + h + .06, y + h + .16, z, z + .1, TIMBER)
    if shutters:
        for s in (-1, 1):
            a = x + s * (w / 2 + .09); c = a + s * w * .48
            B(min(a, c), max(a, c), y - .02, y + h + .02, z + .02, z + .07, DOOR)
            for yy in (y + .15, y + h - .22): B(min(a, c), max(a, c), yy, yy + .07, z + .07, z + .095, IRON, 0)
    if box:
        B(x - w / 2, x + w / 2, y - .36, y - .16, z + .03, z + .25, TIMBER)
        for i in range(9):
            px = x - w / 2 + .08 + i * (w - .16) / 8
            rock(px, y - .12 + .03 * (i % 3), z + .15, .09, .08, .09, LEAF, .3, 2, i)
            if i % 2: rock(px, y - .05, z + .19, .035, .035, .035, FLOWER, .1, 1, i)

def door(x, z, w=1.05, h=2.2, y=0):
    B(x - w / 2 - .14, x - w / 2, y, y + h + .14, z, z + .14, STONE); B(x + w / 2, x + w / 2 + .14, y, y + h + .14, z, z + .14, STONE)
    B(x - w / 2 - .14, x + w / 2 + .14, y + h, y + h + .2, z, z + .16, STONE)
    for i in range(5):
        a = x - w / 2 + i * w / 5; B(a + .008, a + w / 5 - .008, y, y + h, z, z + .07, DOOR)
    for yy in (y + .45, y + h - .5): B(x - w / 2, x + w / 2 - .1, yy, yy + .09, z + .07, z + .095, IRON, 0)
    cyl(x + w * .32, y + 1.05, z + .11, .045, .06, BRASS, rot=(90, 0, 0))
    B(x - w / 2 - .25, x + w / 2 + .25, y, y + .09, z + .1, z + .45, STONE2)

def house(W, D, floors, wall, roof, ground=None, lit=False, shop=False, timber=True):
    hw, hd = W / 2, D / 2; gh = 2.9; top = gh + (floors - 1) * 2.6; glass = LIT if lit else GLASS
    B(-hw - .06, hw + .06, 0, .45, -hd - .06, hd + .06, STONE2, .03)
    B(-hw, hw, .45, gh, -hd, hd, ground or wall)
    if floors > 1: B(-hw - .12, hw + .12, gh, top, -hd - .12, hd + .12, wall)
    for side in (1, -1):                                     # both long faces, so it reads from any angle
        z = side * (hd + (0 if side > 0 else .0))
        zf = hd + (.12 if floors > 1 else 0)
        if timber:
            for yy in ([gh - .02, top - .14] if floors > 1 else [top - .14]):
                B(-hw - .15, hw + .15, yy, yy + .16, (zf if side > 0 else -zf - .05), (zf + .05 if side > 0 else -zf), TIMBER)
            if floors > 1:
                n = 4
                for i in range(n + 1):
                    px = -hw - .12 + i * (W + .24 - .16) / n
                    B(px, px + .16, gh, top, (zf if side > 0 else -zf - .04), (zf + .04 if side > 0 else -zf), TIMBER)
    zf = hd + (.12 if floors > 1 else 0)
    if shop:
        B(-hw + .35, -.55, .75, 2.35, hd - .02, hd + .04, TIMBER)
        B(-hw + .45, -.65, .85, 2.25, hd + .03, hd + .06, LIT if lit else GLASS, 0)
        for i in range(1, 4):
            px = -hw + .45 + i * (hw - 1.1) / 4; B(px, px + .04, .85, 2.25, hd + .06, hd + .08, TIMBER, 0)
        B(-hw + .25, -.4, .68, .8, hd, hd + .4, PLANK)
        for i in range(7): rock(-hw + .5 + i * (hw - 1.1) / 6, .92, hd + .25, .17, .11, .13, CLAY, .12, 3, i)
        quad([(-hw + .2, 2.85, hd), (-.3, 2.85, hd), (-.3, 2.4, hd + .95), (-hw + .2, 2.4, hd + .95)], AWNING, .04)
        for px in (-hw + .28, -.38): cyl(px, 1.2, hd + .9, .03, 2.4, IRON)
        door(.9, hd)
    else:
        door(-.1, hd)
        window(-hw + 1.25, 1.05, hd, .9, 1.15, glass, True, True)
        window(hw - 1.25, 1.05, hd, .9, 1.15, glass, True, False)
    for f in range(1, floors):
        y = gh + (f - 1) * 2.6 + .75
        for px in (-W * .27, W * .27): window(px, y, zf, .85, 1.1, glass, True, not shop and px < 0)
    for sx in (-1, 1):                                       # gable-end windows
        x = sx * (hw + (.12 if floors > 1 else 0))
        B(x - .04, x + .04, top - 1.75, top - .65, -.5, .5, TIMBER); B(x + sx * .03 - .02, x + sx * .03 + .02, top - 1.68, top - .72, -.43, .43, glass, 0)
    rise = D * .36; ov = .45; xw = hw + (.12 if floors > 1 else 0)
    for sx in (-1, 1):
        x = sx * xw; poly([(-hd - .1, top), (hd + .1, top), (0, top + rise)], wall, .12, 'x', x - (.12 if sx > 0 else 0))
        if timber: B(x - .06, x + .06, top, top + rise - .15, -.08, .08, TIMBER)
    for side in (1, -1):
        e = side * (zf + ov); ye = top - ov * rise / (hd + .12)
        quad([(-xw - ov, ye, e), (xw + ov, ye, e), (xw + ov, top + rise + .1, 0), (-xw - ov, top + rise + .1, 0)] if side > 0 else
             [(xw + ov, ye, e), (-xw - ov, ye, e), (-xw - ov, top + rise + .1, 0), (xw + ov, top + rise + .1, 0)], roof, .1)
        B(-xw - ov, xw + ov, ye - .16, ye - .02, e - .06, e + .02, TIMBER)
    cyl(0, top + rise + .1, 0, .09, 2 * (xw + ov), roof, rot=(0, 90, 0), seg=10)
    cx = hw * .55
    B(cx - .3, cx + .3, top + .2, top + rise + .75, -hd * .45 - .3, -hd * .45 + .3, STONE2, .03)
    B(cx - .36, cx + .36, top + rise + .75, top + rise + .87, -hd * .45 - .36, -hd * .45 + .36, STONE)
    for px in (cx - .13, cx + .13): cyl(px, top + rise + 1.02, -hd * .45, .09, .3, CLAY)
    cyl(1.0 if shop else .75, 2.05, hd + .14, .07, .16, LIT if lit else GLASS, r2=.05, seg=8)           # door lantern
    B(1.0 - .1 if shop else .65, 1.1 if shop else .85, 2.13, 2.17, hd, hd + .24, IRON)

# ---------------- ground, rock, rooms
def cobbles():
    B(-14.3, 14.3, -.04, 0, -17.2, 17.2, COBBLE, 0)
    for i in range(70):                                          # a few raised stones and grass tufts at the edges
        sx = rng.choice((-1, 1)); x = sx * rng.uniform(8, 13.5); z = rng.uniform(-16, 16)
        rock(x, .02, z, .12, .07, .14, LEAF, .5, 2, i)

def cliff():                                                     # headland: rocky mass with a flat turf top at y = 8
    rock(0, 2.5, 0, 11, 5.4, 11, ROCK, .2, 5, 1)
    for i, (x, z, sx, sy, sz) in enumerate([(9, 6, 5, 4.6, 5), (-10, 4, 6, 4.2, 4.5), (5, -8, 6, 5, 4), (-5, 9, 4, 3.4, 4), (11, -2, 3.5, 3, 4)]):
        rock(x, 1.2, z, sx, sy, sz, ROCK, .32, 4, 3 + i)
    cyl(0, 7.7, 0, 9.6, .6, GRASS, seg=48)
    for i in range(46):
        a = i * TAU / 46; r = 9.3 + .5 * math.sin(i * 7.3)
        rock(r * math.cos(a), 7.55, r * math.sin(a), .9 + .4 * math.sin(i * 3.1), .55, .9, ROCK, .35, 3, i)

def headland():                                                  # the village plateau beside the lighthouse
    B(-12.6, 12.6, -.2, 8, -11.6, 11.6, GRASS, .5)
    for i in range(64):
        t = i / 64 * 4; e = int(t); f = t - e
        x, z = [(-12.6 + 25.2 * f, 11.6), (12.6, 11.6 - 23.2 * f), (12.6 - 25.2 * f, -11.6), (-12.6, -11.6 + 23.2 * f)][e]
        rock(x, 2.2 + .5 * math.sin(i * 2.7), z, 2.0, 4.6 + .6 * math.sin(i), 2.0, ROCK, .33, 3, i)
    for i in range(10): B(-9 + i * 1.8 - .05, -9 + i * 1.8 + .05, 8, 8.9, 11.0, 11.1, TIMBER)
    B(-9, 7.3, 8.6, 8.72, 11.0, 11.08, TIMBER)

def workshop():
    B(-3.6, 3.6, -.05, 0, -2.5, 4.2, PLANK, 0)
    B(-3.6, 3.6, 0, 4.6, -2.56, -2.4, CREAM, 0); B(-2.66, -2.5, 0, 4.6, -2.5, 3.4, CREAM, 0); B(2.75, 2.91, 0, 4.6, -2.5, 1.2, CREAM, 0)
    B(-2.5, 2.75, 0, .95, -2.42, -2.36, TIMBER); B(-2.52, -2.46, 0, .95, -2.4, 3.4, TIMBER)          # wainscot
    B(-2.5, 2.75, .95, 1.02, -2.42, -2.33, DOOR); B(-2.52, -2.43, .95, 1.02, -2.4, 3.4, DOOR)
    for x in (-2.4, -.85, .7, 2.3): B(x - .09, x + .09, 3.05, 3.27, -2.4, 3.2, TIMBER, .02)           # ceiling beams
    B(-2.5, 2.75, 2.92, 3.08, -2.4, -2.26, TIMBER, .02)
    for x in (-2.45, 2.66): B(x, x + .14, 0, 3.0, -2.4, -2.28, TIMBER, .02)
    # arched night window over the bench
    wx, wy = .8, 1.55
    B(wx - .56, wx + .56, wy - .56, wy + .56, -2.4, -2.34, TIMBER)
    B(wx - .47, wx + .47, wy - .47, wy + .47, -2.34, -2.31, NIGHTSKY, 0)
    cyl(wx + .22, wy + .22, -2.3, .05, .01, MOON, seg=24, rot=(90, 0, 0))
    for i in range(14): B(wx - .42 + (i * .37) % .84, wx - .414 + (i * .37) % .84, wy - .3 + (i * .53) % .7, wy - .294 + (i * .53) % .7, -2.305, -2.3, MOON, 0)
    B(wx - .02, wx + .02, wy - .47, wy + .47, -2.3, -2.27, TIMBER, 0); B(wx - .47, wx + .47, wy - .02, wy + .02, -2.3, -2.27, TIMBER, 0)
    B(wx - .66, wx + .66, wy - .66, wy - .56, -2.4, -2.18, DOOR)
    # shelves: books, jars, pots
    for sy, x0, x1 in ((1.69, -1.5, -.22), (2.3, -1.9, -.1), (1.55, 1.7, 2.55)):
        B(x0, x1, sy, sy + .045, -2.4, -2.16, PLANK)
        for bx in (x0 + .12, x1 - .12): B(bx - .02, bx + .02, sy - .2, sy, -2.4, -2.24, IRON)
        if sy != 1.69:
            x = x0 + .06; i = 0
            while x < x1 - .1:
                kind = (i * 7 + int(sy * 3)) % 5
                if kind < 3:
                    w = .035 + .02 * (i % 3); h = .2 + .03 * (i % 4); B(x, x + w, sy + .045, sy + .045 + h, -2.37, -2.2, (BOOKR, BOOKB, BOOKG)[kind]); x += w + .006
                elif kind == 3: cyl(x + .06, sy + .135, -2.28, .055, .18, JAR); cyl(x + .06, sy + .245, -2.28, .045, .035, BRASS); x += .15
                else: cyl(x + .08, sy + .115, -2.28, .07, .14, CLAY, r2=.055); x += .19
                i += 1
    # tool board on the left wall, with hanging tools
    B(-2.5, -2.46, 1.15, 2.45, -1.5, .5, PLANK)
    for i in range(8):
        z = -1.32 + i * .24; L = .32 + .12 * (i % 3)
        B(-2.46, -2.43, 2.25 - L, 2.25, z, z + .035, IRON); B(-2.465, -2.42, 2.25 - L - .13, 2.25 - L, z - .012, z + .047, DOOR)
        if i % 3 == 0: B(-2.46, -2.43, 2.2, 2.28, z - .08, z + .11, IRON)
    # sea chest, barrel, rolled plans, rug
    B(-2.35, -1.6, 0, .45, -2.3, -1.85, PLANK, .03)
    for x in (-2.22, -1.75): B(x, x + .05, 0, .47, -2.31, -1.84, IRON)
    cyl(2.3, .42, -2.0, .3, .84, PLANK, seg=16); cyl(2.3, .2, -2.0, .31, .05, IRON); cyl(2.3, .66, -2.0, .31, .05, IRON)
    for i in range(4): cyl(2.22 + .06 * i, 1.0, -2.05 + .03 * (i % 2), .03, .55, PAPER, rot=(6 - 4 * i, 5 * i - 8, 0))
    B(-1.3, 1.3, .001, .012, -.9, 1.5, RUG, 0); B(-1.18, 1.18, .012, .015, -.78, 1.38, RUG2, 0)
    for i, (x, y) in enumerate([(-.2, 1.9), (.12, 2.12), (1.75, 2.45), (2.05, 2.15)]):
        B(x - .14, x + .14, y - .18, y + .18, -2.4, -2.385, PAPER, 0); cyl(x, y + .16, -2.38, .014, .012, BRASS, rot=(90, 0, 0))

def bench():                                                     # top surface at 0.611 m, as the scene's props expect
    B(-.543, .543, .554, .611, -.215, .215, PLANK, .012)
    for x in (-.491, .491):
        for z in (-.166, .166): B(x - .035, x + .035, 0, .555, z - .035, z + .035, TIMBER, .008)
        B(x - .02, x + .02, .12, .17, -.166, .166, TIMBER)
    B(-.49, .49, .47, .555, -.19, -.17, TIMBER)
    B(.3, .47, .611, .66, -.19, -.08, IRON, .008); cyl(-.4, .645, -.12, .035, .07, BRASS); cyl(-.31, .63, -.15, .025, .04, JAR)
    cyl(.45, .63, .08, .05, .035, BRASS); cyl(.45, .70, .08, .032, .1, LIT, r2=.022); cyl(.45, .765, .08, .03, .025, BRASS)
    B(-.12, .02, .611, .625, -.18, -.14, IRON); B(.08, .28, .611, .616, -.17, -.02, PAPER, 0)

def chair():
    B(-.215, .215, .32, .366, -.177, .177, PLANK)
    for x in (-.183, .183):
        B(x - .024, x + .024, 0, .32, .125, .172, TIMBER); B(x - .024, x + .024, 0, .886, -.186, -.146, TIMBER)
        B(x - .012, x + .012, .1, .13, -.16, .14, TIMBER)
    for y in (.56, .7, .83): B(-.19, .19, y, y + .055, -.18, -.155, PLANK)

def stonework(x0, x1, y0, y1, z0, z1, m=None): B(x0, x1, y0, y1, z0, z1, m or STONE, .02)

def lh_front():                                                  # the lighthouse's own wall around the door (door prop sits at x 0)
    for x0, x1 in ((-8, -1.1), (1.1, 8)): stonework(x0, x1, 0, 8, -.125, .125)
    stonework(-1.1, 1.1, 2.8, 8, -.125, .125)
    for x0, x1 in ((-8.1, -1.1), (1.1, 8.1)): stonework(x0, x1, 0, .55, .12, .25, STONE2)
    B(-8.1, 8.1, 4.1, 4.3, .12, .3, STONE2, .03)
    for x in (-3.4, 3.4):
        window(x, 1.5, .11, .8, 1.3, LIT, False, False); window(x, 5.0, .11, .8, 1.2, GLASS, False, False)
    for sx in (-1, 1):
        for k in range(14): B(sx * 6.6 - .35 + .08 * (k % 2), sx * 6.6 + .35 - .08 * (k % 2), k * .55, k * .55 + .5, .1, .22, STONE2, .03)
        cyl(sx * 1.55, 2.25, .3, .09, .2, LIT, r2=.06, seg=8); B(sx * 1.55 - .02, sx * 1.55 + .02, 2.36, 2.42, .12, .34, IRON)

def lh_hall():
    B(-4.35, 4.35, -.04, 0, -1.9, 5.1, PLANK, 0)
    stonework(-4.35, 4.35, 0, 8, -.75, -.45)
    for x in (-4.35, 4.05): stonework(x, x + .3, 0, 8, -.45, 5.1)
    for x in (-2.6, 0, 2.6):
        B(x - .12, x + .12, 0, 3.4, -.45, -.23, TIMBER, .03)
    B(-4.05, 4.05, 3.4, 3.62, -.45, -.18, TIMBER, .03)
    for x in (-1.3, 1.3):
        cyl(x, 2.3, -.3, .09, .2, LIT, r2=.06, seg=8); B(x - .02, x + .02, 2.42, 2.48, -.45, -.3, IRON)
        window(x * 2.6 if x < 0 else x * 2.6, 1.6, -.46, .7, 1.1, GLASS, False, False)
    B(-1.2, 1.2, .001, .012, .2, 4.4, RUG, 0); B(-1.08, 1.08, .012, .015, .32, 4.28, RUG2, 0)
    for i in range(3): B(2.9, 3.9, i * .45, i * .45 + .42, -.4, .3, PLANK, .03)
    cyl(-3.4, .45, .2, .35, .9, PLANK, seg=16); cyl(-3.4, .2, .2, .36, .06, IRON); cyl(-3.4, .7, .2, .36, .06, IRON)

def path():                                                      # ground in front of the lighthouse door
    B(-15, 15, -.04, 0, -5.5, 5.5, COBBLE, 0); B(-40, 40, -.09, -.05, -5.5, 30, GRASS, 0)
    for i in range(60):
        x = rng.choice((-1, 1)) * rng.uniform(4.5, 14); z = rng.uniform(-4.6, 5.2)
        rock(x, .03, z, .18, .12, .2, LEAF if i % 3 else ROCK, .45, 2, i)

# ---------------- laboratory corridor and escape capsule
def torus(x, y, z, R, r, m, rot=(90, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=40, minor_segments=10)
    o = bpy.context.object; uv = o.data.uv_layers[0]; uv.name = 'UVMap'; o.data.materials.append(m)
    o.location = (x, -z, y); o.rotation_euler = [math.radians(a) for a in rot]
    for p in o.data.polygons: p.use_smooth = True
    return o

def lab_mats():
    g = globals()
    g['CONC'] = mat('lab_wall', '#6f7a70', 'plaster', .9, per=.35, bump=5)
    g['DECK'] = mat('deck', '#4b4f55', 'metal', .45, .7, per=.6)
    g['PIPE'] = mat('pipe', '#4a5258', 'metal', .4, .75, per=1.2)
    g['RUST'] = mat('pipe_rust', '#6e3a30', 'metal', .55, .5, per=1.2)
    g['HULL'] = mat('hull', '#b9bec2', 'metal', .38, .55, per=.5)
    g['DARK'] = mat('dark_inside', '#14161c', 'flat', .95)
    g['TUBE'] = mat('tube_light', '#dfe9ea', 'flat', .5, emit='#e8fbff', es=3.0)
    g['GREENL'] = mat('lamp_green', '#2f9d4f', 'flat', .4, emit='#4dff88', es=2.2)
    g['REDL'] = mat('lamp_red', '#a82c22', 'flat', .4, emit='#ff4a35', es=2.2)
    g['BLUEL'] = mat('lamp_blue', '#2a6fb0', 'flat', .4, emit='#4ab8ff', es=2.2)

def corridor():                                                  # 36 m of pipe-lined wall, runs along x
    lab_mats()
    B(-18, 18, -.05, 0, -2.6, 9, DECK, 0); B(-18, 18, 0, 5.5, -2.8, -2.6, CONC, 0)
    for i in range(-36, 37): B(i * .5 - .006, i * .5 + .006, 0, .004, -2.6, 3.0, DARK, 0)
    for y, r, m, z in ((3.25, .14, PIPE, -2.35), (2.85, .07, RUST, -2.45), (.45, .1, PIPE, -2.45), (.2, .05, RUST, -2.5)):
        cyl(0, y, z, r, 36, m, rot=(0, 90, 0), seg=16)
        for x in range(-17, 18, 3): cyl(x, y, z, r + .025, .09, m, rot=(0, 90, 0), seg=16)
    for i, x in enumerate(np.arange(-17, 17.5, 1.9)):
        x = float(x); k = i % 4
        if k == 0: cyl(x, 2.1, -2.45, .12, 4.2, PIPE); torus(x, 1.6, -2.45, .13, .025, RUST, (0, 0, 0))
        elif k == 1:
            B(x - .45, x + .45, .75, 2.05, -2.6, -2.42, PIPE, .03); B(x - .36, x + .36, 1.55, 1.93, -2.42, -2.4, DARK, 0)
            for j in range(5): cyl(x - .28 + j * .14, 1.25, -2.4, .035, .04, (GREENL, REDL, GREENL, BRASS, BLUEL)[(i + j) % 5], rot=(90, 0, 0), seg=10)
            for j in range(3): B(x - .34, x + .34, .9 + j * .08, .93 + j * .08, -2.42, -2.4, DARK, 0)
        elif k == 2: cyl(x, 2.1, -2.48, .07, 4.2, RUST); cyl(x + .22, 2.1, -2.48, .045, 4.2, PIPE); torus(x, 1.3, -2.32, .2, .028, RUST, (90, 0, 0))
        else: B(x - .7, x + .7, 3.62, 3.72, -2.6, -2.4, TUBE, 0); B(x - .25, x + .25, 1.1, 1.75, -2.6, -2.48, DECK, .02); cyl(x, 1.45, -2.46, .11, .03, TRIM, rot=(90, 0, 0))

def capsule():                                                   # front face at z = 0, doorway 1.3 wide x 2.25 high
    lab_mats()
    B(-12, 12, -.05, 0, -2.6, 12, DECK, 0); B(-12, 12, 0, 7, -2.8, -2.6, CONC, 0)
    cy, R = 2.0, 2.35; a0 = math.asin((0 - cy + .3) / R)
    pts = [(.65, 0.0), (.65, 2.25), (-.65, 2.25), (-.65, 0.0)]
    a1 = math.pi - a0; arc = [(R * math.cos(a1 + (a0 + math.tau - a1) * 0), 0)]
    start, end = math.radians(238), math.radians(-58)
    ring = [(R * math.cos(start + (end - start) * i / 40), max(0.0, cy + R * math.sin(start + (end - start) * i / 40))) for i in range(41)]
    poly(pts + ring, HULL, .16, 'z', -.16)
    torus(0, cy, .02, R, .12, PIPE)
    for i in range(30):
        a = math.radians(-50 + i * 280 / 29); rock((R - .22) * math.cos(a), cy + (R - .22) * math.sin(a), .03, .035, .035, .03, BRASS, 0, 2, i)
    for x0, x1 in ((-.8, -.65), (.65, .8)): B(x0, x1, 0, 2.4, -.05, .14, PIPE, .03)
    B(-.8, .8, 2.25, 2.4, -.05, .14, PIPE, .03)
    B(-.66, .66, 0, 2.26, -1.9, -1.8, DARK, 0)
    for s in (-1, 1): B(s * .66 - .02, s * .66 + .02, 0, 2.26, -1.85, -.16, DARK, 0)
    B(-.68, .68, 2.25, 2.3, -1.85, -.16, DARK, 0)
    for x, y, r in ((-1.45, 2.2, .42), (1.5, 2.2, .42), (1.35, .95, .25)):
        torus(x, y, .07, r, .09, BRASS); cyl(x, y, .02, r, .05, GLASS, rot=(90, 0, 0), seg=32)
    for s, lamp in ((-1, BLUEL), (1, REDL)):
        for i in range(3):
            x = s * (2.0 + .22 * i); y = 3.6 - .5 * i
            cyl(x, y, -.2, .09, .5, PIPE, rot=(0, s * 45, 0)); torus(x + s * .2, y + .2, -.2, .2, .055, lamp, (0, s * 45, 0)); torus(x + s * .12, y + .12, -.2, .23, .04, PIPE, (0, s * 45, 0))
    for x in (-4.2, 4.2):
        cyl(x, 2.6, -2.3, .22, 5.2, PIPE); cyl(x + .6, 2.6, -2.4, .09, 5.2, RUST); B(x - 1.5, x - .7, .8, 2.0, -2.6, -2.4, PIPE, .03)
        for j in range(4): cyl(x - 1.35 + j * .17, 1.3, -2.38, .04, .04, (GREENL, REDL, BLUEL, GREENL)[j], rot=(90, 0, 0), seg=10)
    B(-.9, .9, 0, .06, .14, .8, DECK, .02)

def capsule_door():
    lab_mats()
    B(-.68, .68, 0, 2.27, -.05, .05, HULL, .03); torus(0, 1.55, .06, .28, .07, BRASS); cyl(0, 1.55, .04, .27, .04, GLASS, rot=(90, 0, 0))
    for y in (.3, .65, 2.05): B(-.6, .6, y, y + .07, .05, .08, PIPE, .01)
    torus(.38, 1.0, .1, .13, .025, IRON)

def tears():                                                     # streaming drops, origin between the eyes
    lab_mats(); drop = mat('tear', '#4fb4ff', 'flat', .05, emit='#2a86e0', es=.35)
    for s in (-1, 1):
        for i in range(5):
            r = .0095 - .0010 * i; rock(s * (.062 + .020 * i), .011 * i - .001 * i * i, .052 * i, r, r, r * 2.4, drop, 0, 2, i)

ASSETS = {
    'env-house-cream': lambda: house(6.0, 4.6, 2, CREAM, REDROOF, STONE),
    'env-house-blue': lambda: house(5.8, 4.4, 2, BLUEW, SLATE, None, shop=True),
    'env-house-rose': lambda: house(6.2, 4.6, 2, ROSE, BROWNROOF, None, shop=True),
    'env-house-sage': lambda: house(5.6, 4.4, 2, SAGE, REDROOF, STONE),
    'env-cottage-lit-a': lambda: house(4.6, 3.8, 1, CREAM, REDROOF, STONE, lit=True),
    'env-cottage-lit-b': lambda: house(4.2, 3.6, 2, BLUEW, SLATE, STONE, lit=True),
    'env-cobbles': cobbles, 'env-cliff': cliff, 'env-headland': headland,
    'env-workshop': workshop, 'env-bench': bench, 'env-chair': chair,
    'env-corridor': corridor, 'env-capsule': capsule, 'env-capsule-door': capsule_door, 'env-tears': tears, 'env-lh-front': lh_front, 'env-lh-hall': lh_hall, 'env-path': path,
}

def build(name, fn):
    bpy.ops.wm.read_factory_settings(use_empty=True); mats(); fn()
    dg = bpy.context.evaluated_depsgraph_get()
    for o in list(bpy.context.scene.objects):                    # bake bevels, then merge per material
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    groups = {}
    for o in bpy.context.scene.objects: groups.setdefault(o.data.materials[0].name, []).append(o)
    for k, obs in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(obs) > 1: bpy.ops.object.join()
        obs[0].name = k
    path_ = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path_, export_format='GLB', export_animations=False, export_yup=True, export_image_format='JPEG', export_jpeg_quality=82)
    print(name, os.path.getsize(path_) // 1024, 'KB', flush=True)

def register():
    p = os.path.join(ROOT, 'site', 'catalog.json'); d = json.load(open(p))
    for name in ASSETS:
        e = dict(id=name, name=name.replace('-', ' '), file=f'props/{name}.glb', kind='realistic environment', style='realistic', scale=1.75,
                 license='CC0 (generated by tools/make_env.py)', source='tools/make_env.py', note='Textured set piece, metres. Front faces +z.')
        d['props'] = [x for x in d['props'] if x['id'] != name] + [e]
    json.dump(d, open(p, 'w'), indent=1)

if __name__ == '__main__':
    for name in (sys.argv[1:] or ASSETS): build(name, ASSETS[name])
    register()
