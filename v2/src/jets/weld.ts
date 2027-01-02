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
/** The same for everything under `o`. */
export function weldAll(o: THREE.Object3D) { o.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) weld(m.geometry); }); }
