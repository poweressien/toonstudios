import sys;sys.path.insert(0,'.');from lib import *;from mathutils import Vector
CFG={'mv-driver':('male_adult_12','6d28d9','161a2b','f2b632','cap'),'mv-passenger':('male_adult_04','e9e9f2','3a2f5b','ff3d6e','band')}
for name,(base,hoodc,pantc,accent,hat) in CFG.items():
    reset();bpy.ops.import_scene.gltf(filepath=base+'.glb')
    arm=next(o for o in bpy.data.objects if o.type=='ARMATURE');meshes=[o for o in bpy.data.objects if o.type=='MESH' and len(o.data.vertices)>200]
    body=max(meshes,key=lambda o:len(o.data.vertices));bpy.context.view_layer.update()
    bone=lambda n:arm.matrix_world@arm.data.bones['Bip01 '+n].head_local
    scale=body.matrix_world.to_scale().x
    R=[(('Spine','Clavicle','UpperArm','Forearm'),.022,hoodc,.85,'hoodie'),(('Pelvis','Thigh','Calf'),.016,pantc,.8,'pants'),(('Foot','Toe'),.014,'f4f4f4',.35,'sneakers')]
    waist=bone('Pelvis').z+.07;ankle=bone('L Foot').z+.045
    for o in meshes:
        inv=o.matrix_world.inverted();no=(inv.to_3x3().inverted().transposed()@Vector((0,0,1))).normalized()
        bm=bmesh.new();bm.from_mesh(o.data)
        for h in (waist,ankle):bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=inv@Vector((0,0,h)),plane_no=no)
        bm.to_mesh(o.data);bm.free()
        me=o.data;names={g.index:g.name for g in o.vertex_groups}
        def region(v):
            t=[0,0,0]
            for g in v.groups:
                n=names[g.group]
                if 'Finger' in n or 'Hand' in n:continue
                for i,r in enumerate(R):
                    if any(k in n for k in r[0]):t[i]+=g.weight
            i=max(range(3),key=lambda i:t[i]);return (i,t[i]) if t[i]>.5 else (None,0)
        reg=[region(v) for v in me.vertices]
        nor={}
        for v in me.vertices:
            k=tuple(round(c*scale,4) for c in v.co);nor[k]=nor.get(k,Vector())+v.normal
        d=[]
        for v,(i,w) in zip(me.vertices,reg):
            d.append(Vector() if i is None else nor[tuple(round(c*scale,4) for c in v.co)].normalized()*R[i][1]*min(1,(w-.5)*2.5)/scale)
        if me.shape_keys:
            for kb in me.shape_keys.key_blocks:
                for j,dv in enumerate(d):kb.data[j].co+=dv
        for v,dv in zip(me.vertices,d):v.co+=dv
        slot={}
        for p in me.polygons:
            c=[reg[j][0] for j in p.vertices];i=max(set(c),key=c.count)
            if i is None:continue
            z=(o.matrix_world@p.center).z
            if i in (0,1) and abs(z-waist)<.2:i=0 if z>waist else 1
            if i in (1,2) and abs(z-ankle)<.15:i=1 if z>ankle else 2
            if i not in slot:me.materials.append(mat(R[i][4],R[i][2],R[i][3]));slot[i]=len(me.materials)-1
            p.material_index=slot[i]
    def rig(o,b):
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        o.vertex_groups.new(name='Bip01 '+b).add(range(len(o.data.vertices)),1,'REPLACE')
        mw=o.matrix_world.copy();o.parent=arm;o.matrix_world=mw;o.modifiers.new('a','ARMATURE').object=arm
    head=bone('Head');el,er=bone('LEye'),bone('REye');eye=(el+er)/2;hv=[]
    for o in meshes:
        for v in o.data.vertices:
            p=o.matrix_world@v.co
            if p.z>eye.z-.02:hv.append(p)
    top=max(p.z for p in hv);front=min(p.y for p in hv if abs(p.z-eye.z)<.01 and abs(p.x)<.05);wid=max(abs(p.x) for p in hv if abs(p.z-eye.z)<.02)
    cy=(max(p.y for p in hv if p.z>eye.z)+min(p.y for p in hv if p.z>eye.z))/2;dep=(max(p.y for p in hv if p.z>eye.z)-front)/2
    black=mat('shades','05050a',.05,.7);gold=mat('gold','f2b632',.25,1);acc=mat('accent',accent,.5)
    fy=el.y-.035
    g=[box('lens',(.058,.012,.036),(e.x,fy,e.z),black,.006,apply_mod=True) for e in (el,er)]
    g+=[box('bridge',(.026,.008,.007),(0,fy,eye.z+.008),gold,.002)]
    for s in (-1,1):
        g.append(box('arm',(.006,abs(cy-fy)+.02,.008),(s*(wid-.004),(cy+fy)/2,eye.z+.008),gold,.002))
        g.append(box('hinge',(wid-.058,.006,.008),(s*(wid+.058)/2-s*.004,fy,eye.z+.008),gold,.002))
    rig(join(g,'sunglasses'),'Head')
    if hat=='cap':
        def dome(zc,rx,ry,rz):
            bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=32,v_segments=16,radius=1)
            bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z<-.05],context='VERTS')
            me=bpy.data.meshes.new('d');bm.to_mesh(me);bm.free();me.materials.append(acc)
            for p in me.polygons:p.use_smooth=True
            o=bpy.data.objects.new('dome',me);bpy.context.collection.objects.link(o);o.location=(0,cy,zc);o.scale=(rx,ry,rz);return o
        c=[dome(eye.z+.05,wid+.012,dep+.016,top-eye.z-.035),box('brim',(.13,.085,.012),(0,front-.03,eye.z+.055),acc,.005,(.12,0,0))]
        rig(join(c,'cap'),'Head')
    else:
        o=torus('headband',1,.11,(0,cy,eye.z+.055),acc,(0,0,0),(wid+.012,dep+.018,.11));rig(join([o],'headband'),'Head')
    n=bone('Neck');s2=bone('Spine2')
    chf=min((body.matrix_world@v.co).y for v in body.data.vertices if abs((body.matrix_world@v.co).x)<.03 and abs((body.matrix_world@v.co).z-s2.z)<.04)-.045
    pts=[]
    for i in range(41):
        a=i/40*6.2832;d=(1-math.cos(a))/2
        pts.append(Vector((math.sin(a)*.085,(n.y+.02)*(1-d**.5)+chf*d**.5,n.z+.005-d*(n.z-s2.z))))
    ch=[torus('link',.011,.0035,tuple(pts[i].lerp(pts[i+1],j/3)),gold,(math.pi/2,0,(j%2)*1.4),n=12,k=6) for i in range(40) for j in range(3)]
    ch.append(cyl('medal',.033,.012,(0,pts[20].y-.006,pts[20].z-.032),gold,(math.pi/2,0,0),bev=.004))
    rig(join(ch,'chain'),'Spine2')
    export(f'out/{name}.glb')
    print('OK',name)
