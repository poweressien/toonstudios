# Second set for "When the Lights Went Quiet": a real mechanical bird, animated story props, and the sets still missing.
# Usage: python3 scripts/make_lights_props2.py -- site/props [name ...]
import os, sys
HERE=os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE,'make_lights_props.py')).read().split('ASSETS={')[0])   # shared materials and shape helpers
from mathutils import Matrix
FPS=24

def grp(name,at,fn):                      # build parts with fn() and hang them on a pivot at `at`
    before=set(bpy.context.scene.objects); fn(); new=[o for o in bpy.context.scene.objects if o not in before]
    p=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(p); p.location=at
    for o in new:
        if o.parent is None: o.parent=p; o.matrix_parent_inverse=Matrix.Translation([-v for v in at])
    return p
def anim(p,clip,keys):                    # keys: (seconds, offset(x,y,z) or None, rotation degrees or None)
    base=p.location.copy(); ad=p.animation_data_create(); ad.action=None
    for t,off,rot in keys:
        f=1+t*FPS
        p.location=base+Vector(off or (0,0,0)); p.keyframe_insert('location',frame=f)
        p.rotation_euler=[math.radians(v) for v in (rot or (0,0,0))]; p.keyframe_insert('rotation_euler',frame=f)
    act=ad.action; act.name=p.name+'_'+clip; ad.action=None
    tr=ad.nla_tracks.new(); tr.name=clip; st=tr.strips.new(clip,1,act); st.name=clip
    p.location=base; p.rotation_euler=(0,0,0)
def still(p): anim(p,'idle',[(0,None,None),(1,None,None)])
def turn(p,clip,secs,axis,n=12):          # a full seamless turn
    anim(p,clip,[(secs*i/n,None,tuple((360*i/n)*a for a in axis)) for i in range(n+1)])

# ---------------- characters that move
def mech_bird():                          # a small clockwork songbird, one wing missing
    def body():
        ball((.062,.1,.068),(0,.01,.15),COPPER); ball((.05,.062,.05),(0,-.04,.145),BRASS)
        for i in range(3): ring(.064-i*.011,.004,(0,.035+i*.025,.15),IRON,rot=(90,0,0))
        ball((.046,.046,.046),(0,-.095,.228),COPPER); tube([(0,-.06,.18),(0,-.085,.212)],.028,BRASS,12,.85)
        tube([(0,-.132,.228),(0,-.19,.214)],.017,AMBER,8,.12)
        for s in (-1,1):
            ring(.015,.005,(s*.038,-.117,.238),IRON,rot=(90,0,s*38)); ball((.011,)*3,(s*.037,-.119,.238),EVIL if False else AMBER,sub=3)
        for k in (-1,0,1): tube([(k*.012,.09,.15),(k*.04,.17,.17+abs(k)*-.008),(k*.062,.235,.185-abs(k)*.012)],.011,BRASS,8,.45)
        for s in (-1,1):
            tube([(s*.028,0,.095),(s*.033,.012,.052),(s*.033,-.004,.006)],.006,IRON,8)
            for tx in (-.022,0,.022): tube([(s*.033,-.004,.008),(s*.033+tx,-.04,.004)],.004,IRON,6)
            tube([(s*.033,-.004,.008),(s*.033,.026,.004)],.004,IRON,6)
        gear(.028,.012,(.062,.012,.16),BRASS,n=10)
        ring(.02,.006,(-.058,-.005,.17),IRON,rot=(0,90,0)); ball((.012,)*3,(-.06,-.005,.17),DARK,sub=2)          # empty socket
        for d in (-.012,.012): tube([(-.062,-.005,.17),(-.084,.004+d,.158),(-.09,.016+d,.135)],.0022,COPPER,6)
    b=grp('body',(0,0,0),body); still(b)
    def wing():
        ball((.012,.018,.018),(.064,-.02,.175),BRASS,sub=3); tube([(.064,-.02,.178),(.13,-.012,.19),(.2,.012,.186)],.006,IRON,8)
        for i in range(6):
            x=.072+i*.024; L=.075+.011*i if i<4 else .1-(i-4)*.012
            prism([(0,0),(.022,.004),(.03,L*.7),(.018,L),(.006,L*.75)],.003,(x,-.014,.185-i*.0005),BRASS if i%2 else COPPER,rot=(-90,0,0))
    w=grp('wing',(.064,-.02,.175),wing); still(w)
    anim(w,'flap',[(0,None,(0,-38,0)),(.09,None,(0,34,0)),(.18,None,(0,-38,0))])
    anim(w,'twitch',[(0,None,None),(.08,None,(0,-25,0)),(.16,None,None),(.3,None,(0,-14,0)),(.38,None,None),(.9,None,None)])

