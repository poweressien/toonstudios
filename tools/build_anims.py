import bpy, sys, os, re
pre, out, clipsfile = sys.argv[-3], sys.argv[-2], sys.argv[-1]
root='rb/Assets/Animations/all_animations_max_motextr_'
bpy.ops.wm.read_factory_settings(use_empty=True)
# avatar bone names for filtering
bpy.ops.import_scene.fbx(filepath='rb/Assets/Avatars/Adults/Male_Adult_12/Export/Male_Adult_12_facial.fbx')
keep={b.name for o in bpy.data.objects if o.type=='ARMATURE' for b in o.data.bones}
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
main=None; n=0
for line in open(clipsfile):
    v,name=line.split()
    f=f'{root}{v}/{pre}_{name}.max.fbx'
    if not os.path.exists(f): continue
    before=set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=f, anim_offset=0)
    new=[o for o in bpy.data.objects if o not in before]
    arm=[o for o in new if o.type=='ARMATURE'][0]
    act=arm.animation_data.action
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                for fc in list(cb.fcurves):
                    m=re.match(r'pose\.bones\["(.*?)"\]',fc.data_path)
                    if m and m.group(1) not in keep: cb.fcurves.remove(fc)
    act.name=name; act.use_fake_user=True
    if main is None:
        main=arm
        for o in new:
            if o is not arm: bpy.data.objects.remove(o)
    else:
        for o in new: bpy.data.objects.remove(o)
    n+=1
main.animation_data.action=None
bpy.context.view_layer.objects.active=main
bpy.ops.object.mode_set(mode='EDIT')
for eb in [e for e in main.data.edit_bones if e.name not in keep]: main.data.edit_bones.remove(eb)
bpy.ops.object.mode_set(mode='OBJECT')
print('BONES', len(main.data.bones))
print('RESULT clips',n)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_force_sampling=True,
   export_animation_mode='ACTIONS', export_optimize_animation_size=True, export_anim_single_armature=True, export_frame_step=2)
