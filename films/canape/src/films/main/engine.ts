// Accumulation renderer: every frame is the average of N cheap WebGL renders. Between two of them the lamp, the sky and
// the lens move a little, so the average has true soft shadows, ambient occlusion, depth of field and clean edges.
// Everything is a pure function of the state and the sample index: the same frame always gives the same picture.
import * as THREE from 'three';

export const halton = (i: number, b: number) => {
  let f = 1;
  let r = 0;
  let n = i + 1;
  while (n > 0) {
    f /= b;
    r += f * (n % b);
    n = Math.floor(n / b);
  }
  return r;
};

const quadVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = (frag: string, uniforms: Record<string, THREE.IUniform>, add = false) =>
  new THREE.ShaderMaterial({
    vertexShader: quadVert,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
    transparent: add,
    blending: add ? THREE.CustomBlending : THREE.NoBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });

export type Grade = { exposure: number; bloom: number; tint: [number, number, number]; sat: number; lift: [number, number, number] };

export const makeStage = (r: THREE.WebGLRenderer) => {
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  const one = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true });
  const sum = new THREE.WebGLRenderTarget(4, 4, { ...opt, type: THREE.FloatType, depthBuffer: false });
  const b1 = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
  const b2 = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  mesh.frustumCulled = false;
  const sc = new THREE.Scene();
  sc.add(mesh);
  // a single very bright sample would leave a firefly: clamp it before the average
  const add = quad('uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(6.0)) * w, w); }', { t: { value: one.texture }, w: { value: 1 } }, true);
  const bright = quad('uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.75, 2.2, l), 1.0); }', { t: { value: sum.texture } });
  const blur = quad(
    'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 s = vec3(0.0); float k = 0.0; for (int i = -14; i <= 14; i++) { float x = float(i); float w = exp(-x * x / 72.0); s += texture2D(t, vUv + d * x).rgb * w; k += w; } gl_FragColor = vec4(s / k, 1.0); }',
    { t: { value: b1.texture }, d: { value: new THREE.Vector2() } },
  );
  const out = quad(
    `uniform sampler2D t; uniform sampler2D b; uniform float ex; uniform float bl; uniform vec3 tint; uniform vec3 lift; uniform float sat; varying vec2 vUv;
    float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    // a soft filmic curve per channel, blended with one on luminance: keeps the orange orange in the highlights
    vec3 f(vec3 x){ x = max(x, 0.0); return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); }
    void main(){
      vec3 c = (texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * bl) * ex * tint;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 a = f(c * 0.72); vec3 k = c * (f(vec3(l * 0.72)).r / max(l, 1e-4));
      c = mix(a, min(k, vec3(1.0)), 0.35);
      float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(g), c, sat), 0.0) * (1.0 - lift) + lift;
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c + (h(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
    }`,
    { t: { value: sum.texture }, b: { value: b2.texture }, ex: { value: 1 }, bl: { value: 0.5 }, sat: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3() } },
  );
  const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    mesh.material = m;
    r.setRenderTarget(to);
    r.render(sc, cam);
  };
  return {
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: { w: number; h: number; n: number; focus: number; aperture: number; grade: Grade; sample: (i: number, n: number) => void }) {
      r.autoClear = true;
      r.toneMapping = THREE.NoToneMapping;
      if (one.width !== o.w || one.height !== o.h) {
        one.setSize(o.w, o.h);
        sum.setSize(o.w, o.h);
        const q = 5;
        b1.setSize(Math.ceil(o.w / q), Math.ceil(o.h / q));
        b2.setSize(Math.ceil(o.w / q), Math.ceil(o.h / q));
      }
      r.setRenderTarget(sum);
      r.setClearColor(0x000000, 0);
      r.clear();
      camera.updateMatrixWorld();
      const base = camera.projectionMatrix.clone();
      const pos = camera.position.clone();
      const rx = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const ry = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      for (let i = 0; i < o.n; i++) {
        const a = 2 * Math.PI * halton(i, 7);
        const d = o.aperture * Math.sqrt(halton(i, 11));
        const dx = Math.cos(a) * d;
        const dy = Math.sin(a) * d;
        camera.position.copy(pos).addScaledVector(rx, dx).addScaledVector(ry, dy);
        camera.updateMatrixWorld();
        const p = camera.projectionMatrix.copy(base).elements;
        p[8] += (-p[0] * dx) / o.focus + ((halton(i, 2) - 0.5) * 2.2) / o.w;
        p[9] += (-p[5] * dy) / o.focus + ((halton(i, 3) - 0.5) * 2.2) / o.h;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        o.sample(i, o.n);
        r.setRenderTarget(one);
        r.render(scene, camera);
        r.autoClear = false;
        add.uniforms.w.value = 1 / o.n;
        pass(add, sum);
        r.autoClear = true;
      }
      camera.position.copy(pos);
      camera.projectionMatrix.copy(base);
      camera.updateMatrixWorld();
      pass(bright, b1);
      for (const k of [1, 2.4]) {
        blur.uniforms.t.value = b1.texture;
        blur.uniforms.d.value.set(k / b1.width, 0);
        pass(blur, b2);
        blur.uniforms.t.value = b2.texture;
        blur.uniforms.d.value.set(0, k / b1.height);
        pass(blur, b1);
      }
      blur.uniforms.t.value = b1.texture;
      blur.uniforms.d.value.set(1 / b1.width, 0);
      pass(blur, b2);
      out.uniforms.ex.value = o.grade.exposure;
      out.uniforms.bl.value = o.grade.bloom;
      out.uniforms.sat.value = o.grade.sat;
      out.uniforms.tint.value.set(...o.grade.tint);
      out.uniforms.lift.value.set(...o.grade.lift);
      pass(out, null);
    },
  };
};
