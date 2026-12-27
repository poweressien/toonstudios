import bpy, bmesh, math, random, sys, os
import numpy as np
from mathutils import Vector, noise
OUT=sys.argv[sys.argv.index('--')+1]; random.seed(7); rng=np.random.default_rng(7); N=512; TAU=math.tau
def fbm(o=6,base=4):
    out=np.zeros((N,N)); amp=1; tot=0
    for i in range(o):
        f=base*2**i; g=rng.random((f,f)); x=np.arange(N)*f/N; i0=x.astype(int)%f; i1=(i0+1)%f; t=x-x.astype(int); t=t*t*(3-2*t)
        a=g[i0][:,i0]*(1-t)+g[i0][:,i1]*t; b=g[i1][:,i0]*(1-t)+g[i1][:,i1]*t
        out+=amp*(a*(1-t[:,None])+b*t[:,None]); tot+=amp; amp*=.55
    return out/tot
def img(name,rgb,data=False):
    im=bpy.data.images.new(name,N,N,alpha=True)
    if data: im.colorspace_settings.name='Non-Color'
    im.pixels=np.dstack([np.clip(rgb,0,1),np.ones((N,N))]).astype(np.float32).ravel(); im.pack(); return im
def hexc(h): return np.array([int(h[i:i+2],16)/255 for i in (1,3,5)])
M={}
def mat(name,color,kind='paint',metal=0.,rough=.5,emit=None,alpha=1.,es=2.5):
    if name in M: return M[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; c=hexc(color)
    n1=fbm(); n2=fbm(4,32); y,x=np.mgrid[0:N,0:N]/N; h=n2*.3; col=c*(.85+.3*n1[...,None]); ro=rough+(n1-.5)*.25
    if kind=='stone':
        row=(y*8).astype(int); u=(x*4+(row%2)*.5); mortar=((y*8)%1<.07)|((u%1)<.035); tone=rng.random((9,9))[row%9,u.astype(int)%9]
        col=c*(.7+.4*tone[...,None]+.3*(n2[...,None]-.5)); col[mortar]=c*.45; h=np.where(mortar,0,.6+n1*.4+n2*.3)
    elif kind=='wood':
        grain=(np.sin((x*14+n1*3)*TAU)*.5+.5); plank=(x*5)%1<.025; col=c*(.7+.35*grain[...,None]+.2*(n2[...,None]-.5)); col[plank]=c*.3; h=np.where(plank,0,.5+grain*.15)
    elif kind=='metal':
        sc=fbm(3,4)[:, :]; scratch=np.repeat(rng.random((N,1)),N,1); patina=np.clip((fbm(5,6)-.55)*5,0,1)[...,None]
        col=c*(.85+.2*scratch[...,None]+.2*(sc[...,None]-.5)); col=col*(1-patina*.6)+hexc('#35564a')*patina*.6; ro=rough+patina[...,0]*.35+(scratch-.5)*.12; h=n2*.15+patina[...,0]*.2
    gy,gx=np.gradient(h); nrm=np.dstack([-gx*4,-gy*4,np.ones((N,N))]); nrm/=np.linalg.norm(nrm,axis=2,keepdims=True)
    def tex(im):
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; return t
    nt.links.new(tex(img(name+'_c',col)).outputs['Color'],b.inputs['Base Color'])
    orm=np.dstack([np.ones((N,N)),ro,np.full((N,N),metal)]); s=nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex(img(name+'_r',orm,True)).outputs['Color'],s.inputs['Color'])
    nt.links.new(s.outputs['Green'],b.inputs['Roughness']); nt.links.new(s.outputs['Blue'],b.inputs['Metallic'])
    nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex(img(name+'_n',nrm*.5+.5,True)).outputs['Color'],nm.inputs['Color']); nt.links.new(nm.outputs['Normal'],b.inputs['Normal'])
    if emit: b.inputs['Emission Color'].default_value=(*hexc(emit)**2.2,1); b.inputs['Emission Strength'].default_value=es
    if alpha<1: b.inputs['Alpha'].default_value=alpha; m.blend_method='BLEND'
    M[name]=m; return m
