#!/bin/bash
# usage: sheet.sh film.json outname scene "t1,t2,t3,t4"
F=$1; N=$2; S=$3; T=$4
timeout 170 node shot.mjs $F /tmp/$N $T $S 2>&1 | grep -i "pageerror\|warnings" | head -3
python3 - "$N" "$T" <<'PY'
import sys
from PIL import Image
n,t=sys.argv[1],sys.argv[2].split(',')
ims=[Image.open("/tmp/%s_%s.png" % (n, ("%g" % float(x)).replace(".","_"))) for x in t]
w,h=ims[0].size; cols=2 if len(ims)>2 else len(ims); rows=(len(ims)+cols-1)//cols
s=Image.new('RGB',(w*cols,h*rows))
for i,im in enumerate(ims): s.paste(im,((i%cols)*w,(i//cols)*h))
s.save(f"/tmp/{n}_sheet.png"); print('sheet',s.size)
PY
