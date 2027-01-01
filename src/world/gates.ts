import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Mesh, OneMinusSrcAlphaFactor, ShaderMaterial, SrcAlphaFactor } from 'three';
import { drawnHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import { PERIOD, RAIL, SPEED, TRAIN, ramp } from './rail';
import { overcast } from './sky';
import { BLOCK, DULL, LANES, WALLS, local, world } from './village';

/** Where a street crosses the railway. `along` and `line` name the street as the cars do, `at` is the place on it, `from` and `to` where the bank begins and ends, `stop` how far from the middle a car waits. */
export interface Gate { s: number; along: boolean; line: number; at: number; from: number; to: number; stop: [before: number, after: number]; barred: boolean }
const on = (g: { along: boolean; line: number }, a: number, off = 0) => world(g.along ? a : g.line - off, g.along ? g.line + off : a);

/** Every street of the town that meets the line; one in about 400 m has barriers, and that is where the two meet at a good angle (which ones is judgement). */
export function gates(townAt: (x: number, z: number) => number) {
  const o: Gate[] = [], grid = (s: number) => { const p = RAIL.at(s); return [...local(p.x, p.z), p.x, p.z]; };
  const add = (s: number, along: boolean, line: number, at: number, x: number, z: number) => {
    if (townAt(x, z) < 0.3) return;
    const g: Gate = { s, along, line, at, from: at, to: at, stop: [at, at], barred: false }, until = (d: number, way: number) => { let a = at; for (let i = 0; i < 90; i++, a += way) { const [px, pz] = on(g, a); if (RAIL.from(px, pz) > d) break; } return a; };
    g.from = until(17, -1); g.to = until(17, 1); g.stop = [until(8.5, -1), until(8.5, 1)];
    // Where a street runs along the line rather than over it there is no way across: it ends there.
    if (g.to - g.from < 120) o.push(g);
  };
  const rows = (v: number) => { const b = Math.floor(v / BLOCK); let i = 3; while (LANES[i] > v - b * BLOCK) i--; return b * 4 + i; };
  let was = grid(30);
  for (let s = 31; s < RAIL.length - 30; s++) {
    const now = grid(s), [u, v, x, z] = now, a = Math.floor(was[0] / BLOCK), b = Math.floor(u / BLOCK), c = rows(was[1]), d = rows(v);
    if (a !== b) add(s, false, Math.max(a, b) * BLOCK, v, x, z);
    if (c !== d) { const r = Math.max(c, d); add(s, true, Math.floor(r / 4) * BLOCK + LANES[((r % 4) + 4) % 4], u, x, z); }
    was = now;
  }
  let last = -1e4; for (const g of o) if (g.to - g.from < 40 && g.s - last > (g.along ? 420 : 250)) { g.barred = true; last = g.s; }
  return o;
}

/** Seconds from the closing of the gate at `s` on, 0 to the time between two trains; the train comes 15 s after the closing. */
const AHEAD = 15;
export const OPEN = AHEAD + TRAIN / SPEED + 3;
export const since = (s: number, head: number) => ((((head - s) + AHEAD * SPEED) % PERIOD) + PERIOD) % PERIOD / SPEED;

/** How far a car has really come that would be at `x` by now (metres beyond the stop line, going `v`): it waits behind `q` metres of others while the gate is shut, then makes up for it. `t`: seconds since the closing. */
export function held(x: number, v: number, t: number, q: number) {
  if (x - v * t > -25) return x; // it was through, or too near to stop, when the lamps began to blink
  const e = Math.max(t - OPEN, 0), f = -q + 1.6 * v * e * e / (e + 2.5), k = 12, h = Math.max(k - Math.abs(x - f), 0) / k;
  return Math.min(x, f) - h * h * k / 4;
}

/** The roads over the bank, with boards between the rails */
function paving(list: Gate[]) {
  const p: number[] = [], f: number[] = [];
  for (const g of list) {
    const half = g.along ? 3.2 : 4.7, n = Math.max(Math.round((g.to - g.from) / 3.6), 6), turned = RAIL.at(g.s), side = (x: number, z: number) => (x - turned.x) * Math.sin(turned.turn) + (z - turned.z) * Math.cos(turned.turn);
    const at = (i: number, off: number, down: number) => { const a = g.from + (g.to - g.from) * i / n, [x, z] = on(g, a, off); return [x, drawnHeight(x, z) + ramp(x, z) + 0.12 - down, z, RAIL.from(x, z) * (side(x, z) < 0 ? -1 : 1), off / half, down > 0 ? -1 : Math.min(a - g.from, g.to - a)]; };
    for (let i = 0; i < n; i++) for (const [a, b, da, db] of [[-half, half, 0, 0], [-half, -half - 0.4, 0, 1.1], [half, half + 0.4, 0, 1.1]]) {
      const q = [at(i, a, da), at(i, b, db), at(i + 1, b, db), at(i + 1, a, da)];
      for (const e of [0, 1, 2, 0, 2, 3]) { p.push(q[e][0], q[e][1], q[e][2]); f.push(q[e][3], q[e][4], q[e][5]); }
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('face', new BufferAttribute(new Float32Array(f), 3)); return g;
}
const tar = () => new ShaderMaterial({
  // In the solid pass, as the road in city.ts
  blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -90, uniforms: { ...WEATHER, ...overcast() },
  vertexShader: `${DULL} attribute vec3 face; varying vec3 w, f; void main(){ w = position; f = face; dull = overcast(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `varying vec3 w, f;
    ${AIR}${WALLS}
    void main(){
      vec3 ray = w - cameraPosition; float px = 0.5 * max(length(dFdx(w.xz)), length(dFdy(w.xz))), o = abs(f.x), big = puffs(w.xz * 0.3), small = mix(0.5, puffs(w.xz * 2.7), smoothstep(0.8, 0.15, px));
      vec3 c = vec3(0.118, 0.116, 0.113) * (0.78 + 0.35 * big + 0.25 * small); if (f.z < 0.0) c = vec3(0.17, 0.155, 0.13) * (0.7 + 0.5 * small);
      else {
        c = mix(c, vec3(0.20, 0.19, 0.175) * (0.8 + 0.3 * small), within(o, -1.0, 2.3, px)); // slabs of concrete
        c *= 1.0 - 0.45 * within(abs(o - 1.52), -1.0, 0.04, px) * min(1.0, 0.05 / px);
        float slot = within(abs(o - 0.70), -1.0, 0.05, px) * min(1.0, 0.06 / px), rail = within(abs(o - 0.78), -1.0, 0.045, px) * min(1.0, 0.07 / px); c = mix(mix(c, vec3(0.02), slot), vec3(0.33, 0.31, 0.29), rail);
        c = mix(c, vec3(0.265, 0.225, 0.165) * (0.75 + 0.5 * big), 0.8 * smoothstep(0.72, 1.0, abs(f.y) + 0.35 * (small - 0.5)) * smoothstep(2.0, 3.0, o)); // earth on the edges
      }
      c = soaked(c, 0.6);
      gl_FragColor = vec4(air(lit(c, vec3(0.0, 1.0, 0.0), 1.0) + film(ray, vec3(0.0, 1.0, 0.0), 0.5), ray, cameraPosition.y), f.z < 0.0 ? 1.0 : smoothstep(0.0, 3.0, f.z));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Barriers, lamps and crosses on posts. `hinge`: what the boom turns about, `arm`: which way it lies, or nothing for what stands still */
function posts(list: Gate[]) {
  const p: number[] = [], n: number[] = [], h: number[] = [], k: number[] = [];
  for (const g of list) for (const way of [1, -1]) {
    // They stand on the right of whoever comes along here, a little before the rails.
    const half = g.along ? 3.2 : 4.7, a = g.stop[way > 0 ? 0 : 1] + way * 2.2, right = g.along ? way : -way, [x, z] = on(g, a, right * (half + 0.7)), [x2, z2] = on(g, a, -right * half), l = Math.hypot(x2 - x, z2 - z), dx = (x2 - x) / l, dz = (z2 - z) / l, y = drawnHeight(x, z) + ramp(x, z) - 0.2;
    // Towards the driver
    const [fx, fz] = ((): [number, number] => { const [bx, bz] = on(g, a - way * 3, right * (half + 0.7)), m = Math.hypot(bx - x, bz - z); return [(bx - x) / m, (bz - z) / m]; })();
    const box = (c: [number, number, number], r: [number, number, number], part: number, arm = false) => {
      for (const e of [0, 1, 2]) for (const s of [1, -1]) {
        const u = (e + 1) % 3, v = (e + 2) % 3;
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
          const q = [...c]; q[e] += s * r[e]; q[u] += i * r[u]; q[v] += j * r[v]; const m = [0, 0, 0]; m[e] = s;
          p.push(x + dx * q[0] + fx * q[2], y + q[1], z + dz * q[0] + fz * q[2]); n.push(dx * m[0] + fx * m[2], m[1], dz * m[0] + fz * m[2]); h.push(x, y + 1.25, z, g.s); k.push(part, q[0], arm ? dx : 0, arm ? dz : 0);
        }
      }
    };
    const sign = -0.55;
    box([sign, 1.7, 0], [0.06, 1.7, 0.06], 0);
    box([sign, 3.1, 0.09], [0.55, 0.55, 0.02], 5);
    if (!g.barred) continue;
    box([0, 0.65, 0], [0.2, 0.65, 0.2], 1);
    box([(l - 0.2) / 2, 1.25, 0], [(l - 0.2) / 2 + 0.3, 0.07, 0.04], 2, true);
    box([sign, 2.25, 0.08], [0.42, 0.2, 0.05], 0); box([sign - 0.22, 2.25, 0.16], [0.13, 0.13, 0.03], 3); box([sign + 0.22, 2.25, 0.16], [0.13, 0.13, 0.03], 4);
  }
  const g = new BufferGeometry(); for (const [name, a, size] of [['position', p, 3], ['normal', n, 3], ['hinge', h, 4], ['part', k, 4]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(a), size)); return g;
}
const painted = (head: { value: number }) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...WEATHER, ...overcast(), head },
  vertexShader: `${DULL} attribute vec4 hinge, part; uniform float head; varying vec3 w, m; varying vec2 cross_; flat varying float kind, blink; varying float l;
    void main(){
      float t = mod(head - hinge.w + ${(AHEAD * SPEED).toFixed(1)}, ${PERIOD.toFixed(1)}) / ${SPEED.toFixed(1)}; w = position; m = normal; kind = part.x; l = part.y; cross_ = vec2(part.y + 0.55, position.y - hinge.y - 1.85);
      if (dot(part.zw, part.zw) > 0.5) {
        float a = 1.42 * (1.0 - smoothstep(3.0, 9.0, t) * (1.0 - smoothstep(${(OPEN - 2).toFixed(1)}, ${(OPEN + 4).toFixed(1)}, t))), c = cos(a), s = sin(a); vec3 d = w - hinge.xyz; float x = dot(d.xz, part.zw), nx = dot(m.xz, part.zw);
        w = hinge.xyz + vec3(d.xz - part.zw * x + part.zw * (x * c - d.y * s), x * s + d.y * c).xzy; m = vec3(m.xz - part.zw * nx + part.zw * (nx * c - m.y * s), nx * s + m.y * c).xzy;
      }
      blink = t < ${OPEN.toFixed(1)} ? step(0.5, fract(t * 0.8 + (kind > 3.5 ? 0.5 : 0.0))) : 0.0; dull = overcast(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`,
  fragmentShader: `varying vec3 w, m; varying vec2 cross_; flat varying float kind, blink; varying float l;
    ${AIR}${WALLS}
    void main(){
      vec3 ray = w - cameraPosition, n = normalize(m), glow = vec3(0.0), c = vec3(0.16); float px = 0.5 * max(length(dFdx(w)), length(dFdy(w)));
      if (kind > 4.5) { vec2 q = cross_; float a = abs(q.x + q.y) * 0.707, b = abs(q.x - q.y) * 0.707, arm = max(within(a, -1.0, 0.10, px), within(b, -1.0, 0.10, px)); if (arm < 0.5) discard; c = mix(vec3(0.60, 0.05, 0.03), vec3(0.72), max(within(a, -1.0, 0.055, px), within(b, -1.0, 0.055, px))); }
      else if (kind > 2.5) { c = mix(vec3(0.10, 0.012, 0.01), vec3(0.6, 0.05, 0.03), blink); glow = vec3(2.6, 0.10, 0.05) * blink; }
      else if (kind > 1.5) c = mix(vec3(0.70), vec3(0.55, 0.04, 0.025), mix(0.5, step(0.5, fract(l / 1.1)), smoothstep(0.6, 0.2, px)));
      else if (kind > 0.5) c = vec3(0.50, 0.36, 0.05);
      gl_FragColor = vec4(air(lit(c, n, 1.0), ray, cameraPosition.y) + veil(glow, ray, cameraPosition.y), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export function createGates(list: Gate[], head: { value: number }) {
  const road = new Mesh(paving(list), tar()), things = new Mesh(posts(list), painted(head)); road.renderOrder = 0.5; things.frustumCulled = false;
  return { meshes: [road, things], road, things };
}
