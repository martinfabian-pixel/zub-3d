import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

// Build only drawing indices. Positions, UVs, tangents, textures and normals
// already reside in the live arch, including its individually mirrored teeth.
async function load(path) {
  const file = await readFile(new URL('../public/'+path,import.meta.url));
  const jsonEnd = 20 + file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8',20,jsonEnd));
  function values(i) {
    const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView];
    assert.ok(!v.byteStride && !a.sparse,'Expected packed GLB accessors');
    const Type = {5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new Type(file.buffer,file.byteOffset+jsonEnd+8+(v.byteOffset||0)+(a.byteOffset||0),
      a.count*({SCALAR:1,VEC2:2,VEC3:3}[a.type]));
  }
  return gltf.meshes.map(({name,primitives:[p]}) => ({
    fdi:Number(name.slice(4)), position:values(p.attributes.POSITION), normal:values(p.attributes.NORMAL),
    uv:values(p.attributes.TEXCOORD_0), indices:values(p.indices),
  }));
}

await MeshoptSimplifier.ready;
for (const compact of [true,false]) {
  const suffix = compact ? '-mobile' : '';
  const [atlas,[upper],[lower]] = await Promise.all([
    load('dentition-assets/dentition'+suffix+'.glb'),load('prototype-assets/molar'+suffix+'.glb'),
    load('dentition-assets/hero-36'+suffix+'.glb'),
  ]);
  const records = [];
  let triangles = 0;
  for (const tooth of [...atlas.filter(t=>t.fdi!==36), {...upper,fdi:26}, {...lower,fdi:36}]) {
    const {position,normal,uv,indices,fdi} = tooth;
    const vertices = position.length/3, attributes = new Float32Array(vertices*5);
    for (let i=0;i<vertices;i++) {
      attributes.set(normal.subarray(i*3,i*3+3),i*5);
      attributes.set(uv.subarray(i*2,i*2+2),i*5+3);
    }
    // Keep fine silhouette changes and UV seams; preserve more area on the
    // multi-rooted molars and on the larger desktop compositions.
    const target = (fdi%10>5 ? 2200 : 1350) * (compact ? 1 : 2);
    const [reduced] = MeshoptSimplifier.simplifyWithAttributes(indices,position,3,attributes,5,
      [.09,.09,.09,.15,.15],null,target*3,.009);
    const typed = vertices>65535 ? new Uint32Array(reduced) : new Uint16Array(reduced);
    records.push(Buffer.from(new Uint32Array([fdi,vertices,indices.length,typed.length]).buffer),
      Buffer.from(typed.buffer));
    if (typed.byteLength%4) records.push(Buffer.alloc(4-typed.byteLength%4));
    triangles += typed.length/3;
  }
  const file = Buffer.concat(records);
  const variant = compact ? 'compact' : 'desktop';
  await writeFile(new URL('../src/clinic/flight-'+variant+'.bin',import.meta.url),file);
  console.log(variant,triangles,'triangles in 14 unique teeth;',file.length,'bytes');
}
