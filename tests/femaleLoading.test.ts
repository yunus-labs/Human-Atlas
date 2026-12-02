import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {anatomyLoadJobs} from '../src/femaleLoading';
import {validateCatalog, pieceLayout, displacement} from '../src/core';
import type {Catalog} from '../src/types';
const female:Catalog=JSON.parse(fs.readFileSync('public/models/female-atlas.json','utf8'));
const male:Catalog=JSON.parse(fs.readFileSync('public/models/catalog.json','utf8'));
function geometry(url:string) {
 const b=fs.readFileSync('public'+url),n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n).toString());
 return new Map(g.nodes.map((node:any)=>{
  const p=g.meshes[node.mesh].primitives[0];
  const values=[p.attributes.POSITION,p.attributes.NORMAL,p.indices].map(id=>{
   const a=g.accessors[id],v=g.bufferViews[a.bufferView];
   return {count:a.count,type:a.type,componentType:a.componentType,bytes:b.subarray(28+n+(v.byteOffset||0),28+n+(v.byteOffset||0)+v.byteLength)};
  });return [node.name,values];
 }));
}
test('female bundles retain every original overview vertex, normal, index and mesh ID',()=>{
 assert.deepEqual(validateCatalog(female),[]);
 const jobs=anatomyLoadJobs(female);assert.equal(jobs.length,18);assert.equal(female.chunks.length,130);
 const all=new Set<string>();
 for(const job of jobs){
  assert.deepEqual(gunzipSync(fs.readFileSync('public'+job.url+'.gz')),fs.readFileSync('public'+job.url));
  const packed=geometry(job.url);
  for(const url of job.sourceUrls!) for(const [id,values] of geometry(url.replace('/models/','/models/overview/'))){
   assert.deepEqual(packed.get(id),values,`${id}: changed geometry`);assert.ok(!all.has(id as string));all.add(id as string);
  }
 }
 assert.equal(all.size,1227);
});
test('male path unchanged and incomplete female bundle manifests safely fall back',()=>{
 assert.equal(anatomyLoadJobs(male),male.chunks);
 assert.equal(anatomyLoadJobs({...male,overviewBundles:female.overviewBundles}),male.chunks);
 const broken={...female,overviewBundles:female.overviewBundles!.slice(1)};
 assert.equal(anatomyLoadJobs(broken),broken.chunks);
});
test('all female pieces have reversible Every Piece targets on mobile and desktop',()=>{
 for(const aspect of [0.46,1.7]){
  const layout=pieceLayout(female,[],aspect);
  for(const c of female.components){
   const full=displacement(c,'piece',100,layout);
   assert.ok(full.every(Number.isFinite));assert.ok(displacement(c,'piece',0,layout).every(v=>v===0));
  }
 }
});
