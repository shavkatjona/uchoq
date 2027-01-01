import * as THREE from 'three';
import { glb, PHONE, tex } from '../util';

export type JetId = 'f14' | 'f35' | 'f22';
/** What the moving parts do; angles in degrees, the rest 0 to 1. */
export interface Pose { gear: number; canopy: number; flap: number; slat: number; stabL: number; stabR: number; ailL: number; ailR: number; rud: number; noz: number; vane: number; sweep: number; spin: number; steer: number; lamps: boolean; burn: number; brake: number; spoilL: number; spoilR: number }
export const REST: Pose = { gear: 1, canopy: 0, flap: 0, slat: 0, stabL: 0, stabR: 0, ailL: 0, ailR: 0, rud: 0, noz: 0, vane: 0, sweep: 20, spin: 0, steer: 0, lamps: false, burn: 0, brake: 0, spoilL: 0, spoilR: 0 };
const D = Math.PI / 180;

export class JetModel {
  root = new THREE.Group(); parts: Record<string, THREE.Object3D> = {}; skin!: THREE.MeshStandardMaterial; glass!: THREE.MeshPhysicalMaterial; private rest: Record<string, THREE.Quaternion> = {}; private at: Record<string, THREE.Vector3> = {}; private lamps: Record<string, THREE.MeshStandardMaterial> = {}; flames: THREE.Mesh[] = []; private heat = { value: 0 }; shadow!: THREE.Mesh;
  constructor(public id: JetId) {}
  async load() {
    const s = PHONE ? '-s' : '', big = (k: string) => tex(`jets/${this.id}-${k}${s}.webp`, { srgb: k === 'color' });
    const [g, color, normal, orm] = await Promise.all([glb(`jets/${this.id}.glb`), big('color'), big('normal'), tex(`jets/${this.id}-orm.webp`)]);
    this.skin = new THREE.MeshStandardMaterial({ map: color, normalMap: normal, aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, aoMapIntensity: .7, normalScale: new THREE.Vector2(.8, .8) });
    this.glass = new THREE.MeshPhysicalMaterial({ color: this.id === 'f14' ? 0x9fb0aa : 0x8a6a2c, roughness: .03, metalness: this.id === 'f14' ? 0 : .35, transparent: true, opacity: this.id === 'f14' ? .2 : .36, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.5, specularIntensity: 1 });
    this.skin.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.own); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFar;').replace('#include <project_vertex>', '#include <project_vertex>\nvFar = (modelMatrix * vec4(transformed, 1.)).xyz - cameraPosition;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFar; uniform float uCut; uniform vec3 uAhead, uUp, uRoom;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uCut > 0.) { float a = dot(vFar, uAhead); if (a > 1.95 && dot(vFar, uUp) > -.275 * a) discard; float b = dot(vFar, uUp); if (a < 1.5 && a > -.7 && b < uRoom.y && b > uRoom.z && abs(dot(vFar, cross(uAhead, uUp))) < uRoom.x) discard; }'); };
    const lamp = (c: number) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0, roughness: .2 }); this.lamps = { lampR: lamp(0xff1808), lampG: lamp(0x10ff50), lampW: lamp(0xfff2dd), lampS: lamp(0xff2010) };
    this.root.add(g); g.traverse((o) => { if (o.name && !o.name.startsWith('m_') && !(o as THREE.Mesh).isMesh) { this.parts[o.name] = o; this.rest[o.name] = o.quaternion.clone(); this.at[o.name] = o.position.clone(); } const m = o as THREE.Mesh; if (!m.isMesh) return; const k = (m.material as THREE.Material).name; m.material = k === 'glass' ? this.glass : this.lamps[k] ?? this.skin; m.castShadow = k === 'jet'; m.receiveShadow = true; if (k === 'glass') m.renderOrder = 5; });
    if (this.id === 'f14') this.plates(); this.fire(); return this;
  }
  private doors: { g: THREE.Group; well: THREE.Mesh; k: number; w: 'spoilL' | 'spoilR' | 'brake' }[] = [];
  /** F-14: four spoilers on each wing before the flap, and the speed brakes between the fins. Cut out of the skin where the surface really lies. */
  private plates() {
    this.root.updateMatrixWorld(true); const ray = new THREE.Raycaster(), under = new THREE.MeshStandardMaterial({ color: 0xc9cbc8, roughness: .6 }), well = new THREE.MeshStandardMaterial({ color: 0x2b2c2d, roughness: .9 });
    const make = (at: THREE.Object3D, hit: THREE.Object3D, x0: number, x1: number, z0: number, z1: number, up: number, w: 'spoilL' | 'spoilR' | 'brake') => {
      const P: THREE.Vector3[] = [], U: THREE.Vector2[] = [], nx = 5, nz = 3; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (x1 - x0) * i / (nx - 1), z = z0 + (z1 - z0) * j / (nz - 1), o = at.localToWorld(new THREE.Vector3(x, up * 3, z)), d = at.localToWorld(new THREE.Vector3(x, 0, z)).sub(o).normalize(); ray.set(o, d); const h = ray.intersectObject(hit, false)[0]; if (!h) return; P.push(at.worldToLocal(h.point.clone())); U.push(h.uv!.clone()); }
      const mid = P[0].clone().add(P[nx - 1]).multiplyScalar(.5), geo = (lift: number, flip: boolean) => { const g = new THREE.BufferGeometry(), I: number[] = []; g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => [p.x - mid.x, p.y - mid.y + lift * up, p.z - mid.z]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U.flatMap((u) => [u.x, u.y]), 2)); for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; I.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d])); } g.setIndex(I); g.computeVertexNormals(); return g; };
      const turned = (z1 - z0) * (x1 - x0) * up < 0, g = new THREE.Group(); g.position.copy(mid); const top = new THREE.Mesh(geo(.022, turned), this.skin), low = new THREE.Mesh(geo(.004, !turned), under), hole = new THREE.Mesh(geo(.006, turned), well); hole.position.copy(mid); top.castShadow = true; low.receiveShadow = top.receiveShadow = hole.receiveShadow = true; g.add(top, low); at.add(g, hole); g.visible = hole.visible = false; this.doors.push({ g, well: hole, k: (z1 > z0 ? -1 : 1) * up, w });
    };
    for (const s of ['L', 'R'] as const) { const k = s === 'R' ? 1 : -1, wing = this.parts['wing' + s], flap = this.parts['flap' + s], hit = wing.children.find((c) => c.name.startsWith('m_'))!; const frame = new THREE.Group(); frame.position.copy(flap.position); frame.quaternion.copy(flap.quaternion); wing.add(frame); frame.updateWorldMatrix(true, false); const skin = (hit as THREE.Mesh).isMesh ? hit : hit.children[0]; for (let i = 0; i < 4; i++) make(frame, skin, .25 + i * 1.35, 1.5 + i * 1.35, -.62 * k, -.16 * k, 1, s === 'R' ? 'spoilR' : 'spoilL'); }
    const body = this.parts.body.children.find((c) => c.name.startsWith('m_'))!, skin = (body as THREE.Mesh).isMesh ? body : body.children[0]; for (const up of [1, -1]) make(this.root, skin, -.62, .62, 15.1, 16.3, up, 'brake');
  }
  /** Burning gas behind the engines: cones of light with shock diamonds. */
  private fire() {
    const spots: [number, number, number, number][] = this.id === 'f35' ? [[0, 0, 14.6, .5]] : this.id === 'f22' ? [[-.84, .04, 17.3, .42], [.84, .04, 17.3, .42]] : [[-1.4, -.08, 17.7, .43], [1.4, -.08, 17.7, .43]];
    for (const [x, y, z, r] of spots) {
      const g = new THREE.CylinderGeometry(1, .5, 1, 32, 24, true).rotateX(-Math.PI / 2).translate(0, 0, .5), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { heat: this.heat, time: { value: 0 }, flat_: { value: this.id === 'f22' ? .62 : 1 } },
        vertexShader: 'varying float l; varying vec3 n, e; uniform float time; void main() { l = position.z; vec3 p = position; float w = mix(1., .30, pow(l, .8)) * (1. + .05 * sin(l * 40. - time * 50.) * l); p.xy = normalize(p.xy) * w; vec4 q = modelViewMatrix * vec4(p, 1.); n = normalMatrix * vec3(normalize(p.xy), .25); e = -q.xyz; gl_Position = projectionMatrix * q; }',
        fragmentShader: 'varying float l; varying vec3 n, e; uniform float heat, time; void main() { float f = abs(dot(normalize(n), normalize(e))); f = pow(f, 1.4); float d = .55 + .9 * pow(.5 + .5 * cos(l * 38.), 5.) * (1. - l); vec3 c = mix(vec3(.95, .55, 1.5), vec3(1.9, .62, .22), smoothstep(.0, .75, l)); float a = f * d * pow(1. - l, 1.35) * heat * (.9 + .1 * sin(time * 90. + l * 20.)); gl_FragColor = vec4(c * a * 1.3, a); }' }));
      m.position.set(x, y, z); m.scale.set(r, r * (this.id === 'f22' ? .62 : 1), 1); m.visible = false; m.renderOrder = 6; m.frustumCulled = false; this.flames.push(m); this.root.add(m);
      const c = new THREE.Mesh(new THREE.CircleGeometry(r * .95, 32), new THREE.ShaderMaterial({ uniforms: { heat: this.heat }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexShader: 'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float heat; void main() { float r = length(v); gl_FragColor = vec4(mix(vec3(3., 1.9, 1.2), vec3(2., .5, .15), r) * heat * smoothstep(1., .7, r), 1.); }' })); c.position.set(x, y, z - 1.9); c.userData.core = 1; this.flames.push(c); this.root.add(c);
    }
  }
  private own = { uCut: { value: 0 }, uAhead: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uRoom: { value: new THREE.Vector3(.75, -.47, -1.7) } };
  /** From the seat: the nose hides nothing above the line that the real pilot can see over (about 15 degrees down). */
  cut(on: boolean, q: THREE.Quaternion) { this.own.uCut.value = on ? 1 : 0; if (this.id === 'f14') this.own.uRoom.value.y = -.62; this.own.uAhead.value.set(0, 0, -1).applyQuaternion(q); this.own.uUp.value.set(0, 1, 0).applyQuaternion(q); }
  /** The seat and panel seen from outside; the real cockpit takes their place once the pilot is near. */
  crew(on: boolean) { const o = this.parts.crew; if (o) o.visible = on; }
  turn(n: string, deg: number, axis: 'x' | 'y' | 'z' = 'x') { const o = this.parts[n]; if (!o) return; Q.setFromAxisAngle(AX[axis], deg * D); o.quaternion.copy(this.rest[n]).multiply(Q); }
  set(p: Pose, t = 0) {
    const f14 = this.id === 'f14', f22 = this.id === 'f22', g = p.gear;
    const nose = Math.min(1, g / .8), main = Math.min(1, g / .85), door = Math.min(1, g / .35);
    this.turn('gearN', (1 - nose) * (f14 ? 102 : 104)); if (this.parts.gearN) { const q = this.parts.gearN; if (nose > .98) { Q.setFromAxisAngle(AX.z, 0); } q.scale.setScalar(nose < .02 ? .001 : 1); if (nose > .98 && p.steer) { Q.setFromAxisAngle(V.set(0, 1, 0), -p.steer * D); q.quaternion.premultiply(Q); } }
    for (const s of ['L', 'R']) { const k = s === 'R' ? 1 : -1; this.turn('gear' + s, f22 ? (1 - main) * 98 * k * 1 : (1 - main) * 100 * k); this.parts['gear' + s]?.scale.setScalar(main < .02 ? .001 : 1);
      this.turn('doorM' + s, door * (f14 ? 88 : -90) * k); this.turn('doorN' + s, door * 92 * k); this.turn('slat' + s, -p.slat * (f14 ? 17 : 28) * k * -1); this.turn('flap' + s, p.flap * k); this.turn('rud' + s, p.rud + (f14 ? 0 : p.brake * 25 * k)); this.turn('nozT' + s, (p.vane + p.noz * 6) * k); this.turn('nozB' + s, (p.vane - p.noz * 6) * k); this.turn('wing' + s, (p.sweep - 20) * -k); this.turn('wheel' + s, -p.spin * k); }
    this.turn('ailR', p.ailR); this.turn('ailL', -p.ailL); this.turn('stabR', p.stabR); this.turn('stabL', -p.stabL); this.turn('wheelN', -p.spin); this.turn('canopy', (this.id === 'f35' ? -p.canopy * 32 : p.canopy * (f14 ? 27 : 36)));
    if (this.id === 'f35') { this.turn('flapR', p.flap + p.ailR); this.turn('flapL', -(p.flap + p.ailL)); }
    for (const d of this.doors) { const a = d.w === 'brake' ? p.brake * 55 : p[d.w]; d.g.visible = d.well.visible = a > .4; d.g.rotation.x = a * D * d.k; }
    for (const [k, m] of Object.entries(this.lamps)) m.emissiveIntensity = !p.lamps ? 0 : k === 'lampW' ? 9 * g : k === 'lampS' ? 14 * Math.max(0, 1 - ((t * .95) % 1) * 7) : 5;
    this.heat.value = p.burn; for (const f of this.flames) { f.visible = p.burn > .02; if (!f.userData.core) { f.scale.z = (this.id === 'f35' ? 6 : 5) * (.3 + .7 * p.burn) * (1 + .04 * Math.sin(t * 61)); ((f as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.time.value = t; } }
  }
  surroundings(env: THREE.Texture | null, k = 1) { for (const m of [this.skin, this.glass]) if (m.envMap !== env) { m.envMap = env; m.needsUpdate = true; } this.skin.envMapIntensity = k; }
}
const Q = new THREE.Quaternion(), V = new THREE.Vector3(), AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