def mats():
    M.clear()
    global BRASS,COPPER,IRON,STONE,WOOD,WHITE,RED,DARK,GLASS,BLUE,AMBER,EVIL,PAPER,ROCK
    BRASS=mat('brass','#c29a55','metal',.9,.3); COPPER=mat('copper','#b8704a','metal',.9,.35); IRON=mat('iron','#484d55','metal',.85,.45)
    STONE=mat('stone','#9a938a','stone',0,.85); WOOD=mat('wood','#6b4429','wood',0,.6); WHITE=mat('whitewash','#e8e3d8','stone',0,.8); RED=mat('redpaint','#97342a',rough=.55)
    DARK=mat('dark','#15171b',rough=.6); GLASS=mat('glass','#cfe8ee',rough=.05,alpha=.28); BLUE=mat('bluecrystal','#5fd6ff',rough=.08,emit='#2aa9dd',alpha=.8,es=1.6)
    AMBER=mat('amber','#ffd27a',rough=.2,emit='#ffb84a',es=4); EVIL=mat('redglow','#ff4434',rough=.2,emit='#ff2010',es=3); PAPER=mat('parchment','#c9b084',rough=.9); ROCK=mat('rock','#5d574f',rough=.95)
def obj(bm,m,name='p',bevel=0,smooth=True,at=(0,0,0),rot=(0,0,0)):
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); uv=bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n=f.normal; ax=max(range(3),key=lambda i:abs(n[i])); a,b=[i for i in range(3) if i!=ax]
        for l in f.loops: l[uv].uv=(l.vert.co[a]*.6,l.vert.co[b]*.6)
        f.smooth=smooth
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m); o.location=at; o.rotation_euler=[math.radians(a) for a in rot]
    if smooth: me.set_sharp_from_angle(angle=math.radians(38)) if hasattr(me,'set_sharp_from_angle') else (setattr(me,'use_auto_smooth',True),setattr(me,'auto_smooth_angle',.66))
    if bevel: d=o.modifiers.new('b','BEVEL'); d.width=bevel; d.segments=2; d.limit_method='ANGLE'
    return o
def box(s,at,m,b=.012,**k):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=s,verts=bm.verts); return obj(bm,m,bevel=min(b,min(s)*.3),smooth=False,at=at,**k)
def cyl(r,h,at,m,r2=None,seg=40,b=.01,**k):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h); return obj(bm,m,bevel=min(b,h*.3),at=at,**k)
def ball(s,at,m,sub=4,**k):
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1); bmesh.ops.scale(bm,vec=s,verts=bm.verts); return obj(bm,m,at=at,**k)
def tube(pts,r,m,seg=12,taper=1.):
    bm=bmesh.new(); pts=[Vector(p) for p in pts]; rings=[]
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized(); u=d.orthogonal().normalized() if i==0 else (u-d*u.dot(d)).normalized(); v=d.cross(u); rr=r*(1+(taper-1)*i/max(1,len(pts)-1))
        rings.append([bm.verts.new(p+(u*math.cos(TAU*j/seg)+v*math.sin(TAU*j/seg))*rr) for j in range(seg)])
    for a,b in zip(rings,rings[1:]):
        for j in range(seg): bm.faces.new((a[j],a[(j+1)%seg],b[(j+1)%seg],b[j]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1]); return obj(bm,m)
def ring(R,r,at,m,rot=(0,0,0),a=1.):
    o=tube([(R*math.cos(TAU*a*i/64),R*math.sin(TAU*a*i/64),0) for i in range(65)],r,m); o.location=at; o.rotation_euler=[math.radians(v) for v in rot]; return o
def prism(poly,depth,at,m,**k):
    bm=bmesh.new(); f=bm.faces.new([bm.verts.new((x,-depth/2,z)) for x,z in poly]); e=bmesh.ops.extrude_face_region(bm,geom=[f])['geom']
    bmesh.ops.translate(bm,vec=(0,depth,0),verts=[v for v in e if isinstance(v,bmesh.types.BMVert)]); return obj(bm,m,bevel=min(.015,depth*.2),smooth=False,at=at,**k)
