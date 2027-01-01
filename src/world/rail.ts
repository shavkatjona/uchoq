import { AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneMinusSrcAlphaFactor, Points, ShaderMaterial, SrcAlphaFactor, Vector3 } from 'three';
import { drawnHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import { Path } from './path';
import { overcast } from './sky';
import { DULL, WALLS } from './village';

/** The railway past the town, read off the satellite picture (to some 20 m); how high its bank is and what drives on it is judgement. */
export const RAIL = new Path([[-4375, 8250], [-3750, 7940], [-3190, 7660], [-2690, 7345], [-2125, 7145], [-1560, 7110], [-1190, 7220], [-750, 7530], [-310, 8000], [60, 8310], [750, 9000], [1375, 9625], [2000, 10310], [2690, 10940], [3250, 11375], [3810, 11940]]);
/** How far down the line the station is */
export const STATION = 3060;
/** The train: metres a second, its length, and how far it is from the head of one to the head of the next */
export const SPEED = 14, PERIOD = RAIL.length + 1500;
const luck = (i: number) => { const s = Math.sin(i * 12.99 + 4.1) * 43758.55; return s - Math.floor(s); }, WAGONS = Array.from({ length: 38 }, (_, i) => {
  const engine = i < 2, sort = engine ? 4 : luck(Math.floor(i / 5)) < 0.42 ? 1 : luck(Math.floor(i / 4) + 90) < 0.5 ? 2 : 3;
  return { long: engine ? 16.5 : sort === 1 ? 12 : 13.9, high: engine ? 4.9 : sort === 3 ? 3.3 : 4.5, wide: engine ? 3.1 : 3.0, sort: sort + Math.min(luck(i + 7) * 0.98, 0.98) };
});
export const TRAIN = WAGONS.reduce((a, c) => a + c.long + 1.2, 0);
/** How far down the line its head is */
export const headAt = (time: number) => (STATION + 900 + SPEED * time) % PERIOD;
const BANK = 0.7, CREST = 2.7, FOOT = 5.4;

/** Height of the sleepers at every point of the line: the land's, evened out, as no train climbs over each furrow */
let level: number[] | null = null;
const levels = () => level ??= (() => { const h = RAIL.points.map(([x, z]) => drawnHeight(x, z)); return h.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - 3); k <= Math.min(h.length - 1, i + 3); k++) { s += h[k]; n++; } return Math.max(s / n, h[i] - 0.2) + BANK; }); })();
const heightAt = (s: number) => { const l = levels(), a = RAIL.along; let i = 1, b = a.length - 1; while (i < b) { const m = (i + b) >> 1; if (a[m] < s) i = m + 1; else b = m; } const t = Math.min(Math.max((s - a[i - 1]) / (a[i] - a[i - 1]), 0), 1); return l[i - 1] + (l[i] - l[i - 1]) * t; };
/** How much higher than the land a road lies where it crosses the line */
export function ramp(x: number, z: number) {
  const [d, s] = RAIL.nearest(x, z); if (d > 16) return 0;
  const t = Math.min(Math.max((16 - d) / 13, 0), 1); return Math.max(heightAt(s) + 0.1 - drawnHeight(x, z), 0) * t * t * (3 - 2 * t);
}

function bank(townAt: (x: number, z: number) => number) {
  const p: number[] = [], n: number[] = [], f: number[] = [], { points, along } = RAIL, l = levels();
  const side = (i: number) => { const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)], k = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / k, (b[0] - a[0]) / k]; };
  const row = (i: number) => { const [sx, sz] = side(i), [x, z] = points[i], g = (o: number) => Math.min(drawnHeight(x + sx * o, z + sz * o) - 0.5, l[i] - 0.5); return [[-FOOT, g(-FOOT)], [-CREST, l[i]], [CREST, l[i]], [FOOT, g(FOOT)]].map(([o, y]) => [x + sx * o, y, z + sz * o, o, sx, sz]); };
  let was = row(0);
  for (let i = 1; i < points.length; i++) {
    const now = row(i), lived = townAt(...points[i]) > 0.3 ? 1 : 0;
    for (let k = 0; k < 3; k++) for (const [q, a] of [[was[k], i - 1], [now[k], i], [now[k + 1], i], [was[k], i - 1], [now[k + 1], i], [was[k + 1], i - 1]] as [number[], number][]) {
      p.push(q[0], q[1], q[2]); const lean = k - 1; n.push(q[4] * lean * 0.35, 0.94, q[5] * lean * 0.35); f.push(along[a], q[3], lived);
    }
    was = now;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3)); g.setAttribute('face', new BufferAttribute(new Float32Array(f), 3));
  return g;
}

