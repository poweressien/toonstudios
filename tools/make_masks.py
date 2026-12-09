# For each avatar: build recolour masks (PNG, RGB) for its body and head textures so ToonStudio can
# change skin tone, hair colour and clothing fabric at runtime.
#  body mask : R = upper-body clothing, G = lower-body clothing, B = skin
#  head mask : R = hair, G = face skin, B = beard/stubble
import json, struct, sys, os, glob, numpy as np
from PIL import Image, ImageDraw, ImageFilter
import colorsys
K='kit'; S=1024
def load(p):
    d=open(p,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l]); off=20+l
    bl=struct.unpack('<I',d[off:off+4])[0]; bin_=d[off+8:off+8+bl]; return j,bin_
CT={5126:('<f4',4),5123:('<u2',2),5125:('<u4',4),5121:('u1',1)}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def acc(j,b,i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; dt,sz=CT[a['componentType']]; n=NC[a['type']]
    st=bv.get('byteStride',sz*n); o=bv.get('byteOffset',0)+a.get('byteOffset',0)
    arr=np.ndarray((a['count'],n),dtype=dt,buffer=b,offset=o,strides=(st,sz)) 
    return arr.astype(np.float64) if dt=='<f4' else arr.astype(np.int64)
def hsv(img):  # img float 0..1 HxWx3
    mx=img.max(2); mn=img.min(2); d=mx-mn+1e-9
    r,g,b=img[...,0],img[...,1],img[...,2]
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    s=d/(mx+1e-9); return h,s,mx
REF={}
def skinmask(img,ref=None):
    h,s,v=hsv(img); ref=ref or REF['ref']
    dh=np.abs((h-ref[0]+180)%360-180)
    return (dh<17)&(np.abs(s-ref[1])<0.2)&(v>0.12)
def label_image(pos,uv,idx,fn):
    im=Image.new('L',(S,S),0); dr=ImageDraw.Draw(im)
    for t in idx.reshape(-1,3):
        c=pos[t].mean(0); lab=fn(c)
        if lab: dr.polygon([(uv[k][0]*S,uv[k][1]*S) for k in t],fill=lab)
    return np.array(im)
def run(av):
    src=av['source'].split('Assets/Avatars/')[1]; base=f'rb/Assets/Avatars/{src}/Textures/'
    j,b=load('avatars_raw/'+os.path.basename(av['file']))
    mesh=j['meshes'][0]; prims={}
    for p in mesh['primitives']:
        nm=j['materials'][p['material']]['name']; kind='opacity' if nm.endswith('opacity') else 'head' if nm.endswith('head') else 'body' if nm.endswith('body') else None
        if kind is None: continue
        prims[kind]=(acc(j,b,p['attributes']['POSITION']),acc(j,b,p['attributes']['TEXCOORD_0']),acc(j,b,p['indices']).reshape(-1))
    allpos=np.vstack([p[0] for p in prims.values()]); H=allpos[:,1].max()-allpos[:,1].min(); y0=allpos[:,1].min(); y1=allpos[:,1].max()
    out={}
    # ---- head
    ht=[f for f in glob.glob(base+'*head*color*')][0]
    img=np.asarray(Image.open(ht).convert('RGB').resize((S,S),Image.BILINEAR)).astype(np.float64)/255
    pos,uv,idx=prims['head']; hy0=pos[:,1].min(); hy1=pos[:,1].max(); hh=hy1-hy0; zc=pos[:,2].mean()
    # head prim vertical extent: eyes ~ 55% up, hair above ~ 78% (front) or anywhere behind the head centre
    def hl(c):
        r=(c[1]-hy0)/hh
        if r>0.80: return 1
        if c[2]<zc-0.02 and r>0.35: return 1
        if r<0.33: return 3
        return 2
    lab=label_image(pos,uv,idx,hl); h,s,v=hsv(img)
    face=(lab==2)&(s>0.1)&(s<0.8)&(v>0.15)&(((h<50)|(h>340)))
    ys,xs=np.nonzero(face); ctr=(np.abs(xs-xs.mean())<S*0.12)&(np.abs(ys-np.percentile(ys,50))<S*0.1)
    hh_=h[ys[ctr],xs[ctr]]; hh_=np.where(hh_>180,hh_-360,hh_)
    REF['ref']=(float(np.median(hh_))%360,float(np.median(s[ys[ctr],xs[ctr]]))); out['ref']=REF['ref']
    sk=skinmask(img)
    hm=np.zeros((S,S,3),np.uint8)
    hm[...,0]=((lab==1)&~(sk&(v>0.35)))*255; hm[...,1]=(((lab==2)|(lab==3))&sk)*255
    hm[...,2]=((lab==3)&~sk&(v<0.4))*255
    Image.fromarray(hm).save(f'{K}/wardrobe/{av["id"]}_head_mask.png',optimize=True)
    # ---- body
    bt=[f for f in glob.glob(base+'*body*color*')][0]
    img=np.asarray(Image.open(bt).convert('RGB').resize((S,S),Image.BILINEAR)).astype(np.float64)/255
    pos,uv,idx=prims['body']; uv=uv.copy(); uv[:,1]=1-uv[:,1] if uv[:,1].min()>=0 else uv[:,1]
    # glTF uv origin is top-left already; texture rows go top->bottom
    uv=prims['body'][1]
    lab=label_image(pos,uv,idx,lambda c: 1 if (c[1]-y0)/H>0.50 else 2)
    sk=skinmask(img); cov=lab>0
    sk=np.array(Image.fromarray((sk*255).astype(np.uint8)).filter(ImageFilter.MedianFilter(15)))>127
    mx=np.abs(pos[:,0]).max()
    legfrac=(sk&(lab==2)).sum()/max(1,(lab==2).sum())
    def zone(c):
        r=(c[1]-y0)/H
        if r>0.80: return 255          # neck / face area
        if abs(c[0])>0.45*mx and r>0.40: return 255  # arms and hands
        if r<0.07: return 255          # feet
        return 255 if legfrac>0.25 else 0
    zn=label_image(pos,uv,idx,zone)>0
    sk=sk&zn
    m=np.zeros((S,S,3),np.uint8)
    m[...,0]=((lab==1)&~sk)*255; m[...,1]=((lab==2)&~sk)*255; m[...,2]=(cov&sk)*255
    Image.fromarray(m).save(f'{K}/wardrobe/{av["id"]}_body_mask.png',optimize=True)
    out['body_src']=os.path.basename(bt)
    out['has_opacity']='opacity' in prims
    return out
if __name__=='__main__':
    cat=json.load(open(f'{K}/catalog.json')); only=sys.argv[1:] 
    for a in cat['avatars']:
        if only and a['id'] not in only: continue
        try: print(a['id'],run(a),flush=True)
        except Exception as e: print('FAIL',a['id'],repr(e)[:80],flush=True)
