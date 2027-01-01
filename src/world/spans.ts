import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshLambertMaterial, ShaderMaterial, type Vector3 } from 'three';
import { RIVERS } from '../sim/rivers';
import { drawnHeight, groundHeight } from '../sim/terrain-height';
import { WEATHER, withAir } from './air';
import { Builder, M } from './solid';
import { BLOCK, LANES, local, world } from './village';

type P3 = [number, number, number];
/** One bridge: on which line across the land, and where along it the two feet stand */
export interface Span { v: number; from: number; to: number }
const FIELD = 320 * 8, TOWN = BLOCK * 4, RAMP = 26, HIGH = 3.4, WIDE = 8.4;

/** Where the tracks of the fields and the main streets of the towns come to a river. `wet`: is this spot in the bed or close to it */
export function crossings(townAt: (x: number, z: number) => number, wet: (x: number, z: number) => boolean): Span[] {
  const found: Span[] = [];
  for (const [, , ...p] of RIVERS) for (let k = 0; k + 3 < p.length; k += 2) {
    const [u0, v0] = local(p[k], p[k + 1]), [u1, v1] = local(p[k + 2], p[k + 3]);
    for (const [every, off, town] of [[FIELD, 0, false], [TOWN, LANES[0] + 3.6, true]] as const) {
      const v = Math.ceil((Math.min(v0, v1) - off) / every) * every + off;
      if (v > Math.max(v0, v1) || v0 === v1) continue;
      const u = u0 + (u1 - u0) * (v - v0) / (v1 - v0), bank = (way: number) => { let d = 0; while (d < 160 && wet(...world(u + way * d, v))) d += 4; return d; };
      const a = bank(-1), b = bank(1), from = u - a - RAMP, to = u + b + RAMP;
      if (a >= 160 || b >= 160 || a + b < 30 || found.some((f) => Math.abs(f.v - v) < 600 && Math.abs(f.from - from) < 900)) continue;
      const lived = Math.min(townAt(...world(from, v)), townAt(...world(to, v))); // streets lead to a bridge in the town, tracks to one in the fields
      if (town ? lived < 0.3 : Math.max(townAt(...world(from, v)), townAt(...world(to, v))) > 0.2) continue;
      const g0 = groundHeight(...world(from, v)), g1 = groundHeight(...world(to, v)); let clear = Math.abs(g1 - g0) < 7;
      for (let t = from + RAMP; t <= to - RAMP; t += 10) if (groundHeight(...world(t, v)) > g0 + (g1 - g0) * (t - from) / (to - from) + HIGH - 1.6) clear = false;
      if (clear) found.push({ v, from, to });
    }
  }
  return found;
}

/** Where a span lies: its feet on the map, its middle, which way it looks and how high the road is, `t` metres from the middle */
function lie({ v, from, to }: Span) {
  const [x0, z0] = world(from, v), [x1, z1] = world(to, v), half = Math.hypot(x1 - x0, z1 - z0) / 2, g0 = drawnHeight(x0, z0), g1 = drawnHeight(x1, z1), top = half - RAMP, y = (t: number) => (g0 + g1) / 2 + (g1 - g0) / 2 * t / half;
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, turn: Math.atan2(z0 - z1, x1 - x0), half, top, y, road: (t: number) => y(t) + HIGH * Math.min(1, (half - Math.abs(t)) / RAMP) };
}

/** For what drives: on a bridge at this place of the grid one is at (x, z), on a road `y` high that rises by `rise` a metre; null on the ground. */
export function bridged(spans: Span[]) {
  const all = spans.map((s) => ({ ...s, ...lie(s) }));
  return {
    /** Is this place of the grid on or right beside a bridge */
    near: (u: number, v: number) => all.some((s) => Math.abs(v - s.v) < 15 && u > s.from - 6 && u < s.to + 6),
    at(u: number, v: number) {
      for (const s of all) if (Math.abs(v - s.v) < 7 && u > s.from && u < s.to) {
        const t = ((u - s.from) / (s.to - s.from) * 2 - 1) * s.half, side = Math.min(Math.max(v - s.v, -2), 2), c = Math.cos(s.turn), k = Math.sin(s.turn);
        return { x: s.x + c * t + k * side, z: s.z - k * t + c * side, y: s.road(t), turn: s.turn, rise: (s.road(t + 1) - s.road(t - 1)) / 2 };
      }
      return null;
    },
  };
}

