// Builds the GPU programs for everything a scene can show, hidden parts included, so none is built in the middle of
// play. A flame, a lantern's light or a chimney's smoke is a mesh that waits hidden until the map first has one; three.js
// builds its program the first time it is drawn, which on a phone holds the main thread for a moment, and that moment
// used to land on the tap that revealed it (David, 2026-12-04: moves felt sluggish).
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';

export function warmShaders(renderer: Partial<Pick<WebGLRenderer, 'compile'>>, scene: Scene, camera: Camera): void {
  if (typeof renderer.compile !== 'function') return; // the tests' stand-in renderer draws nothing
  const hidden: Object3D[] = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try {
    renderer.compile.call(renderer, scene, camera);
  } finally {
    for (const o of hidden) o.visible = false;
  }
}
