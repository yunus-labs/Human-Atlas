// Generate view-distance meshes. Source GLBs remain authoritative for close inspection.
import fs from "node:fs";
import path from "node:path";
import { MeshoptSimplifier } from "meshoptimizer";
await MeshoptSimplifier.ready;
const registry = process.argv[2] || "female-atlas";
if (!["catalog","female-atlas"].includes(registry)) throw Error("Unknown registry");
const catalog = JSON.parse(fs.readFileSync("public/models/"+registry+".json", "utf8"));
let originalBytes=0, overviewBytes=0, triangles=0, overviewTriangles=0;
for (const chunk of catalog.chunks) {
  const source = fs.readFileSync("public"+chunk.url);
  const length = source.readUInt32LE(12);
  const gltf = JSON.parse(source.subarray(20,20+length));
  const bin = source.subarray(28+length);
  const buffers=[];
  let offset=0;
  function read(id, Type, width) {
    const a=gltf.accessors[id], v=gltf.bufferViews[a.bufferView];
    if (v.byteStride || a.byteOffset || a.sparse) throw Error("Unsupported accessor layout");
    return new Type(bin.buffer, bin.byteOffset+(v.byteOffset||0), a.count*width);
  }
  function replace(id, values, width) {
    const a=gltf.accessors[id], v=gltf.bufferViews[a.bufferView];
    a.count=values.length/width;
    v.byteOffset=offset;
    v.byteLength=values.byteLength;
    buffers.push(Buffer.from(values.buffer,values.byteOffset,values.byteLength));
    offset+=values.byteLength;
    if(a.min || a.max) {
      a.min=Array(width).fill(Infinity);a.max=Array(width).fill(-Infinity);
      values.forEach((n,i)=>{const k=i%width;a.min[k]=Math.min(a.min[k],n);a.max[k]=Math.max(a.max[k],n);});
    }
  }
  for (const mesh of gltf.meshes) for(const p of mesh.primitives) {
    const pos=read(p.attributes.POSITION,Float32Array,3), norm=read(p.attributes.NORMAL,Float32Array,3);
    const indices=read(p.indices,Uint32Array,1);
    const target=Math.max(96,Math.floor(indices.length*0.18/3)*3);
    const reduced=target<indices.length ? MeshoptSimplifier.simplify(indices,pos,3,target,0.008)[0] : indices.slice();
    if (!reduced.length) throw Error("Empty overview geometry");
    const [map,count]=MeshoptSimplifier.compactMesh(reduced);
    const vertices=new Float32Array(count*3), normals=new Float32Array(count*3);
    map.forEach((dest,i)=>{if(dest<count){vertices.set(pos.subarray(i*3,i*3+3),dest*3);normals.set(norm.subarray(i*3,i*3+3),dest*3);}});
    replace(p.attributes.POSITION,vertices,3);replace(p.attributes.NORMAL,normals,3);replace(p.indices,reduced,1);
    triangles+=indices.length/3;overviewTriangles+=reduced.length/3;
  }
  gltf.buffers[0].byteLength=offset;
  const json=Buffer.from(JSON.stringify(gltf));
  const padded=Math.ceil(json.length/4)*4;
  const out=Buffer.alloc(28+padded+offset);
  out.write("glTF");out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);
  out.writeUInt32LE(padded,12);out.write("JSON",16);out.fill(32,20,20+padded);
  json.copy(out,20);out.writeUInt32LE(offset,20+padded);out.writeUInt32LE(0x004e4942,24+padded);
  Buffer.concat(buffers).copy(out,28+padded);
  const file="public"+chunk.url.replace("/models/","/models/overview/");
  fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,out);
  originalBytes+=source.length;overviewBytes+=out.length;
}
console.log({originalBytes,overviewBytes,triangles,overviewTriangles});