def gear(R,d,at,m,n=18,**k):
    pts=[]
    for i in range(n):
        for f,rr in ((0,.86),(.2,1),(.5,1),(.7,.86)): a=TAU*(i+f)/n; pts.append((R*rr*math.cos(a),R*rr*math.sin(a)))
    prism(pts,d,at,m,**k)
    for s in (-1,1):
        p=(at[0],at[1]+s*d*.55,at[2]); ring(R*.62,R*.05,p,IRON,rot=(90,0,0)); cyl(R*.2,d*.5,p,IRON,rot=(90,0,0))
        for i in range(6): a=TAU*i/6; cyl(R*.05,d*.3,(p[0]+R*.4*math.cos(a),p[1],p[2]+R*.4*math.sin(a)),DARK,rot=(90,0,0),seg=12)
def rivets(R,z,n,m,r=.03):
    for i in range(n): ball((r,r,r),(R*math.cos(TAU*i/n),R*math.sin(TAU*i/n),z),m,sub=2)
def rail(R,z,h,n,m):
    ring(R,.035,(0,0,z+h),m); ring(R,.022,(0,0,z+h*.55),m)
    for i in range(n): cyl(.022,h,(R*math.cos(TAU*i/n),R*math.sin(TAU*i/n),z+h/2),m,seg=8)

def lighthouse():
    cyl(4.2,1.2,(0,0,.6),STONE,r2=3.9,b=.08); cyl(3.7,.3,(0,0,1.35),STONE)
    for i,(z,a,b,mt) in enumerate([(1.5,2.9,2.6,WHITE),(5.5,2.6,2.3,RED),(9.5,2.3,2.05,WHITE)]):
        cyl(a,4,(0,0,z+2),mt,r2=b,seg=64); ring(a+.02,.09,(0,0,z),STONE)
        wz=z+2; R=(a+b)/2
        box((.7,.2,1.1),(0,-R,wz),IRON); box((.5,.22,.9),(0,-R-.01,wz),AMBER); box((.05,.25,.9),(0,-R-.02,wz),IRON); box((.9,.4,.12),(0,-R,wz-.62),STONE)
    box((1.7,.5,2.6),(0,-2.95,2.7),STONE,.06); box((1.3,.5,2.3),(0,-3.02,2.55),WOOD); ball((.07,.07,.07),(.4,-3.3,2.5),BRASS)
    for i in range(3): box((2.2-i*.2,.5,.2),(0,-4.5+i*.45,.9+i*.2),STONE)
    cyl(2.9,.3,(0,0,13.65),STONE,seg=64); rail(2.75,13.8,1,28,IRON); cyl(1.75,.5,(0,0,14.05),IRON)
    cyl(1.6,2.4,(0,0,15.5),GLASS,seg=16,b=0)
    for i in range(12): a=TAU*i/12; cyl(.05,2.4,(1.62*math.cos(a),1.62*math.sin(a),15.5),IRON,seg=8)
    cyl(.35,.9,(0,0,14.75),BRASS); ball((.6,.6,.75),(0,0,15.6),AMBER)
    for z in (15.1,15.35,15.85,16.1): ring(.72,.035,(0,0,z),GLASS)
    cyl(1.9,.2,(0,0,16.8),IRON); cyl(1.85,1.3,(0,0,17.55),RED,r2=.25); ball((.3,.3,.3),(0,0,18.35),BRASS); cyl(.04,1,(0,0,19),IRON)
def insect(body,eye,wings=(-1,1)):
    ball((.075,.11,.07),(0,.04,.18),body); 
    for i in range(3): ring(.066-i*.012,.007,(0,.07+i*.035,.18),IRON,rot=(90,0,0))
    ball((.062,.055,.058),(0,-.1,.215),body); gear(.035,.015,(0,.0,.255),COPPER,n=10)
    for s in (-1,1):
        ring(.026,.008,(s*.033,-.147,.225),IRON,rot=(90,0,0)); ball((.022,.018,.022),(s*.033,-.147,.225),eye)
        tube([(s*.02,-.12,.26),(s*.05,-.16,.32),(s*.08,-.17,.34)],.004,IRON,6); ball((.009,)*3,(s*.08,-.17,.34),eye,sub=2)
        for y in (-.05,.03,.1):
            tube([(s*.05,y,.15),(s*.12,y,.13),(s*.14,y-.01,.02)],.008,COPPER,8); ball((.014,)*3,(s*.12,y,.13),BRASS,sub=2)
    for s in wings:
        for k,(L,y,z) in enumerate([(.24,-.01,.29),(.17,.07,.25)]):
            pts=[(0,0),(.3*L,.22*L),(.8*L,.25*L),(L,.08*L),(.75*L,-.1*L),(.25*L,-.09*L)]
            prism([(s*x,v) for x,v in pts],.003,(s*.05,y,z),GLASS,rot=(75,-s*18,s*k*15))
            tube([(s*.04,y,z),(s*(.05+L*.95),y+k*s*.02,z+L*.38)],.0045,BRASS,6)
    tube([(0,.14,.18),(0,.19,.2),(0,.2,.25)],.008,COPPER,8)
