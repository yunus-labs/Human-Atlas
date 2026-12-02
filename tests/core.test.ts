import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Matrix4, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  initialState,
  reduce,
  search,
  selectedPieces,
  pieceLayout,
  displacement,
  validateCatalog,
  visibleChunks, renderHidden,
  members,
  orientations,
  fitDistance,
  layoutMode,
  fetchAsset,
} from "../src/core.ts";
import type { Catalog } from "../src/types.ts";
const c = JSON.parse(
  fs.readFileSync("public/models/catalog.json", "utf8"),
) as Catalog;
const a = c.structures.find((p) => p.name === "Left femur")!,
  b = c.structures.find((p) => p.name === "Right femur")!;
const f = { text: "", system: "", side: "", category: "" };
test("registry integrity, parent graph, references and complete chunk coverage", () =>
  assert.deepEqual(validateCatalog(c), []));
test("honest concept, entry and component counts", () => {
  assert.equal(c.counts.identifiedConcepts, 833);
  assert.equal(c.structures.length, 991);
  assert.equal(c.components.length, 1140);
  assert.equal(c.structures.filter((s) => s.metadataVerified).length, 23);
});
test("duplicate IDs detected", () => {
  const x = structuredClone(c);
  x.structures.push(x.structures[0]);
  assert.ok(validateCatalog(x).some((e) => e.startsWith("Duplicate")));
});
test("missing mesh references and orphan components detected", () => {
  const x = structuredClone(c);
  x.components[0].structureId = "missing";
  assert.ok(validateCatalog(x).some((e) => e.startsWith("Orphan")));
});
test("laterality conflicts detected", () => {
  const x = structuredClone(c);
  x.structures.find((p) => p.id === a.id)!.laterality = "right";
  assert.ok(validateCatalog(x).some((e) => e.includes("Laterality")));
});
test("single selection and add/remove selection", () => {
  let s = reduce(c, initialState(c), { type: "select", id: a.id });
  assert.deepEqual(s.selected, [a.id]);
  s = reduce(c, s, { type: "select", id: b.id, add: true });
  assert.equal(s.selected.length, 2);
  s = reduce(c, s, { type: "select", id: a.id, add: true });
  assert.deepEqual(s.selected, [b.id]);
  assert.equal(s.active, b.id);
});
test("clear selection retains visibility", () => {
  const s = reduce(c, initialState(c), { type: "select", id: a.id });
  const next = reduce(c, s, { type: "clear" });
  assert.equal(next.selected.length, 0);
  assert.deepEqual(next.hidden, s.hidden);
});
test("system visibility hides and reveals all concepts", () => {
  const ids = members(c, "Skeleton").map((x) => x.id);
  let s = reduce(c, initialState(c), { type: "toggle", ids });
  assert.ok(ids.every((id) => s.hidden.includes(id)));
  s = reduce(c, s, { type: "toggle", ids });
  assert.ok(ids.every((id) => !s.hidden.includes(id)));
});
test("cardiovascular aggregate includes all heart/artery/vein entries", () =>
  assert.ok(
    members(c, "Cardiovascular System").every((p) =>
      ["Heart", "Arteries", "Veins"].includes(p.system),
    ),
  ));
test("individual hide and reveal", () => {
  let s = reduce(c, initialState(c), { type: "hide", ids: [a.id] });
  assert.ok(s.hidden.includes(a.id));
  s = reduce(c, s, { type: "reveal", ids: [a.id] });
  assert.ok(!s.hidden.includes(a.id));
});
test("multi isolation and restoration preserve prior visibility", () => {
  const start = initialState(c);
  let s = reduce(c, start, { type: "isolate", ids: [a.id, b.id] });
  assert.equal(c.structures.length - s.hidden.length, 2);
  s = reduce(c, s, { type: "isolate", ids: [a.id] });
  assert.equal(c.structures.length - s.hidden.length, 1);
  s = reduce(c, s, { type: "restore" });
  assert.deepEqual(s.hidden, start.hidden);
});
test("empty isolation is harmless", () =>
  assert.deepEqual(
    reduce(c, initialState(c), { type: "isolate", ids: [] }),
    initialState(c),
  ));
