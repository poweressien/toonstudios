# Bakes Quaternius Universal Animation Library (CC0) into source/src/ual.json: world-space rotation deltas per bone.
# usage: python3 tools/bake_ual.py path/to/AnimationLibrary_Godot_Standard.gltf
import json,struct,sys,os,math
p=sys.argv[1]; j=json.load(open(p)); d=os.path.dirname(p)
buf=open(os.path.join(d,j['buffers'][0]['uri']),'rb').read()
def acc(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; n={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]
    o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',4*n)
    return [struct.unpack_from('<%df'%n,buf,o+k*st) for k in range(a['count'])]
N=j['nodes']; parent={c:i for i,n in enumerate(N) for c in n.get('children',[])}
def mul(a,b):
    ax,ay,az,aw=a; bx,by,bz,bw=b
    return (aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz)
def inv(q): return (-q[0],-q[1],-q[2],q[3])
def rot(q,v): return mul(mul(q,(*v,0)),inv(q))[:3]
def pose(tr,t):
    cache={}
    def w(i):
        if i not in cache:
            n=N[i]; r=list(n.get('rotation',(0,0,0,1))); x=list(n.get('translation',(0,0,0)))
            for path,dst in (('rotation',r),('translation',x)):
                k=tr.get((i,path))
                if k:
                    T,V=k; h=0
                    while h<len(T)-1 and T[h+1]<=t: h+=1
                    dst[:]=V[h]
            if i in parent:
                pq,px=w(parent[i]); o=rot(pq,x); cache[i]=(mul(pq,tuple(r)),tuple(px[c]+o[c] for c in range(3)))
            else: cache[i]=(tuple(r),tuple(x))
        return cache[i]
    return w
def tracks(a):
    out={}
    for c in a['channels']:
        s=a['samplers'][c['sampler']]; T=[x[0] for x in acc(s['input'])]; V=acc(s['output'])
        if s.get('interpolation')=='CUBICSPLINE': V=V[1::3]
        out[(c['target']['node'],c['target']['path'])]=(T,V)
    return out
ids={n.get('name'):i for i,n in enumerate(N)}
M=[('pelvis','DEF-hips',None),('spine','DEF-spine.001','DEF-spine.002'),('sp1','DEF-spine.002','DEF-spine.003'),('sp2','DEF-spine.003','DEF-neck'),('neck','DEF-neck','DEF-head'),('head','DEF-head',None)]
for s,S in (('l','L'),('r','R')):
    M+=[(s+'u','DEF-upper_arm.'+S,'DEF-forearm.'+S),(s+'f','DEF-forearm.'+S,'DEF-hand.'+S),(s+'h','DEF-hand.'+S,None),(s+'t','DEF-thigh.'+S,'DEF-shin.'+S),(s+'c','DEF-shin.'+S,'DEF-foot.'+S),(s+'o','DEF-foot.'+S,None)]
anims={a['name']:a for a in j['animations']}
rest=pose(tracks(anims['A_TPose']),0); hip=ids['DEF-hips']; hy=rest(hip)[1][1]
def unit(v):
    l=math.sqrt(sum(c*c for c in v)) or 1; return [round(c/l,4) for c in v]
out={'bones':[m[0] for m in M],'dirs':[unit([rest(ids[c])[1][k]-rest(ids[n])[1][k] for k in range(3)]) if c else None for _,n,c in M],'clips':{}}
for name,a in anims.items():
    if name=='A_TPose': continue
    tr=tracks(a); dur=max(T[-1] for T,_ in tr.values()); n=max(2,round(dur*15)+1); Q=[]; Y=[]
    for f in range(n):
        w=pose(tr,dur*f/(n-1))
        for _,b,_c in M: Q+=[round(x,3) for x in mul(w(ids[b])[0],inv(rest(ids[b])[0]))]
        Y.append(round((w(hip)[1][1]-hy)/hy,3))
    out['clips'][name]={'dur':round(dur,3),'q':Q,'y':Y}
json.dump(out,open('source/src/ual.json','w'),separators=(',',':'))
print(len(out['clips']),'clips', os.path.getsize('source/src/ual.json')//1024,'KB')
