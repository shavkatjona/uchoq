import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, Mesh, OneMinusSrcAlphaFactor, ShaderMaterial, SrcAlphaFactor, Vector3 } from 'three';
import { drawnHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import { overcast } from './sky';
import { BLOCK, DULL, LANES, WALLS, heading, local, world } from './village';

/**
 * The middle of the town south of the airfield: the main road the satellite shows, blocks of flats with their courts, schools, a mosque,
 * a bazaar and the white halls of a factory. Where the road and the halls lie is read off the picture; what the houses look like,
 * how many there are and where the schools and the mosque stand is judgement.
 */
const ROAD: [number, number][] = [[-4000, 7900], [-3000, 7420], [-1700, 6900], [-600, 6430], [400, 6000], [1400, 5380], [2000, 5640], [2600, 5950], [3100, 6250], [3700, 6450]];
/** Half the width of the carriageway, and of everything that belongs to the road: a verge with trees and a pavement on each side */
const HALF = 7.5, WIDE = 15;
const HEART: [number, number] = [500, 6050], REACH = 1250;

export type Use = 'flats' | 'school' | 'mosque' | 'bazaar' | 'halls';
export interface Plot { use: Use; /** corner in the grid of the streets */ u: number; v: number; wide: number; deep: number; own: number }
/** A box: middle, turn, size along, up and across, and what it is */
export interface Box { x: number; z: number; y: number; turn: number; long: number; high: number; deep: number; kind: number; own: number; /** how far down the walls go to reach the ground at every corner */ foot: number }

const chance = (a: number, b: number) => { const s = Math.sin(a * 12.99 + b * 78.23) * 43758.55; return s - Math.floor(s); };

/** The road as points every 20 m */
export const road = (() => {
  const o: [number, number][] = [], at = (k: number) => ROAD[Math.min(Math.max(k, 0), ROAD.length - 1)];
  for (let k = 0; k < ROAD.length - 1; k++) {
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)], n = Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 20);
    for (let i = 0; i < n; i++) { const t = i / n; o.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)) as [number, number]); }
  }
  o.push(ROAD[ROAD.length - 1]);
  return o;
})();
/** Metres from the start of the road to each of its points */
const along = road.reduce<number[]>((o, p, i) => { o.push(i ? o[i - 1] + Math.hypot(p[0] - road[i - 1][0], p[1] - road[i - 1][1]) : 0); return o; }, []);
export const LENGTH = along[along.length - 1];
/** The place `s` metres down the road and `off` metres to the right of its middle, and which way a car looks that drives on from there */
export function onRoad(s: number, off: number) {
  let a = 1, b = along.length - 1; while (a < b) { const m = (a + b) >> 1; if (along[m] < s) a = m + 1; else b = m; }
  const [x0, z0] = road[a - 1], [x1, z1] = road[a], l = along[a] - along[a - 1], t = (s - along[a - 1]) / l, dx = (x1 - x0) / l, dz = (z1 - z0) / l;
  return { x: x0 + (x1 - x0) * t - dz * off, z: z0 + (z1 - z0) * t + dx * off, turn: Math.atan2(-dz, dx) };
}

/** Which pieces of the road come within 40 m of each square of 64 m, as houses, lamps and trees all ask for it */
const pieces = new Map<number, number[]>(), square = (x: number, z: number) => Math.floor(x / 64) * 1000 + Math.floor(z / 64);
for (let i = 1; i < road.length; i++) {
  const [a, b] = [road[i - 1], road[i]], of = (e: number) => [Math.floor((Math.min(a[e], b[e]) - 40) / 64), Math.floor((Math.max(a[e], b[e]) + 40) / 64)], [x0, x1] = of(0), [z0, z1] = of(1);
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 1000 + z, l = pieces.get(k); if (l) l.push(i); else pieces.set(k, [i]); }
}
/** Metres to the middle of the main road, or very far if it is more than some 40 m away */
export function toRoad(x: number, z: number) {
  const here = pieces.get(square(x, z)); if (!here) return 1e4;
  let best = 1e8;
  for (const i of here) {
    const [ax, az] = road[i - 1], dx = road[i][0] - ax, dz = road[i][1] - az, t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0), 1);
    best = Math.min(best, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2);
  }
  return Math.sqrt(best);
}

