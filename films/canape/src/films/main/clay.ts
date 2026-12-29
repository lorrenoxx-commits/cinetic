// The film's own shading: one small shader for every surface, lit by a lamp (spot), one drifting far light (moon, room or
// key in turn), and a few small glows. The renderer in engine.ts averages many cheap passes of it, so the shader itself can
// stay simple: the softness (shadows, corners, lens) comes from the average.
import * as THREE from 'three';

const col = () => ({ value: new THREE.Vector3() });
/** One set of uniforms shared by every material. */
export const L = {
  dirM: { value: new THREE.Matrix4() },
  dirMap: { value: null as THREE.Texture | null },
  dirDir: { value: new THREE.Vector3(0, 1, 0) },
  dirCol: col(),
  dirSpread: { value: 0 },
  spotM: { value: new THREE.Matrix4() },
  spotMap: { value: null as THREE.Texture | null },
  spotPos: { value: new THREE.Vector3() },
  spotDir: { value: new THREE.Vector3(0, -1, 0) },
  spotCol: col(),
  spotSpread: { value: 0 },
  ptPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  ptCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  ptDist: { value: [0, 0, 0, 0] }, // 1 / reach^2
  ptN: { value: 0 },
  sky: col(),
  ground: col(),
  seed: { value: 0 },
  noise: { value: null as THREE.Texture | null },
};