def pip_like(body_m,eye_m,lit=True):
    before=set(bpy.context.scene.objects); insect(body_m,eye_m,wings=())
    base=[o for o in bpy.context.scene.objects if o not in before]
    b=bpy.data.objects.new('body',None); bpy.context.collection.objects.link(b)
    for o in base: o.parent=b
    for i in range(3): box((.012,.004,.02),(-.022+i*.022,.108,.215),DARK)        # the three little slots
    for o in bpy.context.scene.objects:
        if o.parent is None and o is not b and o.type=='MESH': o.parent=b
    still(b); wings=[]
    for s in (-1,1):
        def one(s=s):
            for k,(L,y,z) in enumerate([(.24,-.01,.29),(.17,.07,.25)]):
                pts=[(0,0),(.3*L,.22*L),(.8*L,.25*L),(L,.08*L),(.75*L,-.1*L),(.25*L,-.09*L)]
                prism([(s*x,v) for x,v in pts],.003,(s*.05,y,z),GLASS,rot=(75,-s*18,s*k*15))
                tube([(s*.04,y,z),(s*(.05+L*.95),y+k*s*.02,z+L*.38)],.0045,BRASS,6)
        w=grp('wing'+('L' if s<0 else 'R'),(s*.05,.02,.24),one); still(w); wings.append((s,w))
    for s,w in wings:
        anim(w,'fly',[(0,None,(0,s*28,0)),(.045,None,(0,-s*30,0)),(.09,None,(0,s*28,0))])
        anim(w,'droop_once',[(0,None,None),(1.2,None,(0,s*42,0))])
def pip(): pip_like(BRASS,BLUE)
def lightkeeper_dark(): pip_like(IRON,DARK,False)

def guard():
    legs=[];arms=[]
    for s in (-1,1):
        def leg(s=s):
            box((.24,.38,.12),(s*.17,-.04,.06),IRON,.03); tube([(s*.17,0,.12),(s*.17,.02,.52)],.07,IRON); ball((.095,)*3,(s*.17,0,.55),BRASS); box((.17,.2,.36),(s*.17,0,.77),COPPER,.05); ball((.1,)*3,(s*.17,0,.97),BRASS)
        def arm(s=s):
            ball((.19,.19,.17),(s*.43,0,1.62),COPPER); tube([(s*.47,0,1.55),(s*.55,0,1.22)],.065,IRON); ball((.085,)*3,(s*.55,0,1.2),BRASS); cyl(.11,.36,(s*.58,-.03,.98),COPPER,r2=.085,rot=(8,-s*6,0))
            for k in (-1,0,1): tube([(s*.6+k*.045,-.06,.8),(s*.6+k*.055,-.1,.7),(s*.6+k*.04,-.14,.66)],.017,IRON,8)
        legs.append((s,grp('leg'+str(s),(s*.17,0,.98),leg))); arms.append((s,grp('arm'+str(s),(s*.45,0,1.6),arm)))
    def torso():
        box((.44,.28,.2),(0,0,1.02),IRON,.05); cyl(.17,.24,(0,0,1.22),DARK)
        for z in (1.16,1.22,1.28): ring(.18,.018,(0,0,z),IRON)
        prism([(-.25,-.24),(.25,-.24),(.4,.22),(.3,.3),(-.3,.3),(-.4,.22)],.42,(0,0,1.56),COPPER)
        gear(.13,.05,(0,-.23,1.6),BRASS,n=12); ball((.055,.04,.055),(0,-.27,1.6),EVIL)
        cyl(.09,.1,(0,0,1.9),IRON); box((.34,.32,.28),(0,0,2.08),IRON,.09); box((.28,.05,.07),(0,-.165,2.1),DARK); box((.22,.05,.028),(0,-.18,2.1),EVIL); box((.05,.34,.09),(0,0,2.25),COPPER)
    t=grp('torso',(0,0,1),torso); still(t)
    for s,p in legs+arms: still(p)
    anim(t,'walk',[(i*.25,(0,0,.035 if i%2 else 0),None) for i in range(5)])
    for s,p in legs: anim(p,'walk',[(i*.25,None,(s*24*[0,1,0,-1,0][i],0,0)) for i in range(5)])
    for s,p in arms:
        anim(p,'walk',[(i*.25,None,(-s*18*[0,1,0,-1,0][i],0,0)) for i in range(5)])
        anim(p,'grab_once',[(0,None,None),(.45,None,(-85,0,0)),(3,None,(-85,0,0))])

