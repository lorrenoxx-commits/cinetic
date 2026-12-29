// The film as one function of time (seconds): what every shot shows, how the two people act, how long the sofa is.
// The times below are those of the first edit. warp.json maps them onto the finished voice track (public/vo.json),
// phrase by phrase, so picture and words move together and a shorter pause plays a quicker gesture.
import mouth from './mouth.json';
import warp from './warp.json';
import type { Pose } from './people';
import type { State, V3 } from './world';

export const FPS = 30;
export const FRAMES = warp.frames;

/* ---------- small tools ---------- */
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const io = (p: number) => { const x = clamp(p); return x * x * x * (x * (x * 6 - 15) + 10); };
const out = (p: number) => 1 - Math.pow(1 - clamp(p), 3.2);
const at = (t: number, a: number, d: number, e = io) => e((t - a) / d);
/** Keyframes [time, value, ease]; eases between neighbours. */
const K = (t: number, k: [number, number, ((p: number) => number)?][]) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t < k[i][0]) return mix(k[i - 1][1], k[i][1], (k[i][2] ?? io)((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
};
/** A push that starts at once, overshoots a little and settles: the step response of a soft spring. */
const spring = (t: number, a = 6.2, w = 9.4) => (t <= 0 ? 0 : 1 - Math.exp(-a * t) * (Math.cos(w * t) + (a / w) * Math.sin(w * t)));

/* ---------- the sofa ---------- */
const PULL = 69.0;
const HIT = 70.62;
export const lenAt = (t: number) => {
  if (t < 8.86) return 1.46 + 0.89 * spring(t - 0.12, 5.2, 7.6) + 0.95 * spring(t - 7.78);
  if (t < 17.3) return mix(3.3, 1.42, spring(t - 8.86, 7.5, 6.5));
  if (t < 35.05) return 1.42 + 0.72 * spring(t - 20.34) + 0.9 * spring(t - 23.14) + 1.2 * spring(t - 25.88);
  if (t < 42.2) return 4.24 + 1.9 * at(t, 35.75, 1.7);
  if (t < 52.2) return 6.14 + 0.85 * spring(t - 43.42) + 0.85 * spring(t - 44.52) + 0.7 * spring(t - 45.98) + 0.86 * at(t, 47.2, 3.6);
  if (t < PULL) return 9.4;
  if (t < HIT) return mix(9.4, 1.36, Math.pow((t - PULL) / (HIT - PULL), 2.5));
  const s = t - HIT;
  return 1.36 - 0.2 * Math.exp(-6.2 * s) * Math.sin(13 * s);
};
const vel = (t: number) => (lenAt(t + 0.02) - lenAt(t - 0.02)) / 0.04;

/* ---------- acting ---------- */
type Full = Required<Omit<Pose, 'x' | 'y' | 'z' | 'talk' | 'ghost'>>;
const REST: Full = { turn: 0, lean: 0, slump: 0.04, yaw: 0, pitch: 0.04, roll: 0, handL: [0.13, 0.13, 0.28], handR: [-0.13, 0.13, 0.28], kneeL: [0.105, 0.085, 0.4], kneeR: [-0.105, 0.085, 0.4], footL: [0.105, -0.37, 0.43], footR: [-0.105, -0.37, 0.43], lid: 0.04, smile: 0.2, brow: 0, gaze: [0, 0] };
const P = (o: Partial<Full>): Full => ({ ...REST, ...o });
const blend = (a: Full, b: Full, p: number): Full => {
  const o = {} as Record<string, number | number[]>;
  for (const k of Object.keys(REST) as (keyof Full)[]) {
    const x = a[k];
    const y = b[k];
    o[k] = Array.isArray(x) ? x.map((v, i) => mix(v, (y as number[])[i], p)) : mix(x as number, y as number, p);
  }
  return o as unknown as Full;
};
/** [start, pose, seconds to get there]; 0 seconds is a cut. */
const act = (t: number, s: [number, Full, number?][]) => {
  let cur = s[0][1];
  for (const [a, p, d = 0.6] of s.slice(1)) {
    if (t < a) break;
    cur = d === 0 ? p : blend(cur, p, io((t - a) / d));
  }
  return cur;
};
const PH: Pick<Full, 'handL' | 'handR'> = { handL: [0.055, 0.33, 0.285], handR: [-0.055, 0.33, 0.285] };

const Y = {
  phone: P({ ...PH, turn: -0.12, slump: 0.16, pitch: 0.4, yaw: -0.05, smile: 0, lid: 0.3, brow: 0.16 }),
  phoneIn: P({ ...PH, turn: -0.2, slump: 0.2, pitch: 0.46, yaw: -0.1, smile: -0.05, lid: 0.34, brow: 0.14 }),
  cuddle: P({ turn: 0.1, lean: 0.03, yaw: 0.3, roll: 0.1, smile: 0.9, brow: 0.1, handL: [0.1, 0.12, 0.3], handR: [-0.12, 0.13, 0.27] }),
  tellA: P({ turn: 0.34, lean: -0.02, yaw: 0.34, pitch: 0.02, roll: -0.04, smile: 0.9, brow: 0.35, handL: [0.24, 0.42, 0.34], handR: [-0.1, 0.36, 0.38] }),
  tellB: P({ turn: 0.3, lean: 0.04, yaw: 0.36, pitch: -0.06, roll: 0.07, smile: 1, brow: 0.25, handL: [0.2, 0.3, 0.38], handR: [-0.2, 0.46, 0.32] }),
  listen: P({ turn: 0.32, lean: 0.03, yaw: 0.36, pitch: 0.06, roll: 0.12, smile: 0.75, brow: 0.2, handL: [0.12, 0.17, 0.32], handR: [-0.08, 0.17, 0.32] }),
  buzz: P({ turn: 0.02, yaw: -0.12, pitch: 0.36, smile: 0.25, slump: 0.08, handL: [0.12, 0.14, 0.29], handR: [-0.1, 0.2, 0.3], lid: 0.2 }),
  excuse: P({ handL: [0.06, 0.24, 0.33], handR: [-0.05, 0.24, 0.33], turn: 0.04, slump: 0.1, pitch: 0.2, yaw: 0.3, smile: 0.25, lid: 0.12, brow: 0.3 }),
  turned: P({ turn: 0.72, slump: 0.02, yaw: 0.34, pitch: 0.02, smile: 0.35, brow: 0.35, handL: [0.12, 0.15, 0.31], handR: [-0.1, 0.16, 0.31], lid: 0 }),
  ask: P({ turn: 0.72, slump: 0.07, yaw: 0.36, pitch: -0.02, roll: 0.07, smile: 0.7, brow: 0.45, handL: [0.24, 0.3, 0.4], handR: [-0.08, 0.2, 0.36], lid: 0 }),
  laugh: P({ turn: 0.36, lean: -0.04, slump: -0.05, yaw: 0.34, pitch: -0.1, roll: -0.05, smile: 1, brow: 0.3, lid: 0.8, handL: [0.17, 0.2, 0.33], handR: [-0.1, 0.22, 0.3] }),
  hold: P({ turn: 0.36, lean: -0.02, yaw: 0.36, pitch: 0.1, roll: 0.05, smile: 0.9, brow: 0.15, kneeL: [0.085, 0.085, 0.4], footL: [0.02, -0.37, 0.41], handL: [0.2, 0.17, 0.3], handR: [0.02, 0.17, 0.35], lid: 0.05 }),
  home: P({ turn: 0.12, lean: 0.02, yaw: 0.26, roll: 0.12, pitch: 0.1, smile: 0.95, brow: 0.1, handL: [0.15, 0.15, 0.31], handR: [-0.1, 0.13, 0.28], lid: 0.1 }),
};
const H = {
  yearn: P({ turn: -0.28, lean: -0.04, yaw: -0.6, pitch: 0.02, smile: -0.35, brow: 0.6, handL: [0.05, 0.14, 0.3], handR: [-0.03, 0.13, 0.31] }),
  down: P({ turn: -0.16, slump: 0.1, yaw: -0.18, pitch: 0.34, smile: -0.5, brow: 0.7, lid: 0.35, handL: [0.05, 0.14, 0.3], handR: [-0.03, 0.13, 0.31] }),
  brave: P({ turn: -0.3, yaw: -0.4, pitch: -0.04, roll: 0.08, smile: 0.85, brow: 0.7, handL: [0.06, 0.16, 0.3], handR: [-0.24, 0.5, 0.3] }),
  brave2: P({ turn: -0.26, yaw: -0.34, pitch: -0.02, roll: -0.07, smile: 0.9, brow: 0.75, handL: [0.06, 0.16, 0.3], handR: [-0.13, 0.42, 0.37] }),
  fade: P({ turn: -0.1, slump: 0.09, yaw: 0.16, pitch: 0.24, smile: -0.55, brow: 0.8, lid: 0.3, handL: [0.05, 0.14, 0.3], handR: [-0.03, 0.14, 0.31] }),
  cuddle: P({ turn: -0.12, lean: -0.1, yaw: -0.12, roll: -0.3, pitch: 0.06, smile: 1, lid: 0.95, brow: 0.05, handL: [0.12, 0.14, 0.26], handR: [-0.1, 0.13, 0.3] }),
  listen: P({ turn: -0.34, lean: 0.02, yaw: -0.36, pitch: 0.03, roll: -0.1, smile: 0.9, brow: 0.3, handL: [0.08, 0.17, 0.32], handR: [-0.14, 0.17, 0.32] }),
  tellA: P({ turn: -0.34, lean: -0.03, yaw: -0.34, pitch: -0.05, roll: 0.06, smile: 1, brow: 0.35, handL: [0.12, 0.42, 0.36], handR: [-0.24, 0.36, 0.34] }),
  laugh: P({ turn: -0.3, lean: 0.06, slump: -0.06, yaw: -0.3, pitch: -0.14, roll: 0.05, smile: 1, brow: 0.3, lid: 0.85, handL: [0.1, 0.24, 0.3], handR: [-0.1, 0.24, 0.3] }),
  puzzled: P({ turn: -0.3, lean: 0.05, yaw: -0.5, pitch: 0, roll: 0.06, smile: 0.05, brow: 0.55, handL: [0.13, 0.1, 0.24], handR: [-0.15, 0.1, 0.24] }),
  fine: P({ turn: -0.26, yaw: -0.5, pitch: 0.03, roll: -0.05, smile: 0.35, brow: 0.6, handL: [0.05, 0.14, 0.3], handR: [-0.03, 0.13, 0.31] }),
  tape: P({ turn: -0.22, slump: 0.1, yaw: -0.52, pitch: 0.42, smile: -0.2, brow: 0.5, lid: 0.25, handL: [0.05, 0.14, 0.3], handR: [-0.2, 0.09, 0.28] }),
  reach: P({ turn: -0.3, lean: -0.05, yaw: -0.62, pitch: 0.02, smile: -0.35, brow: 0.8, handL: [0.05, 0.14, 0.3], handR: [-0.3, 0.3, 0.34] }),
  worry: P({ turn: -0.06, slump: 0.06, yaw: -0.14, pitch: 0.12, smile: -0.5, brow: 0.95, handL: [0.05, 0.15, 0.3], handR: [-0.05, 0.15, 0.3], lid: 0.05 }),
  offer: P({ turn: -0.34, lean: -0.05, yaw: -0.5, pitch: 0, smile: 0.6, brow: 0.5, handL: [0.07, 0.17, 0.3], handR: [-0.3, 0.33, 0.36] }),
  keep: P({ turn: -0.16, slump: 0.07, yaw: -0.2, pitch: 0.24, smile: -0.3, brow: 0.7, lid: 0.2, handL: [0.05, 0.2, 0.29], handR: [-0.05, 0.2, 0.3] }),
  speak: P({ turn: -0.3, lean: -0.03, yaw: -0.52, pitch: -0.05, smile: 0.3, brow: 0.6, handL: [0.2, 0.43, 0.32], handR: [-0.05, 0.2, 0.3] }),
  small: P({ turn: -0.1, slump: 0.16, yaw: -0.02, pitch: 0.36, smile: -0.5, brow: 0.85, lid: 0.35, handL: [0.03, 0.2, 0.26], handR: [-0.03, 0.2, 0.27] }),
  hope: P({ turn: -0.3, slump: 0.03, yaw: -0.4, pitch: -0.03, smile: 0.2, brow: 0.75, handL: [0.05, 0.14, 0.3], handR: [-0.03, 0.13, 0.31], lid: 0 }),
  far: P({ turn: -0.95, slump: 0.08, yaw: -0.42, pitch: 0.12, smile: -0.6, brow: 0.8, handL: [0.06, 0.13, 0.3], handR: [-0.02, 0.14, 0.31] }),
  wow: P({ turn: -0.85, slump: -0.07, yaw: -0.4, pitch: -0.08, smile: 0.8, brow: 0.9, lid: -0.02, handL: [0.24, 0.24, 0.2], handR: [-0.24, 0.24, 0.2] }),
  hold: P({ turn: -0.36, lean: 0.02, yaw: -0.36, pitch: 0.04, roll: -0.06, smile: 1, brow: 0.25, kneeR: [-0.085, 0.085, 0.4], footR: [-0.02, -0.37, 0.41], handL: [-0.02, 0.18, 0.35], handR: [-0.2, 0.18, 0.31], lid: 0.08 }),
  home: P({ turn: -0.12, lean: -0.115, yaw: -0.08, roll: -0.33, pitch: 0.1, smile: 1, lid: 0.96, brow: 0.05, handL: [0.08, 0.15, 0.27], handR: [-0.16, 0.15, 0.31] }),
};

const youAct = (t: number) =>
  act(t, [
    [0, Y.phone], [3.55, Y.phone, 0], [7.4, Y.phone, 0], [8.95, Y.cuddle, 0.7],
    [12.45, Y.listen, 0], [12.7, Y.tellA, 0.5], [13.7, Y.tellB, 0.5], [14.6, Y.listen, 0.5], [15.7, Y.laugh, 0.45], [16.4, Y.listen, 0.4],
    [17.35, Y.cuddle, 0], [17.75, Y.buzz, 0.5], [18.35, Y.phone, 0.6], [19.3, Y.excuse, 0.4], [20.25, Y.phone, 0.5],
    [22.05, Y.excuse, 0.35], [23.05, Y.phoneIn, 0.5], [24.6, Y.excuse, 0.35], [25.75, Y.phoneIn, 0.5],
    [60.9, Y.phoneIn, 0], [62.75, P({ turn: -0.3, lean: -0.06, slump: 0.1, yaw: -0.25, pitch: 0.2, smile: 0.1, brow: 0.2, lid: 0.2, handR: [-0.27, 0.18, 0.27] }), 0], [62.82, P({ turn: 0.1, yaw: 0.1, pitch: 0.1, smile: 0.15, brow: 0.3, lid: 0.1 }), 0.45], [63.1, Y.turned, 0.8], [64.8, Y.ask, 0.45],
    [67.6, Y.turned, 0], [70.45, Y.laugh, 0.35], [71.7, Y.listen, 0.6],
    [72.55, Y.hold, 0], [75.2, Y.home, 0.95],
  ]);
const themAct = (t: number) =>
  act(t, [
    [0, H.listen], [0.12, H.puzzled, 0.22], [0.85, H.yearn, 0.5], [2.15, H.down, 0.6], [3.55, H.down, 0], [3.6, H.brave, 0.5], [4.75, H.brave2, 0.4], [5.55, H.brave, 0.4], [6.15, H.brave2, 0.35], [6.85, H.fade, 0.6],
    [7.4, H.yearn, 0], [7.8, H.puzzled, 0.25], [8.95, H.cuddle, 0.75],
    [12.45, H.listen, 0], [13.5, H.laugh, 0.45], [14.1, H.tellA, 0.4], [15.5, H.laugh, 0.4], [16.3, H.listen, 0.4],
    [17.35, H.cuddle, 0], [18.0, H.listen, 0.6], [19.6, H.hope, 0.4], [20.36, H.puzzled, 0.25], [21.2, H.fine, 0.6], [23.16, H.puzzled, 0.25], [23.95, H.fine, 0.6], [24.62, H.hope, 0], [25.3, H.fine, 0.4], [25.9, H.puzzled, 0.25], [26.75, H.fine, 0.6], [28.0, H.yearn, 0.6],
    [28.8, H.tape, 0], [32.0, H.tape, 0], [33.35, H.yearn, 0.7],
    [35.05, H.reach, 0], [36.5, H.yearn, 0.7], [37.35, H.worry, 0], [38.7, P({ ...H.worry, pitch: 0.02, gaze: [0.2, 0.7] }), 0.6], [40.5, P({ ...H.worry, pitch: 0.16, lid: 0.12 }), 0.6],
    [42.2, H.offer, 0], [43.38, H.keep, 0.55], [43.95, H.speak, 0.35], [44.5, H.keep, 0.55], [45.1, P({ ...H.brave2, handR: [-0.05, 0.2, 0.3] }), 0.35], [46.0, H.small, 0.75],
    [47.3, H.yearn, 0], [47.75, H.reach, 0.8], [49.3, H.yearn, 0.7], [50.1, H.small, 0.9],
    [52.2, H.far, 0], [57.0, H.small, 0], [57.5, H.hope, 0.8],
    [60.95, H.hope, 0], [66.0, H.small, 0], [66.12, H.hope, 0.42], [66.75, P({ ...H.hope, pitch: -0.06, smile: 0.85, brow: 0.95 }), 0.5], [67.6, H.far, 0], [68.5, P({ ...H.far, slump: 0, pitch: 0, smile: 0.1, brow: 0.95 }), 0.4], [69.2, H.wow, 0.4], [70.5, H.laugh, 0.35], [71.7, H.listen, 0.6],
    [72.55, H.hold, 0], [75.0, H.home, 1.05],
  ]);

/** When someone turns, the hips follow but the legs stay mostly in front, over the edge of the seat. */
const legs = (p: Full) => {
  const a = p.turn * 0.78;
  const c = Math.cos(a);
  const n = Math.sin(a);
  for (const k of ['kneeL', 'kneeR', 'footL', 'footR'] as const) {
    const [x, y, z] = p[k];
    p[k] = [x * c - z * n, y, x * n + z * c];
  }
};
/** Aim between two points as the lens sees them (wa: weight of the first). */
const aim = (from: V3, a: V3, b: V3, wa = 0.5): V3 => {
  const d = (q: V3) => { const v = q.map((x, i) => x - from[i]); const l = Math.hypot(...v); return v.map((x) => x / l); };
  const u = d(a);
  const w = d(b);
  return from.map((x, i) => x + 5 * (u[i] * wa + w[i] * (1 - wa))) as V3;
};

const BLINK_Y = [1.1, 5, 10.1, 11.6, 13.4, 16.8, 18.2, 21.5, 24.2, 27.4, 53.2, 63.9, 66.2, 68.3, 73.4, 74.7, 77.1];
const BLINK_T = [0.8, 2.9, 4.4, 5.4, 6.7, 13.1, 19.2, 21.9, 24.4, 27.2, 33.2, 34.4, 36.1, 38.4, 39.7, 41.3, 43, 44.9, 47.6, 58.3, 59.7, 73.2, 74.4];
const blink = (t: number, a: number[]) => Math.max(0, ...a.map((b) => (Math.abs(t - b) < 0.12 ? 1 - Math.abs(t - b) / 0.12 : 0)));
// who says the quoted words
const SAY_T: [number, number][] = [[4.1, 6.95], [44.0, 44.5], [45.55, 46.0], [13.6, 14.0], [14.5, 15.5], [72.9, 74.6]];
const SAY_Y: [number, number][] = [[12.75, 14.35], [19.45, 20.2], [22.2, 23.05], [24.75, 25.75], [64.9, 67.35]];
const voice = mouth as number[];
const say = (t: number, T: number, w: [number, number][], own: [number, number][] = []) => {
  if (!w.some(([a, b]) => t >= a && t <= b)) return 0;
  // small talk nobody hears: a chatter of its own
  if (own.some(([a, b]) => t >= a && t <= b)) return clamp(0.42 + 0.5 * Math.sin(t * 21) * Math.sin(t * 7.3 + 1));
  const f = T * FPS;
  const i = Math.floor(f);
  return mix(voice[i] ?? 0, voice[i + 1] ?? 0, f - i);
};

/* ---------- the camera: one move per shot ---------- */
type Cam = { from: V3; to: V3; fov: number; focus?: number; aperture?: number };
const cm = (a: Cam, b: Cam, p: number): Cam => ({ from: a.from.map((v, i) => mix(v, b.from[i], p)) as V3, to: a.to.map((v, i) => mix(v, b.to[i], p)) as V3, fov: mix(a.fov, b.fov, p), focus: a.focus !== undefined && b.focus !== undefined ? mix(a.focus, b.focus, p) : undefined, aperture: mix(a.aperture ?? 0.025, b.aperture ?? 0.025, p) });
const path = (t: number, k: [number, Cam, ((p: number) => number)?][]) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t < k[i][0]) return cm(k[i - 1][1], k[i][1], (k[i][2] ?? io)((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
};
const glide = (p: number) => clamp(p); // inside a shot that is already moving at the cut and still moving at the next
/** Where a shot starts, in first-edit time. */
const SHOTS = [3.55, 7.4, 12.45, 14.68, 17.35, 22.02, 23.08, 24.62, 25.82, 28.8, 32.0, 35.05, 37.35, 42.2, 43.8, 44.84, 47.3, 52.2, 57.0, 60.95, 62.75, 66.0, 67.6, 72.55];

/* ---------- film time <-> first-edit time: a smooth monotone curve through the phrases (Fritsch-Carlson) ---------- */
const X = warp.film;
const Z = warp.draft;
const slopes = (() => {
  const h = X.slice(1).map((x, i) => x - X[i]);
  const d = h.map((w, i) => (Z[i + 1] - Z[i]) / w);
  return X.map((_, i) => {
    if (i === 0) return d[0];
    if (i === X.length - 1) return d[i - 1];
    const a = 2 * h[i] + h[i - 1];
    const b = h[i] + 2 * h[i - 1];
    return (a + b) / (a / d[i - 1] + b / d[i]);
  });
})();
export const draftTime = (T: number) => {
  let i = 0;
  while (i < X.length - 2 && T >= X[i + 1]) i++;
  const h = X[i + 1] - X[i];
  const u = clamp((T - X[i]) / h);
  const v = 1 - u;
  return Z[i] * (1 + 2 * u) * v * v + slopes[i] * h * u * v * v + Z[i + 1] * u * u * (3 - 2 * u) - slopes[i + 1] * h * u * u * v;
};
const filmTime = (t: number) => {
  let a = X[0];
  let b = X[X.length - 1];
  for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (draftTime(m) < t) a = m; else b = m; }
  return (a + b) / 2;
};
/** Cuts in film time, on a frame. */
export const CUTS = SHOTS.map((t) => Math.round(filmTime(t) * FPS) / FPS);
const EDGES = [0, ...SHOTS, 78.8];
const FILM = [0, ...CUTS, FRAMES / FPS];

export const stateAt = (T: number): State => {
  // the shot is decided in film time, so a cut always falls between two frames
  let k = 0;
  while (k < CUTS.length && T >= CUTS[k] - 1e-6) k++;
  const t = clamp(draftTime(T), EDGES[k] + 1e-6, EDGES[k + 1] - 1e-6);
  /** The camera's clock: even inside a shot, whatever the pauses do. */
  const c = mix(EDGES[k], EDGES[k + 1], (T - FILM[k]) / (FILM[k + 1] - FILM[k]));
  const len = lenAt(t);
  const half = len / 2;
  const v = vel(t);
  const offY = t < 8.86 ? mix(0.4, 0.255, at(t, 0.12, 0.7)) : t < 12.45 ? mix(0.255, 0.405, at(t, 8.86, 0.8)) : t < 17.35 ? 0.4 : t < 28.8 ? mix(0.405, 0.29, at(t, 20.3, 0.8)) : t < 69 ? 0.34 : t < 72.55 ? mix(0.34, 0.365, at(t, 69, 1.6)) : mix(0.38, 0.365, at(t, 75, 1));
  const offT = t < 8.86 ? mix(0.47, 0.315, at(t, 0.12, 0.7)) : t < 12.45 ? mix(0.315, 0.485, at(t, 8.86, 0.8)) : t < 17.35 ? 0.4 : t < 28.8 ? mix(0.485, 0.36, at(t, 20.3, 0.8)) : t < 69 ? 0.5 : t < 72.55 ? mix(0.5, 0.365, at(t, 69, 1.6)) : mix(0.38, 0.425, at(t, 75, 1));
  const yx = -half + offY;
  const tx = half - offT;
  const you = { x: yx, ...youAct(t) } as Pose & Full;
  const them = { x: tx, ...themAct(t) } as Pose & Full;
  legs(you);
  legs(them);
  // bodies lag behind the sofa, then catch up
  const lag = clamp(vel(t - 0.05) * 0.055, -0.34, 0.34);
  you.lean += lag;
  them.lean -= lag;
  them.roll += lag * 0.5;
  you.roll -= lag * 0.5;
  // breath, blinks, words
  const br = Math.sin((T / 3.7) * Math.PI * 2);
  const bt = Math.sin((T / 3.2) * Math.PI * 2 + 1.3);
  you.slump += 0.008 * br;
  them.slump += 0.009 * bt;
  you.lid = Math.max(you.lid, blink(t, BLINK_Y));
  them.lid = Math.max(them.lid, blink(t, BLINK_T));
  you.talk = say(t, T, SAY_Y, [[12.75, 14.35]]);
  them.talk = say(t, T, SAY_T, [[13.6, 14.0], [14.5, 15.5], [44.0, 44.5], [72.9, 74.6]]) * (t > 44 && t < 44.5 ? 0.5 : 1);
  if (you.talk > 0.1) you.pitch += 0.03 * Math.sin(t * 9) * you.talk;
  if (them.talk > 0.1) them.pitch += 0.03 * Math.sin(t * 8.4) * them.talk;
  if (t > 3.55 && t < 7.0) them.handR = [them.handR[0] + 0.035 * Math.sin((t - 3.6) * 8.5) * at(t, 4.0, 0.3), them.handR[1], them.handR[2]];

  const photo = half < 0.74 ? undefined : half + 0.02 - mix(0.42, 0.58, at(half, 0.74, 0.5, (x) => clamp(x)));
  let s: State = { len, puff: clamp(-v * 0.055, -0.55, 0.9), you, them, cam: { from: [0, 1.4, 6], to: [0, 1.1, 0], fov: 33 }, lamp: 1, sky: 0.5, dome: 0.62, windowX: -0.5 };
  if (t > HIT) s.puff = 0.95 * Math.exp(-5.5 * (t - HIT)) * Math.cos(12 * (t - HIT));

  if (t < 3.55) {
    s = { ...s, windowX: -0.62, frameX: photo, lamp: 0.75, key: 0.72, sky: 0.75, dome: 0.52, phone: { light: 1 }, cam: path(c, [[0.05, { from: [0.05, 1.4, 5.3], to: [0.0, 1.14, 0], fov: 33 }], [1.15, { from: [0.2, 1.5, 8.3], to: [-0.03, 1.22, 0], fov: 33 }, out], [4.6, { from: [0.34, 1.42, 7.35], to: [-0.02, 1.16, 0], fov: 33 }, glide]]) };
  } else if (t < 7.4) {
    s = { ...s, windowX: -0.62, frameX: photo, lamp: 0.75, key: 0.8, sky: 0.7, dome: 0.52, phone: { light: 1 }, cam: path(c, [[3.0, { from: [0.0, 1.36, 2.95], to: [0.82, 1.1, 0], fov: 33, aperture: 0.03 }], [8.0, { from: [0.24, 1.29, 2.3], to: [0.88, 1.1, 0], fov: 33, aperture: 0.03 }, glide]]) };
  } else if (t < 12.45) {
    const w = at(t, 8.86, 0.8);
    s = { ...s, windowX: mix(-0.62, -0.5, w), frameX: photo, lamp: mix(0.7, 1, w), key: mix(0.6, 1, w), sky: mix(0.8, 0.5, w), dome: mix(0.5, 0.64, w), phone: w < 0.35 ? { light: 1 - w / 0.35 } : undefined, hour: mix(1, 0.75, w), cam: path(t, [[7.2, { from: [2.9, 1.4, 4.9], to: [0.14, 1.08, 0], fov: 41 }], [7.78, { from: [3.05, 1.4, 4.95], to: [0.14, 1.08, 0], fov: 41 }, glide], [8.8, { from: [4.2, 1.44, 5.95], to: [0.12, 1.06, 0], fov: 46 }, out], [9.85, { from: [0.42, 1.42, 6.2], to: [0.02, 1.15, 0], fov: 33 }], [13.6, { from: [0.12, 1.38, 5.2], to: [-0.02, 1.13, 0], fov: 33 }, glide]]) };
    if (w > 0.3) s.phone = undefined;
  } else if (t < 17.35) {
    const p = (t - 12.45) / 4.9;
    s = { ...s, windowX: -0.12, lamp: 1, key: 1, hour: K(t, [[12.45, 0.12], [16.9, 1.86, (x) => x]]), sky: mix(0.45, 0.8, p), dome: 0.66, cam: t < 14.68 ? path(c, [[12.0, { from: [-1.5, 1.34, 4.6], to: [0.0, 1.14, 0], fov: 33 }], [15.0, { from: [-0.5, 1.34, 4.2], to: [0.0, 1.13, 0], fov: 33 }, glide]]) : path(c, [[14.4, { from: [1.5, 1.26, 3.2], to: [0.03, 1.12, 0], fov: 33 }], [17.7, { from: [0.62, 1.26, 3.05], to: [0.0, 1.13, 0], fov: 33 }, glide]]) };
  } else if (t < 28.8) {
    // a night passes in the window: first light, day's end, night again
    const lin = (x: number) => clamp(x);
    const day = (a: number): [number, number] | undefined => (t < a || t > a + 1 ? undefined : [t < a + 0.36 ? 0 : 1 - at(t, a + 0.62, 0.38, lin), t < a + 0.36 ? at(t, a, 0.34, lin) : 1 - at(t, a + 0.4, 0.24, lin)]);
    s = {
      ...s,
      windowX: -0.5 - 0.35 * (half - 0.71),
      frameX: photo,
      hour: 1,
      day: day(20.95) ?? day(23.72),
      lamp: K(t, [[20.3, 1], [21.1, 0.9], [23.1, 0.9], [23.9, 0.8], [25.9, 0.8], [26.7, 0.7]]),
      sky: K(t, [[20.3, 0.5], [26.7, 0.85]]),
      dome: K(t, [[20.3, 0.62], [26.7, 0.5]]),
      phone: t < 18.3 ? { at: [yx - 0.27, SEAT_Y, 0.3], rot: [-Math.PI / 2, 0.3, 0], light: 0.9 * at(t, 17.62, 0.12) * (0.7 + 0.3 * Math.sin(t * 40) * (t < 18 ? 1 : 0)) } : { light: 1 },
      cam: path(t, [
        [17.1, { from: [0.25, 1.42, 5.9], to: [0.0, 1.14, 0], fov: 33 }],
        [20.34, { from: [0.0, 1.42, 5.35], to: [-0.02, 1.14, 0], fov: 33 }, glide],
        [21.3, { from: [-1.1, 1.5, 7.0], to: [0.0, 1.12, 0], fov: 33 }, out],
        [23.14, { from: [-1.35, 1.5, 6.95], to: [0.0, 1.12, 0], fov: 33 }, glide],
        [24.1, { from: [-3.5, 1.65, 8.5], to: [-0.12, 1.08, 0], fov: 33 }, out],
        [25.88, { from: [-3.8, 1.66, 8.4], to: [-0.12, 1.08, 0], fov: 33 }, glide],
        [26.9, { from: [-6.7, 1.95, 8.95], to: [-0.16, 1.02, 0], fov: 33 }, out],
        [29.4, { from: [-8.5, 2.05, 7.85], to: [0.02, 1.0, 0], fov: 33 }, glide],
      ]),
    };
    if (t >= 22.02 && t < 23.08) s.cam = path(c, [[21.8, { from: [yx + 0.66, 1.24, 2.4], to: [yx - 0.0, 1.05, 0], fov: 33, aperture: 0.03 }], [23.3, { from: [yx + 0.46, 1.22, 2.05], to: [yx + 0.0, 1.06, 0], fov: 33, aperture: 0.03 }, glide]]);
    if (t >= 24.62 && t < 25.82) s.cam = path(c, [[24.4, { from: [tx - 0.75, 1.26, 2.4], to: [tx - 0.08, 1.07, 0], fov: 33, aperture: 0.03 }], [26.0, { from: [tx - 0.5, 1.23, 2.02], to: [tx - 0.05, 1.08, 0], fov: 33, aperture: 0.03 }, glide]]);
  } else if (t < 32.0) {
    const run = K(c, [[29.05, 0.015], [31.3, 1]]);
    const go = K(c, [[28.6, 0], [31.55, 1]]);
    const cx = mix(tx - 0.04, yx + 0.16, go);
    s = { ...s, windowX: -1.7, frameX: photo, lamp: 0.78, key: 0.85, sky: 0.8, dome: 0.58, phone: { light: 1.1 }, tape: run, cam: { from: [cx * 0.9 + 0.25, 1.24, 2.35], to: [cx, 0.6, 0.2], fov: 33, focus: 2.35, aperture: 0.03 } };
  } else if (t < 35.05) {
    s = { ...s, windowX: -1.7, frameX: photo, lamp: 0.72, key: 0.75, sky: 0.8, dome: 0.52, phone: { light: 1 }, tape: 1, cam: path(c, [[31.4, { from: [tx - 1.05, 1.36, 3.35], to: [tx - 0.12, 1.06, 0], fov: 33 }], [35.6, { from: [tx - 0.72, 1.28, 2.75], to: [tx - 0.05, 1.08, 0], fov: 33 }, glide]]) };
  } else if (t < 37.35) {
    const from: V3 = [tx + K(c, [[34.6, 2.85], [37.9, 2.4, glide]]), 1.46, 1.5];
    s = { ...s, sideWall: true, windowX: yx - 0.1, frameX: photo, lamp: 0.75, key: 0.5, halo: 0.5, sky: 0.85, dome: 0.52, phone: { light: 1.3 }, cam: { from, to: aim(from, [tx, 1.05, 0.05], [yx, 0.98, 0.05], 0.5), fov: 49, focus: 3.2, aperture: 0.012 } };
  } else if (t < 42.2) {
    const beat = t < 37.55 ? 0 : at(t, 37.55, 0.18, out) * (0.42 + 0.58 * Math.pow(Math.max(0, Math.sin(((t - 37.55) / 0.86) * Math.PI)), 6) + 0.3 * Math.pow(Math.max(0, Math.sin(((t - 37.77) / 0.86) * Math.PI)), 8));
    const k = at(t, 38.95, 0.7, out) * (1 - at(t, 41.75, 0.45));
    s = { ...s, windowX: -3.2, frameX: tx - 0.9, lamp: 0.55, key: 0.42, sky: 0.95, dome: 0.48, heart: beat, heartAge: t - 37.55, ring: { k, rot: 2.1 - (t - 38.95) * 1.02 }, cam: path(t, [[37.1, { from: [tx - 0.18, 1.14, 1.95], to: [tx, 1.0, 0.05], fov: 33, aperture: 0.02 }], [38.75, { from: [tx - 0.14, 1.2, 2.05], to: [tx, 1.08, 0.05], fov: 33, aperture: 0.02 }, glide], [39.8, { from: [tx - 0.05, 1.3, 3.5], to: [tx, 1.14, 0], fov: 33, aperture: 0.02 }], [43, { from: [tx + 0.12, 1.27, 3.2], to: [tx, 1.14, 0], fov: 33, aperture: 0.02 }, glide]]) };
  } else if (t < 47.3) {
    s = { ...s, windowX: -3.4, frameX: tx - 0.62, lamp: K(t, [[43.4, 0.82], [43.9, 0.64], [44.5, 0.64], [45.0, 0.47], [46.0, 0.47], [46.6, 0.3]]), key: K(t, [[43.4, 0.72], [43.9, 0.58], [44.5, 0.58], [45.0, 0.45], [46.0, 0.45], [46.6, 0.32]]), sky: 0.9, dome: 0.46, mug: { hand: 'R' }, cam: t < 43.8 ? path(c, [[42.0, { from: [tx - 1.05, 1.36, 3.7], to: [tx - 0.16, 1.02, 0], fov: 33 }], [44.0, { from: [tx - 0.95, 1.34, 3.4], to: [tx - 0.13, 1.02, 0], fov: 33 }, glide]]) : t < 44.84 ? path(c, [[43.6, { from: [tx - 0.8, 1.3, 2.85], to: [tx - 0.08, 1.03, 0], fov: 33 }], [45.0, { from: [tx - 0.72, 1.29, 2.62], to: [tx - 0.07, 1.03, 0], fov: 33 }, glide]]) : path(c, [[44.6, { from: [tx - 0.52, 1.24, 2.15], to: [tx - 0.03, 1.05, 0], fov: 33, aperture: 0.03 }], [47.6, { from: [tx - 0.34, 1.2, 1.82], to: [tx - 0.01, 1.05, 0], fov: 33, aperture: 0.03 }, glide]]) };
  } else if (t < 52.2) {
    const from: V3 = [tx + K(c, [[46.9, 2.6], [52.7, 3.8, glide]]), 1.48, K(c, [[46.9, 1.28], [52.7, 1.44, glide]])];
    s = { ...s, sideWall: true, windowX: yx + 0.1, frameX: undefined, lamp: 0.62, key: 0.3, halo: 0.9, sky: 0.9, dome: 0.48, phone: { light: 1.7 }, cam: { from, to: aim(from, [tx, 1.05, 0.05], [yx, 1.0, 0.05], 0.44), fov: 46, focus: 3.5, aperture: 0.01 } };
  } else if (t < 57.0) {
    s = { ...s, windowX: -2.1, frameX: 1.2, lamp: 1.6, halo: 2.3, key: K(t, [[53.5, 0.34], [55, 0.16]]), sky: 0.86, dome: 0.45, phone: { light: K(t, [[52.2, 0.6], [55, 0.95]]) }, cam: path(t, [[51.9, { from: [-5.55, 1.24, 1.62], to: [-4.3, 1.1, 0.02], fov: 36, focus: 2.0, aperture: 0.02 }], [53.55, { from: [-5.68, 1.25, 1.62], to: [-4.28, 1.09, 0.02], fov: 36, focus: 2.05, aperture: 0.02 }, glide], [55.2, { from: [-7.45, 1.5, 1.66], to: [-1.75, 1.04, -0.12], fov: 52, focus: 3.7, aperture: 0.01 }], [57.6, { from: [-8.0, 1.62, 1.86], to: [-1.75, 1.05, -0.12], fov: 52, focus: 3.9, aperture: 0.01 }, glide]]) };
  } else if (t < 60.95) {
    const ten = at(t, 59.45, 0.95);
    s = { ...s, windowX: -2.1, frameX: undefined, lamp: 0.85, key: 0.5, halo: 0.5, sky: 0.75, dome: 0.52, clock: { x: tx - 0.66, y: 1.98, min: 10 * ten, ten }, shelfX: tx + 1.1, cam: path(c, [[56.5, { from: [tx - 0.62, 1.5, 4.5], to: [tx - 0.26, 1.4, 0], fov: 33 }], [61.4, { from: [tx - 0.6, 1.52, 3.9], to: [tx - 0.32, 1.46, 0], fov: 33 }, glide]]) };
  } else if (t < 62.75) {
    const p = at(t, 60.86, 0.82);
    const d = t - 61.62;
    const land = d > 0 ? 0.012 * Math.exp(-16 * d) * Math.abs(Math.sin(26 * d)) : 0;
    const at0: V3 = [mix(-5.0, -5.17, p), mix(0.8, 0.5225, p) + land, mix(0.24, 0.13, p)];
    s = { ...s, windowX: -4.75, lamp: 1.2, key: 0.95, sky: 1.0, dome: 0.75, phone: { at: at0, rot: [mix(-0.55, Math.PI / 2, at(t, 60.98, 0.6)), mix(-0.5, -0.35, p), 0], light: 1.1 * (1 - at(t, 61.12, 0.5)) }, cam: path(t, [[60.6, { from: [-5.62, 1.12, 1.28], to: [-5.16, 0.58, 0.06], fov: 33, aperture: 0.02 }], [63.2, { from: [-5.45, 1.02, 1.12], to: [-5.16, 0.56, 0.08], fov: 33, aperture: 0.02 }, glide]]) };
    const hp = 1 - at(t, 61.95, 0.55);
    s.you.turn = -0.35;
    s.you.lean = -0.2 * hp;
    s.you.slump = 0.14;
    const g = [at0[0] - yx, at0[1] - 0.47, at0[2] - 0.05];
    const c = Math.cos(-0.35);
    const n = Math.sin(-0.35);
    const grip: V3 = [g[0] * c - g[2] * n + 0.01, g[1] + mix(0.0, 0.058, p), g[0] * n + g[2] * c + mix(-0.05, 0.005, p)];
    s.you.handR = [mix(-0.3, grip[0], hp), mix(0.24, grip[1], hp), mix(0.26, grip[2], hp)];
  } else if (t < 66.0) {
    s = { ...s, windowX: -4.55, lamp: 1.2, key: K(t, [[62.75, 0.5], [64.3, 0.85]]), sky: 0.75, dome: 0.56, phone: { at: [-5.17, 0.5225, 0.13], rot: [Math.PI / 2, -0.35, 0], light: 0 }, cam: path(c, [[62.3, { from: [-3.1, 1.36, 3.2], to: [-4.28, 1.06, 0], fov: 33 }], [68.1, { from: [-3.2, 1.28, 2.45], to: [-4.24, 1.1, 0], fov: 33 }, glide]]) };
  } else if (t < 67.6) {
    s = { ...s, windowX: -2.1, frameX: tx - 0.72, lamp: K(t, [[66.05, 0.45], [67.1, 1.12]]), key: K(t, [[66.05, 0.4], [67.1, 0.95]]), sky: 0.75, dome: K(t, [[66.05, 0.48], [67.1, 0.6]]), cam: path(c, [[65.8, { from: [tx - 0.72, 1.28, 2.75], to: [tx - 0.08, 1.06, 0], fov: 33, aperture: 0.03 }], [67.9, { from: [tx - 0.44, 1.23, 2.05], to: [tx - 0.04, 1.08, 0], fov: 33, aperture: 0.03 }, glide]]) };
  } else if (t < 72.55) {
    const w = at(t, 69.2, 1.5);
    const turnIn = at(t, 70.3, 1.9);
    const from: V3 = [yx - mix(3.15, 2.75, at(t, 67.2, 3.4)), 1.5, 1.74];
    s = { ...s, windowX: mix(-2.1, -0.5, at(t, PULL, HIT - PULL, (x) => Math.pow(clamp(x), 2.5))), frameX: len > 3 ? 1.2 * (len / 9.4) : undefined, lamp: mix(1.6, 1.12, w), halo: mix(2.1, 0, w), key: mix(0.32, 1.05, w), sky: mix(0.85, 0.45, w), dome: mix(0.48, 0.66, w), phone: { at: [-half - 0.47, 0.5225, 0.13], rot: [Math.PI / 2, -0.35, 0], light: 0 }, cam: cm({ from, to: aim(from, [yx, 1.08, 0.05], [tx, 1.08, 0.05], 0.48), fov: mix(52, 40, at(t, 69.4, 1.3)), focus: 3.5, aperture: 0.01 }, { from: [-1.0, 1.38, 5.0], to: [0.0, 1.13, 0], fov: 33, focus: 5.0, aperture: 0.025 }, turnIn) };
  } else {
    s = { ...s, windowX: -0.5, frameX: undefined, lamp: 1.12, key: 1.08, sky: 0.42, dome: 0.67, phone: { at: [-half - 0.47, 0.5225, 0.13], rot: [Math.PI / 2, -0.35, 0], light: 0 }, cam: path(c, [[72.0, { from: [-0.42, 1.34, 5.35], to: [0.02, 1.13, 0], fov: 32, aperture: 0.03 }], [80.5, { from: [0.12, 1.24, 3.95], to: [0.0, 1.12, 0], fov: 32, aperture: 0.03 }, (p) => 1 - Math.pow(1 - clamp(p), 1.7)]]) };
  }
  return s;
};
const SEAT_Y = 0.492;
