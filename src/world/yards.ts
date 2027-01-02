import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Vector3 } from 'three';
import { drawnHeight, groundHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import town from './town.json';
import { overcast } from './sky';
import { BLOCK, DULL, LANES, WALLS, heading, local, world } from './village';

type P3 = [number, number, number];
/** What a surface is: painted or wooden, leaves with a ragged edge, straw, something dyed in a colour of its own, something white with a little of it */
const PLAIN = 0, LEAF = 1, STRAW = 2, DYED = 3, WASHED = 4;

/** Small things out of flat faces. A corner is a share of the thing's own size plus metres, so that a pipe of any length stays as thick. */
class Shape {
  private p: number[] = []; private o: number[] = []; private t: number[] = [];
  quad(q: P3[], tint: P3, kind = PLAIN, off: P3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]) { for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...q[i]); this.o.push(...off[i]); this.t.push(...tint, kind); } return this; }
  /** A box whose ends may have a size of their own; `floor`: with an underside */
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: P3, kind = PLAIN, floor = false, taper = 1) {
    const at = (a: number, b: number, c: number): P3 => [x + a * w / 2 * (b ? taper : 1), y + b * h, z + c * d / 2 * (b ? taper : 1)];
    for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.quad(a ? [at(a, 0, a), at(a, 0, -a), at(a, 1, -a), at(a, 1, a)] : [at(-c, 0, c), at(c, 0, c), at(c, 1, c), at(-c, 1, c)], tint, kind);
    this.quad([at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], tint, kind);
    if (floor) this.quad([at(-1, 0, 1), at(1, 0, 1), at(1, 0, -1), at(-1, 0, -1)], tint, kind);
    return this;
  }
  /** An upright round body through (radius along x, radius along z, height) */
  round(x: number, z: number, rings: [number, number, number][], tint: P3 | P3[], kind = PLAIN, sides = 7) {
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < sides; i++) {
      const c = (q: number, k: number): P3 => { const a = (q + 0.3) / sides * Math.PI * 2, [u, v, y] = rings[k]; return [x + Math.cos(a) * u, y, z + Math.sin(a) * v]; };
      this.quad([c(i, r), c(i + 1, r), c(i + 1, r + 1), c(i, r + 1)], Array.isArray(tint[0]) ? (tint as P3[])[r] : tint as P3, kind);
    }
    return this;
  }
  /** A thin square rod from one point to another, given as shares and metres */
  rod(a: P3, b: P3, oa: P3, ob: P3, r: number, tint: P3) {
    const up = Math.abs(b[1] - a[1]) + Math.abs(ob[1] - oa[1]) > Math.abs(b[0] - a[0]) + Math.abs(ob[0] - oa[0]), k = (o: P3, s: number, t: number): P3 => up ? [o[0] + s * r, o[1], o[2] + t * r] : [o[0], o[1] + s * r, o[2] + t * r];
    for (const [s, t] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { const [s2, t2] = [t, -s]; this.quad([a, a, b, b], tint, PLAIN, [k(oa, s, t), k(oa, s2, t2), k(ob, s2, t2), k(ob, s, t)]); }
    return this;
  }
  geometry() {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('off', new BufferAttribute(new Float32Array(this.o), 3)); g.setAttribute('tint', new BufferAttribute(new Float32Array(this.t), 4));
    return g;
  }
}

const wood: P3 = [0.20, 0.13, 0.075], clay: P3 = [0.40, 0.30, 0.20], concrete: P3 = [0.40, 0.39, 0.36], gas: P3 = [0.44, 0.31, 0.065], skin: P3 = [0.42, 0.25, 0.16], O: P3 = [0, 0, 0];

