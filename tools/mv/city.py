import sys,random,numpy as np;sys.path.insert(0,'.');from lib import *
def img(name,a):
    h,w,_=a.shape;i=bpy.data.images.new(name,w,h,alpha=True);i.pixels=np.dstack([a,np.ones((h,w))]).astype(np.float32).ravel();i.pack();return i
def facade(n,frame,glass,lit,cols=4,rows=8,mull=.08,band=.18,p=.3,metal=.75,rough=.12):
    """one texture tile = cols windows x rows floors, with a matching lit-window emission map"""
    rng=np.random.default_rng(len(n)*7+cols);W,H=256,512;cw,rh=W//cols,H//rows
    rgb=lambda c:np.array([int(c[i:i+2],16)/255 for i in (0,2,4)])
    base=np.ones((H,W,3))*rgb(frame);em=np.zeros((H,W,3))
    for r in range(rows):
        for c in range(cols):
            x0,x1=c*cw+int(cw*mull),(c+1)*cw-int(cw*mull);y0,y1=r*rh+int(rh*band),(r+1)*rh-3
            g=np.linspace(.75,1.25,y1-y0)[:,None,None]*rgb(glass)*rng.uniform(.85,1.15);base[y0:y1,x0:x1]=np.clip(g,0,1)
            if rng.random()<p:
                col=rgb(lit[rng.integers(len(lit))])*rng.uniform(.55,1);base[y0:y1,x0:x1]=col;em[y0:y1,x0:x1]=col
                em[y0:y0+int((y1-y0)*rng.uniform(.15,.4)),x0:x1]*=.35
            base[y0:y1,(x0+x1)//2:(x0+x1)//2+2]=rgb(frame)
    m=bpy.data.materials.new(n);m.use_nodes=True;nt=m.node_tree;b=nt.nodes['Principled BSDF']
    for inp,a in (('Base Color',base),('Emission Color',em)):
        t=nt.nodes.new('ShaderNodeTexImage');t.image=img(n+inp[0],a);nt.links.new(t.outputs['Color'],b.inputs[inp])
    b.inputs['Emission Strength'].default_value=1.3;b.inputs['Metallic'].default_value=metal;b.inputs['Roughness'].default_value=rough;return m
def prism(name,n,rx,ry,z0,z1,wall,roof,taper=1,twist=0,phase=None,levels=1,tile=(8,26)):
    """n-sided extruded block with facade UVs measured in metres"""
    ph=math.pi/n if phase is None else phase;V=[];F=[];U=[]
    for l in range(levels+1):
        t=l/levels;s=1+(taper-1)*t;a0=ph+twist*t
        for i in range(n):
            a=a0+i*2*math.pi/n;k=math.cos(math.pi/n) if n==4 else 1
            V.append((math.cos(a)*rx*s/k,math.sin(a)*ry*s/k,z0+(z1-z0)*t))
    per=[0]
    for i in range(n):per.append(per[-1]+(Vector(V[(i+1)%n])-Vector(V[i])).length)
    from_z=lambda l:(z0+(z1-z0)*l/levels)/tile[1]
    for l in range(levels):
        for i in range(n):
            j=(i+1)%n;F.append((l*n+i,l*n+j,(l+1)*n+j,(l+1)*n+i));u0,u1=round(per[i]/tile[0]*4)/4,round(per[i+1]/tile[0]*4)/4
            U.append([(u0,from_z(l)),(u1,from_z(l)),(u1,from_z(l+1)),(u0,from_z(l+1))])
    F.append(tuple(range(levels*n,(levels+1)*n)));F.append(tuple(range(n))[::-1])
    o=obj(name,V,F,wall,smooth=False);me=o.data;me.materials.append(roof);uv=me.uv_layers.new(name='UVMap')
    for k,p in enumerate(me.polygons):
        if k>=len(U):p.material_index=1;continue
        for q,li in enumerate(p.loop_indices):uv.data[li].uv=U[k][q]
    return o
from mathutils import Vector
def bands(n,rx,ry,z0,z1,step,m,h=.22,out=.18):
    return [prism('band',n,rx+out,ry+out,z,z+h,m,m) for z in np.arange(z0+step,z1,step)]
def roofkit(z,r,steel,dark):
    random.seed(int(z*10))
    p=[box('ac',(random.uniform(1,2.2),random.uniform(1,2),random.uniform(.6,1.4)),(random.uniform(-r,r)*.6,random.uniform(-r,r)*.6,z+.5),steel,.1) for _ in range(4)]
    return p+[cyl('tank',1,1.8,(r*.45,-r*.35,z+1.5),dark,bev=.12),cyl('mast',.09,6,(-r*.4,r*.4,z+3),steel),cyl('tip',.18,.25,(-r*.4,r*.4,z+6),mat('beacon','ff3040',.3,0,6))]
def mats():
    return dict(stone=mat('stone','cdbfa8',.75),white=mat('white','e8eaf0',.4,.2),dark=mat('dark','1a1d27',.5,.5),steel=mat('steel','8f9bb0',.3,.9),
      gold=mat('brass','d9a84a',.3,.9),teal=mat('neonT','20e0d0',.4,0,3.5),pink=mat('neonP','ff3d8a',.4,0,3.5),amber=mat('neonA','ffb020',.4,0,3.5),roof=mat('roof','3a3d48',.9))
def podium(M,rx,ry,awn):
    shop=facade('shop','151821','2a3a4a',['ffd9a0','ffc070','bfe8ff'],cols=3,rows=1,mull=.05,band=.05,p=.85,metal=.2)
    p=[prism('podium',4,rx,ry,0,4.6,shop,M['roof'],tile=(7,4.6)),prism('cornice',4,rx+.35,ry+.35,4.6,5.2,M['stone'],M['roof'])]
    for s in (-1,1):p+=[box('awning',(rx*1.5,.9,.14),(0,s*(ry+.4),3.3),awn,.05),box('strip',(rx*1.5,.06,.08),(0,s*(ry+.86),3.25),M['amber'],0),box('awnside',(.9,ry*1.5,.14),(s*(rx+.4),0,3.3),awn,.05)]
    return p
def build(name,fn):
    reset();M=mats();join(fn(M),name);export(f'out/{name}.glb')
def artdeco(M):
    w=facade('deco','b9a589','243447',['ffe2a8','ffd080'],cols=4,mull=.2,band=.22,metal=.35,rough=.3);p=podium(M,7.6,7.6,M['dark'])
    for r,a,b in ((6.6,5.2,24),(5.0,24,34),(3.4,34,41)):
        p+=[prism('t',4,r,r,a,b,w,M['roof']),prism('cap',4,r+.3,r+.3,b,b+.6,M['stone'],M['roof'])]
        for sx in (-1,0,1):p+=[box('fin',(.45,2*r+.5,b-a),(sx*r*.66,0,(a+b)/2),M['stone'],.1),box('fin2',(2*r+.5,.45,b-a),(0,sx*r*.66,(a+b)/2),M['stone'],.1)]
    return p+[prism('spire',8,1.6,1.6,41.6,47,M['gold'],M['gold'],taper=.15),cyl('needle',.1,6,(0,0,50),M['gold'])]
def glassslab(M):
    w=facade('blue','24344c','3f78a8',['d6f0ff','9fd8ff','ffe2a8'],cols=4,mull=.03,band=.1,p=.2);p=podium(M,8,6,M['pink'])
    p+=[prism('a',4,6.8,4.6,5.2,38,w,M['roof']),prism('b',4,4.2,3.4,38,44,w,M['roof'])]+bands(4,6.8,4.6,5.2,38,6.5,M['white'],.18,.1)
    for sx in (-1,1):p.append(box('edge',(.3,.3,33),(sx*6.85,-4.65,21.6),M['teal'],.05))
    return p+roofkit(38,4,M['steel'],M['dark'])
def round_(M):
    w=facade('round','d8dde6','315a72',['ffe6b8','c8f0ff'],cols=4,mull=.05,band=.28,p=.28);p=podium(M,7,7,M['teal'])
    p+=[prism('c',32,5.4,5.4,5.2,36,w,M['roof'])]+bands(32,5.4,5.4,5.2,36,3.25,M['white'],.3,.55)
    return p+[prism('crown',32,6.1,6.1,36,36.6,M['white'],M['roof']),prism('dome',32,4,4,36.6,39.5,w,M['white'],taper=.35),torus('halo',5.2,.16,(0,0,37.6),M['pink'])]
def twisted(M):
    w=facade('twist','1c2233','6a4fa0',['ffd0f0','bfe0ff','ffe2a8'],cols=4,mull=.04,band=.09,p=.22);p=podium(M,7,7,M['dark'])
    p.append(prism('tw',4,5,5,5.2,46,w,M['roof'],taper=.72,twist=1.35,levels=36))
    for k in range(4):
        pts=[]
        for l in range(37):
            t=l/36;s=(1-.28*t)*5/math.cos(math.pi/4)*1.01;a=math.pi/4+1.35*t+k*math.pi/2;pts.append((math.cos(a)*s,math.sin(a)*s,5.2+40.8*t))
        p+=[cylinder_between(pts[i],pts[i+1],.11,M['amber' if k%2 else 'teal']) for i in range(36)]
    return p+[cyl('pin',.12,7,(0,0,49.5),M['steel'])]
def cylinder_between(a,b,r,m):
    a,b=Vector(a),Vector(b);d=b-a;o=cyl('seg',r,d.length*1.04,tuple((a+b)/2),m,n=8);o.rotation_mode='QUATERNION';o.rotation_quaternion=d.to_track_quat('Z','Y');return o
def terrace(M):
    w=facade('brick','9a5a44','27394a',['ffd9a0','ffc878'],cols=4,mull=.22,band=.25,p=.35,metal=.2,rough=.45);p=podium(M,8,7,M['pink'])
    p+=[prism('a',4,7,6,5.2,20,w,M['roof']),prism('b',4,5.4,4.6,20,27,w,M['roof'])]+bands(4,7,6,5.2,20,3.25,M['stone'],.2,.15)
    random.seed(9)
    for z in (8.4,11.7,14.9,18.2):
        for x in (-4,0,4):
            for s in (-1,1):p+=[box('balc',(2.6,.9,.14),(x,s*6.4,z),M['stone'],.04),box('rail',(2.6,.07,.8),(x,s*6.85,z+.45),M['dark'],.02)]
    for x in (-5,5):p+=[cyl('planter',.5,.5,(x,-5,20.3),M['dark'],bev=.08),prism('shrub',8,.8,.8,20.5,22,mat('shrub','2f7a44',.9),mat('shrub','2f7a44',.9),taper=.3)]
    return p+roofkit(27,3.6,M['steel'],M['dark'])
def hexa(M):
    w=facade('bronze','3a2c22','b5814a',['fff0c8','ffdca0'],cols=4,mull=.06,band=.12,p=.25);p=podium(M,7,7,M['amber'])
    p+=[prism('h',6,6,6,5.2,30,w,M['roof'],taper=1.12,levels=8),prism('h2',6,6.9,6.9,30,31,M['gold'],M['roof']),prism('h3',6,5,5,31,35,w,M['roof'],taper=.6)]
    return p+[torus('ring',7,.14,(0,0,30.5),M['teal'],n=6,k=8),cyl('rod',.1,5,(0,0,37.5),M['steel'])]
for n,f in enumerate((artdeco,glassslab,round_,twisted,terrace,hexa),1):build(f'mv-bld-{n}',f)
# 20 m street module (runs along -Y, road half width 6.5): pavements, curbs, barrier, planters, bollards
def street(M):
    p=[];leaf=mat('shrub','2f7a44',.9)
    for s in (-1,1):
        p+=[box('pave',(5,20,.16),(s*10,0,.0),mat('paving','8b8792',.85),.03),box('curb',(.3,20,.3),(s*7.4,0,.04),M['stone'],.06)]
        for k in range(5):p+=[box('slab',(4.7,.05,.02),(s*10,-8+k*4,.09),M['roof'],0)]
        for y in (-5,5):
            bu=prism('bush',8,.5,.5,0,.8,leaf,leaf,taper=.35);bu.location=(s*9.2,y,.55);p+=[box('planter',(1.1,3,.55),(s*9.2,y,.32),M['dark'],.1),bu]
        for y in range(-8,10,2):p.append(cyl('bollard',.09,.8,(s*7.9,y,.45),M['steel'],bev=.03))
        p+=[box('neonline',(.05,20,.05),(s*7.57,0,.19),M['teal' if s<0 else 'pink'],0)]
    return p
build('mv-street',street)