# ---------------- doors, bridge and machines
def lighthouse_door():
    def frame():
        for s in (-1,1): box((.45,.6,3.2),(s*1.25,0,1.6),STONE,.06)
        box((3,.65,.5),(0,0,3.45),STONE,.07)
    def leaf():                            # the door, with a real opening for the viewing hatch
        box((2.05,.18,2.0),(0,0,1.0),WOOD,.02); box((2.05,.18,.8),(0,0,2.8),WOOD,.02)
        for s in (-1,1): box((.75,.18,.4),(s*.65,0,2.2),WOOD,.01)
        for z in (.5,1.6,2.7):
            box((2,.05,.14),(0,-.11,z),IRON)
            for i in range(9): ball((.035,)*3,(-.9+i*.22,-.14,z),IRON,sub=2)
        for i in range(3): cyl(.014,.4,(-.15+i*.15,-.11,2.2),IRON,seg=8)
        ring(.13,.025,(.65,-.15,1.4),BRASS,rot=(90,0,0))
    def hatch(): box((.55,.05,.4),(0,.06,2.2),IRON,.01); ball((.03,)*3,(.2,.02,2.2),BRASS,sub=2)
    still(grp('frame',(0,0,0),frame)); l=grp('leaf',(-1.02,0,0),leaf); h=grp('hatch',(0,.06,2.2),hatch)
    h.parent=l; h.matrix_parent_inverse=Matrix.Translation((1.02,0,0)); still(l); still(h)
    # the last track sets the model's rest pose, so hatch_once (which starts closed) must come last
    anim(h,'shut_once',[(0,(.55,0,0),None),(.25,None,None),(1,None,None)])
    anim(h,'hatch_once',[(0,None,None),(.35,(.55,0,0),None),(3,(.55,0,0),None)])
    anim(l,'open_once',[(0,None,None),(1.6,None,(0,0,100)),(4,None,(0,0,100))])

def vault_door():
    def frame():
        for s in (-1,1): box((.6,.8,3),(s*2.25,0,1.5),STONE,.08)
        for i in range(9):
            a=math.pi*i/8; box((.82,.82,.55),(2.25*math.cos(a),0,3+2.25*math.sin(a)),STONE,.06,rot=(0,-math.degrees(a)+90,0))
        box((4.2,.5,.2),(0,0,.1),STONE)
    def door():
        cyl(1.85,.3,(0,0,2.1),IRON,rot=(90,0,0),seg=64,b=.04)
        for R in (1.8,1.35,.4): ring(R,.07,(0,-.17,2.1),BRASS,rot=(90,0,0))
        for i in range(24): a=TAU*i/24; ball((.055,)*3,(1.6*math.cos(a),-.17,2.1+1.6*math.sin(a)),BRASS,sub=2)
        gear(.3,.12,(0,-.22,2.1),COPPER,n=12)
        ring(.24,.035,(0,-.2,3),AMBER,rot=(90,0,0)); ball((.1,.05,.1),(0,-.2,3),AMBER)
        for i in range(8): a=TAU*i/8; tube([(.3*math.cos(a),-.2,3+.3*math.sin(a)),(.42*math.cos(a),-.2,3+.42*math.sin(a))],.025,AMBER,8)
        for dz in (-.12,.02,.16): tube([(-1.25+i*.05,-.2,1.5+dz+.06*math.sin(i*.8)) for i in range(16)],.025,BLUE,8)
        for s in (-1,1): tube([(.5+i*.05,-.2,1.5+s*.2*math.sin(math.pi*i/16)) for i in range(17)],.025,EVIL,8)
        ball((.09,.05,.09),(.9,-.2,1.5),EVIL)
    still(grp('frame',(0,0,0),frame)); d=grp('door',(-1.85,0,0),door); still(d)
    anim(d,'open_once',[(0,None,None),(2.5,None,(0,0,105)),(6,None,(0,0,105))])

