// The living room: a sofa that can stretch, a lamp, a window, a few objects that tell the story, and the two people.
// Posed by one plain state object; drawn by the accumulation renderer.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clay, L, lit, shine } from './clay';
import { CAST, halton, makeStage, type Grade } from './engine';
import { makePerson, type Pose } from './people';

export const PAL = { wall: '#5a93ac', sofa: '#e2562c', cream: '#fbeed6', navy: '#2f5c9e', wood: '#94592f', lamp: '#ffb765' };
export const SEAT = 0.47;
export type V3 = [number, number, number];
export type State = {
  len: number; // free seat length between the arms, metres
  puff?: number; // cushions squash (+) or stretch (-)
  you: Pose; // -x side
  them: Pose; // +x side
  cam: { from: V3; to: V3; fov: number; focus?: number; aperture?: number };
  lamp: number;
  sky: number; // moonlight into the room
  dome: number; // the room's own soft light
  key?: number; // soft warm light on the faces
  halo?: number; // warm light in front of the partner when they are far away
  phone?: { at?: V3; rot?: V3; light: number }; // without `at`: held in your two hands
  sideWall?: boolean; // closes the room behind you
  windowX: number;
  frameX?: number;
  shelfX?: number;
  day?: [number, number]; // how much of dusk and of first light covers the night
  hour?: number; // 0 dusk, 1 deep night, 2 first light; the moon crosses the window meanwhile
  clock?: { x: number; y: number; min: number; ten: number }; // ten: 0..1 how much of the ten minutes is lit
  tape?: number; // 0..1 how far the tape measure runs from the partner to you
  heart?: number; // the small alarm
  heartAge?: number; // seconds since it lit
  ring?: { k: number; rot: number }; // the question that goes round
  mug?: { hand: 'L' | 'R'; steam?: number } | null; // the partner's mug
  tableMug?: boolean;
  grade?: Partial<Grade>;
};

const canvasTex = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, srgb = true) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d') as CanvasRenderingContext2D);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

/** A box whose flat middle stretches along x while its rounded ends keep their shape. */
const stretchy = (w: number, h: number, d: number, r: number, mat: THREE.Material, seg = 6) => {
  const g = new RoundedBoxGeometry(w, h, d, seg, r);
  const p = g.attributes.position as THREE.BufferAttribute;
  const base = Float32Array.from(p.array as Float32Array);
  const m = new THREE.Mesh(g, mat);
  m.layers.enable(CAST);
  m.frustumCulled = false;
  return {
    m,
    set: (nw: number) => {
      const e = (nw - w) / 2;
      for (let i = 0; i < p.count; i++) p.setX(i, base[i * 3] + Math.sign(base[i * 3]) * e);
      p.needsUpdate = true;
    },
  };
};
/** A plump box: rounded edges and faces that swell a little, so that the varnish always has a curve to run along. */
const plump = (w: number, h: number, d: number, r: number, swell: number, mat: THREE.Material) => {
  const K = 5; // steps in a rounded edge
  const N = [10, 8, 6];
  const half = [w / 2, h / 2, d / 2];
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(2, 2, 2, N[0] + 2 * K, N[1] + 2 * K, N[2] + 2 * K);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-5);
  const p = g.attributes.position as THREE.BufferAttribute;
  // for every point: where it sits on the flat part (-1..1), how far into the rounded edge (-1..1), which face it is on
  const n = p.count;
  const flat = new Float32Array(n * 3);
  const edge = new Float32Array(n * 3);
  const face = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) {
      const t = p.getComponent(i, a);
      const k = ((t + 1) / 2) * (N[a] + 2 * K);
      flat[i * 3 + a] = Math.min(1, Math.max(-1, ((k - K) / N[a]) * 2 - 1));
      edge[i * 3 + a] = k < K ? k / K - 1 : k > K + N[a] ? (k - K - N[a]) / K : 0;
      if (Math.abs(t) > 1 - 1e-6) face[i] = a;
    }
  }
  const m = new THREE.Mesh(g, mat);
  m.layers.enable(CAST);
  m.frustumCulled = false;
  let last = NaN;
  const set = (nw: number) => {
    if (nw === last) return;
    last = nw;
    const H = [nw / 2 - r, half[1] - r, half[2] - r];
    // how much each face swells: a narrow side stays almost flat
    const S = [0, 1, 2].map((f) => Math.min(swell, ...[0, 1, 2].filter((a) => a !== f).map((a) => 0.34 * H[a])));
    const q = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const f = face[i];
      const o = i * 3;
      let up = S[f];
      for (let a = 0; a < 3; a++) {
        const c = flat[o + a];
        const e = edge[o + a];
        if (a === f) {
          q[a] = Math.sign(e || c);
          continue;
        }
        const b = 3 - a - f;
        const cb = flat[o + b];
        // a swollen face leans outward toward its border, and the rounded edge takes over at that same lean: no crease
        const slope = ((2 * S[f]) / H[a]) * (1 - cb * cb);
        const lean = Math.atan(slope);
        q[a] = e ? Math.tan(Math.sign(e) * (lean + (Math.PI / 4 - lean) * Math.abs(e))) : slope * c;
        up *= 1 - c * c;
      }
      const l = r / Math.hypot(q[0], q[1], q[2]);
      for (let a = 0; a < 3; a++) q[a] = flat[o + a] * H[a] + q[a] * l + (a === f ? Math.sign(q[a]) * up : 0);
      p.setXYZ(i, q[0], q[1], q[2]);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  };
  set(w);
  return { m, set };
};
const v3 = (c: THREE.ColorRepresentation, k = 1) => {
  const x = new THREE.Color(c);
  return new THREE.Vector3(x.r * k, x.g * k, x.b * k);
};

