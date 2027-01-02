import * as THREE from 'three';

/** Dark where a thing keeps the sky from the ground. Once, when all is loaded, the thing is looked at from below; each spot of the ground then adds up how much of the sky every part above it hides. */
const seen = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float h; void main() { vec4 p = modelMatrix * vec4(position, 1.);\n#ifdef USE_INSTANCING\n p = modelMatrix * instanceMatrix * vec4(position, 1.);\n#endif\n h = p.y; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying float h; uniform float floor_; void main() { gl_FragColor = vec4(max(h - floor_, .0), 1., 0., 1.); }', uniforms: { floor_: { value: 0 } } });
const sum = (n: number) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, size: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 size;
  void main() { float o = 0.; const int N = ${n}; float R = 6.; for (int i = 0; i < N; i++) for (int j = 0; j < N; j++) { // finer steps close by
      vec2 q = (vec2(float(i), float(j)) + .5) / float(N) * 2. - 1., s = sign(q), d = s * q * q * R, w = 4. * abs(q) * R / float(N) + .0; vec4 e = texture2D(t, v + d / size); if (e.y < .5) continue; float h = max(e.x, .05), r = dot(d, d) + h * h; o += h * h / (3.14159 * r * r) * w.x * w.y; }
    vec2 b = min(v, 1. - v) * size; gl_FragColor = vec4(vec3(0.), clamp(o, 0., 1.) * smoothstep(0., .8, min(b.x, b.y))); }` });
/** The screen is mixed in its own curved numbers, where 15% left looks like 1% of the light: the share of light that is gone is turned into the share of the picture's number. */
const veil = (m: THREE.MeshBasicMaterial) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = 1. - pow(max(1. - diffuseColor.a, 0.), .4545);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'veil'; return m; };
export class Contact {
  mesh: THREE.Mesh; private m: THREE.MeshBasicMaterial;
  /** what: stands with its own axes straight; floor: height of the ground in them; the map covers w (x) by d (z) round the point c. */
  constructor(gl: THREE.WebGLRenderer, what: THREE.Object3D, floor: number, w: number, d: number, c: [number, number] = [0, 0], private k = .85, px = 128) {
    const nx = w >= d ? px : Math.round(px * w / d), nz = d >= w ? px : Math.round(px * d / w), a = new THREE.WebGLRenderTarget(nx * 2, nz * 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), b = new THREE.WebGLRenderTarget(nx, nz, { depthBuffer: false }), s = new THREE.Scene(), home = what.parent, at = [what.position.clone(), what.quaternion.clone()] as const;
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, 12); cam.position.set(c[0], floor - .02, c[1]); cam.up.set(0, 0, 1); cam.lookAt(c[0], floor + 1, c[1]); s.add(what); what.position.set(0, 0, 0); what.quaternion.identity(); s.overrideMaterial = seen; seen.uniforms.floor_.value = floor;
    const t = gl.getRenderTarget(), col = gl.getClearColor(new THREE.Color()), al = gl.getClearAlpha(), sh = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.setClearColor(0, 0); gl.setRenderTarget(a); gl.clear(); gl.render(s, cam); what.position.copy(at[0]); what.quaternion.copy(at[1]); if (home) home.add(what); else s.remove(what);
    const m = sum(28); m.uniforms.t.value = a.texture; m.uniforms.size.value.set(w, d); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s2 = new THREE.Scene(); q.frustumCulled = false; s2.add(q); gl.setRenderTarget(b); gl.clear(); gl.render(s2, new THREE.Camera()); gl.setRenderTarget(t); gl.setClearColor(col, al); gl.shadowMap.autoUpdate = sh; a.dispose(); m.dispose(); q.geometry.dispose();
    // the picture's x runs with the camera's right
    const g = new THREE.PlaneGeometry(w, d), r = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), p = g.getAttribute('position'), u = g.getAttribute('uv'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, c[0] + x * r.x, 0, c[1] + y); u.setXY(i, x / w + .5, y / d + .5); } g.computeBoundingSphere();
    this.m = new THREE.MeshBasicMaterial({ map: b.texture, color: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -12, opacity: k }); veil(this.m); this.mesh = new THREE.Mesh(g, this.m); this.mesh.renderOrder = .5;
  }
  /** Lies on the ground (height y) under the thing, paler as it rises by `up` metres. */
  under(o: THREE.Object3D, y: number, up = 0) { const k = this.k * Math.max(0, 1 - up / 5); this.mesh.visible = k > .01 && o.visible; if (!this.mesh.visible) return; this.m.opacity = k; fwd.set(0, 0, 1).transformDirection(o.matrixWorld); this.mesh.position.setFromMatrixPosition(o.matrixWorld).setY(y + .012); this.mesh.rotation.y = Math.atan2(fwd.x, fwd.z); }
}
const fwd = new THREE.Vector3();
let blob: THREE.Texture | null = null;
/** A soft spot for a foot or anything small: w by d metres. */
export function spot(w: number, d: number, k: number) {
  if (!blob) { const n = 64, a = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n + .5) / n * 2 - 1, (Math.floor(i / n) + .5) / n * 2 - 1), q = Math.max(0, 1 - r); a[i * 4 + 3] = 255 * q * q * (3 - 2 * q); } blob = new THREE.DataTexture(a, n, n); blob.magFilter = blob.minFilter = THREE.LinearFilter; blob.needsUpdate = true; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, color: 0, transparent: true, depthWrite: false, toneMapped: false, opacity: k, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -12 })); m.renderOrder = .5; return m;
}
