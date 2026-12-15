import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'node:fs';
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(process.argv[2]);
const prim = doc.getRoot().listNodes().find(n => n.getName() === 'body').getMesh().listPrimitives()[0], mat = prim.getMaterial(), tex = mat.getBaseColorTexture();
console.log('mime', tex.getMimeType(), 'size', tex.getSize(), 'factor', mat.getBaseColorFactor(), 'texcoord', mat.getBaseColorTextureInfo().getTexCoord(), 'wrap', mat.getBaseColorTextureInfo().getWrapS());
fs.writeFileSync(process.argv[3], tex.getImage());
