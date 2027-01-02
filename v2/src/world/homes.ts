import * as THREE from 'three';
import { open_, PHONE, raw, tex } from '../util';
import { inAir } from './sky';

/** Village houses and yards made by tools/homes.py: light bodies that wear pictures of full models. `far`: only walls and roofs; `all`: with eaves, porches, sheds, chimneys too. */
export interface Home { name: string; dim: [number, number, number, number]; /** Only the large faces, for whoever is further off than some 600 m. */ mid: THREE.BufferGeometry; far: THREE.BufferGeometry; all: THREE.BufferGeometry }
interface Raw { name: string; dim: [number, number, number, number]; far: number; p: number[]; n: number[]; u: number[]; i: number[] }
const H = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Roofs as they are after some years, linear: most are grey asbestos sheets or zinc, the painted ones are faded. */
export const ROOFS = [[.30, .30, .285], [.35, .345, .33], [.245, .24, .23], [.33, .32, .30], [.42, .43, .43], [.24, .165, .12], [.27, .12, .09], [.19, .24, .29], [.165, .22, .17], [.29, .27, .24]];
/** Walls, linear, by the same number the shader takes from the place: whitewash, cream, clay, pale blue, cement, ochre. */
export const WALLS = `vec3 wallTone(float i) { return i < .30 ? vec3(.53, .51, .465) : i < .48 ? vec3(.50, .43, .325) : i < .64 ? vec3(.37, .30, .22) : i < .76 ? vec3(.41, .455, .455) : i < .90 ? vec3(.36, .35, .33) : vec3(.45, .345, .255); }`;
/** The largest triangles, until they make up this share of the whole surface. */
const large = (p: number[], i: number[], share: number) => { const t: [number, number][] = []; let sum = 0; for (let k = 0; k < i.length; k += 3) { const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], s = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); t.push([s, k]); sum += s; } t.sort((a, b) => b[0] - a[0]); const o: number[] = []; let got = 0; for (const [s, k] of t) { if (got > sum * share) break; got += s; o.push(i[k], i[k + 1], i[k + 2]); } return o; };
export class Homes {
  houses: Home[] = []; yards: Home[] = []; mat!: THREE.Material; /** False until the pictures are there, after the first screen. */ ready = false; done!: Promise<void>;
  async load() {
    const l = JSON.parse(new TextDecoder().decode(await raw('land/homes.json'))) as Raw[];
    for (const r of l) { const all = new THREE.BufferGeometry(); all.setAttribute('position', new THREE.Float32BufferAttribute(r.p, 3)); all.setAttribute('normal', new THREE.Float32BufferAttribute(r.n, 3)); all.setAttribute('uv', new THREE.Float32BufferAttribute(r.u, 2)); all.setIndex(r.i); all.computeBoundingSphere(); const far = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) far.setAttribute(k, all.getAttribute(k)); far.setIndex(r.i.slice(0, r.far)); far.boundingSphere = all.boundingSphere; const mid = far.clone(); for (const k of ['position', 'normal', 'uv']) mid.setAttribute(k, all.getAttribute(k)); mid.setIndex(large(r.p, r.i.slice(0, r.far), .965)); mid.boundingSphere = all.boundingSphere; (r.name.startsWith('yard') ? this.yards : this.houses).push({ name: r.name, dim: r.dim, mid, far, all }); }
    this.done = this.dress();
  }
  private async dress() {
    await open_; const map = await tex(`land/homes-color${PHONE ? '-s' : ''}.webp`, { srgb: true, flip: true });
    this.mat = inAir(new THREE.MeshStandardMaterial({ map, roughness: .86 }), (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uDay; varying float vCloud; flat varying float vI;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvCloud = instanceMatrix[1].x * 100. * uDay.x; vI = fract(instanceMatrix[3].x * .0137 + instanceMatrix[3].z * .0071); // how much sun a cloud takes; which house');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vCloud; flat varying float vI; ${WALLS}`).replace('#include <color_fragment>', `{ float a = diffuseColor.a, roof = smoothstep(.68, .95, a), wall = smoothstep(.15, .45, a) * (1. - roof); diffuseColor.rgb *= mix(mix(vec3(1.), wallTone(vI) * 2.1, wall), vColor.rgb * 2.1, roof); { vec3 d = diffuseColor.rgb; float l = dot(d, vec3(.3, .6, .1)), earth = (1. - roof) * (1. - wall) * step(d.g, d.r) * step(d.b * 1.25, d.r) * smoothstep(.05, .11, l), k = fract(vI * 17.3); d = k < .18 ? vec3(.47, .455, .42) * (.35 + 2.6 * l) : k < .38 ? vec3(.30, .295, .28) * (.3 + 2.8 * l) : mix(d, vec3(l) * vec3(1.06, 1., .90), .30 + .4 * fract(k * 7.)) * (.70 + .35 * fract(k * 13.)); diffuseColor.rgb = mix(diffuseColor.rgb, d, earth); } /* no two neighbours have the same wall: earth, brick gone grey, cement, whitewash */ diffuseColor.rgb *= (1. - .6 * vCloud) * (1. - .35 * uDay.y); diffuseColor.a = 1.; }`).replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * .20 * uBeam * uDay.x * (1. - vCloud * .6) * (1. - abs((vec4(normal, 0.) * viewMatrix).y)); // light thrown back by the pale yards\n#include <opaque_fragment>');
    }, 'homes'); this.ready = true;
  }
  /** Which house stands at a place: neighbours share a few kinds, as they do where one builder worked. narrow: only the short ones. */
  pick(x: number, z: number, narrow = false): { h: Home; s: number; c: number[] } {
    const tx = Math.floor(x / 1000), tz = Math.floor(z / 1000), d = H(x * .37, z * .53), e = H(z * .41, x * .29), by = (n: string) => this.houses.find((h) => h.name === n)!, old = H(tx, tz) < .45, set = narrow ? ['tall', 'flat', 'hip'] : old ? ['slate', 'flat', 'ayvan', 'long'] : ['slate', 'hip', 'ell', 'ayvan'], odd = ['high', 'tall', 'long', 'ell', 'hip'], n = e > .9 ? odd[Math.floor(d * 5)] : set[Math.floor(Math.sqrt(d) * set.length * .999)];
    const h = by(narrow && e > .9 ? 'high' : n), q = H(x * .71, z * .17), k = h.name === 'slate' || h.name === 'flat' || h.name === 'ell' ? q * 4 : 3 + q * 7, c = ROOFS[Math.min(9, Math.floor(k))], f = .8 + .4 * H(z, x); return { h, s: .92 + .16 * H(x * .13, z * .19), c: c.map((v) => v * f) };
  }
  /** The roof of a shed: whatever was left over. */
  roof(x: number, z: number) { const f = .75 + .4 * H(x * .19, z * .43); return ROOFS[[0, 1, 2, 3, 4, 5, 9][Math.floor(H(x * .67, z * .11) * 6.99)]].map((v) => v * f); }
  yard(x: number, z: number) { return this.yards[Math.floor(H(x * .23, z * .31) ** 1.3 * 2.999)]; }
}
