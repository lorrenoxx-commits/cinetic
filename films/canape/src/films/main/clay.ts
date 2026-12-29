// The film's own shading: one small shader for every surface, a smooth plain colour under a clear varnish. It is lit by a lamp
// (spot), one drifting far light (moon, room or key in turn) and a few small glows; the varnish mirrors a photo studio
// (a soft box, a strip light, the room), and the floor mirrors the scene itself. The renderer in engine.ts averages many cheap passes of it, so the shader itself can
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
  boxA: col(), // the soft box, up and to the left of the lens
  boxB: col(), // the strip light, on the right
  flip: { value: 1 }, // -1 while the scene is drawn upside down for the floor
  mir: { value: null as THREE.Texture | null },
  res: { value: new THREE.Vector2(1, 1) },
};

const vert = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec2 vUv; uniform float flip;
void main(){
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0); vW = vec3(w.x, w.y * flip, w.z);
  mat3 m = mat3(modelMatrix); vec3 s = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
  vN = m * (normal / s); vN.y *= flip;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */ `
precision highp float; precision highp sampler2DShadow;
varying vec3 vW; varying vec3 vN; varying vec2 vUv;
uniform vec3 color; uniform float rough; uniform float coat; uniform float blur; uniform float skin; uniform float metal; uniform vec3 glow; uniform float alpha; uniform float spec;
uniform mat4 dirM; uniform sampler2DShadow dirMap; uniform vec3 dirDir; uniform vec3 dirCol; uniform float dirSpread;
uniform mat4 spotM; uniform sampler2DShadow spotMap; uniform vec3 spotPos; uniform vec3 spotDir; uniform vec3 spotCol; uniform float spotSpread;
uniform vec3 ptPos[4]; uniform vec3 ptCol[4]; uniform float ptDist[4]; uniform int ptN;
uniform vec3 sky; uniform vec3 ground; uniform float seed; uniform vec3 boxA; uniform vec3 boxB; uniform float flip;
#ifdef MIRROR
uniform sampler2D mir; uniform vec2 res;
#endif
#ifdef MAP
uniform sampler2D map; uniform vec2 rep; uniform vec2 shift;
#endif
// a few taps on a small spiral that turns from pass to pass: soft edges, and never a dot pattern (one tap is enough in the floor)
float shade(sampler2DShadow m, vec3 p, vec2 a){
  if (flip < 0.0) return texture(m, p);
  return (texture(m, p + vec3(a, 0.0)) + texture(m, p + vec3(vec2(-a.y, a.x) * 0.7, 0.0)) + texture(m, p - vec3(a * 0.45, 0.0))) * 0.33333;
}
float ggx(vec3 n, vec3 v, vec3 l, float a2){ vec3 h = normalize(v + l); float nh = max(dot(n, h), 0.0); float d = nh * nh * (a2 - 1.0) + 1.0; float lh = max(dot(l, h), 0.1); return a2 / (12.566 * d * d * lh * lh * (sqrt(a2) * 2.0 + 0.5) ) * 3.1416; }
float box(vec3 R, vec3 c, vec3 u, vec3 w, vec2 h, float s){ float k = dot(R, c); if (k < 0.08) return 0.0; vec2 p = abs(vec2(dot(R, u), dot(R, w)) / k); vec2 e = 1.0 - smoothstep(h - s, h + s, p); return e.x * e.y * smoothstep(0.08, 0.3, k); }
// what the varnish sees: the room, a soft box and a strip light (b: how blurred)
vec3 studio(vec3 R, float b){
  vec3 e = mix(ground, sky, smoothstep(-0.55 - b, 0.55 + b, R.y)) * 0.5;
  e += boxA * 0.08 * smoothstep(0.25, 1.0, R.y); // the ceiling, lit by the soft box
  float s = 0.045 + 0.42 * b; float g = 1.0 / (1.0 + 2.2 * b);
  e += boxA * g * box(R, vec3(-0.5145, 0.6002, 0.6124), vec3(0.7657, 0.0, 0.6432), vec3(0.386, 0.7999, -0.4596), vec2(0.32, 0.2), s);
  e += boxB * g * box(R, vec3(0.8187, 0.2456, 0.519), vec3(0.5354, 0.0, -0.8446), vec3(-0.2074, 0.9694, -0.1315), vec2(0.07, 0.62), s * 0.7);
  return e;
}
void main(){
  vec3 n = normalize(vN); vec3 v = normalize(vec3(cameraPosition.x, cameraPosition.y * flip, cameraPosition.z) - vW);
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
  vec2 off = vec2(cos(seed * 2.39996), sin(seed * 2.39996)) * (0.45 + 0.75 * fract(seed * 0.618));
  vec3 diff = vec3(0.0); vec3 sp = vec3(0.0); float open = 1.0; float a2 = rough * rough * rough * rough;
  float d = dot(n, dirDir);
  if (d > 0.0) {
    vec4 p = dirM * vec4(vW + n * 0.018, 1.0); 
    float s = (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) ? 1.0 : shade(dirMap, p.xyz - vec3(0.0, 0.0, 0.0008), off * dirSpread);
    open = s; vec3 k = dirCol * d * s; diff += k; if (spec > 0.0) sp += k * ggx(n, v, dirDir, a2);
  }
  vec3 t = spotPos - vW; float d2 = dot(t, t); float id = inversesqrt(d2); vec3 l = t * id; d = dot(n, l);
  float cone = smoothstep(0.3624, 0.5226, dot(-l, spotDir));
  if (d > 0.0 && cone > 0.0) {
    vec4 p = spotM * vec4(vW + n * 0.014, 1.0); p.xyz /= p.w;
    float s = (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? 1.0 : shade(spotMap, p.xyz - vec3(0.0, 0.0, 0.00045), off * spotSpread);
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
  float nv = max(dot(v, n), 0.0); float e1 = 1.0 - nv; float e2 = e1 * e1; float fr = 0.045 + 0.955 * e2 * e2 * e1;
  // skin lets a little warm light through where it turns away
  vec3 o = c * diff * 0.31831 * mix(vec3(1.0), vec3(1.16, 1.0, 0.93), skin * e1);
  vec3 seen;
  #ifdef MIRROR
  vec2 uv = gl_FragCoord.xy / res + off * vec2(0.0035, 0.009);
  seen = texture2D(mir, clamp(uv, 0.001, 0.999)).rgb; fr = min(0.17 + 0.83 * e2 * e2, 0.6);
  #else
  seen = vec3(0.0); if (coat > 0.0 && flip > 0.0) seen = studio(reflect(-v, n), blur) * mix(0.3, 1.0, open);
  fr = mix(fr, 0.045 + 0.35 * e2 * e2, blur);
  #endif
  o = mix(o * (1.0 - coat * fr) + sp * 0.05 * spec, c * (sp * 0.9 + diff * 0.2 + seen * 0.9), metal) + seen * coat * fr + g0;
  gl_FragColor = vec4(o, alpha);
}`;

