"""Builds site/human/{man,woman}.glb from Heaven3D's CC0 MakeHuman library. Adults only (age fixed at 25).
Usage: python tools/build_humans.py path/to/Heaven3D/packages/mh_characters"""
import sys, io, json, struct, numpy as np
from PIL import Image
sys.path.insert(0, sys.argv[1]); import mh_core as M
L = M.Library(sys.argv[1] + '/assets')
SL = {'weight': None, 'muscle': None, 'height': None, 'cupsize': None, 'Belly': ['stomach-pregnant'], 'Backside': ['buttocks-volume'],
      'Hips': ['hip-scale-horiz'], 'Thighs': ['upperleg-fat'], 'Calves': ['lowerleg-fat'], 'Nose': ['nose-scale-horiz', 'nose-scale-depth'],
      'Chin': ['chin-width'], 'Lips': ['mouth-scale-vert', 'mouth-scale-depth'], 'Cheeks': ['cheek-volume']}
HAIR = ['short01','short02','short03','short04','afro01','bob01','bob02','long01','ponytail01','braid01']
WEAR = {'woman': ['female_casualsuit01','female_elegantsuit01','female_sportsuit01','joepal_crude_t-shirt_female','toigo_wool_pants','frankyaye_mini_skirt_01','cortu_jeans_shorts','shoes01','shoes03','shoes05'],
        'man': ['male_casualsuit01','male_elegantsuit01','male_worksuit01','namuhekam_male_polo_shirt','elvs_crude_t-shirt_male','cortu_cargo_pants','toigo_wool_pants','shoes02','shoes04','shoes06']}

