import { fetchAsset } from "./core";

// Keep compressed downloads within a fixed budget across body switches.
const cache = new Map<string,ArrayBuffer>();
let cacheBytes=0;
const budget=16*1024*1024;

export async function fetchModel(url:string,signal:AbortSignal) {
  if (typeof DecompressionStream === "undefined") return fetchAsset(url,signal);
  signal.throwIfAborted();
  try {
    let packed=cache.get(url);
    if (!packed) {
      packed=await fetchAsset(url+".gz",signal);
      if(packed.byteLength<=budget) {
        const previous=cache.get(url);
        if(previous) { cacheBytes-=previous.byteLength; cache.delete(url); }
        while(cacheBytes+packed.byteLength>budget && cache.size) {
          const oldest=cache.keys().next().value!;
          cacheBytes-=cache.get(oldest)!.byteLength;
          cache.delete(oldest);
        }
        cache.set(url,packed);
        cacheBytes+=packed.byteLength;
      }
    } else {
      cache.delete(url);
      cache.set(url,packed);
    }
    // The deployed host may already have decoded a Content-Encoding response.
    const bytes=new Uint8Array(packed);
    if(bytes[0]===0x67 && bytes[1]===0x6c && bytes[2]===0x54 && bytes[3]===0x46)
      return packed.slice(0);
    const input=new ReadableStream<BufferSource>({
      start(controller) { controller.enqueue(bytes); controller.close(); }
    });
    const output=await new Response(input.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    signal.throwIfAborted();
    return new Uint8Array(output).slice().buffer;
  } catch (error) {
    if(signal.aborted) throw error;
    const bad=cache.get(url);
    if(bad) { cacheBytes-=bad.byteLength;cache.delete(url); }
    return fetchAsset(url,signal);
  }
}
