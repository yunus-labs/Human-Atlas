import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BufferGeometry, Float32BufferAttribute, MeshPhysicalMaterial } from "three";
import {addSurfaceColour, updateSurface} from "../src/surface.ts";
import type {Catalog} from "../src/types.ts";

test("surface detail preserves geometry and selection colour in both material modes",()=>{
  const atlas:Catalog=JSON.parse(fs.readFileSync("public/models/female-atlas.json","utf8"));
  const skin=atlas.structures.find(s=>s.system==="Integumentary System")!;
  const make=()=>{
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute([0,0,0,1,5,2,15,2,1],3));
    g.setIndex([0,1,2]);
    addSurfaceColour(g,skin);
    return g;
  };
  const g=make(), second=make();
  assert.deepEqual(g.getAttribute("position").array,new Float32Array([0,0,0,1,5,2,15,2,1]));
  assert.deepEqual([...g.index!.array],[0,1,2]);
  assert.deepEqual(g.getAttribute("color").array,second.getAttribute("color").array);
  const colour=g.getAttribute("color");
  addSurfaceColour(g,skin);
  assert.equal(g.getAttribute("color"),colour);
  const material=new MeshPhysicalMaterial({color:"#3a9d91"});
  updateSurface(material,skin,true,false);
  assert.equal(material.vertexColors,true);
  updateSurface(material,skin,true,true);
  assert.equal(material.vertexColors,false);
  assert.equal(material.color.getHexString(),"3a9d91");
  updateSurface(material,skin,false,false);
  assert.equal(material.vertexColors,false);
  g.dispose();second.dispose();material.dispose();
});