def pip(): insect(BRASS,BLUE)
def mech_bird():
    insect(COPPER,AMBER,wings=(-1,)); ball((.03,.02,.03),(.08,.03,.2),DARK,sub=2); tube([(.08,.03,.2),(.14,.02,.22),(.15,0,.18)],.004,COPPER,6)
def shard(r,h,at,m,n=6,**k):
    bm=bmesh.new(); top=bm.verts.new((0,0,h/2)); bot=bm.verts.new((0,0,-h/2)); hi=[bm.verts.new((r*math.cos(TAU*i/n),r*math.sin(TAU*i/n),h*.2)) for i in range(n)]; lo=[bm.verts.new((r*.85*math.cos(TAU*i/n),r*.85*math.sin(TAU*i/n),-h*.22)) for i in range(n)]
    for i in range(n): j=(i+1)%n; bm.faces.new((top,hi[i],hi[j])); bm.faces.new((hi[i],lo[i],lo[j],hi[j])); bm.faces.new((bot,lo[j],lo[i]))
    return obj(bm,m,smooth=False,at=at,**k)
def crystal_heart():
    cyl(1.6,.3,(0,0,.15),STONE,b=.05); cyl(1.25,.35,(0,0,.47),IRON); rivets(1.2,.66,24,BRASS,.04); gear(.5,.15,(-1,-.9,1),BRASS,n=14); gear(.32,.12,(-.45,-1.05,.75),COPPER,n=10)
    shard(.5,1.8,(0,0,2.4),BLUE)
    tube([(.1,-.45,3),(.02,-.5,2.6),(.16,-.5,2.4),(.03,-.5,2.05),(.12,-.45,1.8)],.012,DARK,6)
    for R,r,rot in [(1.5,.08,(90,0,0)),(1.3,.06,(90,0,70)),(1.12,.045,(25,35,0))]:
        ring(R,r,(0,0,2.4),BRASS,rot=rot); ring(R+r,r*.3,(0,0,2.4),COPPER,rot=rot)
    for s in (-1,1):
        tube([(s*1.1,0,.6),(s*1.6,0,1.3),(s*1.55,0,2.4)],.1,IRON); ball((.14,)*3,(s*1.52,0,2.4),BRASS); tube([(s*.6,.5,.65),(s*1.4,.9,.9),(s*1.9,.9,.2),(s*2.1,.9,0)],.07,COPPER)
def vale_machine():
    cyl(1.8,.4,(0,0,.2),IRON,r2=1.5); rivets(1.65,.42,32,BRASS,.05); cyl(.75,3.8,(0,0,2.3),IRON,r2=.45,seg=12)
    for z in (.9,2,3.1,4.1): ring(.8-z*.08,.07,(0,0,z),COPPER)
    for i in range(8):
        a=TAU*i/8; c,s=math.cos(a),math.sin(a); tube([(c*.6,s*.6,.5),(c*1.3,s*1.3,.5),(c*2.4,s*2.4,.04)],.13,IRON,10,.5)
    for i in range(10):
        a=i*2.4; z=2.2+i*.28; L=2.6-i*.13; c,s=math.cos(a),math.sin(a)
        p=[(c*.4,s*.4,z),(c*L*.55,s*L*.55,z+.35),(c*L*.8,s*L*.8,z+1),(c*L,s*L,z+1.15)]; tube(p,.14,COPPER if i%2 else IRON,10,.35); ball((.17,)*3,p[-1],EVIL); ring(.22,.025,p[-1],BRASS,rot=(90,0,math.degrees(a))); ball((.16,)*3,p[1],BRASS)
    gear(.65,.2,(0,-.65,2.6),BRASS); ball((.27,.2,.27),(0,-.82,2.6),EVIL); ring(.34,.06,(0,-.82,2.6),IRON,rot=(90,0,0))