def gear_bridge():
    planks=[]
    for i in range(14):
        y=-3.3+i*.5
        def one(y=y):
            box((1.8,.42,.09),(0,y,.05),WOOD)
            for s in (-1,1): cyl(.035,1,(s*.95,y,.55),IRON,seg=10)
            for s in (-1,1):
                box((.14,.52,.18),(s*.82,y,-.08),IRON); tube([(s*.95,y-.26,1.03),(s*.95,y+.26,1.03)],.028,COPPER,8)
        p=grp('plank%02d'%i,(0,y,0),one); still(p); planks.append(p)
    for i,p in enumerate(planks):          # breaks from the far end behind the runner
        t=.15+i*.17; lean=random.uniform(-40,40)
        anim(p,'collapse_once',[(0,None,None),(t,None,None),(t+.25,(0,0,-.5),(lean*.4,lean*.3,0)),(t+.55,(0,0,-2.2),(lean,lean*.8,lean*.3)),(t+1.1,(0,0,-8),(lean*2.5,lean*2,lean))])

def big_gear():
    g=grp('gear',(0,0,1.3),lambda: gear(1.3,.28,(0,0,1.3),BRASS,n=26)); still(g); turn(g,'spin',5,(0,1,0))

def vale_machine():                        # the mechanical tree: branches turn, the core glows
    def trunk():
        cyl(1.8,.4,(0,0,.2),IRON,r2=1.5); rivets(1.65,.42,32,BRASS,.05); cyl(.75,3.8,(0,0,2.3),IRON,r2=.45,seg=12)
        for z in (.9,2,3.1,4.1): ring(.8-z*.08,.07,(0,0,z),COPPER)
        for i in range(8):
            a=TAU*i/8; c,s=math.cos(a),math.sin(a); tube([(c*.6,s*.6,.5),(c*1.3,s*1.3,.5),(c*2.4,s*2.4,.04)],.13,IRON,10,.5)
        ring(.34,.06,(0,-.82,2.6),IRON,rot=(90,0,0))
    def crown(half):
        for i in range(half,10,2):
            a=i*2.4; z=2.2+i*.28; L=2.6-i*.13; c,s=math.cos(a),math.sin(a)
            p=[(c*.4,s*.4,z),(c*L*.55,s*L*.55,z+.35),(c*L*.8,s*L*.8,z+1),(c*L,s*L,z+1.15)]; tube(p,.14,COPPER if i%2 else IRON,10,.35); ball((.17,)*3,p[-1],EVIL); ring(.22,.025,p[-1],BRASS,rot=(90,0,math.degrees(a))); ball((.16,)*3,p[1],BRASS)
    still(grp('trunk',(0,0,0),trunk))
    a=grp('crownA',(0,0,0),lambda:crown(0)); b=grp('crownB',(0,0,0),lambda:crown(1))
    e=grp('eye',(0,-.82,2.6),lambda:(gear(.65,.2,(0,-.65,2.6),BRASS),ball((.27,.2,.27),(0,-.82,2.6),EVIL)))
    for p in (a,b,e): still(p)
    turn(a,'run',7,(0,0,1)); turn(b,'run',5,(0,0,-1)); turn(e,'run',2.5,(0,1,0))
    turn(a,'wild',1.6,(0,0,1)); turn(b,'wild',1.2,(0,0,-1)); turn(e,'wild',.6,(0,1,0))

