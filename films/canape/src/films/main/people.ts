// The two people: rounded clay figures posed by a few plain numbers.
import * as THREE from 'three';

export const cloth = (color: string, o: { rough?: number; fuzz?: number; weave?: number } = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.86, metalness: 0 });
  const fuzz = o.fuzz ?? 0.32;
  const weave = o.weave ?? 0;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nfloat hh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat nn(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }')
      .replace('#include <color_fragment>', `#include <color_fragment>\n float nz = nn(vObj * 90.0) * 0.6 + nn(vObj * 34.0) * 0.4; diffuseColor.rgb *= 1.0 + ${weave.toFixed(3)} * (nz - 0.5);`)
      // cloth catches light at grazing angles
      .replace('#include <opaque_fragment>', `float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0); outgoingLight += rim * ${fuzz.toFixed(3)} * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * 1.6;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `cloth${fuzz}-${weave}`;
  return m;
};

/** A tapered rounded limb through points, rebuilt in place each frame. */
export const makeLimb = (mat: THREE.Material, r0: number, r1: number, rings = 22, sides = 16) => {
  const g = new THREE.BufferGeometry();
  const nCap = 6;
  const total = rings + 1 + nCap * 2;
  const P = new Float32Array(total * (sides + 1) * 3);
  const N = new Float32Array(P.length);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  const idx: number[] = [];
  for (let i = 0; i < total - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j;
      idx.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1);
    }
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const place = (pts: THREE.Vector3[]) => {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const fr = c.computeFrenetFrames(rings, false);
    let k = 0;
    const ring = (o: THREE.Vector3, n: THREE.Vector3, b: THREE.Vector3, t: THREE.Vector3, r: number, slope: number) => {
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        const cx = Math.cos(a);
        const cy = Math.sin(a);
        const dx = n.x * cx + b.x * cy;
        const dy = n.y * cx + b.y * cy;
        const dz = n.z * cx + b.z * cy;
        P[k] = o.x + dx * r;
        P[k + 1] = o.y + dy * r;
        P[k + 2] = o.z + dz * r;
        const q = Math.sqrt(1 - slope * slope);
        N[k] = dx * q + t.x * slope;
        N[k + 1] = dy * q + t.y * slope;
        N[k + 2] = dz * q + t.z * slope;
        k += 3;
      }
    };
    const s = c.getPointAt(0);
    const e = c.getPointAt(1);
    for (let i = 0; i < nCap; i++) {
      const a = ((i / nCap) * Math.PI) / 2;
      ring(s.clone().addScaledVector(fr.tangents[0], -r0 * Math.cos(a)), fr.normals[0], fr.binormals[0], fr.tangents[0], r0 * Math.sin(a), -Math.cos(a));
    }
    for (let i = 0; i <= rings; i++) {
      const u = i / rings;
      ring(c.getPointAt(u), fr.normals[i], fr.binormals[i], fr.tangents[i], r0 + (r1 - r0) * u, 0);
    }
    for (let i = nCap - 1; i >= 0; i--) {
      const a = ((i / nCap) * Math.PI) / 2;
      ring(e.clone().addScaledVector(fr.tangents[rings], r1 * Math.cos(a)), fr.normals[rings], fr.binormals[rings], fr.tangents[rings], r1 * Math.sin(a), Math.cos(a));
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
  };
  return { mesh, place };
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export type Pose = {
  x: number;
  y?: number;
  z?: number;
  turn?: number; // whole body, radians, + turns to its left (+x)
  lean?: number; // sideways, + to +x
  slump?: number; // forward
  yaw?: number;
  pitch?: number; // + looks down
  roll?: number;
  handL?: [number, number, number]; // the +x hand, in body space
  handR?: [number, number, number];
  kneeL?: [number, number, number];
  kneeR?: [number, number, number];
  footL?: [number, number, number];
  footR?: [number, number, number];
  lid?: number; // 0 open, 1 closed
  smile?: number; // -1 sad, 1 happy
  brow?: number; // + worried
  gaze?: [number, number];
  ghost?: number;
};

export const makePerson = (o: { skin: string; hair: string; top: string; legs: string; sock: string; style: 'court' | 'carre' }) => {
  const root = new THREE.Group();
  const torso = new THREE.Group();
  const head = new THREE.Group();
  root.add(torso);
  torso.add(head);
  const skin = cloth(o.skin, { rough: 0.62, fuzz: 0.22 });
  const top = cloth(o.top, { fuzz: 0.5, weave: 0.22 });
  const legs = cloth(o.legs, { fuzz: 0.4, weave: 0.14 });
  const hairM = cloth(o.hair, { rough: 0.55, fuzz: 0.35 });
  const mats = [skin, top, legs, hairM];
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D) => {
    const x = new THREE.Mesh(g, m);
    x.castShadow = x.receiveShadow = true;
    p.add(x);
    return x;
  };
  const prof = new THREE.CatmullRomCurve3([[0, 0], [0.13, 0.0], [0.2, 0.05], [0.207, 0.14], [0.186, 0.27], [0.15, 0.39], [0.1, 0.475], [0.06, 0.505], [0, 0.51]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
  const body = mk(new THREE.LatheGeometry(prof.getPoints(60).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 48), top, torso);
  body.scale.z = 0.84;
  // a soft roll collar
  const collar = mk(new THREE.TorusGeometry(0.083, 0.03, 16, 40), top, torso);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.492;
  collar.scale.set(1, 0.92, 1);
  head.position.y = 0.5;
  const HR = 0.212;
  const HY = 0.192;
  const sk = mk(new THREE.SphereGeometry(HR, 56, 40), skin, head);
  sk.position.y = HY;
  sk.scale.set(1.02, 0.97, 0.97);
  const hg = new THREE.SphereGeometry(1, 120, 90);
  {
    const p = hg.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const b = o.style === 'court' ? v.y * 0.92 - v.z * 0.74 + 0.23 + 0.16 * v.x : v.y * 0.5 - v.z * 0.92 + 0.36 - 0.1 * v.x * Math.max(0, v.z);
      const lock = 0.006 * Math.sin(Math.atan2(v.x, v.y + 0.4) * 9 + v.z * 3) * smooth(0, 0.4, b);
      const full = o.style === 'court' ? 0.232 + 0.02 * smooth(0.5, 1, v.y) : 0.236 + 0.022 * smooth(0.2, -0.6, v.y);
      v.multiplyScalar(0.19 + (full + lock - 0.19) * smooth(-0.02, 0.085, b));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    hg.computeVertexNormals();
  }
  const hair = mk(hg, hairM, head);
  hair.position.y = HY + 0.004;
  if (o.style === 'court') {
    for (const [x, y, z, s, rz] of [[0.03, 0.235, 0.07, 1, -0.5], [-0.05, 0.238, 0.03, 0.85, 0.35], [0.0, 0.245, -0.03, 0.9, -0.15]] as const) {
      const t = mk(new THREE.SphereGeometry(0.05, 24, 18), hairM, head);
      t.position.set(x, HY + y - 0.012, z);
      t.scale.set(0.95 * s, 0.75 * s, 1.35 * s);
      t.rotation.set(-0.5, 0, rz);
    }
  } else {
    const bun = mk(new THREE.SphereGeometry(0.088, 36, 26), hairM, head);
    bun.position.set(0, HY + 0.245, -0.1);
    bun.scale.set(1.04, 0.9, 1);
    const tie = mk(new THREE.TorusGeometry(0.05, 0.016, 12, 30), top, head);
    tie.position.set(0, HY + 0.19, -0.082);
    tie.rotation.x = Math.PI / 2 - 0.4;
  }
  const on = (yaw: number, pitch: number, r = HR * 0.985) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch) * r * 1.02, HY + Math.sin(pitch) * r * 0.97, Math.cos(yaw) * Math.cos(pitch) * r * 0.97);
  const dark = new THREE.MeshStandardMaterial({ color: '#1d1512', roughness: 0.25 });
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blushM = new THREE.MeshStandardMaterial({ color: '#e2604a', roughness: 0.9, transparent: true, opacity: 0.3, depthWrite: false });
  const eyes = [-1, 1].map((s) => {
    const g = new THREE.Group();
    const yaw = 0.37 * s;
    g.position.copy(on(yaw, -0.03, HR * 0.99));
    g.rotation.y = yaw;
    const e = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), dark);
    e.scale.set(0.0235, 0.031, 0.012);
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 12, 10), white);
    w.position.set(0.0085, 0.012, 0.0115);
    g.add(e, w);
    head.add(g);
    const ch = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), blushM);
    ch.position.copy(on(0.68 * s, -0.33, HR * 0.965));
    ch.lookAt(ch.position.clone().multiplyScalar(2).sub(new THREE.Vector3(0, HY, 0)));
    ch.scale.set(0.04, 0.028, 0.012);
    head.add(ch);
    return { g, e, w, s, yaw };
  });
  const browM = hairM;
  const brows = eyes.map(() => {
    const l = makeLimb(browM, 0.0072, 0.0052, 10, 10);
    head.add(l.mesh);
    return l;
  });
  const mouth = makeLimb(new THREE.MeshStandardMaterial({ color: '#7a2f28', roughness: 0.6 }), 0.0062, 0.0062, 16, 10);
  head.add(mouth.mesh);
  const nose = mk(new THREE.SphereGeometry(0.019, 20, 16), skin, head);
  nose.position.copy(on(0, -0.17, HR * 1.0));
  const ears = [-1, 1].map((s) => {
    const e = mk(new THREE.SphereGeometry(0.036, 20, 16), skin, head);
    e.position.set(s * 0.213, HY - 0.022, 0.012);
    e.scale.set(0.55, 1, 0.8);
    return e;
  });
  ears.forEach((e) => (e.visible = o.style === 'court'));
  const arms = [1, -1].map((s) => {
    const l = makeLimb(top, 0.064, 0.05);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.052, 28, 20), skin);
    h.castShadow = h.receiveShadow = true;
    root.add(l.mesh, h);
    return { l, h, s };
  });
  const lg = [1, -1].map((s) => {
    const l = makeLimb(legs, 0.086, 0.06, 28, 18);
    const f = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), cloth(o.sock, { fuzz: 0.4, weave: 0.2 }));
    f.scale.set(0.062, 0.05, 0.108);
    f.castShadow = f.receiveShadow = true;
    root.add(l.mesh, f);
    return { l, f, s };
  });
  const V = (a: [number, number, number]) => new THREE.Vector3(...a);
  const pose = (p: Pose) => {
    root.position.set(p.x, p.y ?? 0, p.z ?? 0);
    root.rotation.y = p.turn ?? 0;
    torso.rotation.set(p.slump ?? 0, 0, -(p.lean ?? 0));
    head.rotation.set((p.pitch ?? 0) - (p.slump ?? 0) * 0.5, p.yaw ?? 0, -(p.roll ?? 0), 'YXZ');
    torso.updateMatrix();
    arms.forEach((a) => {
      const sh = new THREE.Vector3(0.137 * a.s, 0.385, 0.0).applyMatrix4(torso.matrix);
      const t = V((a.s > 0 ? p.handL : p.handR) ?? [0.13 * a.s, 0.13, 0.27]);
      const mid = sh.clone().lerp(t, 0.5);
      const bend = Math.max(0, 0.42 - sh.distanceTo(t)) * 0.62;
      mid.add(new THREE.Vector3(a.s * bend * 0.75, -bend * 0.8, -bend * 0.25));
      const dir = t.clone().sub(mid).normalize();
      a.l.place([sh, sh.clone().lerp(mid, 0.55).add(new THREE.Vector3(a.s * 0.012, 0.004, 0)), mid, t]);
      a.h.position.copy(t).addScaledVector(dir, 0.034);
    });
    lg.forEach((l) => {
      const knee = V((l.s > 0 ? p.kneeL : p.kneeR) ?? [0.105 * l.s, 0.085, 0.4]);
      const foot = V((l.s > 0 ? p.footL : p.footR) ?? [0.105 * l.s, -0.37, 0.43]);
      const hip = new THREE.Vector3(0.088 * l.s, 0.075, 0.03);
      const k2 = knee.clone().add(foot.clone().sub(knee).normalize().multiplyScalar(0.05));
      l.l.place([hip, hip.clone().lerp(knee, 0.8), k2, k2.clone().lerp(foot, 0.5), foot]);
      l.f.position.copy(foot).add(new THREE.Vector3(0, -0.04, 0.045));
    });
    const lid = p.lid ?? 0;
    const g = p.gaze ?? [0, 0];
    eyes.forEach((e, i) => {
      e.g.position.copy(on(e.yaw + g[0] * 0.13, -0.03 + g[1] * 0.11, HR * 0.992));
      e.g.rotation.y = e.yaw + g[0] * 0.13;
      e.e.scale.y = 0.031 * (1 - 0.86 * lid);
      e.e.position.y = -0.008 * lid;
      e.w.visible = lid < 0.55;
      const br = p.brow ?? 0;
      const c = e.yaw;
      const y0 = 0.245 + 0.05 * Math.max(0, br);
      brows[i].place([on(c - 0.13 * e.s, y0 + 0.09 * br, HR * 1.012), on(c, y0 + 0.03, HR * 1.018), on(c + 0.13 * e.s, y0 - 0.07 * br - 0.02, HR * 1.012)]);
    });
    const sm = p.smile ?? 0;
    const mw = 0.15 + 0.05 * Math.max(0, sm);
    const my = -0.4;
    mouth.place([on(-mw, my + 0.075 * sm, HR * 1.0), on(-mw * 0.5, my - 0.012 * sm, HR * 1.004), on(0, my - 0.03 * sm, HR * 1.006), on(mw * 0.5, my - 0.012 * sm, HR * 1.004), on(mw, my + 0.075 * sm, HR * 1.0)]);
  };
  return { root, pose, mats };
};