/** A plain concrete bridge on piers, with a ramp at each end */
function build(b: Builder, span: Span) {
  const { x, z, turn, half, top, y } = lie(span), w = WIDE / 2;
  const old = { layer: M.PLAIN, size: [1, 1] as [number, number], tint: [0.86, 0.79, 0.66] as P3 }, road = { layer: M.PLAIN, gloss: 1, size: [1, 1] as [number, number], tint: [0.26, 0.245, 0.22] as P3 }, rail = { layer: M.PLAIN, gloss: 2, size: [2.4, 1] as [number, number], tint: [1.15, 1.06, 0.90] as P3 }, bank = { layer: M.PLAIN, gloss: 3, size: [1, 1] as [number, number], tint: [0.46, 0.40, 0.27] as P3 };
  const deck = (t: number) => y(t) + HIGH;
  b.at(x, z, turn);
  b.quad([-top, deck(-top), w], [top, deck(top), w], [top, deck(top), -w], [-top, deck(-top), -w], road);
  for (const s of [-1, 1]) {
    const face = (a: P3, c: P3, d: P3, e: P3, k: Parameters<Builder['quad']>[4]) => (s > 0 ? b.quad(a, c, d, e, k) : b.quad(c, a, e, d, k));
    // The edge beam, the parapet on it and the parapet's inner side
    face([-top, deck(-top) - 1.1, s * w], [top, deck(top) - 1.1, s * w], [top, deck(top) + 0.1, s * w], [-top, deck(-top) + 0.1, s * w], old);
    face([-top, deck(-top) + 0.1, s * w], [top, deck(top) + 0.1, s * w], [top, deck(top) + 1, s * w], [-top, deck(-top) + 1, s * w], rail);
    face([top, deck(top), s * (w - 0.3)], [-top, deck(-top), s * (w - 0.3)], [-top, deck(-top) + 1, s * (w - 0.3)], [top, deck(top) + 1, s * (w - 0.3)], rail);
    face([-top, deck(-top) + 1, s * w], [top, deck(top) + 1, s * w], [top, deck(top) + 1, s * (w - 0.3)], [-top, deck(-top) + 1, s * (w - 0.3)], rail);
    // The ramps: a road on an earth bank
    const a = s * top, e = s * half, up = (q: P3, c: P3, d: P3, f: P3, k: Parameters<Builder['quad']>[4]) => face(q, c, d, f, k);
    up([a, deck(a), w - 0.6], [e, y(e) + 0.05, w - 0.6], [e, y(e) + 0.05, 0.6 - w], [a, deck(a), 0.6 - w], road);
    for (const r of [-1, 1]) { const q = [[a, deck(a), r * (w - 0.6)], [e, y(e), r * (w - 0.6)], [e, y(e) - 0.6, r * w], [a, y(a) - 0.6, r * (w + 4)]] as P3[]; if (r * s > 0) b.quad(q[3], q[2], q[1], q[0], bank); else b.quad(q[2], q[3], q[0], q[1], bank); }
  }
  const piers = Math.max(Math.round(top * 2 / 17), 2);
  for (let i = 0; i <= piers; i++) { const t = -top + i / piers * top * 2; b.box(t, y(t) - 2, 0, i % piers ? 1.3 : 2.4, HIGH + 1, WIDE - (i % piers ? 2.2 : 0.2), old); }
}

