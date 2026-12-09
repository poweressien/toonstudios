How this kit was built (so you can add more Rocketbox people or clips yourself)
1. git clone https://github.com/microsoft/Microsoft-Rocketbox  (MIT)
2. pip install bpy   (Blender as a Python module; Python 3.11 for bpy 5.x)
3. convert_avatar.py <Name_facial.fbx> <out.glb>   - FBX -> GLB, keeps 15 visemes + 52 ARKit morphs, WebP textures
4. build_anims.py <m|f> <out.glb>                  - packs the clips listed in clips.txt into one animation library
5. make_catalog.py                                  - regenerates catalog.json (edit the avatar list at the top)
Paths inside the scripts assume the folder layout used while building; adjust them to yours.

Added in v2:
6. make_masks.py   - builds wardrobe/*_mask.png (skin/hair/clothes regions) from each avatar + its source textures
7. make_props.py <outdir> <texdir> - procedural realistic props (bpy + numpy textures)
8. gen_sfx.py <outdir>            - synthesised everyday sound effects (numpy)
9. build_anims.py now takes <m|f> <out.glb> <clips-file>; the library is built in parts (clips_v1.txt, clips_p2.txt, clips_p3.txt) because one big export runs out of memory.
