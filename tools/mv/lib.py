import bpy,bmesh,math
from mathutils import Vector
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(n,hexc,rough=.5,metal=0,emit=0,alpha=1):
    m=bpy.data.materials.get(n)
    if m: return m
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    c=[((int(hexc[i:i+2],16)/255)**2.2) for i in (0,2,4)]+[1]
    b.inputs['Base Color'].default_value=c;b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=c;b.inputs['Emission Strength'].default_value=emit
    if alpha<1: b.inputs['Alpha'].default_value=alpha;m.surface_render_method='BLENDED'
    return m
def obj(name,verts,faces,m,smooth=True):
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.materials.append(m)
    for p in me.polygons:p.use_smooth=smooth
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);return o
def apply(o):
    bpy.context.view_layer.objects.active=o
    for md in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=md.name)
def box(name,size,loc,m,bev=.03,rot=(0,0,0),apply_mod=True):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=size,verts=bm.verts)
    me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free();me.materials.append(m);o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    o.location=loc;o.rotation_euler=rot
    if bev: md=o.modifiers.new('b','BEVEL');md.width=min(bev,min(size)*.45);md.segments=4
    for p in me.polygons:p.use_smooth=True
    if apply_mod:apply(o)
    return o
def cyl(name,r,d,loc,m,rot=(0,0,0),n=40,bev=0):
    bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=d);me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free();me.materials.append(m)
    o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=rot
    if bev:md=o.modifiers.new('b','BEVEL');md.width=bev;md.segments=3;apply(o)
    return o
def torus(name,R,r,loc,m,rot=(0,0,0),sc=(1,1,1),n=40,k=10):
    v=[((R+r*math.cos(b*6.2832/k))*math.cos(a*6.2832/n),(R+r*math.cos(b*6.2832/k))*math.sin(a*6.2832/n),r*math.sin(b*6.2832/k)) for a in range(n) for b in range(k)]
    f=[(a*k+b,(a+1)%n*k+b,(a+1)%n*k+(b+1)%k,a*k+(b+1)%k) for a in range(n) for b in range(k)]
    o=obj(name,v,f,m);o.location=loc;o.rotation_euler=rot;o.scale=sc;return o
def join(objs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);bpy.ops.object.join();objs[0].name=name;return objs[0]
def export(path):
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_animations=False,export_apply=False,export_yup=True,export_morph=True)
