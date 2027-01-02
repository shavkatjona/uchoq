import * as THREE from 'three';
import { inAir } from './sky';
import { LAID } from './order';
import type { Yard } from './quarter';

/** What the country lends: heights, the nearest point of a road, and whether a track may pass a spot. */
export interface Country { /** Whether houses go on and on round a spot. */ wide(x: number, z: number): boolean; height(x: number, z: number): number; road(x: number, z: number): [number, number] | null; free(x: number, z: number, /** metres to the nearer end */ d: number): boolean }

let earth: THREE.Material | null = null;
/** Two ruts in dusty earth with grass between them, and the ground that feet and sheep have worn bare round a yard. */
const worn = () => earth ??= inAir(new THREE.MeshStandardMaterial({ roughness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12, ...LAID }), (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 way; varying vec4 vWay; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = way; vAt = position.xz; transformed.y += .03 + distance(cameraPosition, position) * .0010;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec4 vWay; varying vec2 vAt; float h21(vec2 p) { p = fract(mod(p, 289.) * vec2(.12334, .45621)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`).replace('#include <map_fragment>', `{
    float fp = max(fwidth(vAt.x), fwidth(vAt.y)), n = n21(vAt * .31), n2 = n21(vAt * .083 + 7.), a; vec3 c = mix(vec3(.245, .200, .135), vec3(.335, .285, .205), n2) * (.86 + .28 * n);
    if (vWay.w > .5) { vec2 d = max(abs(vWay.xy) - vWay.z * vec2(1., 1.62), 0.); float l = length(d) + (n2 - .5) * 9. + (n - .5) * 3.; a = (1. - smoothstep(1.5, 8., l)) * (.52 + .3 * n); }
    else { float u = abs(vWay.x + (n2 - .5) * .7), fx = max(fwidth(vWay.x), .03), rut = (1. - smoothstep(.28, .48 + fx, abs(u - .82))), bed = 1. - smoothstep(1.25, 2.1 + .5 * fx, u + (n - .5) * .8); a = max(rut * .9, bed * (.46 + .22 * n2)) * smoothstep(0., 6., vWay.y) ; c = mix(c, c * .86, rut * (1. - smoothstep(.2, .8, fx))); }
    c *= 1. - .3 * uDay.y; diffuseColor = vec4(c, a * .9); }`);
}, 'track');

const gate = (y: Yard, d = 20.5): [number, number] => { const e = y.row ? d : -d; return [y.x + y.s * e, y.z + y.c * e]; };
/** Groups of yards that stand close together. */
export function groups(all: Yard[], near = 50) { const left = new Set(all), o: Yard[][] = []; for (const y of all) if (left.delete(y)) { const g = [y]; for (let i = 0; i < g.length; i++) for (const b of left) if (Math.hypot(b.x - g[i].x, b.z - g[i].z) < near) { left.delete(b); g.push(b); } o.push(g); } return o; }
/** The way from a to b as points some 9 m apart, bent a little as feet and wheels go; null if something stands in the way whichever side it bends to. */
export function course(a: [number, number], b: [number, number], free: (x: number, z: number, d: number) => boolean): [number, number][] | null {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), n = Math.max(2, Math.ceil(l / 9)), seed = a[0] * .37 + a[1] * .73, first = Math.sin(seed) > 0 ? 1 : -1;
  for (const k of [.11 * first, -.11 * first, .02, .3 * first, -.3 * first]) { const o: [number, number][] = []; let ok = true; for (let i = 0; i <= n && ok; i++) { const t = i / n, e = 4 * t * (1 - t), w = (Math.sign(k) * Math.min(Math.abs(k) * l, 40 + 400 * Math.abs(k)) + Math.sin(t * l * .021 + seed) * Math.min(6, l * .05)) * e, x = a[0] + dx * t - dz / l * w, z = a[1] + dz * t + dx / l * w; ok = free(x, z, l * Math.min(t, 1 - t)); o.push([x, z]); } if (ok) return o; }
  return null;
}
/** Lone farmsteads and hamlets: each gets trodden ground round its wall and a track to the road or to a neighbour that has one. Where the tracks run is made up; villages have their lanes from the land's shader and get one way out. */
export function tracks(all: Yard[], land: Country): THREE.Mesh | null {
  const P: number[] = [], W: number[] = [], I: number[] = [], put = (x: number, z: number, ...w: number[]) => { P.push(x, land.height(x, z) + .05, z); W.push(...w); };
  const sets = groups(all), few = (g: Yard[]) => g.length <= 12 && !land.wide(g[0].x, g[0].z), lone = sets.filter(few).flat(), on: [number, number][] = [];
  for (const y of lone) { const k = P.length / 3, N = 3, a = 23, b = 30; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const u = (i / N * 2 - 1) * a, v = (j / N * 2 - 1) * b; put(y.x + u * y.c + v * y.s, y.z - u * y.s + v * y.c, u, v, 10.5, 1); if (i < N && j < N) { const e = k + i * (N + 1) + j; I.push(e, e + 1, e + N + 1, e + 1, e + N + 2, e + N + 1); } } }
  const walls = new Set<number>(), cell = (x: number, z: number) => Math.round(x / 4) * 65536 + Math.round(z / 4); for (const y of all) for (let u = -11; u <= 11; u += 2.75) for (let v = -17; v <= 17; v += 2.8) walls.add(cell(y.x + u * y.c + v * y.s, y.z - u * y.s + v * y.c));
  // the nearest to a road first; the others join whatever track is nearest, so that no two run side by side
  const way = (y: Yard) => { const at = gate(y), r = land.road(...at); return { at, r, d: r ? Math.hypot(r[0] - at[0], r[1] - at[1]) : 1e9 }; }, by = (p: { d: number }, q: { d: number }) => p.d - q.d;
  const left = [...lone.map(way), ...sets.filter((g) => !few(g)).map((g) => g.map(way).sort(by)[0]).filter((e) => e.d > 60)].sort(by); // a village needs one way out, its lanes are painted
  for (const e of left) { const to = on.map((q) => ({ q, d: Math.hypot(q[0] - e.at[0], q[1] - e.at[1]) })).filter((t) => t.d < Math.min(e.d, 1200)).sort(by); if (e.r) to.push({ q: e.r, d: e.d }); else if (!to.length) { on.push(e.at); continue; } /* no road for miles: at least the neighbours can be reached */ if (to.length && to[0].d < 7) { on.push(e.at); continue; }
    let c: [number, number][] | null = null, last: [number, number] | null = null, tries = 0; for (const { q } of to) { if (last && q !== e.r && Math.hypot(q[0] - last[0], q[1] - last[1]) < 45) continue; if (tries++ > 7 && q !== e.r) continue; last = q; if ((c = course(e.at, q, (x, z, d) => !walls.has(cell(x, z)) && land.free(x, z, d)))) break; } if (!c) continue; on.push(...c);
    let run = 0; c.forEach(([x, z], i) => { const p = c[Math.max(0, i - 1)], q = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l; if (i) run += Math.hypot(x - c[i - 1][0], z - c[i - 1][1]); const k = P.length / 3; for (const s of [-2.8, 2.8]) put(x + nx * s, z + nz * s, s, run + 3, 0, 0); if (i < c.length - 1) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }); }
  if (!I.length) return null;
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setAttribute('way', new THREE.Float32BufferAttribute(W, 4)); s.setIndex(I); s.computeVertexNormals(); const n = s.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); s.computeBoundingSphere();
  const m = new THREE.Mesh(s, worn()); m.renderOrder = -.96; return m;
}