/** Beaten earth and weeds along both sides where it runs between houses: whoever lived there has moved away */
function verge(townAt: (x: number, z: number) => number) {
  const p: number[] = [], f: number[] = [], lived = RAIL.points.map(([x, z]) => Math.max(...[-25, 0, 25].flatMap((a) => [-25, 0, 25].map((b) => townAt(x + a, z + b)))) > 0.25 ? 1 : 0), step = 20, many = Math.round(RAIL.length / step);
  const at = (i: number, off: number) => { const q = RAIL.at(Math.min(Math.max(i * step, 0.1), RAIL.length - 0.1), off); return [q.x, drawnHeight(q.x, q.z) + 0.2, q.z, Math.abs(off), lived[Math.min(Math.floor(i * step / RAIL.length * (lived.length - 1)), lived.length - 1)]]; };
  for (let i = 0; i < many; i++) { if (!at(i, 0)[4] && !at(i + 1, 0)[4]) continue; for (const [a, b] of [[-22, -3.5], [3.5, 22]]) { const q = [at(i, a), at(i, b), at(i + 1, b), at(i + 1, a)]; for (const e of [0, 1, 2, 0, 2, 3]) { p.push(q[e][0], q[e][1], q[e][2]); f.push(q[e][3], q[e][4]); } } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('face', new BufferAttribute(new Float32Array(f), 2)); return g;
}
const earth = () => new ShaderMaterial({
  blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60, uniforms: { ...WEATHER, ...overcast() },
  vertexShader: `${DULL} attribute vec2 face; varying vec3 w; varying vec2 f; void main(){ w = position; f = face; dull = overcast(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `varying vec3 w; varying vec2 f;
    ${AIR}${WALLS}
    void main(){
      vec3 ray = w - cameraPosition; float px = 0.5 * max(length(dFdx(w.xz)), length(dFdy(w.xz))), big = puffs(w.xz * 0.11), mid_ = puffs(w.xz * 0.47 + 9.0), small = mix(0.5, puffs(w.xz * 2.9), smoothstep(0.8, 0.15, px));
      vec3 c = mix(vec3(0.29, 0.245, 0.18), vec3(0.125, 0.125, 0.055), smoothstep(0.42, 0.62, 0.55 * big + 0.45 * mid_)) * (0.72 + 0.28 * mid_ + 0.3 * small);
      float far = smoothstep(500.0, 2500.0, length(ray)); c = mix(c, vec3(0.145, 0.140, 0.072), 0.75 * far);
      c = mix(c, vec3(0.27, 0.23, 0.17), within(abs(f.x - 9.5 - 2.0 * (big - 0.5)), -1.0, 0.45, px) * 0.6 * (1.0 - far)); // the path that everybody takes
      gl_FragColor = vec4(air(lit(soaked(c, 0.55), vec3(0.0, 1.0, 0.0), 1.0), ray, cameraPosition.y), f.y * smoothstep(21.5, 18.0, f.x + 3.0 * (mid_ - 0.5)) * (1.0 - 0.35 * far));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

const gravel = (head: { value: number }) => new ShaderMaterial({
  side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -60, uniforms: { ...WEATHER, ...overcast(), head },
  vertexShader: `${DULL} attribute vec3 face; varying vec3 w, m, f; void main(){ w = position; m = normal; f = face; dull = overcast(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `uniform float head; varying vec3 w, m, f;
    ${AIR}${WALLS}
    void main(){
      vec3 ray = w - cameraPosition; float o = abs(f.y), px = 0.5 * max(length(dFdx(w.xz)), length(dFdy(w.xz))), small = mix(0.5, puffs(w.xz * 3.1), smoothstep(0.8, 0.15, px)), big = puffs(w.xz * 0.13);
      // Grey gravel, browner between the rails where oil and rust have dripped; weeds on the slopes
      vec3 c = mix(vec3(0.190, 0.178, 0.160), vec3(0.120, 0.098, 0.078), within(o, -1.0, 0.95, max(px, 0.1)) * 0.7) * (0.72 + 0.35 * big + 0.25 * small);
      c = mix(c, vec3(0.135, 0.130, 0.062) * (0.7 + 0.6 * small), smoothstep(2.9, 4.6, o + 1.2 * (big - 0.5)) * 0.85);
      c = mix(c, vec3(0.30, 0.29, 0.27), within(o, -1.0, 1.35, px) * within(abs(mod(f.x, 0.58) - 0.29), -1.0, 0.13, px) * smoothstep(0.35, 0.08, px) * 0.8);
      float rail = within(abs(o - 0.76), -1.0, 0.045, px) * min(1.0, 0.07 / max(px, 0.07) + 0.10); c = mix(c, vec3(0.24, 0.20, 0.17), rail);
      c = soaked(c, 0.62);
      // What the engine's lamp lights before it
      float ahead = f.x - head, beam = uNight * smoothstep(0.0, 9.0, ahead) * exp(-max(ahead, 0.0) / 55.0) * exp(-o * o / (5.0 + 0.10 * max(ahead, 0.0)));
      // The tops of the rails are bright: they carry the sky's light a long way.
      vec3 v = normalize(ray), r = reflect(v, vec3(0.0, 1.0, 0.0)); vec3 shine = skyColor(vec3(r.x, abs(r.y), r.z)) * rail * (0.10 + 0.6 * pow(1.0 - max(-v.y, 0.0), 3.0)) + rail * vec3(1.0, 0.92, 0.79) * 1.2 * pow(max(dot(r, SUN), 0.0), 60.0) * (1.0 - murk(w.y));
      gl_FragColor = vec4(air(lit(c, normalize(m), 1.0) + shine, ray, cameraPosition.y) + veil(c * vec3(1.0, 0.90, 0.70) * beam * (2.2 + 5.0 * rail), ray, cameraPosition.y) - veil(vec3(0.0), ray, cameraPosition.y), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** One wagon: a body of eight sides that is a tank, a box or an open hopper, on two bogies. `position` is the box, `round` the tank. */
function wagon() {
  const p: number[] = [], t: number[] = [], m: number[] = [], k: number[] = [];
  const quad = (a: number[][], b: number[][], na: number[], nb: number[], part: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...a[i]); t.push(...b[i]); m.push(...na); k.push(part, ...nb); } };
  const box = [[1, -0.5], [1, 0.3], [1, 1], [0.3, 1], [-0.3, 1], [-1, 1], [-1, 0.3], [-1, -0.5]], round = box.map((_, i) => { const a = (i - 1.5) * Math.PI / 4; return [Math.cos(a) * 1.0, 0.27 + Math.sin(a) * 0.73]; });
  const at = ([z, y]: number[], e: number) => [e * 0.5, 0.36 + (y + 0.5) * 0.427, z * 0.5];
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, n = (q: number[][]) => { const z = q[j][1] - q[i][1], y = q[i][0] - q[j][0], l = Math.hypot(z, y); return [0, y / l, z / l]; }; quad([at(box[i], -1), at(box[i], 1), at(box[j], 1), at(box[j], -1)], [at(round[i], -1), at(round[i], 1), at(round[j], 1), at(round[j], -1)], n(box), n(round), 0); }
  for (const e of [1, -1]) for (let i = 1; i < 7; i++) for (const q of [0, i, i + 1]) { p.push(...at(box[q], e)); t.push(...at(round[q], e)); m.push(e, 0, 0); k.push(1, e, 0, 0); }
  // Frame and wheels, a dark mass below
  for (const [x0, x1, y0, y1, z] of [[-0.5, 0.5, 0.24, 0.36, 0.42], [-0.42, -0.24, 0, 0.25, 0.34], [0.24, 0.42, 0, 0.25, 0.34]]) for (const s of [1, -1]) { const q = [[x0, y0, s * z], [x1, y0, s * z], [x1, y1, s * z], [x0, y1, s * z]]; quad(q, q, [0, 0, s], [0, 0, s], 2); }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('round', new BufferAttribute(new Float32Array(t), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(m), 3)); g.setAttribute('part', new BufferAttribute(new Float32Array(k), 4));
  return g;
}

const rolling = () => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...WEATHER, ...overcast() },
  vertexShader: `${DULL} attribute vec4 at, size, part; attribute vec3 round; varying vec3 w, m, q; flat varying vec3 s; flat varying vec2 k;
    void main(){
      bool tank = size.w > 0.5 && size.w < 1.5; vec3 p = (tank ? round : position) * size.xyz, n = tank ? part.yzw : normal; q = p; s = size.xyz; k = vec2(part.x, size.w);
      float a = cos(at.w), b = sin(at.w); w = at.xyz + vec3(a * p.x + b * p.z, p.y, -b * p.x + a * p.z); m = vec3(a * n.x + b * n.z, n.y, -b * n.x + a * n.z); dull = overcast(w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`,
  fragmentShader: `varying vec3 w, m, q; flat varying vec3 s; flat varying vec2 k;
    ${AIR}${WALLS}
    void main(){
      vec3 ray = w - cameraPosition, n = normalize(m); if (dot(n, ray) > 0.0) n = -n; float px = 0.5 * max(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))), own = fract(k.y), sort = floor(k.y); vec3 glow = vec3(0.0);
      // 1 a tank, 2 a covered wagon, 3 an open one, 4 the engine
      vec3 c = sort < 1.5 ? (own < 0.5 ? vec3(0.055, 0.055, 0.06) : vec3(0.36, 0.33, 0.28)) : sort < 2.5 ? (own < 0.6 ? vec3(0.15, 0.055, 0.036) : vec3(0.045, 0.085, 0.055)) : sort < 3.5 ? vec3(0.21, 0.125, 0.085) : vec3(0.03, 0.10, 0.065);
      if (k.x < 1.5) {
        c *= 0.82 + 0.30 * puffs(vec2(q.x * 0.5, q.y * 0.9) + own * 70.0);
        if (sort > 1.5 && sort < 3.5) c *= 1.0 - 0.35 * within(abs(mod(q.x + 20.0, 1.55) - 0.77), -1.0, 0.09, px) * step(k.x, 0.5);
        if (sort < 1.5) c = mix(c, c * 0.45, within(abs(q.x), 0.35, 0.55, px));
        if (sort > 2.5 && sort < 3.5 && n.y > 0.7) c = mix(vec3(0.05, 0.048, 0.045), vec3(0.24, 0.20, 0.14), step(0.5, own)) * (0.6 + 0.8 * puffs(q.xz * 1.3)); // coal or sand, heaped
        if (sort > 3.5) {
          c = mix(c, vec3(0.62, 0.50, 0.12), within(q.y, 2.0, 2.3, px)); float cab = within(abs(abs(q.x) - s.x * 0.5 + 1.1), -1.0, 0.55, px) * within(q.y, 2.75, 3.5, px) * step(abs(n.y), 0.5); c = mix(c, vec3(0.04, 0.05, 0.06), cab);
          if (k.x > 0.5) { float pane = within(q.y, 2.75, 3.5, px) * within(abs(q.z), 0.08, 1.2, px); c = mix(c, vec3(0.04, 0.05, 0.06), pane); float lamp = within(length(vec2(q.z, q.y - 3.85)), -1.0, 0.22, px) + within(length(vec2(abs(q.z) - 1.1, q.y - 1.8)), -1.0, 0.16, px); c = mix(c, vec3(0.7), lamp); glow = vec3(2.6, 2.4, 1.9) * lamp * step(0.0, q.x) * max(0.25, uNight); }
        }
      } else c = vec3(0.045, 0.042, 0.040);
      c = soaked(c, 0.7);
      gl_FragColor = vec4(air(lit(c, n, k.x > 1.5 ? 0.5 : 1.0) + film(ray, n, 0.4), ray, cameraPosition.y) + veil(glow, ray, cameraPosition.y), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** The line with one long goods train on it, 50 km/h, which comes from one end, leaves at the other and some while later comes again */
export function createRail(townAt: (x: number, z: number) => number) {
  const group = new Group(), head = { value: 0 }, line = new Mesh(bank(townAt), gravel(head)), sides = new Mesh(verge(townAt), earth()), g = wagon(), many = WAGONS.length, at = new InstancedBufferAttribute(new Float32Array(many * 4), 4), size = new InstancedBufferAttribute(new Float32Array(many * 4), 4), train = new Mesh(g, rolling());
  line.renderOrder = 0.4; sides.renderOrder = 0.3; line.geometry.computeBoundingSphere();
  g.setAttribute('at', at); g.setAttribute('size', size); g.instanceCount = 0; train.frustumCulled = false;
  // The engine's lamp from afar, seen by whoever is before it
  const star = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3)), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...WEATHER, way: { value: new Vector3() } },
    vertexShader: `uniform vec3 way; varying float much; varying vec3 w; void main(){ w = position; vec3 to = cameraPosition - w; float d = length(to); much = smoothstep(-0.05, 0.5, dot(to / d, way)); vec4 p = projectionMatrix * viewMatrix * vec4(w, 1.0); gl_Position = p; gl_PointSize = much > 0.0 ? clamp(7000.0 / d, 12.0, 70.0) : 0.0; }`,
    fragmentShader: `varying float much; varying vec3 w; ${AIR} void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; vec3 ray = w - cameraPosition, c = vec3(1.0, 0.93, 0.76) * (exp(-r * r * 12.0) * 3.0 + 0.3 * exp(-r * 4.0)) * max(1.0 - r, 0.0) * much; gl_FragColor = vec4(max(veil(c, ray, cameraPosition.y) - veil(vec3(0.0), ray, cameraPosition.y), 0.0), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  star.frustumCulled = false; star.renderOrder = 3;
  const middle = RAIL.at(RAIL.length / 2);
  return {
    group: group.add(sides, line, train, star), head,
    update(eye: Vector3, time: number) {
      const far = Math.hypot(eye.x - middle.x, eye.z - middle.z); line.visible = far < 17_000; sides.visible = far < 11_000; head.value = headAt(time);
      let s = headAt(time), n = 0;
      if (far < 12_000) for (const c of WAGONS) {
        s -= c.long / 2 + 0.6; const mid = s; s -= c.long / 2 + 0.6; if (mid < 8 || mid > RAIL.length - 8) continue;
        // It rests on its two bogies, so that it follows the bend.
        const a = RAIL.at(mid + 4), b = RAIL.at(mid - 4), h = heightAt(mid);
        at.setXYZW(n, (a.x + b.x) / 2, h + 0.15, (a.z + b.z) / 2, Math.atan2(b.z - a.z, a.x - b.x)); size.setXYZW(n++, c.long, c.high, c.wide, c.sort);
      }
      const lit = head.value > 20 && head.value < RAIL.length - 8; star.visible = far < 12_000 && lit && WEATHER.uNight.value > 0;
      if (star.visible) { const p = RAIL.at(head.value + 0.4), q = star.geometry.getAttribute('position') as BufferAttribute; q.setXYZ(0, p.x, heightAt(head.value) + 4.0, p.z); q.needsUpdate = true; (star.material as ShaderMaterial).uniforms.way.value.set(Math.cos(p.turn), 0, -Math.sin(p.turn)); }
      g.instanceCount = n; train.visible = n > 0; at.needsUpdate = size.needsUpdate = true;
    },
  };
}
