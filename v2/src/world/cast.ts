import * as THREE from 'three';
import { SUN, inAir } from './sky';
import { LAID } from './order';
import type { JetModel } from '../jets/model';

const R = 14, PX = 256, V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), HALF = Math.tan(.265 * Math.PI / 180) * 2;
/** The jet's own shadow on the land as the pilot sees it. The sharp shadow map is drawn in to the cockpit then and never holds the wings; here the jet is looked at from the sun and that outline is laid where it falls, softer the higher the jet is: the sun is half a degree wide. */
export class Cast {
  mesh: THREE.Mesh; private rt = new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private cam = new THREE.OrthographicCamera(-R, R, R, -R, 0, 2 * R); private sets = new Map<JetModel, { s: THREE.Scene; from: THREE.Mesh[] }>();
  private solid = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false }); private u = { pic: { value: this.rt.texture }, lod: { value: 0 }, dark: { value: 0 } };
  constructor() {
    const g = new THREE.PlaneGeometry(2, 2), m = inAir(new THREE.MeshBasicMaterial({ blending: THREE.CustomBlending, depthWrite: false, depthTest: false, ...LAID, side: THREE.DoubleSide }), (s) => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC; uniform sampler2D pic; uniform float lod, dark;').replace('gl_FragColor.rgb = hazed(gl_FragColor.rgb, cameraPosition, vAir);', `{ float w = exp2(lod) * .5 / ${PX}., a = 0.; for (int i = 0; i < 4; i++) a += textureLod(pic, vC + vec2(i < 2 ? -w : w, (i & 1) == 0 ? -w : w), max(lod - .5, 0.)).r * .25;
        gl_FragColor = vec4(vec3(.008, .011, .018) * (uNight.x > .5 || uNight.y > .5 ? 0. : 1.), a * dark * uDay.x * through(cameraPosition, vAir).g); }`);
    }, 'cast');
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -.5; this.mesh.visible = false;
  }
  /** on: the pilot's own eyes, well clear of the ground; light: how much the sun shines. */
  update(gl: THREE.WebGLRenderer, j: JetModel, on: boolean, light: number, height: (x: number, z: number) => number) {
    const m = this.mesh, c = j.root.getWorldPosition(V); m.visible = false; if (!on || light < .02) return;
    let t = 0; for (let i = 0; i < 4; i++) t = (c.y - height(c.x - SUN.x * t, c.z - SUN.z * t)) / SUN.y; if (!(t > 0 && t < 700)) return;
    const x = c.x - SUN.x * t, z = c.z - SUN.z * t, e = 9, hx = (height(x + e, z) - height(x - e, z)) / (2 * e), hz = (height(x, z + e) - height(x, z - e)) / (2 * e), water = Math.abs(hx) + Math.abs(hz) < 1e-4;
    j.root.updateWorldMatrix(true, true); let set = this.sets.get(j); if (!set) { set = { s: new THREE.Scene(), from: [] }; set.s.matrixWorldAutoUpdate = false; for (const [o, g] of j.outline) { const q = new THREE.Mesh(g, this.solid); q.frustumCulled = false; q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; set.s.add(q); set.from.push(o); } this.sets.set(j, set); }
    set.from.forEach((o, i) => { const q = set.s.children[i]; q.matrixWorld.copy(o.matrixWorld); let v = true; for (let p: THREE.Object3D | null = o; p && p !== j.root; p = p.parent) v &&= p.visible; q.visible = v; });
    const k = this.cam; k.position.copy(c).addScaledVector(SUN, R); k.up.copy(UP); k.lookAt(c); k.updateMatrixWorld();
    { const was = gl.getRenderTarget(), col = gl.getClearColor(new THREE.Color()), al = gl.getClearAlpha(), sh = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.setClearColor(0, 0); gl.setRenderTarget(this.rt); gl.clear(); gl.render(set.s, k); gl.setRenderTarget(was); gl.setClearColor(col, al); gl.shadowMap.autoUpdate = sh; }
    const p = m.geometry.attributes.position as THREE.BufferAttribute, uv = m.geometry.attributes.uv, a = k.matrixWorld.elements, N = SUN.y - hx * SUN.x - hz * SUN.z; // each corner slides down the sunbeam to the slope the shadow lies on
    for (let i = 0; i < 4; i++) { const u = (uv.getX(i) * 2 - 1) * R, v = (uv.getY(i) * 2 - 1) * R, dx = a[0] * u + a[4] * v, dy = a[1] * u + a[5] * v, dz = a[2] * u + a[6] * v, s = (dy - hx * dx - hz * dz) / N; p.setXYZ(i, dx - SUN.x * s, dy - SUN.y * s, dz - SUN.z * s); }
    p.needsUpdate = true; m.position.set(x, c.y - SUN.y * t, z); m.visible = true;
    const soft = HALF * t; this.u.lod.value = Math.max(0, Math.log2(soft / (2 * R / PX))); this.u.dark.value = (water ? .34 : .62) * light * (1 - THREE.MathUtils.smoothstep(t, 450, 700));
  }
}
