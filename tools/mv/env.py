import sys,random;sys.path.insert(0,'.');from lib import *
random.seed(4)
def done(n): export(f'out/{n}.glb')
glass=lambda i:mat(f'win{i}',['ffd98a','8be9ff','ff8ac6','27305a'][i],.2,.4,2 if i<3 else 0)
for name,(w,h,col) in {'mv-tower-a':(9,30,'1b2350'),'mv-tower-b':(12,20,'2c1d4d')}.items():
    reset();p=[box('core',(w,w,h),(0,0,h/2),mat('wall',col,.35,.5),.35),box('crown',(w*.7,w*.7,2),(0,0,h+1),mat('wall',col),.2),
      box('neon',(w+.15,w+.15,.22),(0,0,h-.6),mat('neon','ff2d95',.4,0,4),.05),cyl('mast',.12,5,(0,0,h+4),mat('steel','9aa4b8',.3,1))]
    cols=int(w/1.5)
    for side in range(4):
        for i in range(cols):
            for k in range(int((h-3)/2)):
                u=-w/2+1+i*1.45;z=2+k*2
                loc=[(u,-w/2,z),(w/2,u,z),(-u,w/2,z),(-w/2,-u,z)][side]
                p.append(box('w',(.9,.06,1.2) if side%2==0 else (.06,.9,1.2),loc,glass(random.choice([0,1,2,3,3,3])),0))
    join(p,name);done(name)
reset();s=mat('steel','2a2f3d',.35,.9)
join([cyl('pole',.11,6,(0,0,3),s),cyl('base',.22,.5,(0,0,.25),s,bev=.04),box('arm',(1.5,.12,.12),(.65,0,5.95),s,.04),box('lamp',(.6,.3,.18),(1.45,0,5.86),s,.07),box('bulb',(.46,.22,.05),(1.45,0,5.76),mat('lampglow','ffd27a',.3,0,8),.02)],'mv-streetlight');done('mv-streetlight')
reset();leaf=[mat(f'leaf{i}',c,.9) for i,c in enumerate(['1f6f3d','2e8b47','48a85a'])];p=[cyl('trunk',.28,3,(0,0,1.5),mat('bark','5a3a22',.9),bev=.06)]
for i in range(16):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3,radius=random.uniform(.8,1.3))
    for v in bm.verts:v.co*=random.uniform(.88,1.12)
    me=bpy.data.meshes.new('c');bm.to_mesh(me);bm.free();me.materials.append(leaf[i%3]);o=bpy.data.objects.new('c',me);bpy.context.collection.objects.link(o)
    o.location=(random.uniform(-1.3,1.3),random.uniform(-1.3,1.3),random.uniform(3,5.2));p.append(o)
join(p,'mv-tree');done('mv-tree')
def word(txt,fill,side,x=0):
    cu=bpy.data.curves.new(txt,'FONT');cu.body=txt;cu.size=1.6;cu.extrude=.2;cu.bevel_depth=.035;cu.bevel_resolution=3;cu.align_x='CENTER';cu.offset=.02
    o=bpy.data.objects.new(txt,cu);bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
    me=o.data;me.materials.clear();me.materials.append(mat('face_'+fill,fill,.25,.3,1.2));me.materials.append(mat('side_'+side,side,.3,.6,.8))
    for p in me.polygons:p.material_index=0 if p.normal.z>.9 else 1
    o.rotation_euler=(math.pi/2,0,0);o.location.x=x;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);return o
for n,t,f,s in (('mv-word-we','WE','ffffff','7c3aed'),('mv-word-own','OWN','ffc83d','c2410c'),('mv-word-it','IT','ff3d6e','6b0f2a'),('mv-title-weownit','WE OWN IT','ffc83d','6d28d9')):
    reset();word(t,f,s).name=n;done(n)
reset();c=mat('concrete','4a4660',.8);s=mat('steel','2a2f3d',.35,.9)
p=[box('slab',(8,4,.4),(0,0,-.2),c,.05),box('parapet',(8,.45,.5),(0,-1.8,.25),c,.08),box('vent',(1,1,.8),(-3,1,.4),s,.1),box('unit',(1.6,.9,.6),(2.9,1.1,.3),s,.08)]
for i in range(9):p.append(cyl('rail',.025,.55,(-3.8+i*.95,-1.8,.75),s))
p.append(box('bar',(7.7,.06,.06),(0,-1.8,1.02),s,.02));join(p,'mv-set-rooftop');done('mv-set-rooftop')
reset();wd=mat('wood','7a4f30',.55);bk=mat('black','101014',.3,.4);scr=mat('screen','57c7ff',.2,0,2.5)
p=[box('top',(3.2,1,.09),(0,0,.75),wd,.025)]+[box('leg',(.09,.85,.72),(x,0,.36),bk,.02) for x in (-1.5,1.5)]
for x in (-.75,.75):p+=[box('mon',(.75,.05,.45),(x,.2,1.15),bk,.02),box('scr',(.69,.01,.39),(x,.17,1.15),scr,0),box('stand',(.08,.08,.2),(x,.22,.88),bk,.02),box('keys',(.5,.18,.025),(x,-.2,.81),bk,.01),cyl('mug',.055,.12,(x+.5,-.1,.86),mat('mug','ff3d6e',.3),bev=.012)]
join(p,'mv-set-desk');done('mv-set-desk')
reset();p=[box('floor',(9,5,.3),(0,0,-.15),mat('stagefloor','17111f',.12,.7),.05)]
for i in range(-5,6):p.append(box('led',(.22,.12,4.5),(i*.8,2.4,2.25),mat('led%d'%(i%2),['ff2d95','ffc83d'][i%2],.3,0,4),.04))
for x in (-4.2,4.2):p+=[box('spk',(.9,.8,1.8),(x,1.4,.9),mat('black','101014',.4),.08)]+[cyl('cone',.3,.05,(x,.99,z),mat('cone','3a3a46',.3,.8),(math.pi/2,0,0),bev=.02) for z in (.55,1.3)]
join(p,'mv-set-stage');done('mv-set-stage')