/** The low square platform with a rail that families sit and sleep on, quilts spread over it */
const seat = () => {
  const s = new Shape();
  for (const x of [-1.1, 1.1]) for (const z of [-1.1, 1.1]) s.box(x, 0, z, 0.12, 0.45, 0.12, wood);
  s.box(0, 0.45, 0, 2.4, 0.1, 2.4, wood).box(0, 0.55, -0.9, 2.2, 0.09, 0.5, [1, 1, 1], DYED).box(-0.85, 0.55, 0.1, 0.5, 0.09, 1.4, [1, 1, 1], DYED).box(0.85, 0.55, 0.1, 0.5, 0.09, 1.4, [1, 1, 1], DYED).box(0.1, 0.55, 0.15, 0.8, 0.22, 0.8, [0.42, 0.36, 0.26], WASHED);
  s.box(0, 0.55, -1.16, 2.4, 0.42, 0.05, wood).box(-1.16, 0.55, 0, 0.05, 0.42, 2.4, wood).box(1.16, 0.55, 0, 0.05, 0.42, 2.4, wood);
  return s.geometry();
};
/** A line with washing between two posts */
const washing = () => {
  const s = new Shape();
  for (const x of [-3.1, 3.1]) s.box(x, 0, 0, 0.09, 2.1, 0.09, [0.22, 0.24, 0.26]);
  const hung = [[-2.6, 0.95, 1.25, 0], [-1.5, 1.0, 0.75, 1], [-0.35, 1.5, 1.45, 0], [1.25, 0.7, 0.95, 1], [2.05, 0.8, 0.6, 1]];
  for (const [x, w, h, dyed] of hung) s.quad([[x, 1.95 - h, 0.12], [x + w, 1.95 - h, -0.06], [x + w, 1.95, 0], [x, 1.95, 0]], dyed ? [1, 1, 1] : [0.62, 0.62, 0.60], dyed ? DYED : WASHED);
  return s.rod([-3.1, 1.96, 0], [3.1, 1.96, 0], O, O, 0.012, [0.3, 0.3, 0.3]).geometry();
};
/** Hay for the winter, heaped and trodden */
const hay = () => new Shape().round(0, 0, [[2.0, 1.3, 0], [2.15, 1.45, 0.7], [1.75, 1.15, 1.5], [0.9, 0.5, 2.1], [0, 0, 2.25]], [0.36, 0.28, 0.13], STRAW, 9).geometry();
/** The clay oven for bread, sawn wood piled beside it, a barrel for water */
const oven = () => {
  const s = new Shape().box(-1.1, 0, 0, 1.25, 0.55, 1.25, clay).round(-1.1, 0, [[0.52, 0.52, 0.55], [0.56, 0.56, 0.85], [0.36, 0.36, 1.2], [0.24, 0.24, 1.22], [0.2, 0.2, 0.95]], [clay, clay, [0.16, 0.12, 0.09], [0.02, 0.018, 0.016]]);
  s.box(0.45, 0, 0.1, 1.3, 0.75, 0.8, [0.27, 0.19, 0.11], STRAW).box(0.5, 0.75, 0.05, 1.0, 0.25, 0.7, [0.24, 0.16, 0.09], STRAW);
  return s.round(1.5, -0.2, [[0.29, 0.29, 0], [0.29, 0.29, 0.88], [0, 0, 0.84]], [[0.07, 0.15, 0.24], [0.03, 0.04, 0.05]]).geometry();
};
/** Someone about the yard, in a long dress or a shirt as their dye has it */
const person = () => {
  const s = new Shape().round(0, 0, [[0.13, 0.17, 0.03], [0.15, 0.2, 0.55], [0.12, 0.17, 0.95]], [0.085, 0.085, 0.10], PLAIN, 6).round(0, 0, [[0.17, 0.22, 0.72], [0.12, 0.17, 1.05], [0.14, 0.22, 1.36], [0.06, 0.08, 1.48]], [1, 1, 1], DYED, 6);
  for (const z of [-0.26, 0.26]) s.box(0.04, 0.82, z, 0.1, 0.58, 0.09, [1, 1, 1], DYED).box(0.08, 0.72, z, 0.07, 0.12, 0.07, skin);
  return s.round(0, 0, [[0.06, 0.06, 1.44], [0.1, 0.085, 1.58], [0.11, 0.09, 1.68], [0, 0, 1.78]], [skin, skin, [0.05, 0.04, 0.035]], PLAIN, 6).geometry();
};
/** A ridge of earth with vegetables, as long and high as its garden has it */
const bed = () => new Shape().quad([[-0.5, 0, 0.55], [0.5, 0, 0.55], [0.5, 1, 0.1], [-0.5, 1, 0.1]], [0.072, 0.100, 0.036], LEAF).quad([[0.5, 0, -0.55], [-0.5, 0, -0.55], [-0.5, 1, -0.1], [0.5, 1, -0.1]], [0.072, 0.100, 0.036], LEAF).quad([[-0.5, 1, 0.1], [0.5, 1, 0.1], [0.5, 1, -0.1], [-0.5, 1, -0.1]], [0.092, 0.122, 0.044], LEAF).geometry();
/** The yellow gas pipe along the street, on posts: every village here has it in front of its walls, and it climbs over the gates. */
const pipe = () => new Shape().rod([-0.5, 1, 0], [0.5, 1, 0], [-0.045, 0, 0], [0.045, 0, 0], 0.045, gas).rod([-0.5, 0, 0], [-0.5, 1, 0], [0, -0.5, 0], O, 0.04, gas).geometry();
/** A concrete post with its lamp on an arm; the lamps of the night hang at the same places */
const post = () => new Shape().box(0, -0.5, 0, 0.26, 8.7, 0.22, concrete, PLAIN, false, 0.55).rod([0, 7.0, 0], [0, 7.25, 0], [0, 0, 0.05], [0, 0, 0.05], 0.03, concrete).box(0, 7.7, 0, 0.12, 0.1, 1.5, [0.24, 0.20, 0.16]).box(0, 7.0, 0, 0.3, 0.14, 0.5, [0.45, 0.45, 0.44], PLAIN, true).geometry();
/** The tall post of the main street, which holds its lamp over the middle of the road */
const mast = () => new Shape().box(0, -0.5, 0, 0.24, 9.5, 0.24, [0.30, 0.31, 0.32], PLAIN, false, 0.5).rod([0, 8.9, 0], [-4.8, 9.25, 0], O, O, 0.045, [0.30, 0.31, 0.32]).box(-5.0, 9.1, 0, 0.7, 0.14, 0.26, [0.45, 0.45, 0.44], PLAIN, true).geometry();
/** Two wires hanging to the next post: thin ribbons that never get thinner than part of a pixel */
const wires = () => {
  const s = new Shape(), n = 5;
  for (const z of [-0.65, 0.65]) for (let i = 0; i < n; i++) s.quad([[i / n, -1, z], [(i + 1) / n, -1, z], [(i + 1) / n, 1, z], [i / n, 1, z]], [0.05, 0.05, 0.055]);
  return s.geometry();
};
/** A brick chimney with its cap, and the dish that looks for its satellite in the south-west */
const chimney = () => new Shape().box(0, -0.9, 0, 0.5, 1.6, 0.5, [0.33, 0.17, 0.11]).box(0, 0.7, 0, 0.62, 0.1, 0.62, concrete).geometry();