def crystal(kind):
    def base():
        cyl(1.6,.3,(0,0,.15),STONE,b=.05); cyl(1.25,.35,(0,0,.47),IRON); rivets(1.2,.66,24,BRASS,.04); gear(.5,.15,(-1,-.9,1),BRASS,n=14); gear(.32,.12,(-.45,-1.05,.75),COPPER,n=10)
        for s in (-1,1):
            tube([(s*1.1,0,.6),(s*1.6,0,1.3),(s*1.55,0,2.4)],.1,IRON); ball((.14,)*3,(s*1.52,0,2.4),BRASS); tube([(s*.6,.5,.65),(s*1.4,.9,.9),(s*1.9,.9,.2),(s*2.1,.9,0)],.07,COPPER)
    def stone():
        shard(.5,1.8,(0,0,2.4),BLUE if kind!='dark' else mat('dullcrystal','#24323b',rough=.2))
        if kind!='healed': tube([(.1,-.45,3),(.02,-.5,2.6),(.16,-.5,2.4),(.03,-.5,2.05),(.12,-.45,1.8)],.012,DARK,6)
    still(grp('base',(0,0,0),base)); c=grp('stone',(0,0,2.4),stone); still(c)
    rings=[]
    for n,(R,r,rot) in enumerate([(1.5,.08,(90,0,0)),(1.3,.06,(90,0,70)),(1.12,.045,(25,35,0))]):
        g=grp('ring%d'%n,(0,0,2.4),lambda R=R,r=r,rot=rot:(ring(R,r,(0,0,2.4),BRASS,rot=rot),ring(R+r,r*.3,(0,0,2.4),COPPER,rot=rot))); still(g); rings.append(g)
    for g,axis,secs in zip(rings,[(0,0,1),(0,0,-1),(0,1,0)],[6,4.5,3.5]): turn(g,'run',secs,axis)
    anim(c,'run',[(i*.5,(0,0,.06*math.sin(TAU*i/8)),(0,0,45*i)) for i in range(9)])
def crystal_heart(): crystal('cracked')
def crystal_dark(): crystal('dark')
def crystal_healed(): crystal('healed')

def lever():
    still(grp('base',(0,0,0),lambda:(box((.4,.3,.25),(0,0,.125),IRON,.03),rivets(.16,.26,6,BRASS,.02),box((.06,.34,.02),(0,0,.26),DARK))))
    h=grp('handle',(0,0,.22),lambda:(tube([(0,0,.22),(0,0,1.0)],.035,IRON),ball((.08,)*3,(0,0,1.03),RED))); still(h)
    anim(h,'pull_once',[(0,None,(-35,0,0)),(.5,None,(35,0,0)),(2,None,(35,0,0))])
    h.rotation_euler=(0,0,0)

def drop_gate():
    def frame():
        for s in (-1,1): box((.4,.5,3.4),(s*1.3,0,1.7),STONE,.06)
        box((3,.55,.5),(0,0,3.65),STONE,.07)
    def gate():
        box((2.2,.2,3.2),(0,0,1.6),IRON,.03)
        for z in (.5,1.6,2.7): box((2.2,.06,.2),(0,-.12,z),COPPER)
        for i in range(8):
            for z in (.5,1.6,2.7): ball((.045,)*3,(-.95+i*.27,-.16,z),BRASS,sub=2)
    still(grp('frame',(0,0,0),frame)); g=grp('gate',(0,0,0),gate); still(g)
    anim(g,'drop_once',[(0,(0,0,3.1),None),(.15,(0,0,3.0),None),(.55,(0,0,0),None),(.66,(0,0,.14),None),(.78,(0,0,0),None),(3,(0,0,0),None)])
    anim(g,'open',[(0,(0,0,3.1),None),(1,(0,0,3.1),None)])

def metal_arm():
    still(grp('post',(0,0,0),lambda:(cyl(.3,.3,(-2,0,.15),IRON),cyl(.16,1.6,(-2,0,.9),IRON),ball((.24,)*3,(-2,0,1.7),BRASS))))
    a=grp('arm',(-2,0,1.7),lambda:(tube([(-2,0,1.7),(0,0,1.7)],.13,COPPER),ball((.18,)*3,(0,0,1.7),BRASS),tube([(0,0,1.7),(1.4,0,1.55)],.1,IRON),gear(.3,.12,(1.5,0,1.53),BRASS,n=14))); still(a)
    anim(a,'swing',[(0,None,(0,0,-55)),(1.2,None,(0,0,55)),(2.4,None,(0,0,-55))])