test("partial, case insensitive, laterality and category search", () =>
  assert.deepEqual(
    search(c, { ...f, text: "FEM", side: "left", category: "Bone" }).map(
      (x) => x.id,
    ),
    [a.id],
  ));
test("synonym search resolves correct mesh IDs", () => {
  const r = search(c, { ...f, text: "kneecap" });
  assert.equal(r.length, 2);
  assert.ok(
    selectedPieces(
      c,
      r.map((x) => x.id),
    ).every((id) => c.components.some((m) => m.id === id)),
  );
});
test("Latin field supported when provided, never invented", () => {
  const x = structuredClone(c);
  x.structures[0].latin = "test latin term";
  assert.equal(search(x, { ...f, text: "test latin term" }).length, 1);
});
test("search selection reveals whole system and associated meshes", () => {
  const p = c.structures.find((p) => p.system === "Heart")!;
  const s = reduce(c, initialState(c), {
    type: "select",
    id: p.id,
    system: true,
  });
  assert.ok(members(c, "Heart").every((p) => !s.hidden.includes(p.id)));
  assert.equal(selectedPieces(c, [p.id]).length, p.meshIds.length);
});
test("no-result search", () =>
  assert.equal(search(c, { ...f, text: "zz_no_anatomy" }).length, 0));
test("multi-component concepts select every actual piece", () => {
  const p = c.structures.find((p) => p.meshIds.length > 5)!;
  assert.deepEqual(new Set(selectedPieces(c, [p.id])), new Set(p.meshIds));
});
test("all explode modes continuous, deterministic and reversible", () => {
  for (const m of c.components)
    for (const mode of ["piece", "structure", "system", "hierarchy"] as const) {
      assert.ok(displacement(m, mode, 0).every((v) => v === 0));
      assert.deepEqual(
        displacement(m, mode, 50),
        displacement(m, mode, 100).map((x) => x / 2),
      );
      assert.deepEqual(displacement(m, mode, -10), displacement(m, mode, 0));
      assert.deepEqual(displacement(m, mode, 110), displacement(m, mode, 100));
    }
});
test("Every Piece uses component offsets, structure mode moves grouped pieces together", () => {
  const p = c.structures.find((p) => p.meshIds.length > 5)!;
  const ms = c.components.filter((m) => m.structureId === p.id);
  assert.equal(
    new Set(ms.map((m) => JSON.stringify(m.explode.structure))).size,
    1,
  );
  assert.ok(new Set(ms.map((m) => JSON.stringify(m.explode.piece))).size > 1);
});
test("original rotations and scales retained", () => {
  assert.ok(
    c.components.every(
      (m) =>
        m.original.quaternion.length === 4 && m.original.scale.length === 3,
    ),
  );
  const original = structuredClone(c.components[0].original);
  displacement(c.components[0], "piece", 100);
  assert.deepEqual(c.components[0].original, original);
});
test("anatomical camera orientations and portrait fit", () => {
  assert.equal(orientations.front[2], 1);
  assert.equal(orientations.back[2], -1);
  assert.equal(orientations.left[0], 1);
  assert.equal(orientations.right[0], -1);
  assert.ok(fitDistance([2, 3, 1], 0.4) > fitDistance([2, 3, 1], 1.8));
});
test("responsive breakpoints", () => {
  assert.equal(layoutMode(390), "mobile");
  assert.equal(layoutMode(820), "tablet");
  assert.equal(layoutMode(1440), "desktop");
});
test("asset failure rejects instead of silently succeeding", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("", { status: 503 });
  try {
    await assert.rejects(fetchAsset("/broken"), /503/);
  } finally {
    globalThis.fetch = original;
  }
});
test("all system GLBs parse, IDs map exactly and geometry bytes match original", async () => {
  const loader = new GLTFLoader();
  async function parse(path: string) {
    const b = fs.readFileSync(path);
    return loader.parseAsync(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      "",
    );
  }
  const original = await parse("public/models/anatomy.glb");
  const old = new Map();
  original.scene.traverse((o: any) => {
    if (o.isMesh) old.set(o.name, o.geometry);
  });
  const found = new Set();
  for (const ch of c.chunks) {
    const g = await parse("public" + ch.url);
    let count = 0;
    g.scene.traverse((o: any) => {
      if (!o.isMesh) return;
      assert.ok(ch.meshIds.includes(o.name));
      assert.ok(!found.has(o.name));
      found.add(o.name);
      assert.deepEqual(
        o.geometry.attributes.position.array,
        old.get(o.name).attributes.position.array,
      );
      assert.deepEqual(o.geometry.index.array, old.get(o.name).index.array);
      count++;
    });
    assert.equal(count, ch.meshIds.length);
  }
  assert.equal(found.size, 1140);
});

