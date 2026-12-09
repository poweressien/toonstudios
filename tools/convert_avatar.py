import bpy, sys, os
fbx, out = sys.argv[-2], sys.argv[-1]
texdir = os.path.join(os.path.dirname(os.path.dirname(fbx)), 'Textures')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
for img in list(bpy.data.images):
    base = os.path.basename(img.filepath.replace('\\','/')) or img.name
    cand = os.path.join(texdir, base)
    if os.path.exists(cand):
        img.filepath = cand; img.reload()
    print('IMG', img.name, base, img.size[:], os.path.exists(cand))
    if img.size[0] == 0: continue
    if img.size[0] > 1024:
        img.scale(1024, int(img.size[1]*1024/img.size[0]))
    img.file_format = 'JPEG' if not any(k in img.filepath.lower() for k in ('opacity','alpha')) else 'PNG'
    pass
for m in bpy.data.materials:
    has_alpha=False
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED' and n.inputs['Alpha'].is_linked: has_alpha=True
    m.blend_method = 'CLIP' if has_alpha else 'OPAQUE'
    print('MAT', m.name, 'alpha' if has_alpha else 'opaque')
    m.use_backface_culling = not has_alpha
for o in bpy.data.objects:
    if o.type=='MESH' and o.data.shape_keys:
        kb=o.data.shape_keys.key_blocks
        drop=[k.name for k in kb if k.name!='Basis' and not (k.name.startswith('AA_VI_') or k.name.startswith('AK_'))]
        print('DROP', len(drop), 'KEEP', len(kb)-len(drop))
        for n in drop: o.shape_key_remove(kb[n])
        # clean names: strip numeric prefix for easy use
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=85,
    export_morph=True, export_morph_normal=False, export_animations=False, export_skins=True, export_apply=False)
a=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
print('RESULT dims', a.dimensions[:], 'scale', a.scale[:])

import json,struct
d=bytearray(open(out,'rb').read())
l=struct.unpack('<I',d[12:16])[0]
j=json.loads(d[20:20+l])
for m in j['materials']:
    if m.get('alphaMode')=='BLEND': m['alphaMode']='MASK'; m['alphaCutoff']=0.5
nj=json.dumps(j,separators=(',',':')).encode()
nj+=b' '*((4-len(nj)%4)%4)
rest=d[20+l:]
new=bytearray(d[:12])+struct.pack('<I',len(nj))+b'JSON'+nj+rest
new[8:12]=struct.pack('<I',len(new))
open(out,'wb').write(new)