def rotor():                               # the giant turning machine under the bridge
    still(grp('hub',(0,0,0),lambda:(cyl(.7,.9,(0,0,.45),IRON,r2=.55),rivets(.62,.92,14,BRASS,.05))))
    def blades():
        ring(3,.14,(0,0,.6),BRASS); ring(2.1,.08,(0,0,.6),COPPER)
        for i in range(6):
            a=TAU*i/6; box((2.6,.45,.08),(1.75*math.cos(a),1.75*math.sin(a),.6),IRON,.02,rot=(14,0,math.degrees(a)))
        gear(.55,.2,(0,0,1.1),COPPER,n=16,rot=(90,0,0))
    b=grp('blades',(0,0,.6),blades); still(b); turn(b,'spin',2.4,(0,0,1)); turn(b,'wild',.8,(0,0,1))

def platform():
    def deck():
        for i in range(10): box((.58,3,.1),(-2.7+i*.6,0,1.2),WOOD,.01)
        for s in (-1,1):
            box((6,.14,.18),(0,s*1.45,1.08),IRON)
            for i in range(7): cyl(.03,1,(-2.8+i*.93,s*1.45,1.75),IRON,seg=8)
            tube([(-2.9,s*1.45,2.25),(2.9,s*1.45,2.25)],.04,BRASS,10)
    still(grp('struts',(0,0,0),lambda:[tube([(s*2.4,t*1.2,0),(s*1.9,t*1.2,1.0)],.09,IRON,10) for s in (-1,1) for t in (-1,1)]))
    d=grp('deck',(0,0,1.2),deck); still(d)
    anim(d,'tilt_once',[(0,None,None),(.25,None,(0,4,0)),(.4,None,(0,2,0)),(1.3,(0,0,-.25),(0,13,0)),(6,(0,0,-.25),(0,13,0))])

# ---------------- town, sets and small props
def gull():
    still(grp('body',(0,0,0),lambda:(ball((.09,.22,.085),(0,0,.1),WHITE),ball((.062,)*3,(0,-.21,.16),WHITE),tube([(0,-.26,.155),(0,-.34,.14)],.018,AMBER,8,.2),prism([(-.09,-.02),(.09,-.02),(.04,.02),(-.04,.02)],.14,(0,.25,.1),WHITE),[ball((.01,)*3,(s*.045,-.24,.175),DARK,sub=2) for s in (-1,1)])))
    for s in (-1,1):
        w=grp('wing'+str(s),(s*.07,0,.13),lambda s=s:prism([(0,-.03),(s*.24,-.005),(s*.5,-.015),(s*.3,.015),(0,.03)],.14,(s*.07,0,.13),WHITE if s else IRON)); still(w)
        anim(w,'fly',[(0,None,(0,-s*32,0)),(.22,None,(0,s*26,0)),(.44,None,(0,-s*32,0))])

def clock_tower():
    def shaft():
        box((2,2,.4),(0,0,.2),STONE,.08); box((1.6,1.6,5),(0,0,2.9),STONE,.05); box((2,2,.3),(0,0,5.55),STONE,.06); box((1.7,1.7,1.5),(0,0,6.4),WHITE,.04)
        cyl(1.35,1.3,(0,0,7.8),RED,r2=.05,seg=4,rot=(0,0,45)); box((.7,.12,1.3),(0,-.82,1.05),WOOD)
        cyl(.62,.08,(0,-.87,6.4),PAPER,rot=(90,0,0),seg=48); ring(.64,.05,(0,-.9,6.4),BRASS,rot=(90,0,0))
        for i in range(12): a=TAU*i/12; box((.03,.03,.1),(.52*math.sin(a),-.92,6.4+.52*math.cos(a)),DARK,rot=(0,math.degrees(a),0))
    still(grp('shaft',(0,0,0),shaft))
    m=grp('minute',(0,-.94,6.4),lambda:box((.04,.02,.5),(0,-.94,6.61),DARK)); h=grp('hour',(0,-.96,6.4),lambda:box((.06,.02,.34),(0,-.96,6.54),DARK))
    still(m); still(h); turn(m,'tick',8,(0,1,0)); turn(h,'tick',96,(0,1,0),24)