test('reference piece layout has 1140 stable slots with no front-view box overlaps', async () => {
  const {pieceLayout}=await import('../src/core.ts');
  const layout=pieceLayout(c);
  assert.equal(layout.size,1140);
  assert.deepEqual([...layout], [...pieceLayout({...c,components:[...c.components].reverse()})]);
  const boxes=c.components.map(m=>m.bounds.map(b=>b.map((v,k)=>v+layout.get(m.id)![k])));
  for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) {
    const a=boxes[i],b=boxes[j];
    assert.ok(a[1][0]+11.99<=b[0][0] || b[1][0]+11.99<=a[0][0] ||
      a[1][1]+11.99<=b[0][1] || b[1][1]+11.99<=a[0][1], `overlap ${i},${j}`);
  }
});
test('grid interpolation restores original geometry and preserves transformations', async()=>{
  const {pieceLayout}=await import('../src/core.ts');
  const before=JSON.stringify(c), layout=pieceLayout(c);
  for(const m of c.components) {
    assert.ok(displacement(m,'piece',0,layout).every(v=>v===0));
    assert.deepEqual(displacement(m,'piece',50,layout),displacement(m,'piece',100,layout).map(v=>v/2));
    assert.deepEqual(displacement(m,'system',100,layout),m.explode.system);
    assert.deepEqual(displacement(m,'piece',120,layout),layout.get(m.id));
  }
  assert.equal(JSON.stringify(c),before);
});

test('skeleton-only layout repacks visible components without reserved hidden-system slots', async()=>{
 const {pieceLayout}=await import('../src/core.ts');
 const hidden=c.structures.filter(s=>s.system!=='Skeleton').map(s=>s.id);
 const layout=pieceLayout(c,hidden);
 const visible=c.components.filter(m=>m.system==='Skeleton');
 assert.equal(layout.size,visible.length);
 assert.deepEqual([...layout],[...pieceLayout({...c,components:visible,structures:c.structures.filter(s=>s.system==='Skeleton')})]);
 assert.equal(pieceLayout(c,c.structures.map(s=>s.id)).size,0);
 const boxes=visible.map(m=>m.bounds.map(b=>b.map((v,k)=>v+layout.get(m.id)![k])));
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
 const a=boxes[i],b=boxes[j];
 assert.ok(a[1][0]+11.99<=b[0][0]||b[1][0]+11.99<=a[0][0]||a[1][1]+11.99<=b[0][1]||b[1][1]+11.99<=a[0][1]);
 }
 assert.deepEqual([...pieceLayout(c,hidden)],[...layout]);
});
test('isolated left and right femur share a centered row in name sequence', async()=>{
 const {pieceLayout}=await import('../src/core.ts');
 const hidden=c.structures.filter(s=>![a.id,b.id].includes(s.id)).map(s=>s.id);
 const layout=pieceLayout(c,hidden);
 const l=c.components.find(m=>m.structureId===a.id)!,r=c.components.find(m=>m.structureId===b.id)!;
 const center=(m:typeof l,k:number)=>(m.bounds[0][k]+m.bounds[1][k])/2+layout.get(m.id)![k];
 assert.ok(center(l,0)<center(r,0));
 assert.ok(Math.abs(center(l,1)-center(r,1))<1e-8);
});

