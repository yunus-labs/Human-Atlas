import fs from "node:fs";
import assert from "node:assert/strict";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
const bytes = fs.readFileSync("public/models/anatomy.glb");
const registry = JSON.parse(fs.readFileSync("public/models/registry.json"));
const gltf = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
const ids = new Set(registry.map((p) => p.id));
let count = 0,
  triangles = 0;
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  assert(ids.has(o.name), o.name);
  assert(o.geometry.attributes.position.count > 0);
  o.geometry.computeBoundingBox();
  assert(Number.isFinite(o.geometry.boundingBox.min.x));
  count++;
  triangles += o.geometry.index.count / 3;
});
assert.equal(count, registry.length);
assert.equal(ids.size, count);
console.log(
  `PASS: GLTFLoader parsed ${count} uniquely mapped meshes, ${triangles} triangles; finite bounds.`,
);