const FLATS = 0, NEW = 1, SCHOOL = 2, MOSQUE = 3, MARKET = 4, HALL = 5, TOWER = 6;
type TownAt = (x: number, z: number) => number;
/** Every plot lies between two streets and keeps to one block, so that the streets round it stay. */
function layPlots(townAt: TownAt) {
  const all: (Plot & { x: number; z: number })[] = [], [cu, cv] = local(...HEART), n = Math.ceil(2600 / BLOCK);
  for (let i = Math.floor(cu / BLOCK) - n; i <= Math.floor(cu / BLOCK) + n; i++) for (let j = Math.floor(cv / BLOCK) - n; j <= Math.floor(cv / BLOCK) + n; j++) for (let k = 0; k < 4; k++) {
    const u = i * BLOCK + 9, v = j * BLOCK + LANES[k] + 5, wide = BLOCK - 18, deep = (k < 3 ? LANES[k + 1] : BLOCK) - LANES[k] - 10, [x, z] = world(u + wide / 2, v + deep / 2);
    let clear = true;
    for (let a = 0; a <= 4 && clear; a++) if (townAt(...world(u + wide * a / 4, v + deep / 2)) < 0.3) clear = false;
    for (let a = 0; a <= 8 && clear; a++) for (const b of [0, 0.5, 1]) if (toRoad(...world(u + wide * a / 8, v + deep * b)) < WIDE + 4) { clear = false; break; }
    if (clear) all.push({ use: 'flats', u, v, wide, deep, own: chance(i * 4 + k, j), x, z });
  }
  const o: Plot[] = [], take = (use: Use, x: number, z: number, many = 1) => {
    for (; many > 0; many--) { all.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); const p = all.shift(); if (p) o.push({ ...p, use }); }
  };
  take('mosque', 250, 6250); take('bazaar', -1150, 6850, 3); take('halls', -150, 7450, 5);
  take('school', 1100, 5950); take('school', -700, 6150); take('school', 1900, 6350); take('school', -2100, 7350);
  // Flats stand in quarters, several plots side by side, the more the nearer to the middle.
  for (const p of all) { const far = Math.hypot(p.x - HEART[0], p.z - HEART[1]) / REACH, quarter = chance(Math.floor(p.u / BLOCK), Math.floor(p.v / BLOCK / 0.5)); if (far < 1 && quarter < 0.62 - 0.55 * far) o.push(p); }
  return o;
}

/** In which squares of 64 m of the grid there is a plot: asked for every house and lamp, so it has to be quick */
export function layOut(townAt: TownAt) {
const plots = layPlots(townAt), held = new Map<string, Plot>();
for (const p of plots) for (let a = 0; a < 4; a++) held.set(`${Math.floor(p.u / BLOCK)},${Math.floor((p.v + p.deep / 2) / 64)}`, p);
const near = (x: number, z: number) => x > -4300 && x < 4000 && z > 3000 && z < 9200;
const plotAt = (x: number, z: number) => { const [u, v] = local(x, z), p = held.get(`${Math.floor(u / BLOCK)},${Math.floor(v / 64)}`); for (const q of p ? [p] : []) if (u > q.u - 3 && u < q.u + q.wide + 3 && v > q.v - 1 && v < q.v + q.deep + 1) return q; return lookFor(u, v); };
// The lanes are not quite 64 m apart, so a place by the edge of a plot may fall into the square beside it.
const lookFor = (u: number, v: number) => { for (const d of [-64, 64]) { const q = held.get(`${Math.floor(u / BLOCK)},${Math.floor((v + d) / 64)}`); if (q && u > q.u - 3 && u < q.u + q.wide + 3 && v > q.v - 1 && v < q.v + q.deep + 1) return q; } return null; };
/** Do the yards of the town give way here to the road or to a plot */
const inCity = (x: number, z: number) => near(x, z) && (toRoad(x, z) < WIDE + 9 || plotAt(x, z) !== null);

const inside = new Map<Plot, Box[]>(), boxes: Box[] = (() => {
  const o: Box[] = [];
  const put = (p: Plot, a: number, b: number, long: number, high: number, deep: number, kind: number, across = false) => {
    const u = p.u + a, v = p.v + b, [x, z] = world(u, v);
    const turn = heading(u, v, across), c = Math.cos(turn), s = Math.sin(turn), h = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([e, w]) => drawnHeight(x + c * e * long / 2 + s * w * deep / 2, z - s * e * long / 2 + c * w * deep / 2));
    const y = (Math.min(...h) + Math.max(...h)) / 2; // dug in on the upper side, on a plinth on the lower one
    o.push({ x, z, y, turn, long, high, deep, kind, own: p.use === 'school' ? p.own : chance(x, z), foot: Math.min(...h) - y - 0.5 });
    const l = inside.get(p); if (l) l.push(o[o.length - 1]); else inside.set(p, [o[o.length - 1]]);
  };
  for (const p of plots) {
    if (p.use === 'flats') {
      // Two rows of four or five storeys and a green court between them; a few newer ones are higher
      const fresh = p.own < 0.22, n = fresh ? 4 : 3, step = p.wide / n;
      for (let i = 0; i < n; i++) for (const row of [0, 1]) {
        if (chance(p.u + i * 7, p.v + row * 3) < 0.14) continue;
        const floors = fresh ? 7 + 2 * Math.floor(2 * chance(p.u, p.v + 5)) : chance(p.u + i, p.v + row) < 0.7 ? 4 : 5;
        put(p, (i + 0.5) * step, row ? p.deep - 9 : 9, fresh ? step - 20 : step - 15, floors * 3 + 0.9, fresh ? 14 : 11.5, fresh ? NEW : FLATS);
      }
    } else if (p.use === 'school') {
      put(p, 62, 12, 84, 10.6, 13, SCHOOL); put(p, 26, 32, 27, 10.6, 12, SCHOOL, true); put(p, 98, 32, 27, 7.4, 12, SCHOOL, true);
    } else if (p.use === 'mosque') { put(p, p.wide / 2, p.deep / 2, 30, 9, 26, MOSQUE); put(p, p.wide / 2 - 24, p.deep / 2 - 15, 3.4, 27, 3.4, TOWER); put(p, p.wide / 2 + 24, p.deep / 2 - 15, 3.4, 27, 3.4, TOWER); }
    else if (p.use === 'bazaar') { for (let i = 0; i < 3; i++) for (const b of [0.27, 0.73]) put(p, 42 + i * 77, p.deep * b, 66, 7, 17, MARKET); }
    else for (let i = 0; i < 2 + (p.own > 0.5 ? 1 : 0); i++) put(p, 45 + i * (p.own > 0.5 ? 74 : 110), p.deep / 2, p.own > 0.5 ? 60 : 92, 8 + 4 * chance(p.u, i), 30 + 8 * p.own, HALL);
  }
  return o;
})();
/** Nothing grows inside a house, on the road or among the stalls; in the courts it may. */
const grows = (x: number, z: number) => {
  if (!near(x, z)) return true;
  if (toRoad(x, z) < HALF + 1.5) return false;
  const p = plotAt(x, z); if (!p) return true;
  if (p.use === 'bazaar' || p.use === 'halls') return false;
  if (p.use === 'school' && local(x, z)[0] > p.u + 108) return false; // the pitch
  return !(inside.get(p) ?? []).some((b) => { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz > 3600) return false; const c = Math.cos(b.turn), s = Math.sin(b.turn); return Math.abs(c * dx - s * dz) < b.long / 2 + 3.5 && Math.abs(s * dx + c * dz) < b.deep / 2 + 3.5; });
};
return { plots, boxes, inCity, grows };
}
/** Lamps of the main road, 40 m apart, on both sides in turn */
export const lamps = () => { const o: [number, number][] = []; for (let i = 1; i < road.length - 1; i += 2) { const [x, z] = road[i], dx = road[i + 1][0] - x, dz = road[i + 1][1] - z, l = Math.hypot(dx, dz) || 1, s = i % 4 === 1 ? 1 : -1; o.push([x - dz / l * 8.5 * s, z + dx / l * 8.5 * s]); } return o; };