test('female registry and all actual chunk meshes retain source mappings', async()=>{
 const f=JSON.parse(fs.readFileSync('public/models/female/catalog.json','utf8')) as Catalog;
 assert.deepEqual(validateCatalog(f),[]);
 assert.equal(f.components.length,956);
 assert.equal(f.structures.filter(s=>s.identified).length,742);
 assert.ok(f.structures.some(s=>/uterus/i.test(s.name)));
 assert.ok(f.structures.some(s=>/ovary/i.test(s.name)));
 assert.ok(f.structures.every(s=>s.id.startsWith('hra-f-')&&s.sources.length));
 const initial=initialState(f);
 assert.ok(initial.hidden.length>0);
 const { visibleChunks } = await import('../src/core.ts');
 const startup = visibleChunks(f, initial.hidden);
 assert.ok(startup.some(chunk => chunk.system === 'Regional anatomy'));
 assert.equal(f.structures.length-initial.hidden.length,89);
 assert.ok(!f.structures.some(part => part.name === '-'));
 assert.ok(startup.every(chunk => ['Skeleton','Regional anatomy'].includes(chunk.system)));
 const internal = f.structures.filter(part => part.system !== 'Integumentary System').map(part => part.id);
 const revealed = reduce(f, initial, { type: 'reveal', ids: internal });
 assert.equal(f.components.filter(mesh => !revealed.hidden.includes(mesh.structureId)).length, 936);
 assert.equal(visibleChunks(f, revealed.hidden).length, 99);
 for(const chunk of f.chunks){
 const bytes=fs.readFileSync('public'+chunk.url);assert.equal(bytes.length,chunk.bytes);assert.ok(bytes.length<25*1024*1024);
 const model=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const names:string[]=[];
 model.scene.traverse((o:any)=>{if(o.isMesh){names.push(o.name);o.geometry.computeBoundingBox();assert.ok(Number.isFinite(o.geometry.boundingBox.min.x));o.geometry.dispose();o.material.dispose();}});
 assert.deepEqual(names.sort(),[...chunk.meshIds].sort());
 }
 const layout=(await import('../src/core.ts')).pieceLayout(f);
 assert.equal(layout.size,956);
 const results=search(f,{text:'uterus',system:'',side:'',category:''});
 assert.ok(results.length);assert.ok(results.every(s=>s.meshIds.every(id=>layout.has(id))));
});

test('only visible anatomy chunks load; reveal and isolation resolve actual mesh chunks', async () => {
 const { visibleChunks } = await import('../src/core.ts');
 const initial=initialState(c);
 const first=visibleChunks(c,initial.hidden);
 assert.ok(first.length<c.chunks.length);
 assert.ok(first.every(chunk=>chunk.system==='Skeleton'));
 assert.equal(visibleChunks(c,[]).length,c.chunks.length);
 assert.equal(visibleChunks(c,c.structures.map(s=>s.id)).length,0);
 const one=visibleChunks(c,c.structures.filter(s=>s.id!==a.id).map(s=>s.id));
 assert.ok(one.length>0);
 assert.ok(one.every(chunk=>chunk.meshIds.some(id=>a.meshIds.includes(id))));
});

test('Every Piece fits all components in responsive, non-overlapping rows', async () => {
  const { pieceLayout } = await import('../src/core.ts');
  const female = JSON.parse(fs.readFileSync('public/models/female/catalog.json', 'utf8')) as Catalog;
  for (const catalog of [c, female]) {
    const extent = (aspect: number) => {
      const layout = pieceLayout(catalog, [], aspect);
      assert.equal(layout.size, catalog.components.length);
      const boxes = catalog.components.map(m => m.bounds.map(corner =>
        corner.map((v, axis) => v + layout.get(m.id)![axis])));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        assert.ok(a[1][0] + 11.99 <= b[0][0] || b[1][0] + 11.99 <= a[0][0] ||
          a[1][1] + 11.99 <= b[0][1] || b[1][1] + 11.99 <= a[0][1]);
      }
      return [0, 1].map(axis => Math.max(...boxes.map(b => b[1][axis])) -
        Math.min(...boxes.map(b => b[0][axis])));
    };
    const [dw, dh] = extent(2);
    const [mw, mh] = extent(0.6);
    assert.ok(dw / dh > 1);
    assert.ok(mw / mh < 0.85);
    assert.ok(Math.max(mw / 0.6, mh) < Math.max(dw / 0.6, dh));
  }
});