/** A ribbon that stands towards the eye: along it and across it */
const STEPS = 7;
const plume = () => {
  const g = new InstancedBufferGeometry(), p: number[] = [];
  for (let i = 0; i < STEPS; i++) for (const [a, b] of [[0, -1], [0, 1], [1, 1], [0, -1], [1, 1], [1, -1]]) p.push((i + a) / STEPS, b, 0);
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g;
};
/** Smoke of a stove: thin and quick above the chimney, then it bends over with the wind, widens and is gone. */
function haze(far: number, share: { value: number }, time: { value: number }) {
  return new ShaderMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, uniforms: { ...WEATHER, share, time },
    vertexShader: `attribute vec4 at, size; uniform float share, time, uDawn, uRain, uNight, uFog; varying vec3 w; varying vec2 u; flat varying float own; varying float fade;
      vec3 path(float t){ float sway = sin(time * 0.35 + own * 40.0 - t * 5.0) * 1.4 * t; return at.xyz + vec3(0.0, 0.75 + 9.0 * pow(t, 0.62), 0.0) + vec3(0.8, 0.0, 0.6) * (4.0 + 14.0 * own) * 1.6 * t * t + vec3(-0.6, 0.0, 0.8) * sway; }
      void main(){
        own = at.w; u = position.xy; float t = position.x, away = distance(cameraPosition, at.xyz);
        // Breakfast is cooked at dawn; in the warm middle of the day hardly a stove burns.
        float lit = mix(0.06, 0.72, max(uDawn, max(0.7 * uRain, max(0.5 * uNight, 0.8 * uFog))));
        fade = smoothstep(1.0, 0.7, away / (${far.toFixed(1)} * share)) * smoothstep(4.0, 14.0, away);
        if (fract(own * 7.31) > lit || fade <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 p = path(t), way = path(t + 0.05) - p, side = normalize(cross(way, p - cameraPosition));
        w = p + side * position.y * (0.22 + 2.6 * pow(t, 0.75)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 w; varying vec2 u; flat varying float own; varying float fade; uniform float time;
      ${AIR}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 4375.85); }
      float puffs(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      void main(){
        vec2 q = vec2(pow(u.x, 0.62) * 7.0 - time * 0.9, u.y * 0.9 + own * 50.0); float curl = 0.6 * puffs(q) + 0.4 * puffs(q * 2.3 + 7.0), edge = 1.0 - abs(u.y);
        float a = smoothstep(0.0, 0.55, edge - 0.55 * (1.0 - curl) * smoothstep(0.0, 0.3, u.x)) * mix(0.85, 0.42, smoothstep(0.0, 0.6, u.x)) * smoothstep(1.0, 0.45, u.x) * (0.5 + curl);
        vec3 ray = w - cameraPosition; float through = pow(max(dot(normalize(ray), SUN), 0.0), 6.0) * (1.0 - murk(w.y));
        gl_FragColor = vec4(air(vec3(0.66, 0.69, 0.74) * (1.0 + 1.2 * through), ray, cameraPosition.y), a * fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** `at`: where, and a number of its own. `size`: along, high, across, and the turn about the vertical (for wires: the way to the next post) */
function material(wire: boolean, far: number, share: { value: number }) {
  return new ShaderMaterial({
    side: DoubleSide, uniforms: { ...WEATHER, ...overcast(), share },
    vertexShader: `${DULL} uniform float share; attribute vec4 at, size, tint; attribute vec3 off; varying vec3 w, q; flat varying vec4 dye; flat varying float own;
      void main(){
        own = at.w; dull = overcast(at.xyz); dye = tint; q = position * size.xyz;
        float away = distance(cameraPosition, at.xyz), up = smoothstep(${far.toFixed(1)} * share, ${(far * 0.82).toFixed(1)} * share, away);
        ${wire ? `vec2 side = normalize(vec2(-size.z, size.x)); float t = position.x, thick = max(0.011, 0.00042 * away) * up;
        w = at.xyz + size.xyz * t + vec3(side.x * position.z, -3.2 * t * (1.0 - t) + position.y * thick, side.y * position.z); q = vec3(0.0);` : `float c = cos(size.w), s = sin(size.w); vec3 p = (q + off) * vec3(1.0, up, 1.0); w = at.xyz + vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);`}
        gl_Position = up <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 w, q; flat varying vec4 dye; flat varying float own;
      ${AIR}${WALLS}
      void main(){
        vec3 ray = w - cameraPosition, n = normalize(cross(dFdx(ray), dFdy(ray))); if (dot(n, ray) > 0.0) n = -n;
        vec3 c = dye.rgb;
        ${wire ? 'n = vec3(0.0, 1.0, 0.0);' : `float px = max(length(dFdx(q)), length(dFdy(q)));
        if (dye.a > 0.5 && dye.a < 1.5) {
          // Each garden has its own green; the plants of a row stand apart from one another
          float leaf = mix(0.5, puffs(vec2(q.x * 2.3, q.z * 3.0 + q.y * 2.0) + own * 60.0), smoothstep(0.8, 0.15, px)) * 0.6 + mix(0.5, puffs(vec2(q.x * 7.0, q.z * 8.0 + q.y * 5.0) + own * 31.0), smoothstep(0.3, 0.07, px)) * 0.4;
          if (leaf < 0.16 + 0.24 * smoothstep(0.55, 0.0, abs(q.z)) + 0.30 * smoothstep(0.45, 1.1, q.y)) discard;
          c = c * mix(vec3(0.45), vec3(1.45), leaf) * mix(vec3(0.85, 1.0, 0.8), vec3(1.35, 1.12, 1.0), fract(own * 7.7)); n = normalize(n + vec3(0.0, 0.8, 0.0));
        } else if (dye.a > 1.5 && dye.a < 2.5) { c *= 0.50 + 0.55 * mix(0.5, puffs(vec2(q.x * 9.0 + q.z * 9.0, q.y * 14.0) + own * 9.0), smoothstep(0.3, 0.05, px)) + 0.45 * puffs(vec2(q.x * 2.1 - q.z * 1.7, q.y * 2.6) + own * 5.0) + 0.12 * (own - 0.5); n = normalize(n + vec3(0.0, 0.7, 0.0)); }
        else if (dye.a > 2.5 && dye.a < 4.5) {
          // Strong dyes: red, blue, green, violet, ochre; on white cloth only a breath of them
          float h = fract(own * 17.3 + floor(q.x * 0.9 + 3.0) * 0.37); vec3 k = 0.5 + 0.5 * cos(6.2831 * (h + vec3(0.0, 0.33, 0.67)));
          c *= dye.a > 3.5 ? mix(vec3(1.0), k, 0.14) : mix(vec3(0.05), vec3(0.34, 0.23, 0.25), k * k * 0.8 + 0.1) * (0.5 + 0.7 * fract(own * 5.1 + h * 3.0));
        }`}
        gl_FragColor = vec4(air(lit(soaked(c, 0.68), n, 1.0), ray, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Kinds: 0 to 5 as in `things` of town.json (seat, washing, hay, oven, person, bed), then those that are put up here */
const WASHING = 1, PERSON = 4, BED = 5, PIPE = 6, POST = 7, WIRES = 8, CHIMNEY = 9, MAST = 10, SMOKE = 11;
const MADE: [() => InstancedBufferGeometry, number, number][] = [[seat, 170, 250], [washing, 190, 200], [hay, 230, 200], [oven, 160, 250], [person, 140, 300], [bed, 210, 2400], [pipe, 200, 1000], [post, 420, 420], [wires, 240, 300], [chimney, 300, 900], [mast, 420, 160], [plume, 640, 420]];

/** What lives in the yards and streets of a village close by: each block is laid out once, and every forty metres of flight those in reach are gathered anew. */
export function yards(townAt: (x: number, z: number) => number) {
  /** How much of its reach everything keeps: less from higher up, where small things are only specks, and less on a weak phone */
  const share = { value: 1 }, time = { value: 0 }, sets = MADE.map(([make, far, most], kind) => {
    const g = make(), at = new InstancedBufferAttribute(new Float32Array(most * 4), 4), size = new InstancedBufferAttribute(new Float32Array(most * 4), 4), mesh = new Mesh(g, kind === SMOKE ? haze(far, share, time) : material(kind === WIRES, far, share)); if (kind === SMOKE) mesh.renderOrder = 6;
    g.setAttribute('at', at); g.setAttribute('size', size); g.instanceCount = 0; mesh.frustumCulled = false; mesh.visible = false;
    return { g, at, size, mesh, far, most };
  });
  const own = (x: number, z: number) => { const s = Math.sin(x * 12.99 + z * 78.23) * 43758.55; return s - Math.floor(s); }, known = new Map<number, number[]>();
  /** One block as rows of nine: kind, where, a number of its own, size and turn */
  const block = (i: number, j: number) => {
    const o: number[] = [], U = i * BLOCK, V = j * BLOCK, lived = (x: number, z: number) => townAt(x, z) >= 0.3;
    const put = (kind: number, u: number, v: number, turn: number, w = 1, h = 1, d = 1, y = 0, stove = false) => { const [x, z] = world(U + u, V + v); o.push(kind, x, drawnHeight(x, z) + y, z, own(x, z), w, h, d, turn + heading(U + u, V + v)); if (stove) put(SMOKE, u, v, 0, 1, 1, 1, y); };
    const [mx, mz] = world(U + BLOCK / 2, V + BLOCK / 2); if (![[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90]].some(([a, b]) => townAt(mx + a, mz + b) > 0.1)) return o;
    const t = town.things, y = town.yards;
    // A yard is there as a whole or not at all, like its walls: what stands in it goes by the same middle.
    const there = (k: number) => { const [x, z] = world(U + y[k] + y[k + 2] / 2, V + y[k + 1] + y[k + 3] / 2); return townAt(x, z) >= 0.28; };
    for (let k = 0; k < t.length; k += 6) {
      const [kind, u, v, turn, w, d] = t.slice(k, k + 6);
      if (!there(YARD[k / 6])) continue;
      if (kind !== BED) { put(kind, u, v, turn); continue; }
      // Rows as they are painted, 1.5 m apart; maize and tomatoes stand higher than onions.
      const high = [0.3, 0.45, 0.38, 0.95, 0.55][k / 6 % 5];
      const [x0, z0] = world(U + u, V + v - d / 2), [x1, z1] = world(U + u, V + v + d / 2), h0 = drawnHeight(x0, z0), h1 = drawnHeight(x1, z1), turned = heading(U + u, V + v);
      for (let q = 0.5; q < d; q += 1.5) { const e = q / d, x = x0 + (x1 - x0) * e, z = z0 + (z1 - z0) * e; o.push(BED, x, h0 + (h1 - h0) * e, z, own(x, z), w, high, high > 0.8 ? 0.6 : 1, turned); }
    }
    for (let k = 0; k < y.length; k += 5) {
      if (!there(k)) continue;
      const [u, v, w, d, face] = y.slice(k, k + 5), line = face < 0 ? v - 0.45 : v + d + 0.45, [x, z] = world(U + u + w / 2, V + v + d / 2), gate = 3.8, a = Math.max(0.5, w / 2 + (((own(x, z) * 23) % 1) - 0.5) * (w - 5) - gate / 2), c = w - a - gate; // over the same gate as fenceMaterial paints
      if (c < 0.3) { put(PIPE, u + w / 2, line, 0, w, 4.3); continue; }
      put(PIPE, u + a / 2, line, 0, a, 2.75); put(PIPE, u + a + gate / 2, line, 0, gate, 4.3); put(PIPE, u + a + gate + c / 2, line, 0, c, 2.75);
    }
    const h = town.houses;
    for (let k = 0; k < h.length; k += 6) if (h[k + 3] > 5 && own(k, 3) < 0.65 && lived(...world(U + h[k], V + h[k + 1]))) put(CHIMNEY, h[k] + (own(k, 5) - 0.5) * h[k + 2] * 0.4, h[k + 1] + 0.5, 0, 1, 1, 1, h[k + 4] - 0.1, own(k, 7) < 0.5);
    // A lamp post every 64 m, one without a lamp between each two, and wires from post to post
    for (const lane of LANES) for (let u = 0; u < BLOCK; u += 32) {
      const [x, z] = world(U + u, V + lane + 3.6), [x1, z1] = world(U + u + 32, V + lane + 3.6);
      if (!lived(x, z) || (!u && !lane)) continue;
      put(POST, u, lane + 3.6, 0);
      if (lived(x1, z1)) { const h0 = drawnHeight(x, z), h1 = drawnHeight(x1, z1); o.push(WIRES, x, h0 + 7.8, z, 0, x1 - x, h1 - h0, z1 - z, 0); }
    }
    for (let v = 16; v < BLOCK; v += 32) if (lived(...world(U, V + v))) put(MAST, 5, v, 0);
    return o;
  };
  let lx = NaN, lz = NaN;
  return {
    meshes: sets.map((s) => s.mesh),
    /** `thrift`: 1, or more on a weak phone */
    update(eye: Vector3, thrift = 1, now = 0) {
      time.value = now % 3600;
      const high = eye.y - groundHeight(eye.x, eye.z), on = high < HIGH; share.value = Math.min(1, Math.sqrt((HIGH * 1.1 - high) / (HIGH * 0.6))) / Math.sqrt(thrift);
      // In rain and at night people are indoors, and the washing with them.
      const out = WEATHER.uRain.value < 0.5 && WEATHER.uNight.value < 0.5;
      sets.forEach((s, k) => { s.mesh.visible = on && s.g.instanceCount > 0 && (out || (k !== PERSON && k !== WASHING)); });
      if (!on) { lx = NaN; return; }
      const [u, v] = local(eye.x, eye.z), ci = Math.round(u / BLOCK), cj = Math.round(v / BLOCK);
      // One block a frame is laid out, the nearest first
      let made = 0; const near: number[][] = [];
      for (const [i, j] of AROUND) {
        const id = (ci + i) * 10_000 + cj + j; let b = known.get(id);
        if (!b) { if (made) continue; made++; known.set(id, b = block(ci + i, cj + j)); if (b.length) lx = NaN; }
        near.push(b);
      }
      if (Math.hypot(eye.x - lx, eye.z - lz) < 40) return;
      lx = eye.x; lz = eye.z;
      if (known.size > 90) known.clear();
      const n = sets.map(() => 0);
      for (const b of near) for (let k = 0; k < b.length; k += 9) {
        const s = sets[b[k]], c = n[b[k]];
        if (c >= s.most || (b[k + 1] - eye.x) ** 2 + (b[k + 3] - eye.z) ** 2 > (s.far * share.value + 40) ** 2) continue;
        for (let e = 0; e < 4; e++) { s.at.array[c * 4 + e] = b[k + 1 + e]; s.size.array[c * 4 + e] = b[k + 5 + e]; }
        n[b[k]]++;
      }
      sets.forEach((s, k) => { s.g.instanceCount = n[k]; for (const a of [s.at, s.size]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * 4); a.needsUpdate = true; } });
    },
  };
}
/** In which yard each of the things stands */
const YARD = Array.from({ length: town.things.length / 6 }, (_, i) => { const [u, v] = [town.things[i * 6 + 1], town.things[i * 6 + 2]], y = town.yards; for (let k = 0; k < y.length; k += 5) if (u >= y[k] && u <= y[k] + y[k + 2] && v >= y[k + 1] && v <= y[k + 1] + y[k + 3]) return k; return 0; });
/** The blocks round the viewer, the nearest first */
/** Seen from higher up nobody misses them */
const HIGH = 260, AROUND: [number, number][] = [];
for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) AROUND.push([i, j]);
AROUND.sort((a, b) => Math.hypot(a[0] + 0.5, a[1] + 0.5) - Math.hypot(b[0] + 0.5, b[1] + 0.5));
