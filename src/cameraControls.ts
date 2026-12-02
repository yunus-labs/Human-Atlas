import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { PerspectiveCamera } from 'three';

export function createCameraControls(camera: PerspectiveCamera, canvas: HTMLElement) {
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.zoomSpeed = 1.5;
  // Dolly along the pointer ray and translate the orbit target with it.
  // Screen-space panning keeps this stable at superior/inferior views too.
  controls.zoomToCursor = true;
  controls.screenSpacePanning = true;
  controls.minDistance = 0.08;
  controls.maxDistance = 200;
  return controls;
}