export const buildWorld = (r: THREE.WebGLRenderer) => {
  const stage = makeStage(r);
  const scene = new THREE.Scene();
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D = scene, cast = true) => {
    const x = new THREE.Mesh(g, m);
    if (cast) x.layers.enable(CAST);
    p.add(x);
    return x;
  };
  const rb = (w: number, h: number, d: number, k: number, s = 5) => new RoundedBoxGeometry(w, h, d, s, k);
  const M = {
    wall: clay(PAL.wall, { coat: 0 }),
    sofa: clay(PAL.sofa, { rough: 0.34, coat: 0.68, blur: 0.12 }),
    cream: clay(PAL.cream, { rough: 0.4, coat: 0.8, blur: 0.22 }),
    wood: clay(PAL.wood, { rough: 0.3, coat: 1, blur: 0.08 }),
    trim: clay('#efe5d4', { rough: 0.35, coat: 0.9, blur: 0.12 }),
    rug: clay('#ecdcc0', { rough: 0.6, coat: 0.25, blur: 0.8 }),
    rug2: clay('#e0a258', { rough: 0.6, coat: 0.25, blur: 0.8 }),
    brass: clay('#d9a24c', { rough: 0.28, metal: 0.6, coat: 1, blur: 0.06 }),
    dark: clay('#17171c', { rough: 0.25, coat: 1, blur: 0.05 }),
  };
  const boards = canvasTex(1024, 1024, (g) => {
    // eight rows of two boards; every joint and every shade closes on itself where the picture repeats
    const cols = ['#b98055', '#b2794e', '#c08860', '#ad7449', '#b77d52'];
    for (let j = 0; j < 8; j++) {
      const off = (j * 397) % 512;
      for (let k = -1; k < 3; k++) {
        g.fillStyle = cols[(j * 3 + ((k + 2) % 2) * 2) % 5];
        g.fillRect(off + k * 512, j * 128, 512, 128);
        g.fillStyle = 'rgba(70,34,16,.55)';
        g.fillRect(off + k * 512, j * 128, 3, 128);
      }
      g.fillStyle = 'rgba(70,34,16,.5)';
      g.fillRect(0, j * 128, 1024, 3);
    }
  });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  const floor = mk(new THREE.PlaneGeometry(400, 48), clay('#ffffff', { map: boards, rep: [200, 24], rough: 0.34, spec: 0.12, coat: 1, mirror: true }), scene, false);
  floor.rotation.x = -Math.PI / 2;
  const WZ = -0.86;
  mk(new THREE.PlaneGeometry(400, 40), M.wall, scene, false).position.set(0, 20, WZ);
  mk(new THREE.BoxGeometry(400, 0.13, 0.035), M.trim, scene).position.set(0, 0.065, WZ + 0.017);

  const side = mk(new THREE.PlaneGeometry(24, 40), clay('#6ea5bb', { coat: 0, glow: '#2c5063', glowK: 0.42 }), scene, false);
  side.rotation.y = Math.PI / 2;
  const sideSkirt = mk(new THREE.BoxGeometry(0.035, 0.13, 24), M.trim, scene);

  const rug = new THREE.Group();
  const rugs = [stretchy(2.9, 0.03, 1.36, 0.014, M.rug, 3), stretchy(2.66, 0.034, 1.12, 0.014, M.rug2, 3), stretchy(2.56, 0.038, 1.02, 0.014, M.rug, 3)];
  rug.add(...rugs.map((x) => x.m));
  rug.position.set(0, 0.014, 0.72);
  scene.add(rug);

  // sofa
  const sofa = new THREE.Group();
  scene.add(sofa);
  const base = plump(2, 0.22, 0.88, 0.07, 0.008, M.sofa);
  base.m.position.set(0, 0.22, 0);
  const back = plump(2, 0.62, 0.26, 0.12, 0.012, M.sofa);
  back.m.position.set(0, 0.66, -0.36);
  back.m.rotation.x = -0.1;
  const seats = [0, 1].map(() => plump(1, 0.17, 0.72, 0.078, 0.02, M.sofa));
  const pads = [0, 1].map(() => plump(1, 0.42, 0.18, 0.086, 0.03, M.sofa));
  sofa.add(base.m, back.m, ...seats.map((s) => s.m), ...pads.map((s) => s.m));
  const armsG = [-1, 1].map(() => plump(0.24, 0.5, 0.9, 0.115, 0.014, M.sofa).m);
  sofa.add(...armsG);
  const feet = [0, 1, 2, 3].map(() => mk(new THREE.CylinderGeometry(0.028, 0.018, 0.13, 20), M.wood, sofa));
  const cushion = plump(0.36, 0.36, 0.13, 0.058, 0.045, M.cream).m;
  sofa.add(cushion);

  // floor lamp
  const lamp = new THREE.Group();
  scene.add(lamp);
  mk(new THREE.CylinderGeometry(0.15, 0.16, 0.025, 40), M.brass, lamp).position.y = 0.0125;
  mk(new THREE.CylinderGeometry(0.011, 0.011, 1.55, 16), M.brass, lamp).position.y = 0.78;
  const shadeM = clay('#ffe2b4', { coat: 0.25, blur: 0.5, side: THREE.DoubleSide });
  const shade = mk(new THREE.CylinderGeometry(0.13, 0.24, 0.29, 48, 1, true), shadeM, lamp, false);
  shade.position.y = 1.6;
  const bulbM = lit('#fff0cf');
  mk(new THREE.SphereGeometry(0.05, 20, 14), bulbM, lamp, false).position.y = 1.58;

  // side table, mugs
  const table = new THREE.Group();
  scene.add(table);
  mk(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 48), M.wood, table).position.y = 0.5;
  mk(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 16), M.wood, table).position.y = 0.25;
  mk(new THREE.CylinderGeometry(0.13, 0.14, 0.02, 40), M.wood, table).position.y = 0.01;
  const makeMug = (c: string) => {
    const g = new THREE.Group();
    const m = clay(c, { rough: 0.25, coat: 1, blur: 0.05 });
    mk(new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.042, 0.008], [0.044, 0.085], [0.039, 0.085], [0.037, 0.07], [0, 0.068]].map(([a, b]) => new THREE.Vector2(a, b)), 36), m, g);
    const e = mk(new THREE.TorusGeometry(0.024, 0.007, 10, 24), m, g);
    e.position.set(0.05, 0.045, 0);
    const t = mk(new THREE.CircleGeometry(0.0375, 30), clay('#5a2f1c', { rough: 0.2, coat: 1, blur: 0.05 }), g, false);
    t.rotation.x = -Math.PI / 2;
    t.position.y = 0.0705;
    scene.add(g);
    return g;
  };
  const mug = makeMug('#f0b354');
  const mug2 = makeMug('#e9ddc9');

  // the window and its night
  const win = new THREE.Group();
  scene.add(win);
  const roofs = (g: CanvasRenderingContext2D, body: string, glass: string) => {
    g.fillStyle = body;
    for (const [x, y, w] of [[0, 640, 120], [100, 600, 90], [190, 660, 150], [320, 615, 80], [390, 650, 130]]) g.fillRect(x, y, w, 200);
    g.fillStyle = glass;
    for (const [x, y] of [[126, 630], [152, 662], [342, 640], [430, 680], [48, 672]]) g.fillRect(x, y, 13, 17);
  };
  const skyTex = (stops: string[], stars: number, body: string, glass: string) =>
    canvasTex(512, 768, (g) => {
      const k = g.createLinearGradient(0, 0, 0, 768);
      stops.forEach((c, i) => k.addColorStop(i / (stops.length - 1), c));
      g.fillStyle = k;
      g.fillRect(0, 0, 512, 768);
      let s = 7;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 70; i++) {
        g.fillStyle = `rgba(255,250,235,${(0.35 + rnd() * 0.6) * stars})`;
        g.beginPath();
        g.arc(rnd() * 512, rnd() * 520, 0.8 + rnd() * 1.6, 0, 7);
        g.fill();
      }
      roofs(g, body, glass);
    });
  const skies = [
    skyTex(['#2b3566', '#7a5a86', '#e58a5e', '#ffc27a'], 0.15, '#2a2f4e', '#ffd99a'),
    skyTex(['#0f2140', '#1b3b63', '#27507c', '#7da0b8'], 1, '#1b3450', '#ffce86'),
    skyTex(['#3a5684', '#7d93b8', '#e9b9a2', '#ffe0b0'], 0.05, '#46587a', '#7f8aa0'),
  ].map((t, i) => {
    const m = lit('#ffffff', 1, t);
    m.transparent = i !== 1;
    m.depthWrite = i === 1;
    const p = mk(new THREE.PlaneGeometry(1.06, 1.34), m, win, false);
    p.position.z = -0.012 + 0.0015 * [1, 0, 2][i];
    p.renderOrder = [1, 0, 2][i];
    return { m, p };
  });
  const moonM = lit('#fff3d6', 1.25);
  const moon = mk(new THREE.CircleGeometry(0.105, 48), moonM, win, false);
  const bar = (w: number, h: number, x: number, y: number, d = 0.07) => mk(rb(w, h, d, 0.012, 3), M.trim, win).position.set(x, y, 0.01);
  bar(1.2, 0.07, 0, 0.69);
  bar(1.2, 0.07, 0, -0.69);
  bar(0.07, 1.4, -0.56, 0);
  bar(0.07, 1.4, 0.56, 0);
  bar(0.035, 1.34, 0, 0, 0.045);
  bar(1.08, 0.035, 0, 0.12, 0.045);
  bar(1.36, 0.045, 0, -0.745, 0.17);
  const rod = mk(new THREE.CylinderGeometry(0.013, 0.013, 2.05, 16), M.brass, win);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 0.84, 0.1);
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(0.42, 1.78, 64, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const t = (0.89 - y) / 1.78;
      p.setZ(i, 0.034 * Math.sin(x * 47 + s) * (0.75 + 0.35 * t) + 0.01 * Math.sin(x * 23 + y * 2));
      p.setX(i, x * (0.86 + 0.16 * t));
    }
    g.computeVertexNormals();
    mk(g, clay('#f0e0c4', { rough: 0.5, coat: 0.45, blur: 0.4, side: THREE.DoubleSide }), win).position.set(s * 0.76, -0.05, 0.1);
  }

  // the photo of the two of them
  const frame = new THREE.Group();
  scene.add(frame);
  mk(rb(0.5, 0.4, 0.035, 0.012, 3), M.wood, frame);
  const photo = canvasTex(384, 300, (g) => {
    g.fillStyle = '#f2dcb6';
    g.fillRect(0, 0, 384, 300);
    g.fillStyle = '#eab368';
    g.beginPath();
    g.arc(192, 150, 104, 0, 7);
    g.fill();
    const who = (x: number, y: number, top: string, hair: string, skin: string, bun: boolean) => {
      g.fillStyle = top;
      g.beginPath();
      g.ellipse(x, 318, 70, 112, 0, 0, 7);
      g.fill();
      if (bun) { g.fillStyle = hair; g.beginPath(); g.arc(x, y - 58, 19, 0, 7); g.fill(); }
      g.fillStyle = hair;
      g.beginPath();
      g.arc(x, y - 6, 53, 0, 7);
      g.fill();
      g.fillStyle = skin;
      g.beginPath();
      g.ellipse(x, y + 8, 43, 39, 0, 0, 7);
      g.fill();
      g.strokeStyle = '#3a211a';
      g.lineWidth = 5;
      g.lineCap = 'round';
      for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 17, y + 6, 6.5, Math.PI, 0); g.stroke(); }
      g.beginPath();
      g.arc(x, y + 16, 10, 0.3, Math.PI - 0.3);
      g.stroke();
    };
    who(148, 168, PAL.navy, '#3b2419', '#eeb58c', false);
    who(240, 178, '#efd9b4', '#8a4a25', '#d9966a', true);
  });
  mk(new THREE.PlaneGeometry(0.42, 0.32), clay('#ffffff', { map: photo, coat: 0.9, blur: 0.1 }), frame, false).position.z = 0.0185;

  const shelf = new THREE.Group();
  scene.add(shelf);
  mk(rb(1.0, 0.035, 0.2, 0.01, 3), M.wood, shelf);
  let bx = -0.4;
  for (const [w, h, c, tilt] of [[0.045, 0.23, '#e9ddc9', 0], [0.035, 0.2, '#cf5a33', 0], [0.055, 0.25, '#2d4a73', 0], [0.04, 0.21, '#e0a352', 0], [0.04, 0.22, '#e9ddc9', 0.24]] as const) {
    const b = mk(rb(w, h, 0.15, 0.006, 2), clay(c, { coat: 0.8, blur: 0.2 }), shelf);
    b.position.set(bx + w / 2 + (tilt ? 0.03 : 0), 0.018 + h / 2, 0);
    b.rotation.z = tilt;
    bx += w + 0.006;
  }
  mk(new THREE.LatheGeometry(new THREE.SplineCurve([[0.03, 0], [0.066, 0.045], [0.06, 0.1], [0.026, 0.145], [0.032, 0.175]].map(([a, b]) => new THREE.Vector2(a, b))).getPoints(30), 40), clay('#e9ddc9', { rough: 0.25, coat: 1, blur: 0.06 }), shelf).position.set(0.3, 0.018, 0);

  // phone
  const phone = new THREE.Group();
  scene.add(phone);
  mk(rb(0.088, 0.17, 0.011, 0.0052, 3), M.dark, phone);
  const scrTex = canvasTex(160, 320, (g) => {
    g.fillStyle = '#dcebff';
    g.fillRect(0, 0, 160, 320);
    g.fillStyle = '#8fb6ea';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.roundRect(i % 2 ? 46 : 14, 40 + i * 52, 100, 36, 12); g.fill(); }
  });
  const scrM = lit('#bfe0ff', 1, scrTex);
  const screen = mk(new THREE.PlaneGeometry(0.078, 0.158), scrM, phone, false);
  screen.position.z = 0.0062;

  // the clock and its ten minutes
  const clock = new THREE.Group();
  scene.add(clock);
  const rim = mk(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 64), M.wood, clock);
  rim.rotation.x = Math.PI / 2;
  const face = mk(new THREE.CircleGeometry(0.183, 64), clay('#f8efdc', { coat: 0.7, blur: 0.15 }), clock, false);
  face.position.z = 0.0262;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const t = mk(new THREE.BoxGeometry(i % 3 ? 0.007 : 0.012, i % 3 ? 0.018 : 0.028, 0.004), M.wood, clock, false);
    t.position.set(Math.sin(a) * 0.158, Math.cos(a) * 0.158, 0.028);
    t.rotation.z = -a;
  }
  const hand = (w: number, l: number, z: number) => {
    const p = new THREE.Group();
    const h = mk(rb(w, l, 0.006, 0.0028, 2), M.dark, p, false);
    h.position.set(0, l / 2 - 0.018, z);
    clock.add(p);
    return p;
  };
  const hourH = hand(0.016, 0.105, 0.034);
  const minH = hand(0.011, 0.155, 0.041);
  const tenM = lit('#ff9a3d', 1.1);
  const ten = mk(new THREE.RingGeometry(0.0, 0.142, 48, 1, Math.PI / 2 - Math.PI / 3, Math.PI / 3), tenM, clock, false);
  ten.position.z = 0.0275;
  mk(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 20), M.brass, clock, false).rotation.x = Math.PI / 2;

  // the tape measure: a strip that runs along the seat, and its case
  const tapeTex = canvasTex(256, 64, (g) => {
    g.fillStyle = '#ffd24a';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#3a2a12';
    for (let i = 0; i < 10; i++) g.fillRect(i * 25.6 + 1, 0, 3.2, i === 0 ? 50 : i === 5 ? 34 : 20);
  });
  tapeTex.wrapS = THREE.RepeatWrapping;
  const tapeM = clay('#ffffff', { map: tapeTex, coat: 0.5, blur: 0.3, side: THREE.DoubleSide });
  const tape = mk(new THREE.PlaneGeometry(1, 0.062), tapeM);
  tape.rotation.x = -Math.PI / 2 + 0.05;
  const tapeEnd = mk(rb(0.008, 0.026, 0.07, 0.003, 2), M.brass);
  const tapeBox = new THREE.Group();
  scene.add(tapeBox);
  mk(rb(0.115, 0.112, 0.074, 0.03, 5), clay('#f0aa1e', { rough: 0.25, coat: 1, blur: 0.08 }), tapeBox);
  for (const z of [-0.038, 0.038]) {
    const d = mk(new THREE.CylinderGeometry(0.035, 0.035, 0.004, 40), M.dark, tapeBox, false);
    d.rotation.x = Math.PI / 2;
    d.position.z = z;
  }

  // the small alarm in the chest, the question that goes round the head
  const heartM = lit('#ff5a3c');
  const heart = mk(new THREE.SphereGeometry(0.021, 28, 20), heartM, scene, false);
  const ringTex = canvasTex(8192, 328, (g) => {
    g.scale(2, 2);
    g.font = '620 126px "Inter Variable", Inter, "DejaVu Sans", sans-serif';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    const q = 'est-ce que je compte encore ?';
    const w = g.measureText(q).width;
    for (let i = 0; i < 2; i++) g.fillText(q, (i + 0.5) * 2048 - w / 2, 88);
  });
  ringTex.wrapS = THREE.RepeatWrapping;
  const ringM = lit('#ffe9c4', 1.15, ringTex);
  ringM.defines.CUT = 1;
  const ring = mk(new THREE.CylinderGeometry(0.46, 0.46, 0.115, 160, 1, true), ringM, scene, false);
  const ringB = lit('#ffe9c4', 0.2, ringTex);
  ringB.defines.CUT = 1;
  ringB.side = THREE.BackSide;
  mk(ring.geometry, ringB, ring, false);
  // the alarm sends small waves
  const waves = [0, 1].map(() => {
    const m = lit('#ff6a4a');
    m.transparent = true;
    m.depthWrite = false;
    return { m, o: mk(new THREE.TorusGeometry(0.05, 0.0035, 10, 56), m, scene, false) };
  });

  const you = makePerson({ skin: '#f4b48c', hair: '#4a2a1d', top: PAL.navy, legs: '#454c66', sock: '#f0ab4c', style: 'court' });
  const them = makePerson({ skin: '#d8905f', hair: '#8a4320', top: '#fbe9c9', legs: '#93695a', sock: '#f6ead6', style: 'carre' });
  scene.add(you.root, them.root);
  for (const p of [you, them]) p.root.traverse((o) => { if ((o as THREE.Mesh).castShadow) o.layers.enable(CAST); });

  const camera = new THREE.PerspectiveCamera(30, 9 / 16, 0.12, 260);
  scene.background = null;

  let half = 0.7;
  const rugHalf = () => half;
  const setLen = (len: number, puff: number) => {
    half = (len + 1.1) / 2;
    base.set(len + 0.3);
    back.set(len + 0.2);
    rugs[0].set(len + 1.1);
    rugs[1].set(len + 0.86);
    rugs[2].set(len + 0.76);
    seats.forEach((s, i) => {
      s.set(len / 2 - 0.006);
      s.m.position.set(((i ? 1 : -1) * len) / 4, 0.395 - 0.02 * puff, 0.09);
      s.m.scale.y = 1 - 0.22 * puff;
    });
    pads.forEach((s, i) => {
      s.set(len / 2 - 0.02);
      s.m.position.set(((i ? 1 : -1) * len) / 4, 0.68 + 0.02 * puff, -0.2);
      s.m.scale.set(1, 1 + 0.12 * puff, 1 + 0.2 * puff);
      s.m.rotation.x = -0.16;
    });
    armsG.forEach((a, i) => a.position.set((i ? 1 : -1) * (len / 2 + 0.115), 0.4, 0.02));
    feet.forEach((f, i) => f.position.set((i % 2 ? 1 : -1) * (len / 2 + 0.08), 0.06, i < 2 ? 0.34 : -0.34));
  };
  const hv = (p: Pose, side: 'L' | 'R'): V3 => (side === 'L' ? p.handL : p.handR) ?? [side === 'L' ? 0.13 : -0.13, 0.13, 0.27];

  /** Pose everything for one state. */
  const pose = (s: State, w: number, h: number) => {
    setLen(s.len, s.puff ?? 0);
    you.pose({ y: SEAT, z: 0.05, ...s.you });
    them.pose({ y: SEAT, z: 0.05, ...s.them });
    const lx = s.len / 2 + 0.02;
    const lz = -0.67;
    lamp.position.set(lx, 0, lz);
    cushion.position.set(s.len / 2 - 0.13, 0.66, -0.03);
    cushion.rotation.set(-0.22, -0.32, 0.08);
    table.position.set(-s.len / 2 - 0.56, 0, 0.12);
    mug.visible = s.tableMug ?? true;
    mug.position.set(-s.len / 2 - 0.62, 0.515, 0.02);
    mug2.visible = !!s.mug;
    if (s.mug) {
      them.root.updateMatrixWorld();
      const q = new THREE.Vector3(...hv(s.them, s.mug.hand)).add(new THREE.Vector3(0, -0.012, 0.055));
      mug2.position.copy(them.root.localToWorld(q));
      mug2.rotation.y = (s.them.turn ?? 0) + (s.mug.hand === 'L' ? 0.6 : 2.5);
    }
    side.visible = sideSkirt.visible = !!s.sideWall;
    side.position.set(-s.len / 2 - 2.1, 20, WZ + 12);
    sideSkirt.position.set(-s.len / 2 - 2.085, 0.065, WZ + 12);
    win.position.set(s.windowX, 2.02, WZ + 0.03);
    const hr = s.hour ?? 1;
    const dusk = s.day ? s.day[0] : Math.max(0, 1 - hr);
    const dawn = s.day ? s.day[1] : Math.max(0, hr - 1);
    skies[0].m.uniforms.alpha.value = dusk;
    skies[2].m.uniforms.alpha.value = dawn;
    skies[0].p.visible = dusk > 0.002;
    skies[2].p.visible = dawn > 0.002;
    const mp = (hr - 1) * 0.5 + 0.58; // where the moon is on its arc
    moon.position.set(-0.62 + 1.24 * mp + 0.14, 0.42 - 0.55 * (mp - 0.62) * (mp - 0.62) * 2.4, -0.004);
    moon.visible = Math.abs(moon.position.x) < 0.44 && dusk + dawn < (s.day ? 0.35 : 9);
    shine(moonM, '#fff3d6', 1.25 - 0.5 * dawn);
    frame.position.set(s.frameX ?? 0, 1.6, WZ + 0.03);
    frame.visible = s.frameX !== undefined;
    frame.scale.setScalar(THREE.MathUtils.clamp(0.76 + (s.len / 2 - 0.74) * 0.6, 0.76, 1));
    shelf.position.set(s.shelfX ?? lx + 0.12, 2.3, WZ + 0.11);

    // phone
    const ph = s.phone;
    phone.visible = !!ph;
    let coldAt = new THREE.Vector3();
    if (ph?.at) {
      phone.position.set(...ph.at);
      phone.rotation.set(...(ph.rot ?? [0, 0, 0]), 'YXZ');
      phone.updateMatrixWorld();
      coldAt = phone.localToWorld(new THREE.Vector3(0, 0, 0.1));
    } else if (ph) {
      you.root.updateMatrixWorld();
      const q = new THREE.Vector3(...hv(s.you, 'R')).lerp(new THREE.Vector3(...hv(s.you, 'L')), 0.5).add(new THREE.Vector3(0, 0.085, 0.022));
      phone.position.copy(you.root.localToWorld(q.clone()));
      phone.rotation.set(-0.62, Math.PI + (s.you.turn ?? 0), 0, 'YXZ');
      coldAt = you.root.localToWorld(q.clone().add(new THREE.Vector3(0, 0.0, 0.2)));
    }
    shine(scrM, '#bfe0ff', ph ? 0.12 + 1.5 * ph.light : 0);

    clock.visible = !!s.clock;
    if (s.clock) {
      clock.scale.setScalar(1.3);
      clock.position.set(s.clock.x, s.clock.y, WZ + 0.026);
      minH.rotation.z = (-s.clock.min / 60) * Math.PI * 2;
      hourH.rotation.z = -((9 + s.clock.min / 60) / 12) * Math.PI * 2;
      const k = Math.max(0.0001, s.clock.ten);
      ten.visible = k > 0.002;
      ten.geometry.setDrawRange(0, Math.floor(48 * 6));
      (ten.geometry as THREE.BufferGeometry).dispose();
      ten.geometry = new THREE.RingGeometry(0, 0.142, 40, 1, Math.PI / 2 - (Math.PI / 3) * k, (Math.PI / 3) * k);
    }

    // the tape runs from the partner's knee to you, along the front of the seat
    const tp = s.tape ?? 0;
    const x1 = s.them.x - 0.3;
    const x0 = s.you.x + 0.24;
    const tl = Math.max(0.001, (x1 - x0) * tp);
    tape.visible = tapeEnd.visible = tapeBox.visible = tp > 0;
    tape.scale.x = tl;
    const ty = 0.489;
    tape.position.set(x1 - tl / 2, ty, 0.33);
    tapeM.uniforms.rep.value.set(tl / 0.12, 1);
    tapeEnd.position.set(x1 - tl, ty + 0.006, 0.33);
    tapeBox.position.set(x1 + 0.05, ty + 0.05, 0.33);

    // the alarm sits on the chest
    const hk = s.heart ?? 0;
    heart.visible = hk > 0.01;
    const chest = new THREE.Vector3();
    if (hk > 0.01 || s.ring) {
      them.root.updateMatrixWorld();
      chest.copy(them.root.localToWorld(new THREE.Vector3(0.045 + 0.32 * (s.them.lean ?? 0), 0.335, 0.148 + 0.3 * (s.them.slump ?? 0))));
      heart.position.copy(chest);
      heart.scale.setScalar(0.82 + 0.3 * hk);
      shine(heartM, '#ff5a3a', 0.8 + 5.2 * hk);
    }
    waves.forEach((q, i) => {
      const a = s.heartAge ?? -1;
      const u = a < 0 ? -1 : ((a / 0.86 + i * 0.5) % 1);
      q.o.visible = a > i * 0.43 && u >= 0;
      if (!q.o.visible) return;
      q.o.position.copy(chest).add(new THREE.Vector3(0, 0, 0.012));
      q.o.rotation.set(-0.25, s.them.turn ?? 0, 0);
      q.o.scale.setScalar(0.5 + 2.1 * u);
      shine(q.m, '#ff6a4a', 2.2);
      q.m.uniforms.alpha.value = 0.75 * (1 - u) * (1 - u);
    });
    ring.visible = !!s.ring && s.ring.k > 0.01;
    if (s.ring && ring.visible) {
      const c = them.root.localToWorld(new THREE.Vector3(0.7 * (s.them.lean ?? 0), 0.845, 0.02 + 0.6 * (s.them.slump ?? 0)));
      ring.position.copy(c);
      ring.scale.set((0.7 + 0.3 * s.ring.k), 0.6 + 0.4 * s.ring.k, 0.7 + 0.3 * s.ring.k);
      ring.rotation.set(0.13, 0, -0.07);
      ring.rotateY(s.ring.rot);
      shine(ringM, '#ffe2b0', 1.25 * s.ring.k);
      shine(ringB, '#9fb4c4', 0.24 * s.ring.k);
    }

    shine(shadeM, '#ffa349', 1.05 * s.lamp);
    shine(bulbM, '#fff0cf', 0.15 + 2.2 * s.lamp);
    // only the glows that are on
    const glows: { p: THREE.Vector3; c: THREE.Vector3; r: number }[] = [
      { p: new THREE.Vector3(lx, 1.62, lz + 0.1), c: v3(PAL.lamp, 0.62 * s.lamp), r: 6 },
      { p: coldAt, c: v3('#8cc4ff', ph ? ph.light * 0.3 : 0), r: 2.6 },
      { p: new THREE.Vector3(s.them.x - 0.75, 1.55, 0.95), c: v3('#ffc98c', s.halo ?? 0), r: 3.2 },
      { p: chest.clone().add(new THREE.Vector3(0, 0.02, 0.09)), c: v3('#ff5434', 0.075 * hk), r: 3 },
    ].filter((g) => g.c.x + g.c.z > 0.002);
    L.ptN.value = glows.length;
    glows.forEach((g, i) => {
      L.ptPos.value[i].copy(g.p);
      L.ptCol.value[i].copy(g.c);
      L.ptDist.value[i] = 1 / (g.r * g.r);
    });
    const studio = 0.3 + 0.7 * (s.key ?? s.lamp);
    L.boxA.value.copy(v3('#fff3e4', 9.5 * studio));
    L.boxB.value.copy(v3('#cfe3ff', 4.2 * (0.35 + 0.65 * studio)));
    L.sky.value.copy(v3('#a8c4dc', 0.16 * s.dome));
    L.ground.value.copy(v3('#b07a55', 0.16 * s.dome));

    camera.aspect = w / h;
    camera.fov = s.cam.fov;
    camera.position.set(...s.cam.from);
    camera.lookAt(...s.cam.to);
    camera.updateProjectionMatrix();
    return { lx, lz, dusk, dawn };
  };
  const warm = v3('#ffcf9e');
  const cool = v3('#8fb6e0');
  const keyC = v3('#ffd9b0');

  /** Is any bare floor in the picture? Only then is its reflection worth drawing. */
  const seesFloor = () => {
    camera.updateMatrixWorld();
    for (let i = 0; i <= 6; i++)
      for (let j = 0; j <= 10; j++) {
        const d = new THREE.Vector3((i / 6) * 2 - 1, (j / 10) * 2 - 1, 0.5).unproject(camera).sub(camera.position).normalize();
        if (d.y > -0.02) continue;
        const k = -camera.position.y / d.y;
        const x = camera.position.x + d.x * k;
        const z = camera.position.z + d.z * k;
        const L2 = rugHalf();
        if (z > -0.86 && k < 30 && (Math.abs(x) > L2 || z > 1.41)) return true;
      }
    return false;
  };
  /** Draw a moment. `at(u)` gives the state at u (-0.5..0.5) inside the open shutter: what moves leaves a true motion blur. */
  const draw = (at: (u: number) => State, w: number, h: number, n: number) => {
    const s = at(0);
    // how many of the passes each far light gets
    const parts = [
      { k: 'dome', I: 2.3 * s.dome },
      { k: 'key', I: 1.7 * (s.key ?? s.lamp) },
      { k: 'moon', I: 0.85 * s.sky },
    ].filter((p) => p.I > 0.001) as { k: 'dome' | 'key' | 'moon'; I: number }[];
    const wt = parts.map((p) => (p.k === 'dome' ? 1.25 : 1) * Math.sqrt(p.I) + 0.25);
    const tot = wt.reduce((a, b) => a + b, 0);
    const count = wt.map((x) => Math.max(1, Math.round((x / tot) * n)));
    count[0] += n - count.reduce((a, b) => a + b, 0);
    const order: { p: (typeof parts)[number]; i: number; c: number }[] = [];
    parts.forEach((p, a) => { for (let i = 0; i < count[a]; i++) order.push({ p, i, c: count[a] }); });
    pose(s, w, h);
    stage.render(scene, camera, {
      w,
      h,
      n,
      floor: seesFloor() ? floor : undefined,
      grade: { exposure: 1.14, bloom: 0.55, tint: [1, 1, 1], sat: 1.12, lift: [0.004, 0.006, 0.012], ...s.grade },
      pass: (i) => {
        const q = at(halton(i, 2) - 0.5);
        const { lx, lz, dusk, dawn } = pose(q, w, h);
        const mid = new THREE.Vector3(0, 0.7, 0.2);
        const R = Math.max(2.6, q.len / 2 + 1.5);
        const moonC = v3('#7fb0e6').lerp(v3('#ff9d6a'), 0.75 * dusk).lerp(v3('#ffd9b8'), 0.6 * dawn);
        const o = order[i];
        const a = halton(o.i, 2) * Math.PI * 2;
        const u = halton(o.i, 3);
        const v = halton(o.i, 5);
        const g = n / o.c;
        let pos: THREE.Vector3;
        let col: THREE.Vector3;
        let spread: number;
        if (o.p.k === 'moon') {
          pos = new THREE.Vector3(-5.6 + 3 * (u - 0.5), 5.4 + 2.6 * (v - 0.5), 7 + 2 * (halton(o.i, 2) - 0.5));
          col = moonC.clone();
          spread = 0.011;
        } else if (o.p.k === 'key') {
          pos = new THREE.Vector3(4.4 + 3.2 * (v - 0.5), 4.6 + 2.2 * (u - 0.5), 8 + 1.5 * (halton(o.i, 2) - 0.5));
          col = keyC.clone();
          spread = 0.011;
        } else {
          const y = 0.06 + 0.94 * u;
          const m = Math.sqrt(Math.max(0, 1 - y * y));
          pos = new THREE.Vector3(m * Math.cos(a), y, Math.abs(m * Math.sin(a)) * 0.9 + 0.1).normalize();
          col = cool.clone().lerp(warm, THREE.MathUtils.clamp(0.5 + 0.55 * pos.x, 0, 1) * Math.min(1, q.lamp));
          pos.multiplyScalar(11);
          spread = 0.012;
        }
        const lr = 0.085 * Math.cbrt(halton(i, 7));
        const cz = 2 * halton(i, 5) - 1;
        const sz = Math.sqrt(1 - cz * cz);
        const b = halton(i, 2) * Math.PI * 2;
        return { far: { pos, col: col.multiplyScalar(o.p.I * g), spread: spread * (2.6 / R) }, lamp: new THREE.Vector3(lx + lr * sz * Math.cos(b), 1.6 + lr * cz, lz + lr * sz * Math.sin(b)), lampCol: v3(PAL.lamp, 15 * q.lamp), lampAim: new THREE.Vector3(lx - 0.35, 0, 0.55), center: mid, radius: R, focus: q.cam.focus ?? camera.position.distanceTo(new THREE.Vector3(...q.cam.to)), aperture: q.cam.aperture ?? 0.02 };
      },
    });
  };
  return { draw };
};
