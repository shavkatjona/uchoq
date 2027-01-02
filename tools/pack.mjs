// Packs jet.json, f35.json, f18.json, f22.json, parked.json and terrain.json for the network; src/pack.ts reads them.
// Run last, after build_jet, build_f35, build_f18, build_f22, build_realism (which reads the plain jet.json) or build_terrain: node tools/pack.mjs
// A file that is packed already is left alone. The numbers are rounded to less than the eye can see: a jet's points to 0.6 mm.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync, gzipSync } from 'node:zlib';
import { MeshoptEncoder as M } from 'meshoptimizer';

await M.ready;
const bin = (s) => Buffer.from(s, 'base64');
const pack = (cols) => deflateRawSync(Buffer.concat(cols.flatMap((c) => {
  const lo = Buffer.alloc(c.length), hi = Buffer.alloc(c.length);
  c.forEach((d, k) => { const u = d < 0 ? -2 * d - 1 : 2 * d; if (u > 65535 || !Number.isInteger(d)) throw new Error(`too far apart: ${d}`); lo[k] = u & 255; hi[k] = u >> 8; });
  return [lo, hi];
})), { level: 9 }).toString('base64');
const steps = (v) => v.map((x, k) => x - (k ? v[k - 1] : 0));
const behind = (idx) => { let next = 0; return idx.map((p) => { const d = next - p; if (p >= next) next = p + 1; return d; }); };
/** Puts triangles and points in the order in which they are met; returns both, points as old numbers */
function order(idx, n) {
  const a = new Uint32Array(idx), [to] = M.reorderMesh(a, true, true), from = [];
  to.forEach((t, k) => { if (t !== 0xffffffff) from[t] = k; });
  if (from.length !== n) throw new Error('points that no triangle uses');
  return [[...a], from];
}

function jet({ mesh }) {
  const m = bin(mesh), size = m.readUInt32LE(0), head = JSON.parse(m.subarray(4, 4 + size).toString()), at = 4 + size, faces = at + head.vertices * 16;
  const from = [], corners = [];
  for (const { v, i } of head.parts) {
    const [idx, old] = order(Array.from({ length: i[1] }, (_, k) => m.readUInt16LE(faces + (i[0] + k) * 2)), v[1]);
    corners.push(...behind(idx)); from.push(...old.map((k) => k + v[0]));
  }
  const s = [2, 2, 2, 256, 1, 1, 1, 3, 3];
  const cols = [0, 2, 4, 6, 8, 9, 10, 12, 14].map((o, c) => steps(from.map((k) => {
    const p = at + k * 16 + o;
    return Math.round((c > 6 ? m.readUInt16LE(p) : c > 3 ? m.readInt8(p) : m.readInt16LE(p)) / s[c]);
  })));
  return { head, steps: s, data: pack([...cols, corners]) };
}

function parked({ points: n, scale, mesh, paint }) {
  const m = bin(mesh), c = bin(paint), at = n * 6 + ((n * 6) % 4 ? 2 : 0);
  const [idx, from] = order(Array.from({ length: (m.length - at) / 2 }, (_, k) => m.readUInt16LE(at + k * 2)), n);
  return { points: n, scale, corners: idx.length, data: pack([...[0, 1, 2].map((a) => steps(from.map((k) => Math.round(m.readInt16LE(k * 6 + a * 2) / 4)))), ...[0, 1, 2].map((a) => steps(from.map((k) => c[k * 3 + a]))), behind(idx)]) };
}

function terrain({ bearing, elevation, grids, trees }) {
  const relief = grids.map(({ span, n, step, data }) => {
    const raw = bin(data), h = []; let u = 0, mul = 1;
    for (const b of raw) { u += (b & 127) * mul; mul *= 128; if (!(b & 128)) { h.push(u & 1 ? -(u + 1) / 2 : u / 2); u = 0; mul = 1; } }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] += i ? h[j * n + i - 1] : j ? h[(j - 1) * n] : 0;
    // The wide grid has a point every 200 m; 4 m steps in height are plenty there.
    const out = step < 2 ? step : 4, v = h.map((x) => Math.round(x * step / out)), g = (i, j) => (i < 0 || j < 0 ? 0 : v[j * n + i]);
    return { span, n, step: out, d: v.map((x, k) => { const i = k % n, j = Math.floor(k / n); return x - g(i - 1, j) - g(i, j - 1) + g(i - 1, j - 1); }) };
  });
  // Trees by place, so that neighbours differ little; metres / 2 across, colours in 64 shades
  const t = []; for (let k = 0; k < trees.length; k += 3) t.push([Math.round(trees[k] / 2), Math.round(trees[k + 1] / 2), trees[k + 2]]);
  t.sort((a, b) => Math.floor(a[0] / 64) - Math.floor(b[0] / 64) || a[1] - b[1]);
  const shade = (s) => t.map((x) => Math.round((x[2] >> s & 255) / 4));
  return { bearing, elevation, grids: relief.map(({ span, n, step }) => ({ span, n, step })), trees: t.length,
    data: pack([...relief.map((r) => r.d), steps(t.map((x) => x[0])), steps(t.map((x) => x[1])), steps(shade(16)), steps(shade(8)), steps(shade(0))]) };
}

for (const [name, how] of Object.entries({ jet, f35: jet, f18: jet, f22: jet, parked, terrain })) {
  const file = `public/${name}.json`, text = readFileSync(file), was = JSON.parse(text);
  if (typeof was.data === 'string') { console.log(name, 'is packed already'); continue; }
  const now = JSON.stringify(how(was)); writeFileSync(file, now);
  console.log(name, gzipSync(text).length, '->', gzipSync(now).length);
}
