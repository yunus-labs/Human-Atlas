import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gzipSync, gunzipSync} from "node:zlib";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {fetchModel} from "../src/modelLoading.ts";
import type {Catalog} from "../src/types.ts";

test("compressed anatomy restores exact bytes and caches immutable download data",async()=>{
  const original=globalThis.fetch;
  const data=fs.readFileSync("public/models/overview/chunks/skeleton.glb");
  let requests=0;
  globalThis.fetch=async()=>{requests++;return new Response(gzipSync(data));};
  try {
    const first=await fetchModel("/verify-cache.glb",new AbortController().signal);
    assert.deepEqual(Buffer.from(first),data);
    new Uint8Array(first).fill(0);
    assert.deepEqual(Buffer.from(await fetchModel("/verify-cache.glb",new AbortController().signal)),data);
    assert.equal(requests,1);
  } finally {globalThis.fetch=original;}
});
test("missing or damaged compressed files fall back to original and abort stops requests",async()=>{
  const original=globalThis.fetch;
  try {
    for(const corrupt of [false,true]) {
      const requested:string[]=[];
      globalThis.fetch=async(url)=>{
        requested.push(String(url));
        return String(url).endsWith(".gz") ? corrupt ? new Response("bad") : new Response(null,{status:404}) : new Response("original");
      };
      const data=await fetchModel("/fallback-"+corrupt+".glb",new AbortController().signal);
      assert.equal(new TextDecoder().decode(data),"original");
      assert.equal(requested.length,2);
    }
    let calls=0;
    globalThis.fetch=async()=>{calls++;throw Error("Unexpected request");};
    const controller=new AbortController();controller.abort();
    await assert.rejects(fetchModel("/aborted.glb",controller.signal));
    assert.equal(calls,0);
  } finally {globalThis.fetch=original;}
});
test("all compressed overview assets decode losslessly, and male overview retains all 1140 IDs",async()=>{
  for(const name of ["catalog","female-atlas"]) {
    const catalog:Catalog=JSON.parse(fs.readFileSync("public/models/"+name+".json","utf8"));
    const names:string[]=[];
    for(const chunk of catalog.chunks) {
      for(const prefix of ["/models/overview/"]) {
        const filename="public"+chunk.url.replace("/models/",prefix);
        assert.deepEqual(gunzipSync(fs.readFileSync(filename+".gz")),fs.readFileSync(filename));
      }
      if(name==="catalog") {
        const bytes=fs.readFileSync("public"+chunk.url.replace("/models/","/models/overview/"));
        const g=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
        const ids:string[]=[];
        g.scene.traverse((o:any)=>{
          if(!o.isMesh)return;
          assert.ok(o.geometry.index.count>0);
          assert.ok(o.geometry.index.array.every((i:number)=>i<o.geometry.attributes.position.count));
          ids.push(o.name);
        });
        assert.deepEqual(ids.sort(),[...chunk.meshIds].sort());
        names.push(...ids);
      }
    }
    if(name==="catalog")assert.equal(new Set(names).size,1140);
  }
});
