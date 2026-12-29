// The living room: a sofa that can stretch, a lamp, a window, and the two people. Posed by one plain state object.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { halton, makeStage, type Grade } from './engine';
import { cloth, makeLimb, makePerson, type Pose } from './people';

export const PAL = { wall: '#5b8598', floor: '#a9764f', sofa: '#cf5a33', cream: '#f3e3c8', navy: '#2d4a73', wood: '#7a4a2e', night: '#14263f', lamp: '#ffb765' };
export const SEAT = 0.47;

export type State = {
  len: number; // free seat length between the arms, metres
  you: Pose; // -x side
  them: Pose; // +x side
  cam: { from: [number, number, number]; to: [number, number, number]; fov: number; focus?: number; aperture?: number };
  lamp: number;
  lampX?: number;
  sky: number;
  dome: number;
  phone?: number; // light of the screen in your hand
  phoneFlat?: boolean;
  windowX?: number;
  frost?: number;
  orbs?: { p: [number, number, number]; r: number; k: number }[];
  halo?: number; // warm light on the partner's face when they are far away
  key?: number; // soft warm light on the faces, from the front
  door?: number; // 0..1 water behind the door
  frameX?: number;
  hideYou?: boolean;
  hideThem?: boolean;
  hideSofa?: boolean;
  mug?: boolean;
  fog?: [number, number];
  grade?: Partial<Grade>;
};

const canvasTex = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d') as CanvasRenderingContext2D);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

/** A box whose flat middle stretches along x while its rounded ends keep their shape. */
const stretchy = (w: number, h: number, d: number, r: number, mat: THREE.Material, puff = 0) => {
  const g = new RoundedBoxGeometry(w, h, d, 7, r);
  const p = g.attributes.position as THREE.BufferAttribute;
  const base = Float32Array.from(p.array as Float32Array);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  void puff;
  return {
    m,
    set: (nw: number) => {
      const e = (nw - w) / 2;
      for (let i = 0; i < p.count; i++) p.setX(i, base[i * 3] + Math.sign(base[i * 3]) * e);
      p.needsUpdate = true;
    },
  };
};