export type Clay = THREE.ShaderMaterial & { paint: (c: THREE.ColorRepresentation) => void };
export const clay = (color: string, o: { rough?: number; coat?: number; blur?: number; skin?: number; mirror?: boolean; metal?: number; glow?: string; glowK?: number; alpha?: number; spec?: number; map?: THREE.Texture; rep?: [number, number]; side?: THREE.Side; glowMap?: boolean; cut?: boolean } = {}): Clay => {
  const c = new THREE.Color(color);
  const g = new THREE.Color(o.glow ?? '#000').multiplyScalar(o.glowK ?? 1);
  const m = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    defines: { ...(o.map ? { MAP: 1 } : {}), ...(o.glowMap ? { GLOWMAP: 1 } : {}), ...(o.cut ? { CUT: 1 } : {}), ...(o.mirror ? { MIRROR: 1 } : {}) },
    side: o.side ?? THREE.FrontSide,
    transparent: (o.alpha ?? 1) < 1,
    depthWrite: (o.alpha ?? 1) >= 1,
    uniforms: {
      ...L,
      color: { value: new THREE.Vector3(c.r, c.g, c.b) },
      glow: { value: new THREE.Vector3(g.r, g.g, g.b) },
      rough: { value: o.rough ?? 0.42 },
      coat: { value: o.coat ?? 0.8 },
      blur: { value: o.blur ?? 0.3 },
      skin: { value: o.skin ?? 0 },
      metal: { value: o.metal ?? 0 },
      alpha: { value: o.alpha ?? 1 },
      spec: { value: o.spec ?? ((o.coat ?? 0.8) > 0 ? 1 : 0) },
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
export const lit = (color: string, k = 1, map?: THREE.Texture) => clay('#000000', { glow: color, glowK: k, map, glowMap: !!map, coat: 0 });
export const shine = (m: Clay, color: string, k: number) => {
  const c = new THREE.Color(color);
  m.uniforms.glow.value.set(c.r * k, c.g * k, c.b * k);
};