export const noiseTexture = () => {
  const n = 256;
  const d = new Uint8Array(n * n * 4);
  let s = 12345;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const oct = (f: number) => {
    const g = Array.from({ length: f * f }, rnd);
    return (x: number, y: number) => {
      const u = (x / n) * f;
      const v = (y / n) * f;
      const i = Math.floor(u);
      const j = Math.floor(v);
      const a = u - i;
      const b = v - j;
      const S = (t: number) => t * t * (3 - 2 * t);
      const at = (p: number, q: number) => g[(q % f) * f + (p % f)];
      return (at(i, j) * (1 - S(a)) + at(i + 1, j) * S(a)) * (1 - S(b)) + (at(i, j + 1) * (1 - S(a)) + at(i + 1, j + 1) * S(a)) * S(b);
    };
  };
  const a = oct(128);
  const b = oct(40);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set([Math.round(255 * (0.6 * a(x, y) + 0.4 * b(x, y))), 0, 0, 255], (y * n + x) * 4);
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

const vert = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vO; varying vec2 vUv;
void main(){
  vO = position; vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  mat3 m = mat3(modelMatrix); vec3 s = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
  vN = m * (normal / s);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */ `
precision highp float; precision highp sampler2DShadow;
varying vec3 vW; varying vec3 vN; varying vec3 vO; varying vec2 vUv;
uniform vec3 color; uniform float rough; uniform float fuzz; uniform float weave; uniform float metal; uniform vec3 glow; uniform float alpha; uniform float spec;
uniform mat4 dirM; uniform sampler2DShadow dirMap; uniform vec3 dirDir; uniform vec3 dirCol; uniform float dirSpread;
uniform mat4 spotM; uniform sampler2DShadow spotMap; uniform vec3 spotPos; uniform vec3 spotDir; uniform vec3 spotCol; uniform float spotSpread;
uniform vec3 ptPos[4]; uniform vec3 ptCol[4]; uniform float ptDist[4]; uniform int ptN;
uniform vec3 sky; uniform vec3 ground; uniform float seed; uniform sampler2D noise;
#ifdef MAP
uniform sampler2D map; uniform vec2 rep; uniform vec2 shift;
#endif
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float ggx(vec3 n, vec3 v, vec3 l, float a2){ vec3 h = normalize(v + l); float nh = max(dot(n, h), 0.0); float d = nh * nh * (a2 - 1.0) + 1.0; float lh = max(dot(l, h), 0.1); return a2 / (12.566 * d * d * lh * lh * (sqrt(a2) * 2.0 + 0.5) ) * 3.1416; }
void main(){
  vec3 n = normalize(vN); vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  vec3 c = color;
  vec3 g0 = glow;
  #ifdef MAP
  vec4 tx = texture2D(map, vUv * rep + shift);
  #ifdef CUT
  if (tx.a < 0.5) discard;
  #endif
  #ifdef GLOWMAP
  g0 *= tx.rgb;
  #else
  c *= tx.rgb;
  #endif
  #endif
  if (weave > 0.0) { vec3 b = abs(n); vec2 q = b.y > 0.6 ? vO.xz : (b.x > b.z ? vO.zy : vO.xy); c *= 1.0 + weave * (texture2D(noise, q * 0.75).r - 0.5) * 1.7; }
  float r = ign(gl_FragCoord.xy + seed * 5.588238); vec2 off = vec2(r, fract(r * 7.31 + seed * 0.618)) * 1.8 - 0.9;
  vec3 diff = vec3(0.0); vec3 sp = vec3(0.0); float a2 = rough * rough * rough * rough;
  float d = dot(n, dirDir);
  if (d > 0.0) {
    vec4 p = dirM * vec4(vW + n * 0.018, 1.0); p.xy += off * dirSpread;
    float s = (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) ? 1.0 : texture(dirMap, p.xyz - vec3(0.0, 0.0, 0.0006));
    vec3 k = dirCol * d * s; diff += k; if (spec > 0.0) sp += k * ggx(n, v, dirDir, a2);
  }
  vec3 t = spotPos - vW; float d2 = dot(t, t); float id = inversesqrt(d2); vec3 l = t * id; d = dot(n, l);
  float cone = smoothstep(0.3624, 0.5226, dot(-l, spotDir));
  if (d > 0.0 && cone > 0.0) {
    vec4 p = spotM * vec4(vW + n * 0.014, 1.0); p.xyz /= p.w; p.xy += off * spotSpread;
    float s = (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? 1.0 : texture(spotMap, p.xyz - vec3(0.0, 0.0, 0.00035));
    float w = d2 / 196.0; w = clamp(1.0 - w * w, 0.0, 1.0);
    vec3 k = spotCol * (d * s * cone * w * w * id * sqrt(id) * 0.94); diff += k; if (spec > 0.0) sp += k * ggx(n, v, l, a2);
  }
  for (int i = 0; i < 4; i++) {
    if (i >= ptN) break;
    vec3 q = ptPos[i] - vW; float e2 = dot(q, q); float ie = inversesqrt(e2); float w = e2 * ptDist[i]; w = clamp(1.0 - w * w, 0.0, 1.0);
    // a little wrap: a soft glow, not a hard bulb
    diff += ptCol[i] * max((dot(n, q) * ie + 0.15) * 0.87, 0.0) * (w * w * min(ie * sqrt(ie), 9.0));
  }
  diff += mix(ground, sky, 0.5 * n.y + 0.5);
  float rim = 1.0 - max(dot(v, n), 0.0); rim = rim * rim * rim;
  vec3 o = c * diff * 0.31831 * (1.0 + rim * fuzz * 1.6);
  o = mix(o + sp * 0.04 * spec, c * (sp * 0.9 + diff * 0.2), metal) + g0;
  gl_FragColor = vec4(o, alpha);
}`;

export type Clay = THREE.ShaderMaterial & { paint: (c: THREE.ColorRepresentation) => void };
export const clay = (color: string, o: { rough?: number; fuzz?: number; weave?: number; metal?: number; glow?: string; glowK?: number; alpha?: number; spec?: number; map?: THREE.Texture; rep?: [number, number]; side?: THREE.Side; glowMap?: boolean; cut?: boolean } = {}): Clay => {
  const c = new THREE.Color(color);
  const g = new THREE.Color(o.glow ?? '#000').multiplyScalar(o.glowK ?? 1);
  const m = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    defines: { ...(o.map ? { MAP: 1 } : {}), ...(o.glowMap ? { GLOWMAP: 1 } : {}), ...(o.cut ? { CUT: 1 } : {}) },
    side: o.side ?? THREE.FrontSide,
    transparent: (o.alpha ?? 1) < 1,
    depthWrite: (o.alpha ?? 1) >= 1,
    uniforms: {
      ...L,
      color: { value: new THREE.Vector3(c.r, c.g, c.b) },
      glow: { value: new THREE.Vector3(g.r, g.g, g.b) },
      rough: { value: o.rough ?? 0.86 },
      fuzz: { value: o.fuzz ?? 0.32 },
      weave: { value: o.weave ?? 0 },
      metal: { value: o.metal ?? 0 },
      alpha: { value: o.alpha ?? 1 },
      spec: { value: o.spec ?? ((o.rough ?? 0.86) < 0.75 ? 1 : 0) },
      map: { value: o.map ?? null },
      rep: { value: new THREE.Vector2(...(o.rep ?? [1, 1])) },
      shift: { value: new THREE.Vector2() },
    },
  }) as Clay;
  m.paint = (x) => {
    const k = new THREE.Color(x);
    m.uniforms.color.value.set(k.r, k.g, k.b);
  };
  return m;
};
/** A surface that only shines (screen, moon, sky). */
export const lit = (color: string, k = 1, map?: THREE.Texture) => clay('#000000', { glow: color, glowK: k, map, glowMap: !!map, fuzz: 0 });
export const shine = (m: Clay, color: string, k: number) => {
  const c = new THREE.Color(color);
  m.uniforms.glow.value.set(c.r * k, c.g * k, c.b * k);
};