test("female endocrine cross-listing points to existing reproductive meshes", () => {
  const female = JSON.parse(fs.readFileSync("public/models/female/catalog.json", "utf8")) as Catalog;
  const endocrine = members(female, "Endocrine System");
  assert.equal(endocrine.length, 4);
  assert.ok(endocrine.filter(part => part.name.includes("ovary")).every(part => part.system === "Reproductive System" &&
    part.metadataVerified && part.meshIds.every(id => female.components.some(mesh => mesh.id === id))));
  assert.equal(female.counts.verifiedMetadata, 7);
});

test("female skeletal study maps each source bone to one loadable geometry", async () => {
  const c = JSON.parse(fs.readFileSync("public/models/female-skeleton/catalog.json", "utf8")) as Catalog;
  assert.deepEqual(validateCatalog(c), []);
  assert.equal(c.structures.length, 143);
  assert.equal(initialState(c).hidden.length, 0);
  for (const name of ["Left humerus", "Right clavicle", "Left scapula"]) {
    assert.ok(c.structures.some(p => p.name === name));
  }
  for (const chunk of c.chunks) {
    const bytes = fs.readFileSync("public"+chunk.url);
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
    const names: string[] = [];
    gltf.scene.traverse((o:any) => { if(o.isMesh) names.push(o.name); });
    assert.deepEqual(names.sort(), [...chunk.meshIds].sort());
  }
});

test("hip and leg study loads both sides and every catalogued source tissue", async () => {
  const c = JSON.parse(fs.readFileSync("public/models/female-limbs/catalog.json", "utf8")) as Catalog;
  assert.deepEqual(validateCatalog(c), []);
  assert.equal(c.structures.length,128);
  assert.equal(c.structures.filter(part => part.category==="Muscle").length,76);
  for(const side of ["left","right"]) {
    for(const text of ["gluteus maximus","gastrocnemius"]) {
      const hits=search(c,{...f,text,side});
      assert.ok(hits.length && hits.every(hit => hit.meshIds.length === 1));
    }
  }
  for(const chunk of c.chunks) {
    const bytes=fs.readFileSync("public"+chunk.url);
    const g=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
    const ids:string[]=[];
    g.scene.traverse((o:any)=>{ if (o.isMesh) {
      ids.push(o.name);
      o.geometry.computeBoundingBox();
      const part=c.components.find(p=>p.id===o.name)!;
      assert.deepEqual(o.geometry.boundingBox.min.toArray(),part.bounds[0]);
      assert.deepEqual(o.geometry.boundingBox.max.toArray(),part.bounds[1]);
    }});
    assert.deepEqual(ids.sort(),[...chunk.meshIds].sort());
  }
});

test("unified Female registry preserves every source mesh, study and native transform", async () => {
  const atlas = JSON.parse(fs.readFileSync("public/models/female-atlas.json","utf8")) as Catalog;
  assert.deepEqual(validateCatalog(atlas), []);
  assert.equal(atlas.components.length,1227);
  const lookup = new Map(atlas.components.map(m => [m.id,m]));
  for (const source of ["female","female-skeleton","female-limbs"]) {
    const original=JSON.parse(fs.readFileSync("public/models/"+source+"/catalog.json","utf8")) as Catalog;
    for(const m of original.components){
      const actual=lookup.get(m.id)!;
      assert.deepEqual(actual.original,m.original);
      if (source === "female") assert.deepEqual(actual.bounds, m.bounds);
      else assert.ok(Math.abs(new Matrix4().fromArray(actual.displayMatrix!).determinant()-1)<1e-8);
    }
    for (const chunk of original.chunks) {
      const bytes = fs.readFileSync("public"+chunk.url);
      const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
      gltf.scene.traverse(obj => {
        if (!(obj instanceof Mesh)) return;
        const record = lookup.get(obj.name)!;
        if (record.displayMatrix) obj.geometry.applyMatrix4(new Matrix4().fromArray(record.displayMatrix));
        obj.geometry.computeBoundingBox();
        const box = obj.geometry.boundingBox!;
        for (const [i, corner] of [box.min,box.max].entries())
          corner.toArray().forEach((v:number,k:number) => assert.ok(Math.abs(v-record.bounds[i][k])<0.001,obj.name));
      });
    }
  }
  for (const side of ["Left","Right"]) {
    for (const bone of ["femur","tibia","fibula","patella"]) {
      const matches = atlas.structures.filter(s => s.name === side+" "+bone);
      const reference = matches.find(s => s.study === "HRA organs and regions")!;
      for (const s of matches.filter(s => s.category === "Bone"))
        assert.ok(Math.hypot(...s.center.map((v,k)=>v-reference.center[k])) < 10, s.name);
    }
  }
  const layout=pieceLayout(atlas);
  assert.equal(layout.size,1227);
  for(const text of ["gastrocnemius","humerus","ovary"])
    assert.ok(search(atlas,{...f,text}).some(p=>p.meshIds.every(id=>layout.has(id))));
  assert.equal(atlas.components.length-initialState(atlas).hidden.length,143);
});
test("new male anatomy resolves by name and source mesh without invented FMA IDs",()=>{
  assert.equal(search(c,{...f,text:"sciatic nerve"}).length,2);
  assert.equal(search(c,{...f,text:"lymph node"}).length,148);
  assert.ok(search(c,{...f,text:"lymph node"}).every(p=>!p.fmaId && p.sources.length && p.meshIds.every(id=>id.startsWith("ZA-"))));
});

