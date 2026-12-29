// Still states used to agree on the look before the film is animated.
import * as THREE from 'three';
import { buildWorld, type State } from './world';

const phoneHands = { handL: [0.055, 0.33, 0.285], handR: [-0.055, 0.33, 0.285] } as const;
const close: State = {
  len: 1.42,
  you: { x: -0.305, turn: 0.1, lean: 0.03, yaw: 0.3, roll: 0.1, pitch: 0.04, smile: 0.9, brow: 0.1, handL: [0.1, 0.12, 0.3], handR: [-0.12, 0.13, 0.27] },
  them: { x: 0.225, turn: -0.12, lean: -0.1, yaw: -0.12, roll: -0.3, pitch: 0.06, smile: 1, lid: 0.95, brow: 0.05, handL: [0.12, 0.14, 0.26], handR: [-0.1, 0.13, 0.3] },
  cam: { from: [0.35, 1.42, 5.9], to: [0.04, 1.17, 0], fov: 33, focus: 5.8, aperture: 0.03 },
  lamp: 1,
  sky: 0.5,
  dome: 0.62,
  windowX: -0.5,
  frameX: 1.3,
};
export const SHOTS: Record<string, State> = {
  '1a-avant': close,
  '1b-pas-ce-soir': {
    ...close,
    len: 2.35,
    you: { x: -0.92, turn: -0.12, slump: 0.16, pitch: 0.4, yaw: -0.05, smile: 0, lid: 0.35, ...phoneHands, handL: [0.055, 0.33, 0.285], handR: [-0.055, 0.33, 0.285] },
    them: { x: 0.86, turn: -0.28, lean: -0.05, yaw: -0.62, pitch: 0.02, smile: -0.35, brow: 0.55, handL: [0.05, 0.14, 0.3], handR: [-0.03, 0.13, 0.31] },
    cam: { from: [0.6, 1.5, 8.7], to: [0.0, 1.22, 0], fov: 33, aperture: 0.03 },
    lamp: 0.72,
    phone: 1,
    sky: 0.75,
    dome: 0.5,
    windowX: -0.62,
    frameX: 0.62,
  },
  '1c-dix-metres': {
    ...close,
    len: 9.4,
    you: { x: -4.36, turn: -0.1, slump: 0.18, pitch: 0.42, yaw: -0.06, lid: 0.35, smile: 0, handL: [0.055, 0.33, 0.285], handR: [-0.055, 0.33, 0.285] },
    them: { x: 4.2, turn: -0.95, slump: 0.08, yaw: -0.42, pitch: 0.12, smile: -0.6, brow: 0.8, handL: [0.06, 0.13, 0.3], handR: [-0.02, 0.14, 0.31] },
    cam: { from: [-7.5, 1.5, 1.62], to: [-1.75, 1.04, -0.12], fov: 52, focus: 3.7, aperture: 0.012 },
    lamp: 1.7,
    halo: 2.4,
    key: 0.12,
    phone: 1.2,
    sky: 0.8,
    dome: 0.42,
    windowX: -2.1,
    frameX: 1.2,
  },
  '1d-dix-minutes': {
    ...close,
    len: 1.3,
    you: { x: -0.3, turn: 0.36, lean: -0.02, kneeL: [0.085, 0.085, 0.4], footL: [0.02, -0.37, 0.41], yaw: 0.36, pitch: 0.1, roll: 0.05, smile: 0.9, brow: 0.15, handL: [0.2, 0.17, 0.3], handR: [0.02, 0.17, 0.35] },
    them: { x: 0.3, turn: -0.36, lean: 0.02, kneeR: [-0.085, 0.085, 0.4], footR: [-0.02, -0.37, 0.41], yaw: -0.36, pitch: 0.04, roll: -0.06, smile: 1, lid: 0.12, brow: 0.2, handL: [-0.02, 0.18, 0.35], handR: [-0.2, 0.18, 0.31] },
    cam: { from: [-0.1, 1.3, 5.0], to: [0.02, 1.12, 0], fov: 32, focus: 4.9, aperture: 0.032 },
    lamp: 1.12,
    sky: 0.4,
    dome: 0.66,
    phoneFlat: true,
  },
  '2-silence': {
    ...close,
    len: 1.9,
    you: { x: -0.66, turn: -0.5, slump: 0.05, yaw: -0.4, pitch: 0.12, smile: -0.7, brow: -0.5, handL: [0.02, 0.24, 0.24], handR: [-0.02, 0.2, 0.26] },
    them: { x: 0.66, turn: -0.2, slump: 0.14, yaw: -0.6, pitch: 0.1, smile: -0.8, brow: 0.9, handL: [-0.05, 0.27, 0.23], handR: [0.05, 0.24, 0.25] },
    cam: { from: [0.3, 1.45, 6.6], to: [0.02, 1.2, 0], fov: 33 },
    lamp: 0.1,
    key: 0.12,
    sky: 1.5,
    dome: 0.9,
    frost: 1,
    grade: { tint: [0.98, 1.02, 1.05], sat: 0.92 },
  },
  '3-lune': {
    ...close,
    len: 1.7,
    you: { x: -0.56, turn: -0.05, slump: 0.14, pitch: 0.36, yaw: -0.08, smile: 0, lid: 0.3, handL: [0.055, 0.33, 0.285], handR: [-0.055, 0.33, 0.285] },
    them: { x: 0.5, turn: -0.3, lean: -0.04, yaw: -0.42, pitch: -0.12, smile: 0.7, brow: 0.35, handL: [0.08, 0.14, 0.28], handR: [-0.24, 0.5, 0.28] },
    cam: { from: [0.15, 1.4, 6.2], to: [-0.02, 1.24, 0], fov: 33 },
    lamp: 0.42,
    phone: 0.8,
    sky: 0.9,
    dome: 0.5,
    windowX: -0.1,
    orbs: [{ p: [0.03, 1.22, 0.42], r: 0.07, k: 5 }, { p: [0.13, 1.17, 0.4], r: 0.02, k: 2 }, { p: [0.2, 1.1, 0.38], r: 0.012, k: 1.6 }],
    frameX: undefined,
  },
  '4-telephone': {
    ...close,
    len: 1.5,
    you: { x: -0.3, turn: -0.04, slump: 0.14, pitch: 0.38, yaw: -0.05, smile: 0, lid: 0.3, handL: [0.055, 0.33, 0.285], handR: [-0.055, 0.33, 0.285], ghost: 0.62 },
    them: { x: 0.32, turn: -0.3, lean: -0.05, yaw: -0.55, pitch: 0.06, smile: -0.4, brow: 0.7, handL: [0.08, 0.14, 0.28], handR: [-0.12, 0.13, 0.3] },
    cam: { from: [0.3, 1.4, 5.6], to: [0.02, 1.2, 0], fov: 33 },
    lamp: 0.6,
    phone: 1.15,
    sky: 0.8,
    dome: 0.48,
  },
  '5-ca-va': {
    ...close,
    hideSofa: true,
    hideYou: true,
    len: 2.2,
    door: 1,
    them: { x: 0.02, y: 0.075, z: 0.42, turn: 0.0, slump: 0.1, yaw: 0.02, pitch: 0.1, smile: 0.45, brow: 0.85, handL: [0.1, 0.34, 0.33], handR: [-0.1, 0.34, 0.33], kneeL: [0.12, 0.34, 0.25], kneeR: [-0.12, 0.34, 0.25], footL: [0.12, 0.0, 0.4], footR: [-0.12, 0.0, 0.4] },
    cam: { from: [0.2, 1.3, 5.3], to: [0.02, 1.08, 0], fov: 32 },
    lamp: 0.85,
    lampX: 1.02,
    sky: 0.85,
    dome: 0.62,
    frameX: undefined,
    mug: false,
  },
};

let world: ReturnType<typeof buildWorld> | null = null;
let r: THREE.WebGLRenderer;
export const shot = (k: string, n: number, scale: number) => {
  if (!world) {
    r = new THREE.WebGLRenderer({ canvas: document.getElementById('c') as HTMLCanvasElement, antialias: false, preserveDrawingBuffer: true });
    world = buildWorld(r);
  }
  const w = Math.round(1080 * scale);
  const h = Math.round(1920 * scale);
  r.setPixelRatio(1);
  r.setSize(w, h, false);
  world.draw(SHOTS[k], w, h, n);
  return r.domElement.toDataURL('image/png');
};
