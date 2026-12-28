import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';import {meshopt,textureCompress,dedup,prune} from '@gltf-transform/functions';import sharp from 'sharp';import fs from 'fs';
await MeshoptDecoder.ready;await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
for(const f of fs.readdirSync('out')){const d=await io.read('out/'+f);
 if(/driver|passenger/.test(f)){for(const n of d.getRoot().listNodes()){if(n.getName()==='Bip01 Head')n.setScale([1.22,1.22,1.22]);if(/^Bip01 [LR] Hand$/.test(n.getName()))n.setScale([1.12,1.12,1.12])}
  await d.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024]}))}
 await d.transform(dedup(),meshopt({encoder:MeshoptEncoder,level:'medium'}));await io.write('out/'+f,d)}