def guard():
    for s in (-1,1):
        box((.24,.38,.12),(s*.17,-.04,.06),IRON,.03); tube([(s*.17,0,.12),(s*.17,.02,.52)],.07,IRON); ball((.095,)*3,(s*.17,0,.55),BRASS); box((.17,.2,.36),(s*.17,0,.77),COPPER,.05); ball((.1,)*3,(s*.17,0,1),BRASS)
        ball((.19,.19,.17),(s*.43,0,1.62),COPPER); tube([(s*.47,0,1.55),(s*.55,0,1.22)],.065,IRON); ball((.085,)*3,(s*.55,0,1.2),BRASS); cyl(.11,.36,(s*.58,-.03,.98),COPPER,r2=.085,rot=(8,-s*6,0))
        for k in (-1,0,1): tube([(s*.6+k*.045,-.06,.8),(s*.6+k*.055,-.1,.7),(s*.6+k*.04,-.14,.66)],.017,IRON,8)
    box((.44,.28,.2),(0,0,1.02),IRON,.05); cyl(.17,.24,(0,0,1.22),DARK)
    for z in (1.16,1.22,1.28): ring(.18,.018,(0,0,z),IRON)
    prism([(-.25,-.24),(.25,-.24),(.4,.22),(.3,.3),(-.3,.3),(-.4,.22)],.42,(0,0,1.56),COPPER)
    gear(.13,.05,(0,-.23,1.6),BRASS,n=12); ball((.055,.04,.055),(0,-.27,1.6),EVIL)
    cyl(.09,.1,(0,0,1.9),IRON); box((.34,.32,.28),(0,0,2.08),IRON,.09); box((.28,.05,.07),(0,-.165,2.1),DARK); box((.22,.05,.028),(0,-.18,2.1),EVIL); box((.05,.34,.09),(0,0,2.25),COPPER)
def vault_door():
    for s in (-1,1): box((.6,.8,3),(s*2,0,1.5),STONE,.08)
    for i in range(9):
        a=math.pi*i/8; box((.82,.82,.55),(2*math.cos(a),0,3+2*math.sin(a)),STONE,.06,rot=(0,-math.degrees(a)+90,0))
    box((4,.4,.2),(0,0,.1),STONE); cyl(1.85,.3,(0,0,2.1),IRON,rot=(90,0,0),seg=64,b=.04)
    for R in (1.8,1.35,.4): ring(R,.07,(0,-.17,2.1),BRASS,rot=(90,0,0))
    for i in range(24): a=TAU*i/24; ball((.055,)*3,(1.6*math.cos(a),-.17,2.1+1.6*math.sin(a)),BRASS,sub=2)
    gear(.3,.12,(0,-.22,2.1),COPPER,n=12)
    ring(.24,.035,(0,-.2,3),AMBER,rot=(90,0,0)); ball((.1,.05,.1),(0,-.2,3),AMBER)
    for i in range(8): a=TAU*i/8; tube([(.3*math.cos(a),-.2,3+.3*math.sin(a)),(.42*math.cos(a),-.2,3+.42*math.sin(a))],.025,AMBER,8)
    for dz in (-.12,.02,.16): tube([(-1.25+i*.05,-.2,1.5+dz+.06*math.sin(i*.8)) for i in range(16)],.025,BLUE,8)
    for s in (-1,1): tube([(.5+i*.05,-.2,1.5+s*.2*math.sin(math.pi*i/16)) for i in range(17)],.025,EVIL,8)
    ball((.09,.05,.09),(.9,-.2,1.5),EVIL)
