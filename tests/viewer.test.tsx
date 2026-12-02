import fs from "node:fs";
import { render, waitFor, cleanup } from "@testing-library/react";
import { vi, it, expect, afterEach } from "vitest";
import { Mesh, type Scene } from "three";
import Viewer, { type ViewerProps } from "../src/Viewer";
import type { Catalog } from "../src/types";

// Capture the real loader, materials, transforms and visibility at the draw boundary.
const capture = vi.hoisted(() => ({ scene: null as Scene|null }));
vi.mock("three", async (original) => ({
  ...await original<typeof import("three")>(),
  WebGLRenderer: class {
    domElement=document.createElement("canvas");
    info={render:{calls:0},memory:{geometries:0}};
    setPixelRatio() {} setSize() {} dispose() {}
    render(scene:Scene) { capture.scene=scene; }
  },
  PMREMGenerator: class { fromScene(){return {texture:null,dispose(){}};} dispose(){} }
}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();capture.scene=null;});
it("returns to skin only after full expansion, with the selected original mesh available for inspection",async()=>{
  const catalog:Catalog=JSON.parse(fs.readFileSync("public/models/female-atlas.json","utf8"));
  const skin=catalog.structures.find(s=>s.synonyms.includes("VH_F_skin"))!;
  const bone=catalog.structures.find(s=>s.name==="Left femur" && s.study==="Whole-body skeleton")!;
  const chunks=catalog.chunks.filter(c=>[skin,bone].some(s=>s.meshIds.some(id=>c.meshIds.includes(id))));
  const ids=new Set(chunks.flatMap(c=>c.meshIds));
  const props:ViewerProps={catalog:{...catalog,chunks,components:catalog.components.filter(c=>ids.has(c.id)),
    structures:catalog.structures.filter(s=>s.meshIds.some(id=>ids.has(id)))},
    hidden:[],selected:[],active:null,explode:0,mode:"piece",view:{name:"front",seq:0},
    clip:{plane:"none",offset:0,flip:false},retry:0,onSelect:vi.fn(),onHover:vi.fn(),
    onStatus:vi.fn(),onProgress:vi.fn(),onStats:vi.fn()};
  vi.stubGlobal("ResizeObserver",class {observe(){} disconnect(){}});
  vi.stubGlobal("fetch",async(url:string)=>{
    const data=fs.readFileSync("public"+new URL(url,"https://example.org/human-atlas/").pathname.replace("/human-atlas",""));
    // Copy into the DOM realm for GLTFLoader's ArrayBuffer check.
    return {ok:true,arrayBuffer:async()=>new Uint8Array(data).buffer};
  });
  const app=render(<Viewer {...props}/>);
  const visible=()=>{
    const result:Mesh[]=[];
    capture.scene?.traverseVisible(o=>{if(o instanceof Mesh && o.userData.component)result.push(o);});
    return result;
  };
  await waitFor(()=>expect(visible().map(o=>o.name)).toEqual(skin.meshIds));
  app.rerender(<Viewer {...props} explode={100} selected={[bone.id]}/>);
  await waitFor(()=>{
    const detail=visible().find(o=>o.name===bone.meshIds[0]);
    expect(detail?.userData.fullGeometry).toBeTruthy();
    expect(detail?.geometry).toBe(detail?.userData.fullGeometry);
    expect(visible()).toHaveLength(ids.size);
  },{timeout:6000});
  app.rerender(<Viewer {...props}/>);
  await waitFor(()=>expect(visible().map(o=>o.name)).toEqual(skin.meshIds));
});

