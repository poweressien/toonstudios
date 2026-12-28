import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {MeshoptDecoder} from 'meshoptimizer';import {dequantize,textureCompress} from '@gltf-transform/functions';import sharp from 'sharp';
await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
for(const id of ['male_adult_04','male_adult_12']){const d=await io.read(`../../site/avatars/${id}.glb`);await d.transform(dequantize(),textureCompress({encoder:sharp,targetFormat:'png'}));
 for(const e of d.getRoot().listExtensionsUsed())if(/meshopt|quantization|webp/.test(e.extensionName))e.dispose();await io.write(`${id}.glb`,d)}