test("assembled female exterior draws only skin and defers interior chunks until exploration", () => {
  const female = JSON.parse(fs.readFileSync("public/models/female-atlas.json","utf8")) as Catalog;
  const all: string[] = [];
  const skin = female.structures.find(s => s.synonyms.includes("VH_F_skin"))!;
  const exterior = renderHidden(female, all, true, false);
  assert.deepEqual(female.components.filter(c => !exterior.includes(c.structureId)).map(c => c.id),skin.meshIds);
  const chunks = visibleChunks(female,exterior);
  assert.equal(chunks.length,1);
  assert.ok(chunks[0].meshIds.includes(skin.meshIds[0]));
  for (const [assembled, sectioned] of [[false,false],[true,true]])
    assert.equal(visibleChunks(female, renderHidden(female,all,assembled,sectioned)).length,female.chunks.length);
  const interior = [skin.id];
  assert.equal(renderHidden(female,interior,true,false),interior);
  assert.equal(renderHidden(c,all,true,false),all);
});

test("each female overview chunk retains all mesh IDs and valid nonempty triangle geometry", async () => {
  const atlas: Catalog = JSON.parse(fs.readFileSync("public/models/female-atlas.json","utf8"));
  let overviewBytes = 0, sourceBytes = 0, triangles = 0;
  for (const chunk of atlas.chunks) {
    const bytes = fs.readFileSync("public"+chunk.url.replace("/models/","/models/overview/"));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
    const names: string[] = [];
    gltf.scene.traverse(obj => {
      if (!(obj instanceof Mesh)) return;
      names.push(obj.name);
      const pos = obj.geometry.getAttribute("position"), indices=obj.geometry.index!;
      assert.ok(pos.count>2 && indices.count>2 && indices.count%3===0);
      assert.ok(indices.array.every((i:number)=>i<pos.count));
      obj.geometry.computeBoundingBox();
      const bounds = obj.geometry.boundingBox!;
      assert.ok(!bounds.isEmpty() && bounds.max.toArray().every(Number.isFinite));
      triangles += indices.count/3;
    });
    assert.deepEqual(names.sort(),[...chunk.meshIds].sort());
    overviewBytes += bytes.byteLength; sourceBytes += chunk.bytes;
  }
  assert.ok(overviewBytes<sourceBytes/3 && triangles<1_200_000);
});

test("female forefeet are above the sole of the assembled skin", () => {
  const atlas: Catalog = JSON.parse(fs.readFileSync("public/models/female-atlas.json","utf8"));
  const skin = atlas.structures.find(s=>s.synonyms.includes("VH_F_skin"))!;
  const feet = atlas.structures.filter(s=>/foot|metatarsal|phalanges/i.test(s.name) && s.category==="Bone");
  assert.ok(feet.length>=20);
  for (const part of feet) assert.ok(part.bounds[0][1]>=skin.bounds[0][1]-2,part.name);
});
