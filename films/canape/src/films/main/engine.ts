// Accumulation renderer: a frame is the average of N cheap passes. Between two passes the lamp, the far lights and the lens
// move a little, so the average has true soft shadows, dark corners, depth of field and clean edges. Everything is a pure
// function of the state and the pass index: the same frame always gives the same picture.
import * as THREE from 'three';
import { L } from './clay';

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
export const CAST = 1; // the layer of everything that throws a shadow

const quadVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = (frag: string, uniforms: Record<string, THREE.IUniform>, add = false) =>
  new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, transparent: add, blending: add ? THREE.CustomBlending : THREE.NoBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

export type Grade = { exposure: number; bloom: number; tint: [number, number, number]; sat: number; lift: [number, number, number] };
export type Far = { pos: THREE.Vector3; col: THREE.Vector3; spread: number };
export type Pass = { far: Far; lamp: THREE.Vector3; lampCol: THREE.Vector3; lampAim: THREE.Vector3; center: THREE.Vector3; radius: number; focus: number; aperture: number };

export const makeStage = (r: THREE.WebGLRenderer) => {
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
  const one = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true });
  const sum = new THREE.WebGLRenderTarget(4, 4, { ...opt, type: THREE.FloatType, depthBuffer: false });
  const mir = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true }); // the scene as the floor sees it
  const clean = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
  const clean2 = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
  const b1 = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
  const b2 = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false });
  const shadowRT = (n: number) => {
    const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true });
    t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    t.depthTexture.compareFunction = THREE.LessEqualCompare;
    t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter;
    return t;
  };
  const dirRT = shadowRT(1024);
  const spotRT = shadowRT(1024);
  const dirCam = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.5, 24);
  const spotCam = new THREE.PerspectiveCamera(138, 1, 0.12, 14);
  dirCam.layers.set(CAST);
  spotCam.layers.set(CAST);
  const depthM = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide });
  depthM.colorWrite = false;
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  L.dirMap.value = dirRT.depthTexture;
  L.spotMap.value = spotRT.depthTexture;
  L.mir.value = mir.texture;

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  mesh.frustumCulled = false;
  const sc = new THREE.Scene();
  sc.add(mesh);
  const add = quad('uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(6.0)) * w, w); }', { t: { value: one.texture }, w: { value: 1 } }, true);
  // polish: averages neighbours that already look alike, so flat surfaces lose the last grain and every edge stays
  const polish = quad(`uniform sampler2D t; uniform vec2 d; varying vec2 vUv;
    void main(){ vec3 c0 = texture2D(t, vUv).rgb; float l0 = dot(c0, vec3(0.33)) + 0.012; vec3 s = c0; float k = 1.0;
      for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { if (x == 0 && y == 0) continue; vec2 q = vec2(float(x), float(y)); vec3 c = texture2D(t, vUv + q * d).rgb; vec3 e = (c - c0) / l0; float w = exp(-dot(e, e) * 170.0 - dot(q, q) * 0.14); s += c * w; k += w; }
      gl_FragColor = vec4(s / k, 1.0); }`, { t: { value: sum.texture }, d: { value: new THREE.Vector2() } });
  const bright = quad('uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.75, 2.2, l), 1.0); }', { t: { value: clean.texture } });
  const blur = quad('uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 s = vec3(0.0); float k = 0.0; for (int i = -14; i <= 14; i++) { float x = float(i); float w = exp(-x * x / 72.0); s += texture2D(t, vUv + d * x).rgb * w; k += w; } gl_FragColor = vec4(s / k, 1.0); }', { t: { value: b1.texture }, d: { value: new THREE.Vector2() } });
  const out = quad(
    `uniform sampler2D t; uniform sampler2D b; uniform float ex; uniform float bl; uniform vec3 tint; uniform vec3 lift; uniform float sat; varying vec2 vUv;
    float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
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
    { t: { value: clean.texture }, b: { value: b2.texture }, ex: { value: 1 }, bl: { value: 0.5 }, sat: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3() } },
  );
  const pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    mesh.material = m;
    r.setRenderTarget(to);
    r.render(sc, cam);
  };
  const up = new THREE.Vector3(0, 0, -1);
  return {
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: { w: number; h: number; n: number; grade: Grade; floor?: THREE.Object3D; pass: (i: number, n: number) => Pass }) {
      r.toneMapping = THREE.NoToneMapping;
      r.outputColorSpace = THREE.LinearSRGBColorSpace;
      r.autoClear = true;
      if (one.width !== o.w || one.height !== o.h) {
        one.setSize(o.w, o.h);
        sum.setSize(o.w, o.h);
        clean.setSize(o.w, o.h);
        clean2.setSize(o.w, o.h);
        mir.setSize(Math.ceil(o.w / 2), Math.ceil(o.h / 2));
        L.res.value.set(o.w, o.h);
        b1.setSize(Math.ceil(o.w / 5), Math.ceil(o.h / 5));
        b2.setSize(Math.ceil(o.w / 5), Math.ceil(o.h / 5));
      }
      r.setRenderTarget(sum);
      r.setClearColor(0x000000, 0);
      r.clear();
      scene.matrixWorldAutoUpdate = false;
      const base = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      const rx = new THREE.Vector3();
      const ry = new THREE.Vector3();
      for (let i = 0; i < o.n; i++) {
        // the scene and the camera, posed for this pass's own instant inside the shutter
        const s = o.pass(i, o.n);
        scene.updateMatrixWorld(true);
        camera.updateMatrixWorld();
        base.copy(camera.projectionMatrix);
        pos.copy(camera.position);
        rx.setFromMatrixColumn(camera.matrixWorld, 0);
        ry.setFromMatrixColumn(camera.matrixWorld, 1);
        const a = 2 * Math.PI * halton(i, 7);
        const d = s.aperture * Math.sqrt(halton(i, 11));
        const dx = Math.cos(a) * d;
        const dy = Math.sin(a) * d;
        dirCam.left = dirCam.bottom = -s.radius;
        dirCam.right = dirCam.top = s.radius;
        dirCam.updateProjectionMatrix();
        // shadow maps for this pass
        dirCam.position.copy(s.center).add(s.far.pos);
        dirCam.up.copy(Math.abs(s.far.pos.y) > 0.97 * s.far.pos.length() ? up : THREE.Object3D.DEFAULT_UP);
        dirCam.lookAt(s.center);
        dirCam.updateMatrixWorld();
        spotCam.position.copy(s.lamp);
        spotCam.up.copy(up);
        spotCam.lookAt(s.lampAim);
        spotCam.updateMatrixWorld();
        L.dirDir.value.copy(s.far.pos).normalize();
        L.dirCol.value.copy(s.far.col);
        L.dirSpread.value = s.far.spread;
        L.spotPos.value.copy(s.lamp);
        L.spotDir.value.copy(s.lampAim).sub(s.lamp).normalize();
        L.spotCol.value.copy(s.lampCol);
        L.spotSpread.value = 0.003;
        L.seed.value = i;
        scene.overrideMaterial = depthM;
        r.setRenderTarget(dirRT);
        r.render(scene, dirCam);
        L.dirM.value.multiplyMatrices(dirCam.projectionMatrix, dirCam.matrixWorldInverse).premultiply(bias);
        r.setRenderTarget(spotRT);
        r.render(scene, spotCam);
        L.spotM.value.multiplyMatrices(spotCam.projectionMatrix, spotCam.matrixWorldInverse).premultiply(bias);
        scene.overrideMaterial = null;
        camera.position.copy(pos).addScaledVector(rx, dx).addScaledVector(ry, dy);
        camera.updateMatrixWorld();
        const p = camera.projectionMatrix.copy(base).elements;
        p[8] += (-p[0] * dx) / s.focus + ((halton(i, 2) - 0.5) * 2.2) / o.w;
        p[9] += (-p[5] * dy) / s.focus + ((halton(i, 3) - 0.5) * 2.2) / o.h;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        if (o.floor) {
          // upside down under the floor, seen by the same lens: exactly what a polished floor shows
          o.floor.visible = false;
          scene.scale.y = -1;
          scene.updateMatrixWorld(true);
          L.flip.value = -1;
          r.setRenderTarget(mir);
          r.render(scene, camera);
          L.flip.value = 1;
          scene.scale.y = 1;
          scene.updateMatrixWorld(true);
          o.floor.visible = true;
        }
        r.setRenderTarget(one);
        r.render(scene, camera);
        r.autoClear = false;
        add.uniforms.w.value = 1 / o.n;
        pass(add, sum);
        r.autoClear = true;
      }
      scene.matrixWorldAutoUpdate = true;
      polish.uniforms.t.value = sum.texture;
      polish.uniforms.d.value.set(1 / o.w, 1 / o.h);
      pass(polish, clean2);
      polish.uniforms.t.value = clean2.texture;
      polish.uniforms.d.value.set(2 / o.w, 2 / o.h);
      pass(polish, clean);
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