def keeper_drawing():
    box((3.4,.15,2.4),(0,0,1.8),STONE,.03); box((3,.04,2),(0,-.09,1.8),PAPER,.004); ink=DARK
    def line(p,r=.008): tube([(x,-.115,z) for x,z in p],r,ink,6)
    line([(0,2.3),(.22,1.9),(0,1.35),(-.22,1.9),(0,2.3)],.012); line([(-.22,1.9),(.22,1.9)]); line([(0,2.3),(0,1.35)])
    for R in (.45,.52): line([(R*math.cos(TAU*i/48),1.82+R*math.sin(TAU*i/48)) for i in range(49)])
    for i in range(110):
        a=random.random()*TAU; R=random.uniform(.6,1); x,z=1.35*R*math.cos(a),1.82+.85*R*math.sin(a); ball((.018,.008,.018),(x,-.115,z),BLUE,sub=2); line([(x-.04,z+.025),(x,z),(x+.04,z+.025)],.004)
def mina_device():
    box((.42,.32,.05),(0,0,.025),WOOD); gear(.09,.025,(-.11,-.02,.15),BRASS,n=14); gear(.055,.025,(-.02,-.02,.23),COPPER,n=9)
    cyl(.055,.03,(.11,0,.065),BRASS); cyl(.045,.15,(.11,0,.155),GLASS); shard(.025,.11,(.11,0,.155),BLUE); cyl(.055,.03,(.11,0,.245),BRASS)
    for k,m in enumerate([COPPER,IRON,COPPER]): tube([(-.17,.08-k*.03,.05),(-.1,.14,.18+k*.03),(.05,.12-k*.04,.3),(.11,0,.26)],.006,m,8)
    for x in (-.18,.18):
        for y in (-.13,.13): ball((.012,)*3,(x,y,.052),BRASS,sub=2)
def console():
    box((1.3,.7,.9),(0,0,.45),IRON,.05); box((1.45,.85,.1),(0,-.02,.97),COPPER,.03,rot=(15,0,0)); box((1.1,.04,.55),(0,-.36,.45),BRASS)
    for i in range(3):
        x=-.45+i*.3; ring(.11,.018,(x,.05,1.06),BRASS,rot=(15,0,0)); cyl(.1,.02,(x,.05,1.045),PAPER,rot=(15,0,0)); tube([(x,.05,1.063),(x+.05,.1,1.08)],.006,DARK,6)
    for i in range(6): cyl(.035,.05,(-.5+i*.15,-.27,.99),EVIL if i%2 else AMBER,rot=(15,0,0))
    tube([(.52,0,1),(.55,-.18,1.45)],.025,IRON); ball((.065,)*3,(.55,-.18,1.47),EVIL); tube([(-.6,.3,.2),(-1,.4,.4),(-1,.45,0)],.06,COPPER)
def power_core():
    shard(.34,.9,(0,0,0.9),BLUE,n=8)
    for a in range(0,180,45): ring(.62,.035,(0,0,.9),BRASS,rot=(90,0,a))
    ring(.63,.06,(0,0,.9),COPPER)
    for z in (.28,1.52): cyl(.22,.12,(0,0,z),IRON); rivets(.19,z+.07,8,BRASS,.02)
    for i in range(8): ring(.09,.022,(0,0,1.68+i*.14),IRON,rot=(90,0,90*(i%2)))
def big_gear(): gear(1.3,.28,(0,0,1.3),BRASS,n=26)
def gear_bridge():
    for i in range(14):
        y=-3.3+i*.5; box((1.8,.42,.09),(0,y,.05),WOOD); 
        for s in (-1,1): cyl(.035,1,(s*.95,y,.55),IRON,seg=10)
    for s in (-1,1):
        box((.14,7.2,.18),(s*.82,0,-.08),IRON)
        for h in (.65,1.05): tube([(s*.95,-3.4+i*.35,h-.05*abs(math.sin(i*.7))) for i in range(20)],.028,COPPER,8)
