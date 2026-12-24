import { NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco from 'draco3dgltf';
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import path from 'node:path';

const textures=path.resolve(import.meta.dirname,'../../src/textures');
const output=path.join(textures,'packed');
mkdirSync(output,{recursive:true});
const io=new NodeIO().registerExtensions([KHRDracoMeshCompression]).registerDependencies({
  'draco3d.encoder':await draco.createEncoderModule()
});
const doc=await io.read(path.join(textures,'architecture.glb'));
doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({
  encodeSpeed:4,decodeSpeed:6,quantizationBits:{POSITION:16,NORMAL:12,TEX_COORD:16}
});
await io.write(path.join(output,'architecture.glb'),doc);

// Basis expects block-aligned inputs. Flip the pixels before compression,
// since WebGL cannot flip compressed blocks when uploading a texture.
const exe=process.platform==='win32'?'basisu.exe':'basisu';
const basis=process.env.BASISU || path.join(import.meta.dirname,'node_modules/@gpu-tex-enc/basis/bin',process.platform+'-'+process.arch,exe);
const heights={linen:1024,cotton:1024,wool:1044,boucle:1268};
for(const name of ['Rug','daylight/ranges',...['plaster','oak','veneer','linen','cotton','wool','hide','boucle'].map(n=>'daylight/'+n+'-color')]){
  const id=path.basename(name);
  const height=heights[id.split('-')[0]];
  const args=['-ktx2','-mipmap','-y_flip','-q','220','-comp_level','2','-max_threads','4'];
  if(height) args.push('-resample','1024',String(height));
  execFileSync(basis,[...args,'-file',path.join(textures,name+'.jpg'),'-output_file',path.join(output,id+'.ktx2')]);
  console.log('Encoded',name);
}
