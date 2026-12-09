import json,struct,glob,os
def embed(path, tex):
    d=open(path,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l]); rest=d[20+l:]
    bl=struct.unpack('<I',rest[0:4])[0] if rest else 0; binb=bytearray(rest[8:8+bl]) if rest else bytearray(); ch=False
    for im in j.get('images',[]):
        if 'uri' in im and not im['uri'].startswith('data:'):
            data=open(tex,'rb').read()
            while len(binb)%4: binb.append(0)
            off=len(binb); binb+=data
            j.setdefault('bufferViews',[]).append(dict(buffer=0,byteOffset=off,byteLength=len(data)))
            im['bufferView']=len(j['bufferViews'])-1; im['mimeType']='image/png'; del im['uri']; ch=True
    if not ch: return False
    while len(binb)%4: binb.append(0)
    if j.get('buffers'): j['buffers'][0]['byteLength']=len(binb)
    else: j['buffers']=[dict(byteLength=len(binb))]
    nj=json.dumps(j,separators=(',',':')).encode(); nj+=b' '*((4-len(nj)%4)%4)
    out=bytearray(b'glTF')+struct.pack('<II',2,0)+struct.pack('<I',len(nj))+b'JSON'+nj+struct.pack('<I',len(binb))+b'BIN\x00'+binb
    out[8:12]=struct.pack('<I',len(out)); open(path,'wb').write(out); return True
T={'city':'Starter-Kit-City-Builder','race':'Starter-Kit-Racing','play':'Starter-Kit-3D-Platformer'}
n=0
for f in glob.glob('kit/props/*.glb'):
    pre=os.path.basename(f).split('-')[0]; n+=embed(f,f'src-assets/{T[pre]}/models/Textures/colormap.png')
print('embedded',n)
