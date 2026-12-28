import sys;sys.path.insert(0,'.');from lib import *
reset()
paint=mat('Body_Color','d3123a',.16,.6);black=mat('trim','101014',.4,.3);tyre=mat('tyre','0c0c0e',.85);chrome=mat('chrome','d8dde8',.15,1);tan=mat('leather','c9955c',.6)
glass=mat('Glass','9fd6e8',.05,0,0,.28);head=mat('headlight','fff6dc',.2,0,6);tail=mat('taillight','ff1a2e',.2,0,5);neon=mat('underglow','22d3ee',.4,0,4);gold=mat('gold','f2b632',.25,1)
# loft: z(forward), half width, rocker, waist h, deck h, centre h
S=[(2.28,.55,.30,.42,.50,.50),(2.12,.82,.24,.50,.62,.60),(1.75,.96,.22,.62,.82,.70),(1.35,.99,.22,.68,.90,.76),(.85,.94,.22,.70,.88,.84),(.55,.93,.22,.70,.89,.90),
   (.38,.93,.22,.70,.89,.36),(-.35,.93,.22,.70,.89,.36),(-1.02,.95,.22,.72,.91,.36),(-1.20,.98,.22,.74,.95,.95),(-1.50,1.02,.22,.76,1.00,.96),(-1.95,.96,.25,.76,.96,.94),(-2.22,.80,.32,.68,.84,.84),(-2.30,.62,.40,.62,.74,.74)]
V=[];F=[]
for z,w,rk,wh,dk,ch in S:
    ring=[(0,rk),(w*.7,rk),(w*.96,rk+.05),(w,wh),(w*.93,dk),(w*.72,dk+.015),(w*.66,ch),(0,ch+(.02 if ch>.5 else 0))]
    full=ring+[(-x,h) for x,h in ring[-2:0:-1]]
    V+=[(x,-z,h) for x,h in full]
n=14
for i in range(len(S)-1):
    for j in range(n):F.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
F+=[tuple(range(n))[::-1],tuple(range((len(S)-1)*n,len(S)*n))]
body=obj('body',V,F,paint)
bm=bmesh.new();bm.from_mesh(body.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(body.data);bm.free()
md=body.modifiers.new('s','SUBSURF');md.levels=2;apply(body)
WZ=(1.42,-1.42);R=.37
for z in WZ:
    for x in (-1,1):
        c=cyl('cut',R+.05,.6,(x*.92,-z,R),black,(0,math.pi/2,0))
        md=body.modifiers.new('a','BOOLEAN');md.object=c;md.operation='DIFFERENCE';md.solver='EXACT';apply(body);bpy.data.objects.remove(c)
parts=[body]
for x in (-1,1):
    for z in WZ:parts.append(torus('arch',R+.085,.028,(x*.95,-z,R),black,(0,math.pi/2,0),(1,1,1)))
    # keep only upper arch
    for o in parts[-2:]:
        bm=bmesh.new();bm.from_mesh(o.data);M=o.rotation_euler.to_matrix();bmesh.ops.delete(bm,geom=[v for v in bm.verts if (M@v.co).z<-.08],context='VERTS');bm.to_mesh(o.data);bm.free()
    parts+=[box('skirt',(.08,2.0,.14),(x*.93,0,.27),black,.03),box('glow',(.02,1.8,.025),(x*.975,0,.22),neon,.008),
      box('hl',(.34,.07,.075),(x*.52,-2.215,.55),head,.03,(0,0,x*.34)),box('tl',(.46,.06,.08),(x*.42,2.29,.68),tail,.025),
      cyl('ex',.09,.2,(x*.45,2.24,.40),chrome,(math.pi/2,0,0),bev=.015),cyl('exh',.062,.205,(x*.45,2.245,.40),black,(math.pi/2,0,0)),
      box('mirror',(.24,.13,.12),(x*1.06,-.62,1.02),paint,.05),box('stalk',(.14,.05,.04),(x*.94,-.62,.96),black,.015),
      box('seat',(.50,.52,.16),(x*.40,.28,.46),tan,.07),box('seatback',(.50,.17,.68),(x*.40,.66,.80),tan,.08,(-.22,0,0)),box('headrest',(.26,.12,.2),(x*.40,.78,1.20),tan,.06,(-.2,0,0)),
      box('hoop',(.06,.07,.34),(x*.40,1.04,1.06),chrome,.025),box('hump',(.46,.62,.13),(x*.40,1.36,.99),paint,.06)]
# windscreen
gv=[];gf=[];frame=[];nx=12
for j,(z,h,hw) in enumerate([(.62,.90,.80),(.45,1.09,.76),(.27,1.27,.69)]):
    for i in range(nx+1):
        u=i/nx*2-1;gv.append((u*hw,-(z-.12*u*u),h))
for j in range(2):
    for i in range(nx):a=j*(nx+1)+i;gf.append((a,a+1,a+nx+2,a+nx+1))
parts.append(obj('windscreen',gv,gf,glass))
def tube(pts,r,m):
    cu=bpy.data.curves.new('t','CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=4;cu.use_fill_caps=True;s=cu.splines.new('POLY');s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts):p.co=(*q,1)
    o=bpy.data.objects.new('tube',cu);bpy.context.collection.objects.link(o);cu.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH');return o
parts.append(tube([gv[0]]+gv[2*(nx+1):]+[gv[nx]],.028,black))
parts+=[box('dash',(1.6,.24,.2),(0,-.50,.80),black,.08),box('console',(.22,.9,.2),(0,0,.42),black,.05),cyl('shift',.035,.14,(0,-.06,.58),chrome),
  box('splitter',(1.5,.2,.05),(0,-2.20,.27),black,.02),box('grille',(.82,.08,.14),(0,-2.25,.38),black,.04),box('diffuser',(1.3,.14,.14),(0,2.22,.36),black,.03),
  box('wing',(1.56,.24,.04),(0,2.04,1.14),black,.018),box('wl',(.05,.12,.2),(-.55,2.06,1.02),black,.015),box('wr',(.05,.12,.2),(.55,2.06,1.02),black,.015)]
for i,x in enumerate((.18,.34,.50,.66)):parts.append(cyl('gauge',.05,.015,(x,-.375,.85),[neon,tail,gold,neon][i],(math.pi/2,0,0)))
parts.append(torus('steering',.17,.022,(.40,-.28,.86),black,(math.radians(70),0,0)))
for a in (0,2.09,4.19):parts.append(box('spoke',(.15,.018,.018),(.40+.078*math.cos(a),-.28-.026*math.sin(a),.86+.073*math.sin(a)),chrome,.005,(0,-a,0)))
join(parts,'body')
for nm,x,z in (('wheel_fl',1,1.42),('wheel_fr',-1,1.42),('wheel_rl',1,-1.42),('wheel_rr',-1,-1.42)):
    ry=(0,math.pi/2,0);w=[cyl('t',R,.30,(0,0,0),tyre,ry,48,.07),cyl('rim',.265,.305,(0,0,0),black,ry),torus('lip',.25,.022,(x*.155,0,0),chrome,ry),cyl('hub',.07,.34,(0,0,0),gold,ry,bev=.015)]
    for k in range(10):
        a=k*math.pi/5;w.append(box('sp',(.02,.036,.22),(x*.158,-math.sin(a)*.14,math.cos(a)*.14),chrome,.008,(a,0,0)))
    o=join(w,nm);o.location=(x*.90,-z,R)
export('out/mv-sportscar.glb')
