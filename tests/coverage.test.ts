import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {coverageAudit} from '../src/core';
import type {Catalog} from '../src/types';
const c:Catalog=JSON.parse(fs.readFileSync('public/models/female-atlas.json','utf8'));
test('female audit distinguishes geometry, ontology and cross-study labels',()=>{
 const audit=coverageAudit(c);
 assert.equal(audit.meshes,1227);
 assert.equal(audit.muscles,76);
 assert.ok(audit.crossStudyLabelGroups>0);
 assert.ok(audit.distinctOntologyIds<c.structures.length);
 const part=c.structures.find(p=>p.study==='Whole-body skeleton')!;
 const sample={...c,structures:[part,{...part,id:'copy',study:'Other study'}]};
 assert.equal(coverageAudit(sample).crossStudyLabelGroups,1);
 assert.equal(coverageAudit({...sample,structures:[part,{...part,id:'copy'}]}).crossStudyLabelGroups,0);
});
test('female wrist pose preserves the source hand-to-forearm relationship',()=>{
 for(const side of ['Left','Right']){
  const structure=(name:string)=>c.structures.find(s=>s.study==='Whole-body skeleton'&&s.name===`${side} ${name}`)!;
  const matrix=(name:string)=>c.components.find(m=>m.id===structure(name).meshIds[0])!.displayMatrix;
  assert.deepEqual(matrix('radius'),matrix('scaphoid'));
  assert.deepEqual(matrix('ulna'),matrix('scaphoid'));
 }
});