/** What keeps the sun from the river: a dark strip under every deck, pushed aside as far as the sun stands low */
function shadows(list: Span[]) {
  const p: number[] = [], edge: number[] = [], index: number[] = [];
  for (const s of list) {
    const { x, z, turn, half, road } = lie(s), n = Math.ceil(half / 6), c = Math.cos(turn), k = Math.sin(turn);
    for (let i = 0; i <= n; i++) for (const e of [-1, 1]) {
      const t = (i / n * 2 - 1) * (half - 6), wide = e * (WIDE / 2 + 1.5), gx = x + c * t + k * wide, gz = z - k * t + c * wide, g = drawnHeight(gx, gz), at = p.length / 3;
      p.push(gx, g, gz); edge.push(e * (WIDE / 2 + 1.5), Math.max(road(t) + 0.4 - g, 0));
      if (i && e > 0) index.push(at - 3, at - 2, at, at - 3, at, at - 1);
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 2)); g.setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ...WEATHER },
    vertexShader: `attribute vec2 edge; uniform vec3 uSun; varying vec2 vEdge; varying vec3 w;
      void main(){ vEdge = edge; w = position; vec2 off = -uSun.xz / max(uSun.y, 0.05) * edge.y; w.xz += off * min(1.0, 60.0 / max(length(off), 0.1)); gl_Position = projectionMatrix * viewMatrix * vec4(mix(w, cameraPosition, 0.006), 1.0); }`,
    fragmentShader: `varying vec2 vEdge; varying vec3 w; uniform float uRain, uNight, uFog, uDawn;
      void main(){ float d = distance(w, cameraPosition); gl_FragColor = vec4(0.03, 0.04, 0.055, (1.0 - smoothstep(3.9, 5.2, abs(vEdge.x))) * smoothstep(0.0, 1.5, vEdge.y) * mix(0.55, 0.42, uDawn) * (1.0 - max(uRain, max(uNight, uFog))) * exp(-d / 9000.0)); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 1;
  return mesh;
}

/** All bridges of the plain. Each patch of land is one mesh, drawn only from closer than `reach`. */
export function createSpans(list: Span[]) {
  const group = new Group(), CELL = 6000, reach = 7000, cells = new Map<string, Span[]>();
  for (const s of list) { const [x, z] = world((s.from + s.to) / 2, s.v), key = `${Math.round(x / CELL)} ${Math.round(z / CELL)}`; cells.set(key, [...(cells.get(key) ?? []), s]); }
  const material = withAir(new MeshLambertMaterial({ vertexColors: true }), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 spot; varying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSpot;
        float speck(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 4375.85); }
        float blots(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1.0, 0.0)), f.x), mix(speck(i + vec2(0.0, 1.0)), speck(i + 1.0), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float part = floor(vSpot.z + 0.5), u = vSpot.x, v = 1.0 - vSpot.y, wide = fwidth(u) + 0.01, fine = exp(-length(vAir) / 50.0), big = blots(vSpot.xy * 0.45) * 0.6 + blots(vSpot.xy * 1.7) * 0.4;
          if (part == 1.0) {
            // Old asphalt: two worn tracks, dust along the kerbs, patches, and a joint over every pier
            float off = abs(v - 4.2), worn = exp(-pow((abs(off - 2.0) - 0.75) / 0.38, 2.0)), patchy = step(0.80, speck(floor(vec2(u / 3.7, v / 2.1))));
            diffuseColor.rgb *= (0.80 + 0.42 * big) * (1.0 + 0.22 * worn) * (1.0 - 0.24 * patchy) * (1.0 + 0.5 * (speck(floor(vSpot.xy * 14.0)) - 0.5) * fine);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.31, 0.225), smoothstep(2.9, 4.1, off + 1.2 * (big - 0.5)) * 0.85);
            diffuseColor.rgb *= 1.0 - 0.7 * clamp((0.07 - abs(fract(u / 17.0) - 0.5) * 17.0) / wide + 0.5, 0.0, 1.0) * min(0.2 / wide, 1.0);
          } else if (part == 2.0) {
            // The parapet is cast in frames that one looks through.
            float a = abs(fract(u) - 0.5), up = v; if (wide < 0.35 && a < 0.41 && up > 0.22 && up < 0.80) discard;
            diffuseColor.rgb *= (0.74 + 0.5 * big) * (wide < 0.35 ? 1.0 : 0.72);
          } else if (part == 0.0) {
            // Rain has drawn dark streaks down the concrete.
            diffuseColor.rgb *= (0.72 + 0.5 * big) * (1.0 - 0.36 * smoothstep(0.45, 0.85, blots(vec2(u * 1.9, v * 0.16))));
          } else diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.6 * big), vec3(0.15, 0.19, 0.06), smoothstep(0.42, 0.62, big) * 0.7);
        }`);
  });
  for (const spans of cells.values()) {
    const b = new Builder(); for (const s of spans) build(b, s);
    const g: BufferGeometry = b.geometry(); g.setAttribute('color', g.getAttribute('tint')); { const uv = g.getAttribute('uv'), kind = g.getAttribute('kind'), spot = new Float32Array(uv.count * 3); for (let i = 0; i < uv.count; i++) spot.set([uv.getX(i), uv.getY(i), kind.getY(i)], i * 3); g.setAttribute('spot', new BufferAttribute(spot, 3)); } for (const k of ['tint', 'kind', 'uv']) g.deleteAttribute(k); g.computeBoundingSphere();
    group.add(new Mesh(g, material));
  }
  const bridges = [...group.children] as Mesh[], shade = shadows(list); group.add(shade);
  return { group, update(eye: Vector3) { shade.visible = eye.y < 3500 && Math.max(WEATHER.uRain.value, WEATHER.uNight.value, WEATHER.uFog.value) < 1; for (const m of bridges) { const s = m.geometry.boundingSphere!; m.visible = s.center.distanceTo(eye) < reach + s.radius; } } };
}
