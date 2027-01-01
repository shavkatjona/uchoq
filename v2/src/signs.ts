import * as THREE from 'three';
import { shaped, type Cut, type Livery } from './stickers';
import { D2R, raw, tex } from './util';

interface Sign { /** Place on the sheet, points */ r: [number, number, number, number]; /** Width, height, middle: x right, y aft, z up; metres */ m: [number, number, number, number, number]; f: 'L' | 'R' | 'T' | 'B'; t: number; c: string; a: number; d: number }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** What the eye calls right, up and towards itself on each side of the jet. */
const SIDES = { R: [V(0, 0, -1), V(0, 1, 0), V(1, 0, 0)], L: [V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)], T: [V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)], B: [V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)] } as const;

/** The jet's own words and warning signs (tools/marks.py): sharp from any distance, since they have a sheet of their own, and laid on the skin as one piece for each part of the jet. */
export async function signs(l: Livery) {
  const at = `jets/${l.jet.id}-signs`, [list, t] = await Promise.all([raw(at + '.json').then((b) => JSON.parse(new TextDecoder().decode(b)) as Sign[]), tex(at + '.webp')]); t.anisotropy = 8; const { width: W, height: H } = t.image as { width: number; height: number };
  const all = new Map<THREE.Object3D, Cut & { C: number[] }>(), c = new THREE.Color();
  for (const s of list) {
    const [r, up, n] = SIDES[s.f], a = s.t * D2R, u = r.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), v = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(r, -Math.sin(a)); c.set('#' + s.c);
    l.cut(V(s.m[2], s.m[4], s.m[3]), u, v, n, s.m[0] / 2, s.m[1] / 2, s.d, .3, (part, k) => {
      let q = all.get(part); if (!q) all.set(part, q = { P: [], U: [], U1: [], S: [], C: [] }); for (const x of k.P) q.P.push(x); for (const x of k.U1) q.U1.push(x); for (const x of k.S) q.S.push(x);
      for (let i = 0; i < k.U.length; i += 2) { q.U.push((s.r[0] + .5 + k.U[i] * (s.r[2] - 1)) / W, (s.r[1] + .5 + (1 - k.U[i + 1]) * (s.r[3] - 1)) / H); q.C.push(c.r, c.g, c.b, s.a); }
    });
  }
  const mat = l.jet.painted(new THREE.MeshStandardMaterial({ alphaMap: t, vertexColors: true, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })) as THREE.MeshStandardMaterial;
  l.printed(mat); for (const [part, q] of all) { const g = shaped(q); g.setAttribute('color', new THREE.Float32BufferAttribute(q.C, 4)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; part.add(m); l.words.push(m); }
}
