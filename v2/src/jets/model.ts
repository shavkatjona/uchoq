import * as THREE from 'three';
import { glb, PHONE, tex } from '../util';

export type JetId = 'f14' | 'f35' | 'f22';
/** What the moving parts do; angles in degrees, the rest 0 to 1. */
export interface Pose { gear: number; canopy: number; flap: number; slat: number; stabL: number; stabR: number; ailL: number; ailR: number; rud: number; noz: number; vane: number; sweep: number; spin: number; steer: number; lamps: boolean; burn: number; brake: number }
export const REST: Pose = { gear: 1, canopy: 0, flap: 0, slat: 0, stabL: 0, stabR: 0, ailL: 0, ailR: 0, rud: 0, noz: 0, vane: 0, sweep: 20, spin: 0, steer: 0, lamps: false, burn: 0, brake: 0 };
const D = Math.PI / 180;

export class JetModel {
  root = new THREE.Group(); parts: Record<string, THREE.Object3D> = {}; skin!: THREE.MeshStandardMaterial; glass!: THREE.MeshPhysicalMaterial; private rest: Record<string, THREE.Quaternion> = {}; private at: Record<string, THREE.Vector3> = {}; private lamps: Record<string, THREE.MeshStandardMaterial> = {}; flames: THREE.Mesh[] = []; private heat = { value: 0 }; shadow!: THREE.Mesh;
  constructor(public id: JetId) {}
  async load() {
    const s = PHONE ? '-s' : '', big = (k: string) => tex(`jets/${this.id}-${k}${s}.webp`, { srgb: k === 'color' });
    const [g, color, normal, orm] = await Promise.all([glb(`jets/${this.id}.glb`), big('color'), big('normal'), tex(`jets/${this.id}-orm.webp`)]);
    this.skin = new THREE.MeshStandardMaterial({ map: color, normalMap: normal, aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, aoMapIntensity: .7, normalScale: new THREE.Vector2(.8, .8) });
    this.glass = new THREE.MeshPhysicalMaterial({ color: this.id === 'f14' ? 0x9fb0aa : 0x8a6a2c, roughness: .03, metalness: this.id === 'f14' ? 0 : .35, transparent: true, opacity: this.id === 'f14' ? .2 : .36, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.5, specularIntensity: 1 });
    this.skin.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.own); s.vertexShader = flexed(s.vertexShader).replace('#include <common>', '#include <common>\nvarying vec3 vFar;').replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; vFar = (modelMatrix * vec4(transformed, 1.)).xyz - cameraPosition;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFar; uniform float uCut; uniform vec3 uAhead, uUp;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uCut > 0.) { float a = dot(vFar, uAhead); if (a > 1.95 && dot(vFar, uUp) > -.275 * a) discard; }'); };
    const lamp = (c: number) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0, roughness: .2 }); this.lamps = { lampR: lamp(0xff1808), lampG: lamp(0x10ff50), lampW: lamp(0xfff2dd) }; for (const m of Object.values(this.lamps)) this.bends(m);
    this.root.add(g); g.traverse((o) => { if (o.name && !o.name.startsWith('m_') && !(o as THREE.Mesh).isMesh) { this.parts[o.name] = o; this.rest[o.name] = o.quaternion.clone(); this.at[o.name] = o.position.clone(); } const m = o as THREE.Mesh; if (!m.isMesh) return; const k = (m.material as THREE.Material).name; m.material = k === 'glass' ? this.glass : this.lamps[k] ?? this.skin; m.castShadow = k === 'jet'; m.receiveShadow = true; if (k === 'glass') m.renderOrder = 5; });
    this.fire(); return this;
  }
  /** Burning gas behind the engines: cones of light with shock diamonds. */
  private fire() {
    const spots: [number, number, number, number][] = this.id === 'f35' ? [[0, 0, 14.6, .5]] : this.id === 'f22' ? [[-.84, .04, 17.3, .42], [.84, .04, 17.3, .42]] : [[-1.4, -.08, 17.7, .43], [1.4, -.08, 17.7, .43]];
    for (const [x, y, z, r] of spots) {
      const g = new THREE.CylinderGeometry(1, .5, 1, 32, 24, true).rotateX(-Math.PI / 2).translate(0, 0, .5), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { heat: this.heat, time: { value: 0 }, flat_: { value: this.id === 'f22' ? .62 : 1 } },
        vertexShader: 'varying float l; varying vec3 n, e; uniform float time; void main() { l = position.z; vec3 p = position; float w = mix(1., .30, pow(l, .8)) * (1. + .05 * sin(l * 40. - time * 50.) * l); p.xy = normalize(p.xy) * w; vec4 q = modelViewMatrix * vec4(p, 1.); n = normalMatrix * vec3(normalize(p.xy), .25); e = -q.xyz; gl_Position = projectionMatrix * q; }',
        fragmentShader: 'varying float l; varying vec3 n, e; uniform float heat, time; void main() { float f = abs(dot(normalize(n), normalize(e))); f = pow(f, 1.4); float d = .8 + .9 * pow(.5 + .5 * cos(l * 38.), 5.) * (1. - l); vec3 c = mix(vec3(1.5, .80, 1.55), vec3(2.3, .80, .26), smoothstep(.0, .6, l)); float a = f * d * pow(1. - l, 1.15) * heat * (.9 + .1 * sin(time * 90. + l * 20.)); gl_FragColor = vec4(c * a * 1.6, a); }' }));
      m.position.set(x, y, z); m.scale.set(r, r * (this.id === 'f22' ? .62 : 1), 1); m.visible = false; m.renderOrder = 6; m.frustumCulled = false; this.flames.push(m); this.root.add(m);
      // the knots of the plume as balls of light, seen from every side and so from straight behind as well
      const K = 8, b = new THREE.InstancedBufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); b.setIndex([0, 1, 2, 2, 1, 3]); b.instanceCount = K; b.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: K }, (_, i) => i / K)), 1));
      const k = new THREE.Mesh(b, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { heat: this.heat, time: { value: 0 }, r: { value: r } }, vertexShader: 'attribute float at; varying vec2 v; varying float l; uniform float time, r; void main() { v = position.xy; l = at; float w = r * (.78 - .5 * at) * (1. + .07 * sin(time * 70. + at * 31.)); vec4 q = modelViewMatrix * vec4(0., 0., at * 6.28318 * 7. / 38. * .86 + .015, 1.); q.xy += position.xy * w; gl_Position = projectionMatrix * q; }', fragmentShader: 'varying vec2 v; varying float l; uniform float heat; void main() { float g = max(0., 1. - length(v)); gl_FragColor = vec4(mix(vec3(2.1, 1.25, 1.5), vec3(2.2, .75, .25), smoothstep(0., .6, l)) * g * g * pow(1. - l, 1.4) * heat * .85, 1.); }' })); k.position.set(x, y, z); k.visible = false; k.renderOrder = 6; k.frustumCulled = false; this.flames.push(k); this.root.add(k);
      const c = new THREE.Mesh(new THREE.CircleGeometry(r * .95, 32), new THREE.ShaderMaterial({ uniforms: { heat: this.heat }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexShader: 'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float heat; void main() { float r = length(v); gl_FragColor = vec4(mix(vec3(3., 1.9, 1.2), vec3(2., .5, .15), r) * heat * smoothstep(1., .7, r), 1.); }' })); c.position.set(x, y, z - (this.id === 'f35' ? 1.9 : this.id === 'f22' ? .4 : 1.2)); if (this.id === 'f22') c.scale.y = .62; c.userData.core = 1; this.flames.push(c); this.root.add(c);
    }
  }
  private own = { uCut: { value: 0 }, uAhead: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uLift: { value: new THREE.Vector3() }, uBack: { value: new THREE.Matrix4() }, uFlex: { value: new THREE.Vector4() } }; private sag = 0; private sagV = 0;
  /** Load bends the wings up and they swing a little after each jolt. How far is a judgement: some 25 cm at the F-14's tips at 6 g, 16 cm on the stiff short wings. */
  flex(dt: number, g: number) { const f14 = this.id === 'f14', w = f14 ? 20 : 33, per = f14 ? .05 : this.id === 'f22' ? .023 : .02; for (let i = 0, n = Math.max(1, Math.ceil(dt * 240)); i < n; i++) { const h = dt / n; this.sagV += ((g - 1 - this.sag) * w * w - this.sagV * 2 * .18 * w) * h; this.sag += this.sagV * h; } this.sag = THREE.MathUtils.clamp(this.sag, -5, 11); this.own.uFlex.value.set(this.sag * per, f14 ? 2.7 : 1.6, f14 ? 7 : this.id === 'f22' ? 5.2 : 3.7, f14 ? 15.2 : this.id === 'f22' ? 14.2 : 11.6); return this.sag * per; }
  /** The jet as this eye sees it; worked out here, because far from the middle of the land the picture chip's own numbers are too coarse. */
  seen(cam: THREE.Camera) { if (!this.own.uFlex.value.x) return; this.root.updateWorldMatrix(true, false); M.multiplyMatrices(cam.matrixWorldInverse, this.root.matrixWorld); const e = M.elements; this.own.uLift.value.set(e[4], e[5], e[6]); this.own.uBack.value.copy(M).invert(); }
  /** Lets a material of something stuck to the skin bend with it. */
  bends(m: THREE.Material) { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.own); s.vertexShader = flexed(s.vertexShader); }; return m; }
  rest0() { this.sag = this.sagV = 0; this.own.uFlex.value.x = 0; }
  /** From the seat: the nose hides nothing above the line that the real pilot can see over (about 15 degrees down). */
  cut(on: boolean, q: THREE.Quaternion) { this.own.uCut.value = on ? 1 : 0; this.own.uAhead.value.set(0, 0, -1).applyQuaternion(q); this.own.uUp.value.set(0, 1, 0).applyQuaternion(q); }
  turn(n: string, deg: number, axis: 'x' | 'y' | 'z' = 'x') { const o = this.parts[n]; if (!o) return; Q.setFromAxisAngle(AX[axis], deg * D); o.quaternion.copy(this.rest[n]).multiply(Q); }
  set(p: Pose, t = 0) {
    const f14 = this.id === 'f14', f22 = this.id === 'f22', g = p.gear;
    const nose = Math.min(1, g / .8), main = Math.min(1, g / .85), door = Math.min(1, g / .35);
    this.turn('gearN', (1 - nose) * (f14 ? 102 : 104)); if (this.parts.gearN) { const q = this.parts.gearN; if (nose > .98) { Q.setFromAxisAngle(AX.z, 0); } q.scale.setScalar(nose < .02 ? .001 : 1); if (nose > .98 && p.steer) { Q.setFromAxisAngle(V.set(0, 1, 0), -p.steer * D); q.quaternion.premultiply(Q); } }
    for (const s of ['L', 'R']) { const k = s === 'R' ? 1 : -1; this.turn('gear' + s, f22 ? (1 - main) * 98 * k * 1 : (1 - main) * 100 * k); this.parts['gear' + s]?.scale.setScalar(main < .02 ? .001 : 1);
      this.turn('doorM' + s, door * (f14 ? -88 : -95) * -k * (f14 ? 1 : 1)); this.turn('doorN' + s, door * 92 * k); this.turn('slat' + s, -p.slat * (f14 ? 17 : 28) * k * -1); this.turn('flap' + s, p.flap * k); this.turn('rud' + s, p.rud + p.brake * 25 * k); this.turn('nozT' + s, (p.vane + p.noz * 6) * k); this.turn('nozB' + s, (p.vane - p.noz * 6) * k); this.turn('wing' + s, (p.sweep - 20) * -k); this.turn('wheel' + s, -p.spin * k); }
    this.turn('ailR', p.ailR); this.turn('ailL', -p.ailL); this.turn('stabR', p.stabR); this.turn('stabL', -p.stabL); this.turn('wheelN', -p.spin); this.turn('canopy', (this.id === 'f35' ? -p.canopy * 32 : p.canopy * (f14 ? 27 : 36)));
    if (this.id === 'f35') { this.turn('flapR', p.flap + p.ailR); this.turn('flapL', -(p.flap + p.ailL)); }
    for (const [k, m] of Object.entries(this.lamps)) m.emissiveIntensity = p.lamps ? (k === 'lampW' ? 9 * g : 5) : 0;
    this.heat.value = p.burn; for (const f of this.flames) { f.visible = p.burn > .02; if (!f.userData.core) { f.scale.z = (this.id === 'f35' ? 6 : 5) * (.3 + .7 * p.burn) * (1 + .04 * Math.sin(t * 61)); ((f as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.time.value = t; } }
  }
  surroundings(env: THREE.Texture | null, k = 1) { for (const m of [this.skin, this.glass]) if (m.envMap !== env) { m.envMap = env; m.needsUpdate = true; } this.skin.envMapIntensity = k; }
}
/** Moves the points of the wings up with the load; x: lift at the tip, y: where the wing begins, z: its length, w: where the tail begins. */
export const flexed = (v: string) => v.replace('#include <common>', '#include <common>\nuniform mat4 uBack; uniform vec3 uLift; uniform vec4 uFlex;').replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); if (uFlex.x != 0.) { vec3 jet = (uBack * mvPosition).xyz; float span = clamp((abs(jet.x) - uFlex.y) / uFlex.z, 0., 1.2); mvPosition.xyz += uLift * uFlex.x * span * span * (1. - smoothstep(uFlex.w - .25, uFlex.w + .25, jet.z)); } gl_Position = projectionMatrix * mvPosition;');
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