it.each([true, false])("loads 1226 female internal pieces on mobile with bundle unavailable=%s, bounded detail and surface restoration",async(bundleUnavailable)=>{
  vi.stubGlobal("innerWidth",390);
  const catalog:Catalog=JSON.parse(fs.readFileSync("public/models/female-atlas.json","utf8"));
  const skin=catalog.structures.find(s=>s.synonyms.includes("VH_F_skin"))!;
  const bone=catalog.structures.find(s=>s.name==="Left femur" && s.study==="Whole-body skeleton")!;
  const chunks=catalog.chunks;
  const ids=new Set(chunks.flatMap(c=>c.meshIds));
  const props:ViewerProps={catalog:{...catalog,chunks,components:catalog.components.filter(c=>ids.has(c.id)),
    structures:catalog.structures.filter(s=>s.meshIds.some(id=>ids.has(id)))},
    hidden:[skin.id],selected:[],active:null,explode:0,mode:"piece",view:{name:"front",seq:0},
    clip:{plane:"none",offset:0,flip:false},retry:0,onSelect:vi.fn(),onHover:vi.fn(),
    onStatus:vi.fn(),onProgress:vi.fn(),onStats:vi.fn()};
  vi.stubGlobal("ResizeObserver",class {observe(){} disconnect(){}});
  vi.stubGlobal("fetch",async(url:string)=>{
    if (bundleUnavailable && url.includes("/female-loading/bundle-0.glb")) return {ok:false,status:404};
    const data=fs.readFileSync("public"+new URL(url,"https://example.org/human-atlas/").pathname.replace("/human-atlas",""));
    // Copy into the DOM realm for GLTFLoader's ArrayBuffer check.
    return {ok:true,arrayBuffer:async()=>new Uint8Array(data).buffer};
  });
  const app=render(<Viewer {...props}/>);
  const visible=()=>{
    const result:Mesh[]=[];
    capture.scene?.traverseVisible(o=>{if(o instanceof Mesh && o.userData.component)result.push(o);});
    return result;
  };
  await waitFor(()=>expect(new Set(visible().map(o=>o.name))).toEqual(new Set([...ids].filter(id=>!skin.meshIds.includes(id)))),{timeout:15000});
  expect(visible().every(m => !m.userData.fullGeometry)).toBe(true);
  expect(visible().every(m => !Array.isArray(m.material) && m.material.type === "MeshStandardMaterial")).toBe(true);
  app.rerender(<Viewer {...props} explode={100} selected={[bone.id]}/>);
  await waitFor(()=>{
    const detail=visible().find(o=>o.name===bone.meshIds[0]);
    expect(detail?.userData.fullGeometry).toBeTruthy();
    expect(detail?.geometry).toBe(detail?.userData.fullGeometry);
    expect(visible()).toHaveLength(ids.size-1);
  },{timeout:15000});
  const detailedMesh = visible().find(m => m.name === bone.meshIds[0])!;
  const disposeDetail = vi.spyOn(detailedMesh.userData.fullGeometry, "dispose");
  app.rerender(<Viewer {...props}/>);
  await waitFor(() => expect(detailedMesh.userData.fullGeometry).toBeUndefined());
  expect(disposeDetail).toHaveBeenCalledOnce();
  app.rerender(<Viewer {...props} hidden={[]}/>);
  await waitFor(()=>expect(visible().map(o=>o.name)).toEqual(skin.meshIds));
  app.rerender(<Viewer {...props}/>);
  await waitFor(()=>expect(visible()).toHaveLength(1226));
},25000);
for (const file of ["catalog", "female-atlas"]) {
  it(file + " uses selected full geometry despite another visible group's failure", async () => {
    const catalog: Catalog = JSON.parse(fs.readFileSync("public/models/" + file + ".json", "utf8"));
    const chunks = catalog.chunks.slice(0, 2);
    const missing = { ...chunks[0], url: "/models/chunks/unavailable-test.glb" };
    chunks[0] = missing;
    const available = chunks[1];
    const selected = catalog.components.find(c => c.id === available.meshIds[0])!;
    const props: ViewerProps = {
      catalog: { ...catalog, chunks, overviewBundles: undefined }, selected: [selected.structureId],
      hidden: catalog.structures.filter(s => s.synonyms.includes("VH_F_skin")).map(s => s.id), active: selected.structureId, explode: 0, mode: "piece", view: {name: "front", seq: 0},
      clip: {plane: "none", offset: 0, flip: false}, retry: 0, onSelect: vi.fn(), onHover: vi.fn(),
      onStatus: vi.fn(), onProgress: vi.fn(), onStats: vi.fn()
    };
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes(missing.url.split("/").pop()!)) return {ok: false, status: 404};
      const path = new URL(url, "https://example.org/").pathname;
      const data = fs.readFileSync("public" + path);
      return {ok: true, arrayBuffer: async () => new Uint8Array(data).buffer};
    });
    render(<Viewer {...props}/>);
    await waitFor(() => {
      expect(props.onStatus).toHaveBeenCalledWith(expect.stringContaining("Failed systems"));
      let mesh: Mesh | undefined;
      capture.scene?.traverseVisible(o => { if (o instanceof Mesh && o.name === selected.id) mesh = o; });
      expect(mesh?.userData.fullGeometry).toBeTruthy();
      expect(mesh?.geometry).toBe(mesh?.userData.fullGeometry);
    }, {timeout: 12000});
  }, 15000);
}
