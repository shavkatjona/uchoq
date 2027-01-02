import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth } from '../util';
/**
 * The cover over the instruments: one skin of dull black cloth over a thin shell, its lip bent down towards the pilot, a rubber bead along the lip, a seam and press studs behind it.
 * Sizes in metres from the pilot's eye. Shape by judgement from photographs of each jet, no drawing was found.
 */
export interface Cover { /** half width */ w: number; /** top of the lip in the middle */ y: number; z: number; /** how far the lip comes back to the pilot at the sides */ back: number; /** lip's height in the middle and at the sides */ lip: number; side: number; /** front end */ fy: number; fz: number; /** half width there, as the jet grows narrow */ fw: number; /** a raised middle: half width, height, length */ hump?: [number, number, number]; }
export function cover(c: Cover) {
  const N = 56, top = 14, at = (u: number, ahead = 0) => { const a = Math.abs(u), y = c.y - .010 * u * u - .055 * smooth(.84, 1, a), z = c.z + c.back * u * u, t = Math.min(1, ahead / (z - c.fz)), h = c.hump ? c.hump[1] * (1 - smooth(c.hump[0], c.hump[0] + .05, a * c.w)) * (1 - smooth(c.hump[2] * .7, c.hump[2], ahead)) : 0; return { x: u * (c.w + (c.fw - c.w) * t), y: y + h + (c.fy - y) * t ** 1.35, z: z - ahead, th: c.lip + h + (c.side - c.lip) * smooth(.35, .78, a) }; };
  const P: number[] = [], I: number[] = []; let row = 0;
  for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, p = at(u), b = p.y - p.th, line: [number, number][] = [[b + .006, p.z - .16], [b, p.z - .016], [b + .002, p.z - .006], [b + .008, p.z - .001], [(b + p.y) / 2, p.z], [p.y - .010, p.z - .001], [p.y - .003, p.z - .005]]; for (let k = 0; k <= top; k++) { const q = at(u, .012 + (p.z - c.fz - .012) * (k / top) ** 1.5); line.push([q.y, q.z]); } row = line.length; line.forEach(([y, z], k) => P.push(k < 7 ? p.x : u * (c.w + (c.fw - c.w) * Math.min(1, (p.z - z) / (p.z - c.fz))), y, z)); }
  for (let i = 0; i < N; i++) for (let k = 0; k < row - 1; k++) { const a = i * row + k, b = a + row; I.push(a, b, a + 1, b, b + 1, a + 1); }
  for (const i of [0, N]) { const s = i * row; for (let k = 1; k < row - 1; k++) I.push(...(i ? [s, s + k + 1, s + k] : [s, s + k, s + k + 1])); }
  const skin = new THREE.BufferGeometry(); skin.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); skin.setIndex(I); skin.computeVertexNormals();
  const along = (f: (u: number) => THREE.Vector3, r: number, e = 1) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 33 }, (_, i) => f((i / 16 - 1) * e))), 80, r, 6);
  const on = (u: number, ahead: number, up = 0) => { const q = at(u, ahead); return new THREE.Vector3(q.x, q.y + up, q.z); };
  const bead = along((u) => { const q = at(u); return new THREE.Vector3(q.x, q.y - q.th + .002, q.z - .004); }, .0042), seams = [along((u) => on(u, .026, .0004), .0013, .97), along((u) => on(u, .032, .0004), .0013, .97)];
  const studs: THREE.BufferGeometry[] = []; const n = Math.round(c.w * 2 / .13); for (let i = 0; i <= n; i++) { const u = (i / n * 2 - 1) * .93, q = on(u, .060); studs.push(new THREE.CylinderGeometry(.0042, .0052, .0026, 14).translate(q.x, q.y + .0008, q.z)); }
  // two rows of thread hold the cloth round the lip, one above the bead and one under the top edge
  const thread: THREE.BufferGeometry[] = []; for (const top of [false, true]) { const y = (u: number) => { const q = at(u); return top ? q.y - .013 : q.y - q.th + .013; }, m = Math.round(c.w * 2 / .0085); for (let i = 1; i < m; i++) { const u = (i / m * 2 - 1) * .985, d = .002, q = at(u), dx = d * 2 * c.w, dy = y(u + d) - y(u - d), dz = at(u + d).z - at(u - d).z; thread.push(new THREE.BoxGeometry(.0052, .0011, .0012).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(dx, dy, dz).normalize())).translate(q.x, y(u), q.z + .0002)); } }
  return { skin, bead, seams, studs, thread: mergeGeometries(thread)! };
}
