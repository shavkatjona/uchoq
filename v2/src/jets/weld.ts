import * as THREE from 'three';
/** Gives a geometry of loose triangles an index: corners that are the same to the last bit are kept, and worked out by the graphics chip, once instead of once for every triangle round them. Nothing looks different. */
export function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.index || !g.attributes.position || Object.keys(g.morphAttributes).length) return g;
  const all = Object.entries(g.attributes) as [string, THREE.BufferAttribute][], n = g.attributes.position.count; if (n < 96 || all.some(([, a]) => !(a.array instanceof Float32Array) || a.count !== n)) return g;
  const sets = all.map(([, a]) => ({ b: new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length), k: a.itemSize })); let size = 1; while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), from = new Uint32Array(n), idx = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (const { b, k } of sets) for (let j = i * k; j < (i + 1) * k; j++) { h = Math.imul(h ^ b[j], 16777619); h ^= h >>> 15; } h &= size - 1;
    for (;; h = (h + 1) & (size - 1)) { const q = table[h]; if (q < 0) { table[h] = m; from[m] = i; idx[i] = m++; break; } const o = from[q]; let same = true; for (const { b, k } of sets) { for (let j = 0; j < k; j++) if (b[o * k + j] !== b[i * k + j]) { same = false; break; } if (!same) break; } if (same) { idx[i] = q; break; } }
  }
  if (m > n * .8) return g; // hardly anything is shared
  for (const [name, a] of all) { const k = a.itemSize, src = a.array, out = new Float32Array(m * k); for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) out[i * k + j] = src[from[i] * k + j]; g.setAttribute(name, new THREE.BufferAttribute(out, k, a.normalized)); }
  g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(idx) : idx, 1)); return g;
}
/** Sorts the triangles so that the separate parts too small or too thin for the shadow map (screws, stitches, cords; its cells in the cockpit are some millimetres wide) come last, and gives the number of indices before them. */
export function parts(g: THREE.BufferGeometry, small = .010, thin = .0055): number {
  const ix = g.index!, p = g.attributes.position.array, n = ix.count, N = g.attributes.position.count, up = new Int32Array(N).map((_, i) => i), at = new Map<string, number>(); const top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const bits = new Uint32Array((p as Float32Array).buffer, (p as Float32Array).byteOffset, N * 3); for (let i = 0; i < N; i++) { const k = `${bits[i * 3]},${bits[i * 3 + 1]},${bits[i * 3 + 2]}`, q = at.get(k); if (q === undefined) at.set(k, i); else up[i] = q; } // corners at one place belong together, whatever way they face
  for (let i = 0; i < n; i += 3) { const a = top(ix.getX(i)), b = top(ix.getX(i + 1)), c = top(ix.getX(i + 2)); up[b] = a; up[top(c)] = a; }
  // of every part: its first corner, box, surface, volume and the sum of its faces' directions, which is zero when it is closed
  type Q = { o: number; lo: number[]; hi: number[]; S: number; V: number; d: number[] }; const all = new Map<number, Q>();
  for (let i = 0; i < n; i += 3) { const r = top(ix.getX(i)); let q = all.get(r); if (!q) all.set(r, q = { o: r * 3, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], S: 0, V: 0, d: [0, 0, 0] }); const a = ix.getX(i) * 3, b = ix.getX(i + 1) * 3, c = ix.getX(i + 2) * 3, o = q.o;
    for (let k = 0; k < 3; k++) { q.lo[k] = Math.min(q.lo[k], p[a + k], p[b + k], p[c + k]); q.hi[k] = Math.max(q.hi[k], p[a + k], p[b + k], p[c + k]); }
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; q.S += Math.hypot(x, y, z) / 2; q.d[0] += x / 2; q.d[1] += y / 2; q.d[2] += z / 2; q.V += ((p[a] - p[o]) * x + (p[a + 1] - p[o + 1]) * y + (p[a + 2] - p[o + 2]) * z) / 6; }
  const out = new Set<number>(); for (const [r, q] of all) { const big = Math.max(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2]); if (big < small || Math.hypot(q.d[0], q.d[1], q.d[2]) < q.S * .1 && 4 * Math.abs(q.V) < q.S * thin) out.add(r); }
  const keep: number[] = [], rest: number[] = []; for (let i = 0; i < n; i += 3) (out.has(top(ix.getX(i))) ? rest : keep).push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); (ix.array as Uint16Array).set(keep); (ix.array as Uint16Array).set(rest, keep.length); return keep.length;
}
/**
 * A coarser skin for the shadow alone, made of the same corners: of all the corners in one cell of `cell` metres the one nearest to their middle stands for the rest, and triangles that shrink to nothing go.
 * It is written behind the first index, of which only the first `k` are looked at; gives where it starts and how long it is.
 */
export function coarse(g: THREE.BufferGeometry, k: number, cell: number): [number, number] {
  const ix = g.index!, p = g.attributes.position, n = ix.count, cells = new Map<string, { x: number; y: number; z: number; n: number; all: Set<number> }>(), key = (i: number) => `${Math.floor(p.getX(i) / cell)},${Math.floor(p.getY(i) / cell)},${Math.floor(p.getZ(i) / cell)}`, of = new Map<number, string>();
  for (let j = 0; j < k; j++) { const i = ix.getX(j); if (of.has(i)) continue; const q = key(i); of.set(i, q); let c = cells.get(q); if (!c) cells.set(q, c = { x: 0, y: 0, z: 0, n: 0, all: new Set() }); c.x += p.getX(i); c.y += p.getY(i); c.z += p.getZ(i); c.n++; c.all.add(i); }
  const one = new Map<string, number>(); for (const [q, c] of cells) { let best = -1, far = 1e9; for (const i of c.all) { const d = Math.hypot(p.getX(i) - c.x / c.n, p.getY(i) - c.y / c.n, p.getZ(i) - c.z / c.n); if (d < far) { far = d; best = i; } } one.set(q, best); }
  const out: number[] = [], seen = new Set<string>(); for (let j = 0; j < k; j += 3) { const [a, b, c] = [0, 1, 2].map((e) => one.get(of.get(ix.getX(j + e))!)!); if (a === b || b === c || c === a) continue; const t = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`; if (seen.has(t)) continue; seen.add(t); out.push(a, b, c); }
  const all = new (ix.array.constructor as Uint16ArrayConstructor)(n + out.length); all.set(ix.array); all.set(out, n); g.setIndex(new THREE.BufferAttribute(all, 1)); return [n, out.length];
}
/** Leaves what is too small for a shadow out of the shadow's pass, in the same single call; where `userData.soft` names a cell, the shadow is thrown by a coarser skin. */
function lighten(m: THREE.Mesh) {
  const g = m.geometry, soft = g.userData.soft as number | undefined; if (!m.castShadow || !g.index || g.index.count < 900 || g.groups.length) return; const n = g.userData.whole ??= g.index.count, k = g.userData.solid ??= parts(g); if (!k) { m.castShadow = false; return; } if (k === n && !soft) return;
  const [from, much] = g.userData.shade ??= soft ? coarse(g, k, soft) : [0, k]; g.setDrawRange(0, n); m.onBeforeShadow = () => { g.setDrawRange(from, much); }; m.onAfterShadow = () => { g.setDrawRange(0, n); };
}
/** The same for everything under `o`. */
export function weldAll(o: THREE.Object3D) { o.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { weld(m.geometry); lighten(m); } }); }