def pipes():
    for i,(x,h,r,m) in enumerate([(-1.4,3.6,.14,COPPER),(-.9,2.8,.09,BRASS),(.2,3.2,.12,COPPER),(1.3,3.6,.16,IRON)]):
        tube([(x,0,0),(x,0,h-.4),(x+.12,0,h-.12),(x+.4,0,h),(1.8,0,h+i*.12)],r,m,16)
        for z in (.4,1.5,2.4): ring(r+.02,.035,(x,0,z),IRON)
    for x,z in [(-1.4,1.9),(.2,1.3)]: ring(.2,.03,(x,-.22,z),RED,rot=(90,0,0)); tube([(x,0,z),(x,-.22,z)],.03,IRON,8); box((.38,.02,.03),(x,-.22,z),RED); box((.03,.02,.38),(x,-.22,z),RED)
    for x in (-.6,.8):
        cyl(.18,.06,(x,-.02,2.0),BRASS,rot=(90,0,0)); cyl(.14,.02,(x,-.06,2.0),PAPER,rot=(90,0,0)); box((.015,.01,.12),(x,-.08,2.04),DARK,rot=(0,35,0))

def loose_pipe(): tube([(-.55,0,.05),(.4,0,.05),(.52,0,.09),(.58,0,.19)],.032,IRON,14); ring(.035,.012,(-.55,0,.05),BRASS,rot=(0,90,0))

def balcony():                             # lighthouse gallery: deck and curved iron railing, open sea behind
    cyl(4,.3,(0,0,-.15),STONE,seg=64,b=.04)
    for i in range(25):
        a=math.pi*i/24; cyl(.035,1.15,(3.8*math.cos(a),3.8*math.sin(a),.575),IRON,seg=10)
    for z,r,m in [(1.17,.06,BRASS),(.65,.03,IRON)]: tube([(3.8*math.cos(math.pi*i/48),3.8*math.sin(math.pi*i/48),z) for i in range(49)],r,m,12)
    for i in range(0,25,6): a=math.pi*i/24; ball((.09,)*3,(3.8*math.cos(a),3.8*math.sin(a),1.24),BRASS)

def tower_room():                          # inside the lighthouse: round stone wall, arched sea windows, plank floor; open toward camera
    cyl(6,.2,(0,0,-.1),WOOD,seg=64,b=.02)
    sky=mat('stormglass','#31507a',rough=.15,emit='#1b3358',es=1)
    N_=18
    for i in range(N_):
        a=math.pi*(-.08+1.16*(i+.5)/N_); R=5.8; w=R*1.16*math.pi/N_+.04; x,y=R*math.cos(a),R*math.sin(a); rz=math.degrees(a)-90
        if i%4==2:
            box((w,.4,1.6),(x,y,.8),STONE,.03,rot=(0,0,rz)); box((w,.4,3.0),(x,y,5.5),STONE,.03,rot=(0,0,rz)); box((w,.1,2.4),(x*1.02,y*1.02,2.8),sky,rot=(0,0,rz))
            box((.08,.12,2.4),(x,y,2.8),IRON,rot=(0,0,rz)); box((w,.12,.08),(x,y,2.9),IRON,rot=(0,0,rz)); box((w,.55,.14),(x*.985,y*.985,1.62),STONE,.03,rot=(0,0,rz))
        else: box((w,.4,7),(x,y,3.5),STONE,.03,rot=(0,0,rz))
    for z in (4.6,6.8): tube([(5.5*math.cos(math.pi*(-.05+1.1*i/48)),5.5*math.sin(math.pi*(-.05+1.1*i/48)),z) for i in range(49)],.09,COPPER,10)

def cavern():                              # the chamber under the lighthouse: rock walls, stone floor
    cyl(9,.2,(0,0,-.1),mat('cavefloor','#3d3a36','stone',0,.9),seg=64,b=.02)
    for i in range(22):
        a=math.pi*(-.1+1.2*i/21); R=8.4+random.uniform(-.4,.5)
        for z,s in ((1.3,1.9),(3.7,1.6),(6,1.5)):
            o=ball((s,s*.8,s),(R*math.cos(a)*(1+z*.012),R*math.sin(a),z+random.uniform(-.3,.3)),ROCK,sub=4)
            for v in o.data.vertices:
                p=v.co.copy(); v.co=p*(1+.45*noise.fractal(p*1.1+Vector((i,z,0)),1,2,4))
    for i in (3,8,13,18):
        a=math.pi*i/21; x,y=7*math.cos(a),7*math.sin(a); tube([(x,y,0),(x,y,2.4)],.07,IRON); ball((.16,)*3,(x,y,2.55),AMBER); ring(.2,.02,(x,y,2.55),IRON)

