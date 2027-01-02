import * as THREE from 'three';
import { glb, open_, PHONE, tex } from '../util';
import { inAir, near } from './sky';
import { HANGAR, world } from './field';

/** The vehicles made by tools/cars.py and the aircraft by tools/planes.py: four sheets of pictures, every shape in three grades by distance, all of one kind drawn in one go. Paint is grey on the sheet, its colour comes with each vehicle. */
export type Kind = 'van' | 'jeep' | 'tug' | 'car' | 'bus' | 'tank' | 'box' | 'fire' | 'copter' | 'fighter' | 'transport';
const SHEET: Record<string, string> = { van: 'small', jeep: 'small', tug: 'small', car: 'small', bus: 'big', lorry: 'big', tank: 'big', box: 'big', fire: 'big', beacon: 'big', copter: 'air1', fighter: 'air1', transport: 'air2' }, BITS: Record<string, string[]> = { tank: ['lorry', 'tank'], box: ['lorry', 'box'], fire: ['lorry', 'fire', 'beacon'] };
/** Length, height, width: for the flat shadow far off. */
export const SIZE: Record<Kind, [number, number, number]> = { van: [4.4, 2.1, 1.85], jeep: [4, 1.95, 1.6], tug: [4, 2, 1.9], car: [4.45, 1.4, 1.65], bus: [7.1, 2.85, 2.4], tank: [7.7, 2.7, 2.3], box: [7.7, 3, 2.4], fire: [7.7, 2.8, 2.4], copter: [10, 2.9, 2.6], fighter: [16, 2.5, 3], transport: [23, 4, 3] };
/** Measured paints, linear: olive .06 to .10, white not above .8. */
export const PAINT = { olive: [.068, .078, .044], sage: [.15, .165, .115], grey: [.30, .31, .30], red: [.36, .022, .014], yellow: [.56, .31, .016], blue: [.045, .12, .21], white: [.70, .70, .68], sand: [.33, .27, .17], sky: [.27, .315, .33], slate: [.25, .28, .29] } as const;
export interface Ride { k: Kind; m: THREE.Matrix4; c: readonly number[]; on: boolean; run: number }
/** Wheels of each shape, from tools/cars.py: where along it, how far to the side, radius. */
const WHEELS: Record<string, [number[], number, number]> = { van: [[1.2, -1.1], .74, .375], jeep: [[1.22, -1.16], .70, .375], lorry: [[2.25, -1.55, -2.95], .96, .60], bus: [[2.25, -1.45], 1, .45], tug: [[1.16, -1.16], .80, .45], car: [[1.28, -1.30], .735, .30] };
/** Gives every corner of a wheel its middle and radius, so that the shader can turn it. */
function hubs(g: THREE.BufferGeometry, k: string) { const w = WHEELS[k]; if (!w) return; const p = g.attributes.position, h = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) for (const x of w[0]) if (Math.abs(p.getZ(i)) > w[1] - .17 && Math.hypot(p.getX(i) - x, p.getY(i) - w[2]) < w[2] * 1.03) h.set([x, w[2], w[2]], i * 3); g.setAttribute('hub', new THREE.BufferAttribute(h, 3)); }
/** The white roof over the flight line: its middle, half its length and width, the way it runs, its mean height. Beyond the reach of the real shadow map what stands under it would shine in the sun. */
const ROOF = { at: world(-61, 611), a: Math.atan2(113, 302) + Math.atan2(.2315, .973), l: 161, w: 19, h: 8.2 };
const under = `{ vec3 q = vAir + uSun * (${ROOF.h.toFixed(1)} - vAir.y) / max(uSun.y, .1); vec2 r = q.xz - vec2(${ROOF.at.x.toFixed(2)}, ${ROOF.at.z.toFixed(2)}), e = vec2(${Math.cos(ROOF.a).toFixed(5)}, ${(-Math.sin(ROOF.a)).toFixed(5)}), k = abs(vec2(dot(r, e), e.x * r.y - e.y * r.x)) - vec2(${ROOF.l.toFixed(1)}, ${ROOF.w.toFixed(1)}); if (max(k.x, k.y) < 1. && vAir.y < ${ROOF.h.toFixed(1)}) { vec3 d = vAir - near_.xyz; d -= uSun * dot(d, uSun); float s = smoothstep(.86, .99, length(d) / near_.w) * (1. - smoothstep(-.5, 1., max(k.x, k.y))); reflectedLight.directDiffuse *= 1. - s; reflectedLight.directSpecular *= 1. - s; } }`;
const NEAR = PHONE ? [14, 60] : [26, 120], FAR = 3200;