/** Triangles with what the shader needs to know: place, normal, where on the face, how large the face, kind and a number of its own */
function solids(boxes: Box[]) {
  const p: number[] = [], n: number[] = [], f: number[] = [], k: number[] = [];
  const tri = (a: number[][], m: number[], uv: number[][], size: [number, number], kind: number, own: number) => { a.forEach((q, i) => { p.push(...q); n.push(...m); f.push(...uv[i], ...size); k.push(kind, own); }); };
  for (const b of boxes) {
    const c = Math.cos(b.turn), s = Math.sin(b.turn), L = b.long / 2, D = b.deep / 2, foot = b.foot;
    const at = (x: number, y: number, z: number) => [b.x + c * x + s * z, b.y + y, b.z - s * x + c * z], dir = (x: number, y: number, z: number) => [c * x + s * z, y, -s * x + c * z];
    const quad = (q: number[][], m: number[], w: number, h0: number, h1: number, kind: number) => { const uv = [[0, h0], [w, h0], [w, h1], [0, h1]]; tri([q[0], q[1], q[2]], m, [uv[0], uv[1], uv[2]], [w, b.high], kind, b.own); tri([q[0], q[2], q[3]], m, [uv[0], uv[2], uv[3]], [w, b.high], kind, b.own); };
    if (b.kind === TOWER) {
      // A minaret: eight sides, narrower upwards, a balcony and a small dome
      const ring = (r: number, y: number) => Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * r, y, Math.sin(i * Math.PI / 4) * r]);
      const levels: [number, number, number][] = [[1.7, foot, 30], [1.25, 21, 30], [2.0, 21.6, 30], [2.0, 22.6, 30], [1.15, 22.7, 30], [1.15, 25, 31], [0.9, 26.2, 31], [0.02, 28, 31]];
      for (let l = 1; l < levels.length; l++) { const a = ring(levels[l - 1][0], levels[l - 1][1]), e = ring(levels[l][0], levels[l][1]); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, h = (i + 0.5) * Math.PI / 4; quad([at(...a[i] as [number, number, number]), at(...a[j] as [number, number, number]), at(...e[j] as [number, number, number]), at(...e[i] as [number, number, number])], dir(Math.cos(h), 0.1, Math.sin(h)), 1.3, a[i][1], e[i][1], levels[l][2]); } }
      continue;
    }
    const H = b.high, wall = b.kind === MARKET ? 4.2 : H, t = b.kind * 4;
    quad([at(-L, foot, D), at(L, foot, D), at(L, wall, D), at(-L, wall, D)], dir(0, 0, 1), b.long, foot, wall, t);
    quad([at(L, foot, -D), at(-L, foot, -D), at(-L, wall, -D), at(L, wall, -D)], dir(0, 0, -1), b.long, foot, wall, t + 1);
    quad([at(L, foot, D), at(L, foot, -D), at(L, wall, -D), at(L, wall, D)], dir(1, 0, 0), b.deep, foot, wall, t + 2);
    quad([at(-L, foot, -D), at(-L, foot, D), at(-L, wall, D), at(-L, wall, -D)], dir(-1, 0, 0), b.deep, foot, wall, t + 2);
    if (b.kind === MARKET || b.kind === HALL) {
      // Low gables of metal sheet
      const o = b.kind === MARKET ? 1.5 : 0.3, top = b.kind === MARKET ? H : H + 2.4, e = wall - (b.kind === MARKET ? 0.2 : 0), l = Math.hypot(D + o, top - e), ny = (D + o) / l, nz = (top - e) / l;
      quad([at(-L - o, e, D + o), at(L + o, e, D + o), at(L + o, top, 0), at(-L - o, top, 0)], dir(0, ny, nz), b.long, 0, l, t + 3);
      quad([at(L + o, e, -D - o), at(-L - o, e, -D - o), at(-L - o, top, 0), at(L + o, top, 0)], dir(0, ny, -nz), b.long, 0, l, t + 3);
      for (const q of [1, -1]) tri([at(q * L, wall, q * D), at(q * L, wall, -q * D), at(q * L, top, 0)], dir(q, 0, 0), [[0, wall], [b.deep, wall], [D, top]], [b.deep, H], t + 2, b.own);
    } else {
      // A flat roof a little below the rim of the walls, and the huts over the staircases
      quad([at(-L, H - 0.5, D), at(L, H - 0.5, D), at(L, H - 0.5, -D), at(-L, H - 0.5, -D)], [0, 1, 0], b.long, 0, b.deep, t + 3);
      if (b.kind === FLATS || b.kind === NEW) for (const a of b.long > 34 ? [-0.27, 0.27] : [0]) {
        const x = a * b.long, w = 2.2, h = H + 1.9;
        for (const [q, m] of [[[[x - w, 1.6], [x + w, 1.6]], [0, 1]], [[[x + w, -1.6], [x - w, -1.6]], [0, -1]], [[[x + w, 1.6], [x + w, -1.6]], [1, 0]], [[[x - w, -1.6], [x - w, 1.6]], [-1, 0]]] as [number[][], number[]][]) quad([at(q[0][0], H - 0.5, q[0][1]), at(q[1][0], H - 0.5, q[1][1]), at(q[1][0], h, q[1][1]), at(q[0][0], h, q[0][1])], dir(m[0], 0, m[1]), 3, 0, 2.4, 32);
        quad([at(x - w, h, 1.6), at(x + w, h, 1.6), at(x + w, h, -1.6), at(x - w, h, -1.6)], [0, 1, 0], 4.4, 0, 3.2, t + 3);
      }
    }
    if (b.kind === MOSQUE) {
      // The dome on its drum, and the high gate in front
      const turn = 16, rows: [number, number][] = [[6.2, 8.4], [6.2, 11.5], [6.9, 13.0], [6.6, 15.2], [5.3, 17.4], [3.2, 19.3], [1.1, 20.6], [0.02, 21.6]];
      for (let l = 1; l < rows.length; l++) for (let i = 0; i < turn; i++) {
        const a0 = i / turn * 2 * Math.PI, a1 = (i + 1) / turn * 2 * Math.PI, m = (a0 + a1) / 2, [r0, y0] = rows[l - 1], [r1, y1] = rows[l], up = l < 2 ? 0 : (r0 - r1) / Math.hypot(r0 - r1, y1 - y0), flat = Math.sqrt(1 - up * up);
        quad([at(Math.cos(a0) * r0, y0, -Math.sin(a0) * r0), at(Math.cos(a1) * r0, y0, -Math.sin(a1) * r0), at(Math.cos(a1) * r1, y1, -Math.sin(a1) * r1), at(Math.cos(a0) * r1, y1, -Math.sin(a0) * r1)], dir(Math.cos(m) * flat, up, -Math.sin(m) * flat), 2.5, y0, y1, l < 2 ? 30 : 31);
      }
      for (const [z, m] of [[D + 2, 1], [-D - 2, -1]]) { const w = 5.5 * m; quad([at(-w, foot, z), at(w, foot, z), at(w, 13, z), at(-w, 13, z)], dir(0, 0, m), 11, foot, 13, 33); quad([at(w, foot, z), at(w, foot, z - 2 * m), at(w, 13, z - 2 * m), at(w, 13, z)], dir(m, 0, 0), 2, foot, 13, 30); quad([at(-w, foot, z - 2 * m), at(-w, foot, z), at(-w, 13, z), at(-w, 13, z - 2 * m)], dir(-m, 0, 0), 2, foot, 13, 30); quad([at(w, foot, z - 2 * m), at(-w, foot, z - 2 * m), at(-w, 13, z - 2 * m), at(w, 13, z - 2 * m)], dir(0, 0, -m), 11, 9, 13, 30); quad([at(-w, 13, z), at(w, 13, z), at(w, 13, z - 2 * m), at(-w, 13, z - 2 * m)], [0, 1, 0], 11, 0, 2, 30); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
  g.setAttribute('face', new BufferAttribute(new Float32Array(f), 4)); g.setAttribute('kind', new BufferAttribute(new Float32Array(k), 2));
  return g;
}

const solid = () => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...WEATHER, ...overcast() },
  vertexShader: `${DULL} attribute vec4 face; attribute vec2 kind; varying vec3 w, m; varying vec2 f; flat varying vec2 wide; flat varying vec2 k;
    void main(){ w = position; m = normal; f = face.xy; wide = face.zw; k = kind; dull = overcast(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `varying vec3 w, m; varying vec2 f; flat varying vec2 wide, k;
    ${AIR}${WALLS}
    void main(){
      vec3 ray = w - cameraPosition, n = normalize(m); if (dot(n, ray) > 0.0) n = -n;
      float a = f.x, y = f.y, own = k.y, px = 0.5 * max(length(vec2(dFdx(a), dFdy(a))), length(vec2(dFdx(y), dFdy(y)))), part = mod(k.x, 4.0), type = floor(k.x / 4.0), shine = 0.0, open = 1.0;
      vec3 c = vec3(0.5), glow = vec3(0.0);
      // On a dark day and early in the morning some lamps are on as well.
      float dark = max(uNight, 0.30 * max(max(uRain, uFog), uDawn));
      if (k.x > 29.5) {
        // Brick of the mosque, its blue dome, the hut on a roof, the gate
        c = vec3(0.50, 0.40, 0.27) * (0.9 + 0.2 * hash(floor(vec2(a * 2.0, y * 6.0))) * smoothstep(0.3, 0.05, px));
        if (k.x > 30.5 && k.x < 31.5) { c = vec3(0.035, 0.21, 0.27) * (0.9 + 0.25 * within(abs(a - 1.25), -1.0, 0.12, px)); shine = 0.9; }
        else if (k.x > 31.5 && k.x < 32.5) c = vec3(0.44, 0.42, 0.38);
        else if (k.x > 32.5) { float x = abs(a - 5.5), arch = within(x, -1.0, 3.4 * sqrt(max(1.0 - pow(max(y - 5.0, 0.0) / 5.4, 1.6), 0.0)), px) * step(y, 10.6); c = mix(mix(c, vec3(0.05, 0.19, 0.28), within(x, 3.9, 4.9, px) * 0.8), vec3(0.10, 0.085, 0.07), arch); glow = vec3(1.0, 0.75, 0.45) * 0.20 * arch; }
        else if (y < 23.0) glow = vec3(0.9, 0.75, 0.5) * 0.05;
      } else if (part > 2.5) {
        // Roofs: bitumen with patches and puddle stains, or metal sheet
        if (type > 3.5) { c = (type < 4.5 ? (own < 0.6 ? vec3(0.085, 0.17, 0.27) : vec3(0.30, 0.31, 0.31)) : vec3(0.66, 0.67, 0.67)) * (1.0 - 0.20 * within(mod(a, 1.1), -1.0, 0.10, px)) * (0.92 + 0.14 * puffs(vec2(a * 0.11, y * 0.5) + own * 30.0)); shine = 0.7; }
        else { c = (type < 0.5 ? vec3(0.17, 0.165, 0.16) : vec3(0.27, 0.265, 0.25)) * (0.75 + 0.55 * puffs(f * 0.22 + own * 40.0)); c *= 1.0 - 0.25 * within(mod(a, 6.0), -1.0, 0.15, px); shine = 0.8; }
        c = soaked(c, 0.68);
      } else if (type < 2.5) {
        // Storeys of 3 m (a school's are 3.3): bays of window and loggia, seams between the panels, a dark entrance to each staircase
        float storey = type > 1.5 ? 3.3 : 3.0, bay = type > 1.5 ? 2.6 : 3.2, count = max(floor(wide.x / bay), 1.0); bay = wide.x / count;
        float i = floor(a / bay), x = a - (i + 0.5) * bay, s = floor((y - 0.6) / storey), up = y - 0.6 - s * storey, h = hash(vec2(i + own * 90.0, s + part * 9.0)), sash = 0.0; bool end = part > 1.5;
        float column = hash(vec2(mod(i, 5.0), own * 40.0 + part)), walled = step(y, 0.6), last = step(wide.y - 0.9, y);
        vec3 wash = type < 0.5 ? (own < 0.45 ? vec3(0.50, 0.475, 0.42) : own < 0.75 ? vec3(0.42, 0.40, 0.37) : vec3(0.52, 0.44, 0.33)) : type < 1.5 ? (own < 0.35 ? vec3(0.62, 0.56, 0.44) : own < 0.7 ? vec3(0.60, 0.40, 0.27) : vec3(0.63, 0.62, 0.58)) : (own < 0.5 ? vec3(0.58, 0.48, 0.32) : vec3(0.56, 0.57, 0.55));
        c = wash * (0.90 + 0.16 * puffs(vec2(a * 0.35, y * 0.22) + own * 60.0)); c *= 1.0 - 0.16 * within(min(up, abs(bay * 0.5 - abs(x))), -1.0, 0.07, px) * (type < 0.5 ? 1.0 : 0.3);
        if (walled < 0.5 && last < 0.5 && !(end && type < 1.5 && i != floor(count * 0.5))) {
          bool loggia = type < 1.5 && !end && column < 0.42; float half_ = loggia ? bay * 0.43 : type > 1.5 ? 0.95 : 0.72, low = loggia ? 1.05 : 0.9, head = loggia ? 2.65 : 2.35;
          // Everyone has closed the loggia in his own way; what is still open is a dark hollow.
          float pane = within(abs(x), -1.0, half_, px) * within(up, low, head, px), closed = step(0.35, h);
          if (loggia) c = mix(c, h < 0.5 ? vec3(0.40, 0.42, 0.42) : h < 0.72 ? vec3(0.20, 0.31, 0.36) : h < 0.86 ? vec3(0.42, 0.33, 0.22) : vec3(0.55, 0.55, 0.52), within(abs(x), -1.0, half_, px) * within(up, 0.05, low, px) * 0.85);
          sash = within(abs(mod(x + 0.5, 1.0) - 0.5), -1.0, 0.045, px) * smoothstep(0.3, 0.08, px);
          vec3 glass = mix(vec3(0.030, 0.034, 0.040), vec3(0.15, 0.19, 0.24), 0.2 + 0.6 * hash(vec2(h, s)));
          c = mix(c, mix(loggia && closed < 0.5 ? vec3(0.045, 0.04, 0.035) : glass, vec3(0.55), sash * closed), pane);
          // An air conditioner under every fourth window
          if (!loggia && type < 1.5 && h > 0.74) c = mix(c, vec3(0.62, 0.62, 0.60), within(abs(x - 0.3), -1.0, 0.4, px) * within(up, 0.25, 0.75, px));
          float lamp = step(type > 1.5 ? 0.97 : mix(0.84, 0.60, uNight), hash(vec2(i * 1.7 + own * 31.0, s * 2.3 + part)));
          glow = mix(vec3(1.0, 0.64, 0.30), vec3(0.80, 0.86, 0.95), step(0.75, hash(vec2(s, i + own * 9.0)))) * 0.30 * pane * (1.0 - 0.7 * sash) * lamp;
        } else c = mix(c, vec3(0.28, 0.27, 0.26), walled * 0.7);
        if (part > 0.5 && part < 1.5 && type < 1.5) { float stair = abs(mod(a, 18.0) - 9.0); c = mix(c, vec3(0.10, 0.08, 0.07), within(stair, -1.0, 0.8, px) * within(y, -3.0, 2.3, px)); c = mix(c, wash * 0.8, within(stair, -1.0, 1.7, px) * within(y, 2.4, 2.7, px)); }
      } else if (type < 3.5) {
        float bay = wide.x / max(floor(wide.x / 4.0), 1.0), x = abs(mod(a, bay) - bay * 0.5), arch = within(x, -1.0, 1.1 * sqrt(max(1.0 - pow(max(y - 3.6, 0.0) / 1.9, 1.7), 0.0)), px) * step(1.0, y) * step(y, 5.6);
        c = vec3(0.53, 0.43, 0.29) * (0.92 + 0.12 * puffs(vec2(a, y) * 0.6)); c = mix(c, vec3(0.05, 0.20, 0.28), within(y, 7.4, 8.3, px) * 0.75); c = mix(c, vec3(0.07, 0.08, 0.09), arch); glow = vec3(1.0, 0.75, 0.45) * 0.24 * arch;
      } else if (type < 4.5) {
        // The stalls under the roof: open between posts, goods in all colours in the shade
        float x = mod(a, 4.0) - 2.0; c = mix(vec3(0.06, 0.055, 0.05), mix(vec3(0.34, 0.11, 0.07), vec3(0.14, 0.20, 0.09), hash(floor(vec2(a * 0.8, 1.0)))) * 0.8, step(y, 1.3) * step(0.2, y)); c = mix(c, vec3(0.45), within(abs(x), 1.85, 3.0, px)); open = 0.45;
      } else {
        c = vec3(0.64, 0.65, 0.64) * (1.0 - 0.12 * within(mod(a, 1.2), -1.0, 0.08, px)) * (0.9 + 0.15 * puffs(vec2(a * 0.3, y * 0.15))); c = mix(c, vec3(0.10, 0.20, 0.33), within(y, 6.1, 6.7, px)); c = mix(c, vec3(0.16, 0.18, 0.20), within(abs(mod(a, 24.0) - 12.0), -1.0, 2.2, px) * step(y, 4.4) * (part > 1.5 ? 0.0 : 1.0));
      }
      if (part < 2.5) { c = mix(c, vec3(0.24, 0.20, 0.155), 0.4 * smoothstep(1.2, 0.0, y)); c = soaked(c, 0.80); }
      gl_FragColor = vec4(air(lit(c, n, open) + (shine > 0.0 ? film(ray, n, shine) : vec3(0.0)), ray, cameraPosition.y) + veil(glow, ray, cameraPosition.y) * dark, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** What lies on the ground between them, draped over the land as it is drawn. Kinds: 0 road, 1 court, 2 school yard, 3 paving, 4 pitch, 5 factory yard, 6 shade */
function floor(plots: Plot[], shades: (put: (q: number[][]) => void) => void) {
  const p: number[] = [], f: number[] = [], k: number[] = [];
  const point = (x: number, z: number, a: number, b: number, kind: number, own: number, lift: number) => { p.push(x, drawnHeight(x, z) + lift, z); f.push(a, b); k.push(kind, own); };
  const quad = (q: number[][], kind: number, own: number, lift: number) => { for (const i of [0, 1, 2, 0, 2, 3]) point(q[i][0], q[i][1], q[i][2], q[i][3], kind, own, lift); };
  const sheet = (u: number, v: number, wide: number, deep: number, kind: number, own: number, lift = 0.25) => {
    const n = Math.ceil(wide / 30), m = Math.ceil(deep / 30), at = (i: number, j: number) => [...world(u + wide * i / n, v + deep * j / m), wide * i / n, deep * j / m];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) quad([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], kind, own, lift);
  };
  for (const s of plots) {
    sheet(s.u, s.v, s.wide, s.deep, { flats: 1, school: 2, mosque: 3, bazaar: 3, halls: 5 }[s.use], s.use === 'mosque' ? 3 : s.own);
    if (s.use === 'school') sheet(s.u + 126, s.v + 6, 96, s.deep - 12, 4, s.own, 0.35);
  }
  let far = 0;
  const side = (i: number, off: number) => { const a = road[Math.max(i - 1, 0)], b = road[Math.min(i + 1, road.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [road[i][0] - (b[1] - a[1]) / l * off, road[i][1] + (b[0] - a[0]) / l * off]; };
  for (let i = 1; i < road.length; i++) { const l = Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]); quad([[...side(i - 1, WIDE), far, WIDE], [...side(i, WIDE), far + l, WIDE], [...side(i, -WIDE), far + l, -WIDE], [...side(i - 1, -WIDE), far, -WIDE]], 0, 0, 0.4); far += l; }
  shades((q) => { for (let i = 2; i < q.length; i++) for (const e of [q[0], q[i - 1], q[i]]) point(e[0], e[1], 0, 0, 6, 0, 0.5); });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('face', new BufferAttribute(new Float32Array(f), 2)); g.setAttribute('kind', new BufferAttribute(new Float32Array(k), 2));
  return g;
}

/** The outline of what a box and its shadow cover on flat ground: the corners and the corners of its lid moved away from the sun */
export function shadeOf(b: Box, sun: { x: number; y: number; z: number }) {
  const l = Math.hypot(sun.x, sun.z) || 1, much = Math.min(b.high * l / Math.max(sun.y, 0.05), 90), dx = -sun.x / l * much, dz = -sun.z / l * much, c = Math.cos(b.turn), s = Math.sin(b.turn), q: [number, number][] = [];
  for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = b.x + c * a * b.long / 2 + s * e * b.deep / 2, z = b.z - s * a * b.long / 2 + c * e * b.deep / 2; q.push([x, z], [x + dx, z + dz]); }
  q.sort((a, e) => a[0] - e[0] || a[1] - e[1]);
  const chain = (w: [number, number][]) => { const o: [number, number][] = []; for (const t of w) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (t[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (t[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(t); } o.pop(); return o; };
  return [...chain(q), ...chain([...q].reverse())];
}

const ground = () => new ShaderMaterial({
  // Drawn with the solid things, after the land and before the cars, whose light on the road would otherwise cut holes into it
  blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -80, uniforms: { ...WEATHER, ...overcast() },
  vertexShader: `${DULL} attribute vec2 face, kind; varying vec3 w; varying vec2 f; flat varying vec2 k;
    void main(){ w = position; f = face; k = kind; dull = overcast(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `varying vec3 w; varying vec2 f; flat varying vec2 k;
    ${AIR}${WALLS}
    float sq(float a){ return a * a; }
    void main(){
      vec3 ray = w - cameraPosition; float d = length(ray), alpha = smoothstep(11000.0, 7000.0, d), shine = 0.0; if (alpha <= 0.0) discard;
      if (k.x > 5.5) { gl_FragColor = vec4(veil(vec3(0.0), ray, cameraPosition.y), alpha * 0.46 * (1.0 - max(murk(w.y), uNight)) * (1.0 - 0.9 * smoothstep(0.25, 0.6, dull)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        return; }
      float px = 0.5 * max(length(dFdx(w.xz)), length(dFdy(w.xz))), fine = smoothstep(1.5, 0.3, px), big = puffs(w.xz * 0.045 + 9.0), mid_ = puffs(w.xz * 0.21), small = mix(0.5, puffs(w.xz * 1.7), fine);
      vec3 tar = vec3(0.118, 0.116, 0.113) * (0.80 + 0.30 * mid_ + 0.25 * small), earth = vec3(0.265, 0.225, 0.165) * (0.75 + 0.35 * mid_ + 0.25 * small), lawn = mix(vec3(0.062, 0.088, 0.032), vec3(0.155, 0.150, 0.075), smoothstep(0.35, 0.75, big)) * (0.75 + 0.5 * small), flag = vec3(0.34, 0.325, 0.295) * (0.85 + 0.2 * mid_ + 0.12 * small), c, glow = vec3(0.0);
      if (k.x < 0.5) {
        // Two lanes each way, white lines, a kerb, grass with trees and the pavement
        float o = abs(f.y), dash = within(mod(f.x, 9.0), -1.0, 3.0, max(px, 0.05));
        c = tar * (1.0 - 0.12 * within(abs(mod(o, 3.75) - 1.9), 0.55, 1.05, px)); shine = 0.6;
        c = mix(c, vec3(0.62), (within(o, -1.0, 0.10, px) + within(abs(o - 3.75), -1.0, 0.07, px) * dash) * 0.8 * min(1.0, 0.16 / max(px, 0.16)));
        float off = smoothstep(7.5 - px, 7.5 + px, o); if (off > 0.0) { c = mix(c, mix(lawn, flag, smoothstep(11.5 - px, 11.5 + px, o)), off); c = mix(c, vec3(0.46), within(abs(o - 7.55), -1.0, 0.13, px) * min(1.0, 0.25 / max(px, 0.25))); shine *= 1.0 - off; }
        float pool = exp(-sq(mod(f.x, 40.0) - 20.0) / 130.0 - o * o / 90.0); glow = c * vec3(0.98, 0.91, 0.80) * 2.6 * pool;
      } else if (k.x < 1.5) {
        // Drives along the houses with cars at the kerb, paths across a green court, bare earth where the children play
        float deep = ${(LANES[1] - 10).toFixed(1)}, row = min(f.y, deep - f.y), drive = within(abs(row - 18.5), -1.0, 2.6, px), cross_ = within(abs(mod(f.x + 0.10 * f.y + k.y * 30.0, 60.0) - 30.0), -1.0, 1.1, px), play = smoothstep(0.55, 0.68, puffs(vec2(f.x / 23.0, k.y * 50.0) ) ) * step(21.5, row);
        c = mix(lawn, earth, max(play, 0.75 * smoothstep(0.52, 0.70, mid_ * 0.6 + big * 0.4))); c = mix(c, flag * 0.8, cross_); c = mix(c, tar, drive); shine = 0.5 * drive;
        vec2 bay = vec2(f.x / 5.4, step(deep * 0.5, f.y)); float there = step(0.55, hash(floor(bay) + floor(k.y * 90.0))), car = within(abs(fract(bay.x) - 0.5) * 5.4, -1.0, 2.1, px) * within(abs(row - 20.1), -1.0, 0.85, px) * there;
        c = mix(c, hash(floor(bay) + 3.0) < 0.65 ? vec3(0.60, 0.60, 0.58) : vec3(0.07, 0.08, 0.10), car); glow = c * vec3(1.0, 0.72, 0.38) * 1.1 * exp(-sq(mod(f.x, 48.0) - 24.0) / 90.0 - sq(row - 20.0) / 60.0);
      } else if (k.x < 2.5) { float bed_ = max(within(f.x, 1.0, 12.0, px), within(f.x, 106.0, 122.0, px)) * within(f.y, 3.0, 50.0, px); c = mix(mix(flag * 0.8, earth, 0.5 * smoothstep(0.4, 0.8, big)), lawn, bed_); c = mix(c, tar, within(f.y, 19.0, 46.0, px) * within(f.x, 34.0, 90.0, px)); shine = 0.3; }
      else if (k.x < 3.5) { vec2 q = mod(f, 6.0); c = flag * (1.0 - 0.18 * fine * max(within(q.x, -1.0, 0.12, px), within(q.y, -1.0, 0.12, px))); shine = 0.6;
        // Only the mosque has gardens beside its square: beds with paths between them
        if (k.y > 2.0) { float e = abs(f.x - ${((BLOCK - 18) / 2).toFixed(1)}); vec2 b = abs(mod(vec2(e - 44.0, f.y - 2.0), vec2(19.0, 17.0)) - vec2(9.5, 8.5)); float green = step(44.0, e) * within(b.x, -1.0, 8.2, px) * within(b.y, -1.0, 7.2, px); c = mix(c, lawn, green); shine *= 1.0 - green; } glow = c * vec3(1.0, 0.85, 0.6) * 0.10; }
      else if (k.x < 4.5) {
        // A pitch with worn goal mouths
        vec2 h_ = vec2(48.0, 20.0), q = f - vec2(48.0, ${((LANES[1] - 22) / 2).toFixed(1)}), e = h_ - abs(q); c = mix(lawn * 1.15, earth, smoothstep(0.45, 0.8, big * 0.5 + 0.6 * exp(-e.x * e.x / 60.0 - q.y * q.y / 25.0)));
        c = mix(c, vec3(0.55), max(within(abs(min(e.x, e.y) - 1.0), -1.0, 0.07, px), within(abs(q.x), -1.0, 0.07, px) * step(1.0, e.y)) * min(1.0, 0.16 / max(px, 0.16)));
      } else { c = mix(vec3(0.30, 0.295, 0.28) * (0.8 + 0.35 * mid_), earth, smoothstep(0.55, 0.75, big)); shine = 0.4; }
      c = soaked(c, 0.55);
      float sun = SUN.y * (1.0 - 0.85 * smoothstep(0.25, 0.6, dull)) * (1.0 - murk(w.y));
      vec3 light = lit(c, vec3(0.0, 1.0, 0.0), 1.0) + film(ray, vec3(0.0, 1.0, 0.0), shine);
      gl_FragColor = vec4(air(light, ray, cameraPosition.y) + veil(glow, ray, cameraPosition.y) * uNight * 0.35, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export function createCity(townAt: TownAt) {
  const { plots, boxes, inCity, grows } = layOut(townAt), group = new Group(), houses = new Mesh(solids(boxes), solid()), base = new Mesh(new BufferGeometry(), ground()), was = new Vector3(), middle = new Vector3(-100, 300, 6600);
  houses.geometry.computeBoundingSphere(); base.renderOrder = 0.5; group.add(houses, base);
  return {
    group, inCity, grows,
    update(eye: Vector3) {
      const far = eye.distanceTo(middle); houses.visible = far < 20_000; base.visible = far < 15_000;
      const sun = WEATHER.uSun.value as Vector3;
      // Only another time of day moves the shadows.
      if (!base.visible || was.distanceToSquared(sun) < 1e-5) return;
      was.copy(sun); base.geometry.dispose(); base.geometry = floor(plots, (put) => { for (const b of boxes) put(shadeOf(b, sun)); }); base.geometry.computeBoundingSphere();
    },
  };
}