def vent():                                # crawl tunnel
    for i in range(13):
        y=-3+i*.5; ring(1.15,.07,(0,y,1.0),IRON,rot=(90,0,0))
    for k in range(14):
        a=TAU*k/14
        if math.sin(a)<-.85 or math.sin(a)>-.99: 
            if math.sin(a)>-.9 and math.sin(a)<.99: box((.56,6,.04),(1.17*math.cos(a),0,1.0+1.17*math.sin(a)),IRON if k%2 else COPPER,rot=(0,90-math.degrees(a),0))
    box((1.5,6,.08),(0,0,.02),IRON)
    for y in (-1.5,1.5): ball((.09,)*3,(0,y,2.05),AMBER)

def holo_map():
    sea=mat('holosea','#2b8fd0',rough=.3,emit='#1f7fc4',alpha=.28,es=1.2); land=mat('hololand','#7ff0d0',rough=.3,emit='#35d0a8',alpha=.75,es=1.4); storm=mat('holostorm','#8a5ad8',rough=.3,emit='#6a30c0',alpha=.6,es=1.6)
    def flat():
        box((3,.02,2),(0,0,1.6),sea)
        for i in range(7): box((3,.025,.006),(0,0,.7+i*.3),land)
        for i in range(10): box((.006,.025,2),(-1.35+i*.3,0,1.6),land)
        prism([(-1.45,-.95),(-.5,-.95),(-.62,-.55),(-.3,-.25),(-.75,-.05),(-.7,.3),(-1.15,.42),(-1.45,.3)],.03,(0,-.01,1.6),land)
        ball((.05,)*3,(-.75,-.04,1.45),AMBER)
    def cloud():
        for i in range(60):
            a=i*.42; r=.04+i*.0115; ball((.05+.09*(i/60),.015,.045+.06*(i/60)),(.65+r*math.cos(a),-.05,1.85+r*math.sin(a)*.8),storm,sub=2)
    still(grp('map',(0,0,0),flat)); c=grp('storm',(.65,-.05,1.85),cloud); still(c)
    turn(c,'swirl',5,(0,-1,0))
    still(grp('stand',(0,0,0),lambda:(cyl(.45,.12,(0,0,.06),IRON),cyl(.12,.5,(0,0,.3),BRASS))))

ASSETS={'lq-mech-bird':mech_bird,'lq-pip':pip,'lq-lightkeeper-dark':lightkeeper_dark,'lq-guard':guard,'lq-lighthouse-door':lighthouse_door,'lq-vault-door':vault_door,
 'lq-gear-bridge':gear_bridge,'lq-big-gear':big_gear,'lq-vale-machine':vale_machine,'lq-crystal-heart':crystal_heart,'lq-crystal-dark':crystal_dark,'lq-crystal-healed':crystal_healed,
 'lq-lever':lever,'lq-drop-gate':drop_gate,'lq-metal-arm':metal_arm,'lq-rotor':rotor,'lq-platform':platform,'lq-gull':gull,'lq-clock-tower':clock_tower,'lq-pipes':pipes,
 'lq-loose-pipe':loose_pipe,'lq-balcony':balcony,'lq-tower-room':tower_room,'lq-cavern':cavern,'lq-vent':vent,'lq-holo-map':holo_map}
args=sys.argv[sys.argv.index('--')+1:]; only=args[1:]
for name,fn in ASSETS.items():
    if only and name not in only: continue
    random.seed(7); bpy.ops.wm.read_factory_settings(use_empty=True); mats(); fn()
    dg=bpy.context.evaluated_depsgraph_get()
    for o in [o for o in bpy.context.scene.objects if o.type=='MESH']:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
    groups={}
    for o in bpy.context.scene.objects:
        if o.type=='MESH': groups.setdefault((o.parent.name if o.parent else '',o.data.materials[0].name),[]).append(o)
    for key,os_ in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in os_: o.select_set(True)
        bpy.context.view_layer.objects.active=os_[0]
        if len(os_)>1: bpy.ops.object.join()
    bpy.context.scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb',export_format='GLB',export_image_format='JPEG',export_yup=True,
        export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_image_quality=80)
    print('OK',name,os.path.getsize(f'{OUT}/{name}.glb')//1024,'KB',flush=True)