for who in ('woman', 'man'):
    base = M.default_spec('female' if who == 'woman' else 'male')
    base['hair'] = 'hair/' + HAIR[0]; base['clothes'] = [{'id': 'clothes/' + c} for c in WEAR[who]]
    def make(macro={}, mods={}, hair=HAIR[0]):
        s = dict(base, macro=dict(base['macro'], age=0.5, **macro), modifiers=mods, hair='hair/' + hair)
        s0 = dict(s, clothes=[])
        full = M.build(L, s); body = [p for p in M.build(L, s0).parts if p.pid == 'body'][0]
        return full, {**{p.pid: p for p in full.parts}, 'body': body}
    m, parts = make()
    for h in HAIR[1:]: parts['hair/' + h] = make(hair=h)[1]['hair/' + h]
    shapes = []   # (name, {pid: delta})
    for name, mods in SL.items():
        if name == 'cupsize' and who == 'man': continue
        for tag, v in (('+', 1), ('-', -1)):
            kw = {'macro': {name: 0.5 + 0.5 * v}} if mods is None else {'mods': {k + '-decr-incr': v for k in mods}}
            p2 = make(**kw)[1]
            for h in HAIR[1:]: p2['hair/' + h] = make(hair=h, **kw)[1]['hair/' + h]
            shapes.append((name + tag, {k: p2[k].positions - parts[k].positions for k in parts}))
    B = bytearray(); j = {'asset': {'version': '2.0'}, 'scene': 0, 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': [], 'textures': [], 'images': [], 'skins': []}
    def view(data):
        while len(B) % 4: B.append(0)
        j['bufferViews'].append({'buffer': 0, 'byteOffset': len(B), 'byteLength': len(data)}); B.extend(data); return len(j['bufferViews']) - 1
    def acc(a, ctype, typ):
        a = np.ascontiguousarray(a, {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[ctype])
        d = {'bufferView': view(a.tobytes()), 'componentType': ctype, 'count': len(a), 'type': typ}
        if typ == 'VEC3': d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        j['accessors'].append(d); return len(j['accessors']) - 1
    def material(mt, colour=None):
        d = {'pbrMetallicRoughness': {'baseColorFactor': colour or mt['color'], 'metallicFactor': 0, 'roughnessFactor': mt['roughness']}, 'doubleSided': True}
        if mt['diffuse'] and not colour:
            im = Image.open(mt['diffuse']); im.thumbnail((1024, 1024)); o = io.BytesIO(); png = mt['alpha_mode'] == 'MASK'
            im.convert('RGBA' if png else 'RGB').save(o, 'PNG' if png else 'JPEG')
            j['images'].append({'bufferView': view(o.getvalue()), 'mimeType': 'image/png' if png else 'image/jpeg'}); j['textures'].append({'source': len(j['images']) - 1})
            d['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(j['textures']) - 1}
        if mt['alpha_mode'] == 'MASK': d.update(alphaMode='MASK', alphaCutoff=mt['cutoff'])
        j['materials'].append(d); return len(j['materials']) - 1
    def prim(p, keys, mat, tris, push=0.0):
        pos = p.positions + p.normals * push
        if who == 'woman' and push > 0.01 and p.slot in ('top', 'full'):   # more room over the chest so the base layer never shows through
            y = p.positions[:, 1]; chest = (y > head('Spine1')[1] - 0.03) & (y < head('Spine2')[1] + 0.09) & (np.abs(p.positions[:, 0]) < 0.19)
            pos = pos + p.normals * (0.016 * chest)[:, None]
        return {'attributes': {'POSITION': acc(pos, 5126, 'VEC3'), 'NORMAL': acc(p.normals, 5126, 'VEC3'), 'TEXCOORD_0': acc(np.c_[p.uvs[:, 0], 1 - p.uvs[:, 1]], 5126, 'VEC2'),
                'JOINTS_0': acc(p.joints, 5123, 'VEC4'), 'WEIGHTS_0': acc(p.weights, 5126, 'VEC4')}, 'indices': acc(tris.reshape(-1), 5125, 'SCALAR'), 'material': mat,
                'targets': [{'POSITION': acc(d[keys], 5126, 'VEC3')} for _, d in shapes]}
    names = m.bone_names; nb = len(names)
    for i, n in enumerate(names):
        j['nodes'].append({'name': n, 'matrix': np.asarray(m.rest_local[i]).T.reshape(-1).tolist()})
        kids = [k for k in range(nb) if m.parents[k] == i]
        if kids: j['nodes'][i]['children'] = kids
    j['skins'] = [{'joints': list(range(nb)), 'inverseBindMatrices': acc(np.asarray(m.inv_bind).transpose(0, 2, 1).reshape(nb, 16), 5126, 'MAT4')}]
    roots = [i for i in range(nb) if m.parents[i] < 0]
    head = lambda s: m.heads[[i for i, n in enumerate(names) if n.endswith(s)][0]]
    for pid, p in parts.items():
        tris = np.asarray(p.indices).reshape(-1, 3); prims = [prim(p, pid, material(p.material), tris, 0.012 if pid.startswith('clothes') else 0.0035 if pid == 'eyes' else 0)]
        if pid == 'body':   # underwear is part of the body mesh: it is always there
            c = p.positions[tris].mean(1); hip, s1, s2 = head('Hips')[1], head('Spine1')[1], head('Spine2')[1]
            cover = (c[:, 1] > hip - 0.15) & (c[:, 1] < hip + 0.07) & (np.abs(c[:, 0]) < 0.25)
            if who == 'woman': cover |= (c[:, 1] > s1 - 0.01) & (c[:, 1] < s2 + 0.07) & (np.abs(c[:, 0]) < 0.17)
            prims.append(prim(p, pid, material(p.material, [0.03, 0.03, 0.05, 1]), tris[cover], 0.0012))
        j['meshes'].append({'primitives': prims, 'extras': {'targetNames': [n for n, _ in shapes]}})
        roots.append(len(j['nodes'])); j['nodes'].append({'name': pid.replace('/', ':'), 'extras': {'part': pid, 'slot': p.slot}, 'mesh': len(j['meshes']) - 1, 'skin': 0})
    turn = len(j['nodes']); j['nodes'].append({'name': 'turn', 'rotation': [0, 1, 0, 0], 'children': [i for i in roots if i < nb]})
    j['scenes'] = [{'nodes': [turn] + [i for i in roots if i >= nb]}]
    while len(B) % 4: B.append(0)
    j['buffers'] = [{'byteLength': len(B)}]; js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(f'site/human/{who}.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(B)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(B), b'BIN\0') + B)
    print(who, len(parts), 'parts', len(shapes), 'shapes', (28 + len(js) + len(B)) // 1000000, 'MB')
