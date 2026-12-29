// Browser entry for the renderer scripts: draws any time of the film, or a named look test.
import * as THREE from 'three';
import { CUTS, stateAt } from './timeline';
import { buildWorld } from './world';

let world: ReturnType<typeof buildWorld> | null = null;
let r: THREE.WebGLRenderer;
export { CUTS };
export const frameAt = (t: number, n: number, scale: number, type = 'image/png', q = 1) => {
  if (!world) {
    r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: false, preserveDrawingBuffer: true });
    world = buildWorld(r);
  }
  const w = Math.round((1080 * scale) / 2) * 2;
  const h = Math.round((1920 * scale) / 2) * 2;
  r.setPixelRatio(1);
  r.setSize(w, h, false);
  // half a frame of open shutter, never across a cut
  const c = CUTS.find((x) => Math.abs(x - t) < 0.02);
  world.draw((u) => stateAt(t + (c !== undefined ? (c > t ? Math.min(0, u) : Math.max(0, u)) : u) * (0.5 / 30)), w, h, n);
  return r.domElement.toDataURL(type, q);
};
