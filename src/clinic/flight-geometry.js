import { BufferAttribute, BufferGeometry } from 'three';

// Each record describes drawing indices for an already resident GLB surface.
// The two authored device variants have different vertex orders.
function records(buffer) {
  const result = new Map();
  for (let offset=0; offset<buffer.byteLength;) {
    const [fdi,vertices,sourceCount,count] = new Uint32Array(buffer,offset,4);
    const Type = vertices>65535 ? Uint32Array : Uint16Array;
    const indices = new Type(buffer,offset+16,count);
    result.set(fdi,{vertices,sourceCount,indices});
    offset += 16 + Math.ceil(indices.byteLength/4)*4;
  }
  return result;
}

export async function prepareFlightGeometry(teeth,compact,signal) {
  const url = compact ? new URL('./flight-compact.bin',import.meta.url) : new URL('./flight-desktop.bin',import.meta.url);
  const response = await fetch(url,{signal});
  if (!response.ok) return;
  const buffer = await response.arrayBuffer();
  if (signal?.aborted) return;
  const catalog = records(buffer);
  for (const tooth of teeth) {
    const { entry, mesh } = tooth.item, source = mesh.geometry;
    const record = catalog.get(entry.source);
    if (!record || source.attributes.position.count !== record.vertices || source.index.count !== record.sourceCount) continue;
    let indices = record.indices;
    if (entry.reflected) {
      indices = indices.slice();
      for (let i=0;i<indices.length;i+=3) {
        const second = indices[i+1]; indices[i+1] = indices[i+2]; indices[i+2] = second;
      }
    }
    const lod = new BufferGeometry();
    // Share GPU attributes and original bounds; only the index buffer changes.
    lod.attributes = source.attributes;
    lod.boundingBox = source.boundingBox; lod.boundingSphere = source.boundingSphere;
    lod.setIndex(new BufferAttribute(indices,1));
    tooth.flightGeometry = lod;
    source.addEventListener('dispose',() => lod.dispose());
  }
}