def spiral_stairs():
    cyl(.22,6.4,(0,0,3.2),IRON)
    pts=[]
    for i in range(30):
        a=i*.33; z=.2+i*.2
        def P(r,d): return (r*math.cos(a+d),r*math.sin(a+d))
        bm=bmesh.new(); q=[P(.2,0),P(1.6,-.02),P(1.6,.35),P(.2,.35)]; f=bm.faces.new([bm.verts.new((x,y,z)) for x,y in q]); e=bmesh.ops.extrude_face_region(bm,geom=[f])['geom']; bmesh.ops.translate(bm,vec=(0,0,.06),verts=[v for v in e if isinstance(v,bmesh.types.BMVert)]); obj(bm,IRON,bevel=.012,smooth=False)
        x,y=P(1.52,.16); cyl(.022,1,(x,y,z+.55),COPPER,seg=8); pts.append((x,y,z+1.05))
    tube(pts,.04,BRASS,10)
def lighthouse_door():
    for s in (-1,1): box((.45,.6,3.2),(s*1.25,0,1.6),STONE,.06)
    box((3,.65,.5),(0,0,3.45),STONE,.07); box((2.05,.18,3.2),(0,0,1.6),WOOD,.02)
    for z in (.5,1.6,2.7):
        box((2,.05,.14),(0,-.11,z),IRON)
        for i in range(9): ball((.035,)*3,(-.9+i*.22,-.14,z),IRON,sub=2)
    box((.55,.04,.4),(0,-.11,2.2),DARK); 
    for i in range(3): cyl(.014,.4,(-.15+i*.15,-.14,2.2),IRON,seg=8)
    ring(.13,.025,(.65,-.15,1.4),BRASS,rot=(90,0,0))
def toolbox():
    box((.55,.26,.2),(0,0,.1),RED,.025); box((.57,.28,.04),(0,0,.215),IRON); tube([(-.16,0,.23),(-.13,0,.33),(.13,0,.33),(.16,0,.23)],.018,IRON)
    for x in (-.17,.17): box((.05,.03,.07),(x,-.14,.18),BRASS)
def flashlight():
    cyl(.035,.2,(0,0,.06),IRON,rot=(90,0,0)); cyl(.035,.06,(0,-.13,.06),BRASS,r2=.055,rot=(-90,0,0)) ; cyl(.048,.008,(0,-.165,.06),AMBER,rot=(90,0,0))
    for i in range(6): ring(.036,.004,(0,-.04+i*.025,.06),DARK,rot=(90,0,0))
    box((.025,.04,.015),(0,-.03,.098),RED)
def cliff_rock():
    for at,s in [((0,0,1.5),(4,3,2.6)),((3,.5,.8),(2,2,1.6)),((-3,-.3,1),(2.4,2.2,2))]:
        o=ball(s,at,ROCK,sub=5); 
        for v in o.data.vertices:
            p=v.co.copy(); k=1+.35*noise.fractal(p*.6+Vector(at),1,2,4); v.co=p*k; v.co.z=max(v.co.z,-at[2])

ASSETS={'lq-lighthouse':lighthouse,'lq-pip':pip,'lq-mech-bird':mech_bird,'lq-crystal-heart':crystal_heart,'lq-vale-machine':vale_machine,'lq-guard':guard,'lq-vault-door':vault_door,'lq-keeper-drawing':keeper_drawing,'lq-mina-device':mina_device,'lq-console':console,'lq-power-core':power_core,'lq-big-gear':big_gear,'lq-gear-bridge':gear_bridge,'lq-spiral-stairs':spiral_stairs,'lq-lighthouse-door':lighthouse_door,'lq-toolbox':toolbox,'lq-flashlight':flashlight,'lq-cliff-rock':cliff_rock}
os.makedirs(OUT,exist_ok=True)
for name,fn in ASSETS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); mats(); fn()
    dg=bpy.context.evaluated_depsgraph_get()
    for o in list(bpy.context.scene.objects):   # bake bevels, then merge per material
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
    groups={}
    for o in bpy.context.scene.objects: groups.setdefault(o.data.materials[0].name,[]).append(o)
    for mn,os_ in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in os_: o.select_set(True)
        bpy.context.view_layer.objects.active=os_[0]
        if len(os_)>1: bpy.ops.object.join()
        bpy.context.view_layer.objects.active.name=mn
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb',export_format='GLB',export_image_format='JPEG',export_yup=True)
    print('OK',name,os.path.getsize(f'{OUT}/{name}.glb')//1024,'KB',flush=True)