/** Packed numbers become plain ones and the shape is turned so that x points ahead. */
function plain(o: THREE.Mesh) {
  const g = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]] as const) { const a = o.geometry.getAttribute(n), f = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) { f[i * k] = a.getX(i); f[i * k + 1] = a.getY(i); if (k > 2) f[i * k + 2] = a.getZ(i); } g.setAttribute(n, new THREE.BufferAttribute(f, k)); }
  g.setIndex(o.geometry.index); return g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(o.matrixWorld));
}
export class Fleet {
  group = new THREE.Group(); ready: Promise<void>; private all: Ride[] = []; private sets = new Map<string, THREE.InstancedMesh[]>(); private at = new THREE.Vector3(); private col = new THREE.Color();
  constructor() { this.ready = this.load(); }
  add(k: Kind, c: readonly number[], m = new THREE.Matrix4()): Ride { const r = { k, m: m.clone(), c, on: true, run: 0 }; this.all.push(r); return r; }
  private async load() {
    await open_;
    const t = PHONE ? '-s' : ''; await Promise.all(['small', 'big', 'air1', 'air2'].map(async (s) => {
      const [g, map, normalMap, orm] = await Promise.all([glb(`land/cars-${s}.glb`), tex(`land/cars-${s}-color${t}.webp`, { srgb: true }), tex(`land/cars-${s}-normal${t}.webp`), tex(`land/cars-${s}-orm${t}.webp`)]);
      const mat = inAir(new THREE.MeshStandardMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 }), (q) => { q.uniforms.near_ = near; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 hub; attribute float run; vec2 rolled(vec2 p) { float a = run / hub.z, c = cos(a), s = sin(a); return vec2(p.x * c + p.y * s, p.y * c - p.x * s); }').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (hub.z > 0.) objectNormal.xy = rolled(objectNormal.xy);').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (hub.z > 0.) transformed.xy = hub.xy + rolled(transformed.xy - hub.xy);'); q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 2. * vColor.rgb, diffuseColor.a); diffuseColor.a = 1.; roughnessFactorWet = uDay.y;').replace('#include <common>', '#include <common>\nfloat roughnessFactorWet = 0.; uniform vec4 near_;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + under).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, min(roughnessFactor, .22), roughnessFactorWet * .8);'); }, 'fleet');
      g.updateMatrixWorld(true); const by = new Map<string, THREE.BufferGeometry>(); g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { const n = SHEET[o.name.replace(/_\d$/, '')] ? o.name : o.parent!.name; by.set(n, plain(o as THREE.Mesh)); } });
      for (const k of Object.keys(SHEET)) if (SHEET[k] === s) this.sets.set(k, ['', '_1', '_2'].map((e, i) => { const n = 64, g = by.get(k + e)!; if (i < 2) { hubs(g, k); g.setAttribute('run', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage)); } const m = new THREE.InstancedMesh(g, mat, n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = i < 2; m.receiveShadow = i < 2; this.group.add(m); return m; }));
    }));
  }
  /** The coarse shape of a vehicle, for cars on far roads. */
  far(k: string) { return this.sets.get(k)![2]; }
  private vp = new THREE.Matrix4(); private seen = new THREE.Frustum(); private ball = new THREE.Sphere();
  /** eye in the same axes as the group. What the camera does not see is left out, and from inside the hangar whatever its walls hide. */
  update(eye: THREE.Vector3, cam?: THREE.Camera) {
    if (cam) { cam.updateMatrixWorld(); this.group.updateWorldMatrix(true, false); this.seen.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.group.matrixWorld)); }
    const sill = -(HANGAR.v - HANGAR.depth / 2), indoors = Math.abs(eye.x - HANGAR.u) < 42 && Math.abs(eye.z + HANGAR.v) < HANGAR.depth / 2;
    if (!this.sets.size) return; for (const s of this.sets.values()) for (const m of s) m.count = 0;
    for (const r of this.all) { if (!r.on) continue; const d = this.at.setFromMatrixPosition(r.m).distanceTo(eye); if (d > FAR) continue; const big = SHEET[r.k]?.startsWith('air'); if (cam) { this.ball.center.copy(this.at); this.ball.radius = (big ? 16 : 6) + (d < 90 ? 20 : 0); if (!this.seen.intersectsSphere(this.ball)) continue; } if (indoors) { const g = this.at.z - eye.z; if (this.at.z < sill - 3 || Math.abs(eye.x + (this.at.x - eye.x) * (sill - eye.z) / g - HANGAR.u) > 46) continue; } const z = big ? 1.5 : 1, i = d < NEAR[0] * z ? 0 : d < NEAR[1] * z ? 1 : 2; for (const b of BITS[r.k] ?? [r.k]) { const m = this.sets.get(b)?.[i]; if (!m || m.count >= 64) continue; m.setMatrixAt(m.count, r.m); if (i < 2) m.geometry.attributes.run.setX(m.count, r.run); m.setColorAt(m.count, this.col.setRGB(r.c[0], r.c[1], r.c[2])); m.count++; } }
    for (const s of this.sets.values()) for (const m of s) { m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; if (m.visible && m.geometry.attributes.run) m.geometry.attributes.run.needsUpdate = true; }
  }
}
export const fleet = new Fleet();