export const buildWorld = (r: THREE.WebGLRenderer) => {
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const stage = makeStage(r);
  const scene = new THREE.Scene();
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D = scene, cast = true) => {
    const x = new THREE.Mesh(g, m);
    x.castShadow = cast;
    x.receiveShadow = true;
    p.add(x);
    return x;
  };
  const rb = (w: number, h: number, d: number, k: number) => new RoundedBoxGeometry(w, h, d, 6, k);
  const M = {
    wall: cloth(PAL.wall, { rough: 0.95, fuzz: 0, weave: 0.02 }),
    sofa: cloth(PAL.sofa, { rough: 0.92, fuzz: 0.42, weave: 0.16 }),
    cream: cloth(PAL.cream, { rough: 0.9, fuzz: 0.2, weave: 0.1 }),
    wood: cloth(PAL.wood, { rough: 0.55, fuzz: 0.1, weave: 0.1 }),
    trim: cloth('#e9ddc9', { rough: 0.7, fuzz: 0.1 }),
    rug: cloth('#e8d3b2', { rough: 1, fuzz: 0.3, weave: 0.34 }),
    rug2: cloth('#d9a05b', { rough: 1, fuzz: 0.3, weave: 0.3 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c79345', roughness: 0.35, metalness: 0.35 }),
    dark: new THREE.MeshStandardMaterial({ color: '#17171c', roughness: 0.4 }),
  };
  // floor: long boards, painted once
  const boards = canvasTex(1024, 1024, (g) => {
    const cols = ['#a9764f', '#a37049', '#b07d55', '#a67350', '#9f6d47'];
    for (let j = 0; j < 8; j++) {
      const off = (j * 397) % 1024;
      for (let k = -1; k < 2; k++) {
        g.fillStyle = cols[(j * 3 + k + 5) % 5];
        g.fillRect(off + k * 1024 - 512, j * 128, 1024, 128);
        g.fillStyle = 'rgba(60,30,14,.5)';
        g.fillRect(off + k * 1024 - 512, j * 128, 3, 128);
      }
      g.fillStyle = 'rgba(60,30,14,.45)';
      g.fillRect(0, j * 128, 1024, 3);
    }
  });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  boards.repeat.set(80, 24);
  const floor = mk(new THREE.PlaneGeometry(160, 48), new THREE.MeshStandardMaterial({ map: boards, roughness: 0.6 }), scene, false);
  floor.rotation.x = -Math.PI / 2;
  const WZ = -0.86;
  const wall = mk(new THREE.PlaneGeometry(160, 40), M.wall, scene, false);
  wall.position.set(0, 20, WZ);
  const skirt = mk(new THREE.BoxGeometry(160, 0.13, 0.035), M.trim, scene);
  skirt.position.set(0, 0.065, WZ + 0.017);

  // rug
  const rug = new THREE.Group();
  const rugA = stretchy(2.9, 0.03, 1.36, 0.014, M.rug);
  const rugB = stretchy(2.66, 0.034, 1.12, 0.014, M.rug2);
  const rugC = stretchy(2.56, 0.038, 1.02, 0.014, M.rug);
  rug.add(rugA.m, rugB.m, rugC.m);
  rug.position.set(0, 0.014, 0.72);
  scene.add(rug);

  // sofa
  const sofa = new THREE.Group();
  scene.add(sofa);
  const base = stretchy(2, 0.22, 0.88, 0.06, M.sofa);
  base.m.position.set(0, 0.22, 0);
  const back = stretchy(2, 0.62, 0.26, 0.12, M.sofa);
  back.m.position.set(0, 0.66, -0.36);
  back.m.rotation.x = -0.1;
  const seats = [0, 1].map(() => stretchy(1, 0.17, 0.72, 0.075, M.sofa));
  const pads = [0, 1].map(() => stretchy(1, 0.42, 0.18, 0.088, M.sofa));
  sofa.add(base.m, back.m, ...seats.map((s) => s.m), ...pads.map((s) => s.m));
  const armsG = [-1, 1].map(() => {
    const a = mk(rb(0.24, 0.5, 0.9, 0.11), M.sofa, sofa);
    a.position.y = 0.38;
    return a;
  });
  const feet = [0, 1, 2, 3].map(() => {
    const f = mk(new THREE.CylinderGeometry(0.028, 0.018, 0.13, 20), M.wood, sofa);
    f.position.y = 0.06;
    return f;
  });
  const cushion = mk(rb(0.36, 0.36, 0.14, 0.068), M.cream, sofa);

  // floor lamp
  const lamp = new THREE.Group();
  scene.add(lamp);
  mk(new THREE.CylinderGeometry(0.15, 0.16, 0.025, 40), M.brass, lamp).position.y = 0.0125;
  mk(new THREE.CylinderGeometry(0.011, 0.011, 1.55, 16), M.brass, lamp).position.y = 0.78;
  const shadeM = new THREE.MeshStandardMaterial({ color: '#ffe2b4', emissive: '#ffa349', emissiveIntensity: 1, roughness: 0.9, side: THREE.DoubleSide });
  const shade = mk(new THREE.CylinderGeometry(0.13, 0.24, 0.29, 48, 1, true), shadeM, lamp);
  shade.position.y = 1.6;
  shade.castShadow = false;
  const bulb = mk(new THREE.SphereGeometry(0.05, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff0cf' }), lamp, false);
  bulb.position.y = 1.58;
  const spot = new THREE.SpotLight(PAL.lamp, 1, 14, 1.2, 0.85, 1.7);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0006;
  spot.shadow.normalBias = 0.02;
  spot.shadow.camera.near = 0.15;
  const glow = new THREE.PointLight(PAL.lamp, 1, 6, 1.8);
  scene.add(spot, spot.target, glow);

  const halo = new THREE.PointLight('#ffc98c', 0, 3.2, 1.7);
  scene.add(halo);

  // side table, mug
  const table = new THREE.Group();
  scene.add(table);
  mk(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 48), M.wood, table).position.y = 0.5;
  mk(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 16), M.wood, table).position.y = 0.25;
  mk(new THREE.CylinderGeometry(0.13, 0.14, 0.02, 40), M.wood, table).position.y = 0.01;
  const mug = new THREE.Group();
  const mugM = cloth('#f0b354', { rough: 0.45, fuzz: 0.1 });
  mk(new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.042, 0.008], [0.044, 0.085], [0.039, 0.085], [0.037, 0.016], [0, 0.014]].map(([a, b]) => new THREE.Vector2(a, b)), 36), mugM, mug);
  const ear = mk(new THREE.TorusGeometry(0.024, 0.007, 10, 24), mugM, mug);
  ear.position.set(0.05, 0.045, 0);
  scene.add(mug);

  // window with the night outside
  const win = new THREE.Group();
  scene.add(win);
  const sky = canvasTex(512, 768, (g) => {
    const k = g.createLinearGradient(0, 0, 0, 768);
    k.addColorStop(0, '#0f2140');
    k.addColorStop(0.55, '#27507c');
    k.addColorStop(1, '#7da0b8');
    g.fillStyle = k;
    g.fillRect(0, 0, 512, 768);
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255,250,235,${0.35 + rnd() * 0.6})`;
      g.beginPath();
      g.arc(rnd() * 512, rnd() * 520, 0.8 + rnd() * 1.6, 0, 7);
      g.fill();
    }
    // quiet roofs
    g.fillStyle = '#1b3450';
    for (const [x, y, w] of [[0, 640, 120], [100, 600, 90], [190, 660, 150], [320, 615, 80], [390, 650, 130]]) g.fillRect(x, y, w, 200);
    g.fillStyle = '#ffce86';
    for (const [x, y] of [[126, 630], [152, 662], [342, 640], [430, 680], [48, 672]]) g.fillRect(x, y, 13, 17);
  });
  const skyM = new THREE.MeshBasicMaterial({ map: sky });
  const pane = mk(new THREE.PlaneGeometry(1.06, 1.34), skyM, win, false);
  pane.position.z = -0.012;
  const moon = mk(new THREE.CircleGeometry(0.105, 48), new THREE.MeshBasicMaterial({ color: '#fff3d6' }), win, false);
  moon.position.set(0.24, 0.4, -0.004);
  const bar = (w: number, h: number, x: number, y: number, d = 0.07) => {
    const b = mk(rb(w, h, d, 0.012), M.trim, win);
    b.position.set(x, y, 0.01);
  };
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
    const g = new THREE.PlaneGeometry(0.42, 1.78, 70, 24);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const t = (0.89 - y) / 1.78;
      p.setZ(i, 0.034 * Math.sin(x * 47 + s) * (0.75 + 0.35 * t) + 0.01 * Math.sin(x * 23 + y * 2));
      p.setX(i, x * (0.86 + 0.16 * t));
    }
    g.computeVertexNormals();
    const c = mk(g, (() => { const m = cloth('#ead7b8', { rough: 0.95, fuzz: 0.25, weave: 0.12 }); m.side = THREE.DoubleSide; return m; })(), win);
    c.position.set(s * 0.76, -0.05, 0.1);
  }

  // the photo of the two of them
  const frame = new THREE.Group();
  scene.add(frame);
  mk(rb(0.5, 0.4, 0.035, 0.012), M.wood, frame);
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
  const ph = mk(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshStandardMaterial({ map: photo, roughness: 0.7 }), frame, false);
  ph.position.z = 0.0185;

  // a shelf with a few books
  const shelf = new THREE.Group();
  scene.add(shelf);
  mk(rb(1.0, 0.035, 0.2, 0.01), M.wood, shelf);
  let bx = -0.4;
  for (const [w, h, c, tilt] of [[0.045, 0.23, '#e9ddc9', 0], [0.035, 0.2, '#cf5a33', 0], [0.055, 0.25, '#2d4a73', 0], [0.04, 0.21, '#e0a352', 0], [0.04, 0.22, '#e9ddc9', 0.24]] as const) {
    const b = mk(rb(w, h, 0.15, 0.006), cloth(c, { rough: 0.8, fuzz: 0.1 }), shelf);
    b.position.set(bx + w / 2 + (tilt ? 0.03 : 0), 0.018 + h / 2, 0);
    b.rotation.z = tilt;
    bx += w + 0.006;
  }
  const vase = mk(new THREE.LatheGeometry(new THREE.SplineCurve([[0.03, 0], [0.066, 0.045], [0.06, 0.1], [0.026, 0.145], [0.032, 0.175]].map(([a, b]) => new THREE.Vector2(a, b))).getPoints(30), 40), cloth('#e9ddc9', { rough: 0.6, fuzz: 0.1 }), shelf);
  vase.position.set(0.3, 0.018, 0);

  // phone
  const phone = new THREE.Group();
  scene.add(phone);
  mk(rb(0.088, 0.17, 0.011, 0.0052), M.dark, phone);
  const scr = new THREE.MeshBasicMaterial({ color: '#bfe0ff' });
  const screen = mk(new THREE.PlaneGeometry(0.078, 0.158), scr, phone, false);
  screen.position.z = 0.0062;
  const cold = new THREE.PointLight('#8cc4ff', 0, 2.6, 1.6);
  scene.add(cold);

  // door with water behind it (subject 5), only shown when asked
  const door = new THREE.Group();
  scene.add(door);
  const leaf = mk(rb(0.92, 1.98, 0.06, 0.02), M.cream, door);
  leaf.position.set(0, 1.0, 0.03);
  for (const y of [1.45, 0.58]) {
    const k = mk(rb(0.64, y > 1 ? 0.72 : 0.68, 0.03, 0.014), M.cream, door);
    k.position.set(0, y, 0.058);
  }
  const knob = mk(new THREE.SphereGeometry(0.036, 24, 18), M.brass, door);
  knob.position.set(0.37, 0.98, 0.1);
  for (const [w, h, x, y] of [[1.16, 0.11, 0, 2.06], [0.11, 2.1, -0.52, 1.05], [0.11, 2.1, 0.52, 1.05]]) {
    const k = mk(rb(w, h, 0.11, 0.015), M.trim, door);
    k.position.set(x, y, 0.045);
  }
  const waterM = new THREE.MeshPhysicalMaterial({ color: '#49b4ec', roughness: 0.06, transparent: true, opacity: 0.86, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
  const pool = (() => {
    const s = new THREE.Shape();
    const n = 90;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const q = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5 + 2.2) + 0.04 * Math.sin(a * 8);
      const x = Math.cos(a) * q * 1.05;
      const y = Math.sin(a) * q * 0.62;
      if (i === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.009, bevelSegments: 5 });
  })();
  const puddle = mk(pool, waterM, door, false);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0.05, 0.01, 0.58);
  const jets = new THREE.Group();
  door.add(jets);
  for (const [x, y, l, a] of [[-0.462, 0.62, 0.16, 2.5], [0.462, 0.85, 0.13, 0.7], [-0.462, 1.18, 0.1, 2.6]] as const) {
    const jet = makeLimb(waterM, 0.016, 0.026, 26, 12);
    const pts = [0, 0.3, 0.6, 0.85, 1].map((u) => new THREE.Vector3(x + Math.cos(a) * l * u * 1.9, y + 0.05 * u * (1 - u) - u * u * (y - 0.03), 0.07 + l * 2 * u));
    jet.place(pts);
    jet.mesh.castShadow = false;
    jets.add(jet.mesh);
  }

  // small lights sent from one to the other (subject 3)
  const orbM = new THREE.MeshBasicMaterial({ color: '#ffd58a' });
  const orbs = [0, 1, 2, 3, 4, 5].map(() => mk(new THREE.SphereGeometry(1, 28, 20), orbM.clone(), scene, false));
  const orbL = new THREE.PointLight('#ffc26b', 0, 3, 1.6);
  scene.add(orbL);

  // frost (subject 2)
  const snow = new THREE.Group();
  scene.add(snow);
  const iceM = new THREE.MeshPhysicalMaterial({ color: '#d6efff', roughness: 0.12, transparent: true, opacity: 0.78, clearcoat: 1 });
  {
    let s = 91;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      const f = mk(new THREE.SphereGeometry(0.004 + rnd() * 0.008, 10, 8), new THREE.MeshBasicMaterial({ color: '#e8f6ff' }), snow, false);
      f.position.set((rnd() - 0.5) * 4.4, 0.3 + rnd() * 2.6, -0.6 + rnd() * 2.2);
    }
    for (let i = 0; i < 46; i++) {
      const h = 0.07 + rnd() * 0.2;
      const c = mk(new THREE.ConeGeometry(0.017 + rnd() * 0.014, h, 12), iceM, snow);
      const side = i < 26;
      c.rotation.x = Math.PI;
      c.position.set(-1.25 + (2.5 * (i % (side ? 26 : 20))) / (side ? 25 : 19) + rnd() * 0.05, (side ? 0.325 : 0.915) - h / 2, side ? 0.45 : -0.225);
    }
  }

  const you = makePerson({ skin: '#eeb088', hair: '#35211a', top: PAL.navy, legs: '#3b3f4c', sock: '#e0a352', style: 'court' });
  const them = makePerson({ skin: '#cf8a5e', hair: '#7a3d1f', top: '#f2dfbd', legs: '#8a6a58', sock: '#e9ddc9', style: 'carre' });
  scene.add(you.root, them.root);

  const moonL = new THREE.DirectionalLight('#7fb0e6', 1);
  const domeL = new THREE.DirectionalLight('#ffffff', 1);
  for (const l of [moonL, domeL]) {
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    l.shadow.bias = -0.0005;
    l.shadow.normalBias = 0.03;
    scene.add(l, l.target);
  }
  const keyL = new THREE.DirectionalLight('#ffd9b0', 1);
  keyL.castShadow = true;
  keyL.shadow.mapSize.set(1024, 1024);
  keyL.shadow.bias = -0.0005;
  keyL.shadow.normalBias = 0.03;
  scene.add(keyL, keyL.target);
  const amb = new THREE.HemisphereLight('#a8c4dc', '#b07a55', 0.2);
  scene.add(amb);
  const camera = new THREE.PerspectiveCamera(30, 9 / 16, 0.1, 80);
  scene.background = new THREE.Color('#22394a');

  const setLen = (L: number) => {
    base.set(L + 0.3);
    back.set(L + 0.2);
    rugA.set(L + 1.1);
    rugB.set(L + 0.86);
    rugC.set(L + 0.76);
    seats.forEach((s, i) => {
      s.set(L / 2 - 0.006);
      s.m.position.set(((i ? 1 : -1) * L) / 4, 0.395, 0.09);
    });
    pads.forEach((s, i) => {
      s.set(L / 2 - 0.02);
      s.m.position.set(((i ? 1 : -1) * L) / 4, 0.68, -0.2);
      s.m.rotation.x = -0.16;
    });
    armsG.forEach((a, i) => a.position.set((i ? 1 : -1) * (L / 2 + 0.115), 0.4, 0.02));
    feet.forEach((f, i) => f.position.set((i % 2 ? 1 : -1) * (L / 2 + 0.08), 0.06, i < 2 ? 0.34 : -0.34));
  };

  const draw = (s: State, w: number, h: number, n: number) => {
    setLen(s.len);
    sofa.visible = !s.hideSofa;
    you.root.visible = !s.hideYou;
    them.root.visible = !s.hideThem;
    you.pose({ y: SEAT, z: 0.05, ...s.you });
    them.pose({ y: SEAT, z: 0.05, ...s.them });
    const lx = s.lampX ?? s.len / 2 + 0.02;
    const lz = -0.67;
    lamp.position.set(lx, 0, lz);
    cushion.position.set(s.len / 2 - 0.13, 0.66, -0.03);
    cushion.rotation.set(-0.22, -0.32, 0.08);
    table.position.set(-s.len / 2 - 0.56, 0, 0.12);
    mug.visible = s.mug ?? true;
    mug.position.set(-s.len / 2 - 0.5, 0.515, 0.17);
    win.position.set(s.windowX ?? 0, 2.02, WZ + 0.03);
    frame.position.set(s.frameX ?? 0, 1.6, WZ + 0.03);
    frame.visible = s.frameX !== undefined;
    shelf.position.set(lx + 0.12, 2.3, WZ + 0.11);
    shelf.visible = s.frameX !== undefined;
    // phone in your two hands, tilted to your face
    const pg = s.phone ?? 0;
    phone.visible = pg > 0 || !!s.phoneFlat;
    if (s.phoneFlat) {
      phone.position.set(-s.len / 2 - 0.62, 0.522, 0.06);
      phone.rotation.set(Math.PI / 2, 0, 0.5);
      cold.intensity = 0;
    } else {
      you.root.updateMatrixWorld();
      const q = new THREE.Vector3(...((s.you.handR ?? [0, 0.3, 0.3]) as [number, number, number])).lerp(new THREE.Vector3(...((s.you.handL ?? [0, 0.3, 0.3]) as [number, number, number])), 0.5).add(new THREE.Vector3(0, 0.085, 0.022));
      phone.position.copy(you.root.localToWorld(q.clone()));
      phone.rotation.set(-0.62, Math.PI + (s.you.turn ?? 0), 0, 'YXZ');
      cold.position.copy(you.root.localToWorld(q.clone().add(new THREE.Vector3(0, 0.1, -0.06))));
      cold.intensity = pg * 0.42;
      scr.color.set('#bfe0ff').multiplyScalar(0.4 + 1.3 * pg);
    }
    door.visible = s.door !== undefined;
    door.position.set(0, 0, WZ);
    win.visible = s.door === undefined;
    const os = s.orbs ?? [];
    orbs.forEach((o, i) => {
      o.visible = i < os.length;
      if (!o.visible) return;
      o.position.set(...os[i].p);
      o.scale.setScalar(os[i].r);
      (o.material as THREE.MeshBasicMaterial).color.set('#ffd08a').multiplyScalar(os[i].k);
    });
    orbL.intensity = os.length ? 0.5 * os[0].k : 0;
    if (os.length) orbL.position.set(...os[0].p);
    snow.visible = !!s.frost;
    M.sofa.color.set(PAL.sofa).lerp(new THREE.Color('#c3dbe6'), (s.frost ?? 0) * 0.86);
    M.wall.color.set(PAL.wall).lerp(new THREE.Color('#7f9fb2'), (s.frost ?? 0) * 0.7);

    shadeM.emissiveIntensity = 1.05 * s.lamp;
    (bulb.material as THREE.MeshBasicMaterial).color.set('#fff0cf').multiplyScalar(0.15 + 2.2 * s.lamp);
    glow.intensity = 0.62 * s.lamp;
    glow.position.set(lx, 1.62, lz + 0.1);
    spot.intensity = 15 * s.lamp;
    halo.intensity = s.halo ?? 0;
    halo.position.set(s.them.x - 0.75, 1.55, 0.95);
    scene.fog = s.fog ? new THREE.Fog('#16283a', s.fog[0], s.fog[1]) : null;
    amb.intensity = 0.16 * s.dome;

    camera.aspect = w / h;
    camera.fov = s.cam.fov;
    camera.position.set(...s.cam.from);
    camera.lookAt(...s.cam.to);
    camera.updateProjectionMatrix();
    const target = new THREE.Vector3(...s.cam.to);
    const R = Math.max(2.6, s.len / 2 + 1.6);
    const mid = new THREE.Vector3(0, 0.7, 0.2);
    for (const l of [moonL, domeL, keyL]) {
      const c = l.shadow.camera;
      c.left = c.bottom = -R;
      c.right = c.top = R;
      c.near = 0.5;
      c.far = 24;
      c.updateProjectionMatrix();
      l.target.position.copy(mid);
    }
    const warm = new THREE.Color('#ffcf9e');
    const cool = new THREE.Color('#8fb6e0');
    stage.render(scene, camera, {
      w,
      h,
      n,
      focus: s.cam.focus ?? camera.position.distanceTo(target),
      aperture: s.cam.aperture ?? 0.02,
      grade: { exposure: 1, bloom: 0.5, tint: [1, 1, 1], sat: 1.06, lift: [0.004, 0.006, 0.012], ...s.grade },
      sample: (i) => {
        const a = halton(i, 2) * Math.PI * 2;
        const u = halton(i, 3);
        const v = halton(i, 5);
        // a fading person is absent from that share of the averaged renders: clean transparency, no overlaps
        if (!s.hideYou) you.root.visible = halton(i, 13) >= (s.you.ghost ?? 0);
        // the lamp: a ball of light inside the shade
        const lr = 0.085 * Math.cbrt(halton(i, 7));
        const cz = 2 * v - 1;
        const sz = Math.sqrt(1 - cz * cz);
        spot.position.set(lx + lr * sz * Math.cos(a), 1.6 + lr * cz, lz + lr * sz * Math.sin(a));
        spot.target.position.set(lx - 0.35, 0, 0.55);
        // the night through a big window behind the camera's left
        moonL.position.copy(mid).add(new THREE.Vector3(-5.6 + 3.0 * (u - 0.5), 5.4 + 2.6 * (v - 0.5), 7 + 2 * (halton(i, 7) - 0.5)));
        moonL.intensity = 0.85 * s.sky;
        keyL.position.copy(mid).add(new THREE.Vector3(4.4 + 3.2 * (v - 0.5), 4.6 + 2.2 * (u - 0.5), 8 + 1.5 * (halton(i, 7) - 0.5)));
        keyL.intensity = 1.7 * (s.key ?? s.lamp);
        // the room's own light: one direction of the whole sky each time (gives the occlusion in corners and under things)
        const y = 0.06 + 0.94 * u;
        const q = Math.sqrt(Math.max(0, 1 - y * y));
        const dir = new THREE.Vector3(q * Math.cos(a), y, Math.abs(q * Math.sin(a)) * 0.9 + 0.1).normalize();
        domeL.position.copy(mid).addScaledVector(dir, 11);
        domeL.intensity = 2.3 * s.dome;
        domeL.color.copy(cool).lerp(warm, THREE.MathUtils.clamp(0.5 + 0.55 * dir.x, 0, 1) * Math.min(1, s.lamp));
      },
    });
  };
  return { draw };
};
