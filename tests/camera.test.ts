import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { PerspectiveCamera, Vector3 } from 'three';
import { createCameraControls } from '../src/cameraControls.ts';

for (const view of [new Vector3(0,0,5),new Vector3(5,0,0),new Vector3(0,5,0.001)]) {
 test(`real OrbitControls keeps off-centre points under cursor: ${view.toArray()}`,()=>{
  const dom=new JSDOM('<canvas></canvas>');
  const canvas=dom.window.document.querySelector('canvas')!;
  Object.defineProperties(canvas,{clientWidth:{value:1000},clientHeight:{value:600}});
  canvas.getBoundingClientRect=()=>({x:100,y:50,left:100,top:50,right:1100,bottom:650,width:1000,height:600,toJSON(){}});
  const camera=new PerspectiveCamera(45,1000/600,0.01,1000);
  camera.position.copy(view);
  const controls=createCameraControls(camera,canvas);
  controls.update();camera.updateMatrixWorld();
  for(const [x,y] of [[-.72,.4],[.75,-.45]]) {
   // An actual world point on the focal plane, initially near the viewport edge.
   const depth=controls.target.clone().project(camera).z;
   const anchor=new Vector3(x,y,depth).unproject(camera);
   const before=camera.position.distanceTo(controls.target);
   for(let i=0;i<8;i++) canvas.dispatchEvent(new dom.window.WheelEvent('wheel',{clientX:100+(x+1)*500,clientY:50+(1-y)*300,deltaY:-100,bubbles:true,cancelable:true}));
   camera.updateMatrixWorld();
   const projected=anchor.clone().project(camera);
   assert.ok(Math.abs(projected.x-x)<1e-8 && Math.abs(projected.y-y)<1e-8,'off-centre anatomy drifted');
   assert.ok(camera.position.distanceTo(controls.target)<before);
   for(let i=0;i<8;i++) canvas.dispatchEvent(new dom.window.WheelEvent('wheel',{clientX:100+(x+1)*500,clientY:50+(1-y)*300,deltaY:100,bubbles:true,cancelable:true}));
   camera.updateMatrixWorld();
   assert.ok(anchor.clone().project(camera).distanceTo(new Vector3(x,y,depth))<1e-8,'zoom out failed to reverse');
  }
  // Focused selection remains the orbit/central zoom target.
  controls.target.set(.4,.3,.1);camera.position.copy(controls.target).add(new Vector3(0,0,2));controls.update();
  camera.updateMatrixWorld();
  const focused=controls.target.clone();
  canvas.dispatchEvent(new dom.window.WheelEvent('wheel',{clientX:600,clientY:350,deltaY:-100,cancelable:true}));
  assert.ok(controls.target.distanceTo(focused)<1e-8);
  controls.dispose();dom.window.close();
 });
}
