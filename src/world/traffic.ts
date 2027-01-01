import { BufferAttribute, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type Vector3 } from 'three';
import { drawnHeight, groundHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import { LENGTH, onRoad, toRoad } from './city';
import { type Gate, held, since } from './gates';
import { RAIL, headAt, ramp } from './rail';
import { OVERCAST, overcast } from './sky';
import { BLOCK, LANES, heading, local, world } from './village';

/** Cars live in a square this wide round the viewer; what drives out of it comes in again on the other side. */
const SPAN = 1300;

/** A block whose top may be narrower and lean: from x0 to x1 at y0, from a to b at the top, `ya` high behind and `yb` in front, half as wide as `half` below and `lid` above. */
type Block = [x0: number, x1: number, a: number, b: number, y0: number, ya: number, yb: number, half: number, lid: number];
const NONE: Block = [0, 0, 0, 0, 0, 0, 0, 0, 0];
/** Body, cabin and load of a saloon, a small van and a lorry, all of one unit and driving towards +x; then how high the lamps sit. */
const SHAPES: [Block, Block, Block, number][] = [
  [[-0.5, 0.5, -0.475, 0.46, 0, 0.66, 0.53, 0.5, 0.45], [-0.43, 0.27, -0.25, 0.07, 0.56, 1, 0.985, 0.455, 0.36], NONE, 0.43],
  [[-0.5, 0.5, -0.495, 0.475, 0, 0.53, 0.47, 0.5, 0.485], [-0.495, 0.475, -0.47, 0.29, 0.47, 1, 0.98, 0.485, 0.42], NONE, 0.38],
  [[-0.49, 0.49, -0.49, 0.49, 0, 0.35, 0.35, 0.40, 0.40], [0.235, 0.5, 0.245, 0.455, 0.22, 0.87, 0.84, 0.5, 0.465], [-0.5, 0.2, -0.5, 0.2, 0.37, 1, 1, 0.5, 0.5], 0.28],
];

/** One mesh for all three: each point knows where it is in each shape. `face` holds the place on the side it belongs to, the part (0 body, 1 cabin, 2 load, 3 lamps in front, 4 behind, 5 their light on the road) and the side (0 flank, 1 front, 2 back, 3 top). */
function shape() {
  const at: number[][] = [[], [], []], face: number[] = [];
  const quad = (corners: (s: number) => number[][], part: number, side: number) => {
    for (const i of [0, 1, 2, 0, 2, 3]) face.push([0, 1, 1, 0][i], [0, 0, 1, 1][i], part, side);
    SHAPES.forEach((_, s) => { const q = corners(s); for (const i of [0, 1, 2, 0, 2, 3]) at[s].push(...q[i]); });
  };
  for (let part = 0; part < 3; part++) {
    for (const k of [1, -1]) quad(s => { const [x0, x1, a, b, y0, ya, yb, h, l] = SHAPES[s][part] as Block; return [[x0, y0, k * h], [x1, y0, k * h], [b, yb, k * l], [a, ya, k * l]]; }, part, 0);
    quad(s => { const [, x1, , b, y0, , yb, h, l] = SHAPES[s][part] as Block; return [[x1, y0, h], [x1, y0, -h], [b, yb, -l], [b, yb, l]]; }, part, 1);
    quad(s => { const [x0, , a, , y0, ya, , h, l] = SHAPES[s][part] as Block; return [[x0, y0, -h], [x0, y0, h], [a, ya, l], [a, ya, -l]]; }, part, 2);
    quad(s => { const [, , a, b, , ya, yb, , l] = SHAPES[s][part] as Block; return [[a, ya, l], [b, yb, l], [b, yb, -l], [a, ya, -l]]; }, part, 3);
  }
  for (const k of [-1, 1]) for (const e of [1, -1]) quad(s => { const y = SHAPES[s][3], x = e * 0.502; return [[x, y - 0.045, k * 0.46], [x, y - 0.045, k * 0.3], [x, y + 0.045, k * 0.3], [x, y + 0.045, k * 0.46]]; }, e > 0 ? 3 : 4, 1);
  quad(() => [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], 5, 3);
  const g = new InstancedBufferGeometry();
  ['position', 'van', 'lorry'].forEach((name, s) => g.setAttribute(name, new BufferAttribute(new Float32Array(at[s]), 3))); g.setAttribute('face', new BufferAttribute(new Float32Array(face), 4));
  return g;
}

/** Cars in the streets of the villages and on the tracks between the fields. One draw call; each stands on its own patch of shade. */
export function createTraffic(townAt: (x: number, z: number) => number, wet: (x: number, z: number) => boolean, bridge: (u: number, v: number) => { x: number; z: number; y: number; turn: number; rise: number } | null, gates: Gate[] = []) {
  const main = 84, count = 300 + main + 40,  g = shape(), at = new InstancedBufferAttribute(new Float32Array(count * 4), 4), size = new InstancedBufferAttribute(new Float32Array(count * 4), 4), tint = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
  g.setAttribute('at', at); g.setAttribute('size', size); g.setAttribute('tint', tint); g.instanceCount = 0;
  let seed = 77; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  // Most cars of the valley are white; some are small vans, a few are lorries, which keep out of the narrow streets (shares by judgement).
  const taken = [0, 0, 0, 0], cars = Array.from({ length: 300 }, (_, i) => {
    const field = i < 50, wide = !field && i % 3 === 0, what = rnd(), van = what > 0.72, lorry = what > 0.86 && (field || wide), c = rnd(), grey = c < 0.62 ? 0.62 : c < 0.75 ? 0.30 : c < 0.86 ? 0.05 : 0;
    const big: [number, number, number] = [lorry ? 7.4 : van ? 3.7 : 4.4, lorry ? 2.9 : van ? 1.85 : 1.45, lorry ? 2.3 : 1.65];
    const paint: [number, number, number] = lorry ? [0.10, 0.17, 0.27] : grey ? [grey, grey, grey * 0.97] : ([[0.32, 0.03, 0.02], [0.04, 0.09, 0.22], [0.20, 0.17, 0.12]] as [number, number, number][])[i % 3];
    // The first ones keep to the tracks in the fields, the rest to streets, every third of these to the wide one.
    const along = field ? rnd() < 0.5 : !wide, row = Math.floor(rnd() * 64), parked = !field && !wide && rnd() < 0.35;
    // Nobody drives through anybody: all in one lane go equally fast, each has a stretch of road to itself, and a track in the fields goes one way.
    const lane = row % Math.round(SPAN / (field ? (along ? 320 : 200) : along ? BLOCK / 4 : BLOCK)), luck = (k: number) => { const a = Math.sin(lane * 12.9 + (along ? 4.1 : 0) + k) * 437.5; return a - Math.floor(a); }, way = (field ? luck(1) : rnd()) < 0.5 ? 1 : -1, group = field ? 0 : wide ? 1 : parked ? 2 : 3;
    return { big, paint, field, along, row, way, parked, speed: ((field ? 7 : wide ? 11 : 5) + 5 * luck(way + 2)) * way, from: (taken[group]++ + 0.4 * rnd()) * SPAN / [50, 84, 84, 140][group] };
  });
  // On the town's main road there are two lanes each way: all in one lane go equally fast, those by the kerb slower, and nobody drives closer than some 40 m.
  const busy = Array.from({ length: main }, (_, i) => { const like = cars[50 + (i * 37) % 250], lane = i % 4; return { big: like.big, paint: like.paint, off: [1.9, 5.6, -1.9, -5.6][lane], speed: [16, 12, -15, -11.5][lane], from: (Math.floor(i / 4) + 0.55 * rnd()) * LENGTH / (main / 4) }; });
  // At the railway they wait one behind the other: how far ahead of each the others of its lane are, and the crossings of every street
  const lanes = (c: typeof cars[number]) => Math.round(SPAN / (c.along ? BLOCK / 4 : BLOCK)), street = (along: boolean, line: number) => (along ? 1 : -1) * (line + 1e6), crossed = new Map<number, Gate[]>();
  for (const e of gates) { const k = street(e.along, e.line); crossed.set(k, [...crossed.get(k) ?? [], e]); }
  const ahead = cars.map((c) => c.field || c.parked ? [] : cars.filter((o) => o !== c && !o.field && !o.parked && o.along === c.along && o.way === c.way && o.row % lanes(c) === c.row % lanes(c)).map((o) => ((((o.from - c.from) * c.way) % SPAN) + SPAN) % SPAN));
  const m = new ShaderMaterial({
    side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, uniforms: { ...WEATHER, ...overcast() },
    vertexShader: `uniform vec3 uSun; flat varying float dull; ${OVERCAST} attribute vec4 at, face; attribute vec4 size; attribute vec3 tint, van, lorry; uniform float uNight, uRain; varying vec3 w, c, m, s; varying vec4 f; varying vec2 turn; varying float lit;
      void main(){
        vec3 q = size.y > 2.4 ? lorry : size.y > 1.6 ? van : position; f = face; c = tint; s = size.xyz; lit = step(5.0, size.w); dull = overcast(at.xyz); vec3 p = m = q * s; p.y += 0.02;
        // At night a lamp dazzles: from far off it looks larger than it is.
        if (face.z > 2.5 && face.z < 4.5 && uNight * lit > 0.0) { vec3 lamp = vec3(q.x, size.y > 2.4 ? 0.28 : size.y > 1.6 ? 0.38 : 0.43, sign(q.z) * 0.38) * s; p = lamp + (p - lamp) * (1.0 + clamp(distance(cameraPosition, at.xyz) / 70.0, 0.0, 7.0)) + vec3(sign(q.x) * 0.1, 0.0, 0.0); } if (face.z > 4.5) p = m = vec3(mix(-0.5 * s.x - 5.0, 0.5 * s.x + 34.0, face.x), 0.12, 18.0 * (0.5 - face.y));
        // In rain the same sheet stands up behind the car instead, as the water that its tyres throw: turned about the road's own line towards the eye
        bool spray = face.z > 4.5 && uRain > 0.5 && lit > 0.0; if (spray) m = vec3(face.x, face.y, face.x * 9.0);
        p.y += p.x * (size.w - 10.0 * lit);
        float a = cos(at.w), b = sin(at.w); turn = vec2(a, b);
        w = at.xyz + vec3(a * p.x + b * p.z, p.y, a * p.z - b * p.x);
        if (spray) {
          vec3 axis = vec3(a, size.w - 10.0, -b), at2 = at.xyz + axis * (-0.42 * s.x - face.x * 9.0) + vec3(0.0, 0.30 + 0.55 * face.x, 0.0), up = normalize(cross(axis, at2 - cameraPosition)); up *= sign(up.y + 1e-4);
          w = at2 + up * (face.y - 0.5) * mix(0.55, 2.0, face.x) * (size.y > 2.4 ? 1.7 : 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); return;
        }
        // The light on the road is drawn a little nearer than the road, where no slope can hide it; by day there is none.
        gl_Position = face.z > 4.5 && uNight * lit == 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(face.z > 4.5 ? mix(w, cameraPosition, 0.02) : w, 1.0);
      }`,
    fragmentShader: `flat varying float dull; varying vec3 w, c, m, s; varying vec4 f; varying vec2 turn; varying float lit;
      ${AIR}
      // 1 inside, 0 outside, soft over one pixel
      float within(float a, float half_, float px){ return clamp((half_ - abs(a)) / px + 0.5, 0.0, 1.0); }
      void main(){
        vec3 ray = w - cameraPosition;
        if (f.z > 4.5 && uRain > 0.5) {
          float a = 0.55 * smoothstep(0.0, 0.10, m.x) * pow(1.0 - m.x, 1.6) * smoothstep(0.0, 0.3, m.y) * smoothstep(1.0, 0.45, m.y) * (0.75 + 0.25 * sin(w.x * 3.1 + w.z * 2.3) * sin(w.x * 1.3 - w.z * 4.1));
          gl_FragColor = vec4(air(vec3(0.62, 0.65, 0.68), ray, cameraPosition.y), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor *= a; return;
        }
        if (f.z > 4.5) {
          // Two cones that run into one, and a little red behind
          float x = m.x - 0.5 * s.x, back = -m.x - 0.5 * s.x, wide = 0.9 + 0.17 * max(x, 0.0);
          vec3 glow = vec3(0.23, 0.205, 0.155) * smoothstep(0.3, 5.0, x) * exp(-max(x, 0.0) / 10.0) * smoothstep(34.0, 22.0, x) * (exp(-pow((m.z - 0.5) / wide, 2.0)) + exp(-pow((m.z + 0.5) / wide, 2.0))) + vec3(0.05, 0.003, 0.002) * step(0.0, back) * exp(-(back * back + m.z * m.z) / 5.0);
          gl_FragColor = vec4((veil(glow, ray, cameraPosition.y) - veil(vec3(0.0), ray, cameraPosition.y)) * uNight, 0.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        vec3 n = normalize(cross(dFdx(m), dFdy(m))); n = vec3(turn.x * n.x + turn.y * n.z, n.y, turn.x * n.z - turn.y * n.x); if (dot(n, ray) > 0.0) n = -n;
        vec3 v = normalize(ray), r = reflect(v, n), base = c; float part = f.z, side = f.w, glass = 0.0, matt = 0.0, big = step(2.4, s.y); vec3 px = fwidth(m) + 0.002; vec2 pu = fwidth(f.xy) + 0.001;
        if (part < 0.5) {
          // Wheels, the gap under the sills, doors, the plate and the grille are painted on.
          if (side < 0.5) {
            float tyre = mix(0.31, 0.48, big), from = length(vec2(m.x - (big > 0.5 ? (m.x > 0.0 ? 2.72 : m.x > -2.0 ? -1.4 : -2.6) : sign(m.x) * 0.30 * s.x), m.y - tyre)), soft = fwidth(from) + 0.002;
            float door = max(within(m.x - 0.13 * s.x, 0.012, px.x), max(within(m.x + 0.07 * s.x, 0.012, px.x), within(m.x + 0.24 * s.x, 0.012, px.x))) * min(0.02 / px.x, 1.0); base *= 1.0 - 0.7 * door;
            matt = max(max(big, 1.0 - smoothstep(0.24, 0.24 + px.y, m.y)), within(from, tyre * 1.14, soft)); base = mix(base, vec3(0.012), matt);
            base = mix(base, vec3(0.022), within(from, tyre, soft)); base = mix(base, vec3(0.26), within(from, tyre * 0.60, soft) * (0.75 + 0.25 * sin(atan(m.y - tyre, m.x) * 5.0)));
          } else if (side < 2.5) {
            matt = max(big, 1.0 - smoothstep(0.24, 0.24 + px.y, m.y)); base = mix(base, vec3(0.014), matt);
            base = mix(base, base * 0.4, within(m.y - 0.34, 0.09, px.y)); base = mix(base, vec3(0.03), side < 1.5 ? within(m.y - 0.28 * s.y - 0.20, 0.045, px.y) * within(m.z, 0.42, px.z) : 0.0);
            base = mix(base, vec3(0.62), within(m.y - 0.36, 0.055, px.y) * within(m.z, 0.25, px.z));
          }
        } else if (part < 1.5) {
          // Panes between the pillars; a lorry's begin half way up, its back is plain.
          float low = big > 0.5 ? 0.50 : 0.06; vec2 u = f.xy; float x = m.x / s.x;
          // Measured along the slanting edges, so that a pillar stays straight
          vec4 e = big > 0.5 ? vec4(0.235, 0.245, 0.5, 0.455) : s.y > 1.6 ? vec4(-0.495, -0.47, 0.475, 0.29) : vec4(-0.43, -0.25, 0.27, 0.07); float back = mix(e.x, e.y, u.y), front = mix(e.z, e.w, u.y);
          if (side < 0.5) u.x = (x - back) / (front - back); pu.x = fwidth(u.x) + 0.001;
          glass = side > 2.5 || (big > 0.5 && side > 1.5) ? 0.0 : clamp((u.y - low) / pu.y, 0.0, 1.0) * clamp((0.90 - u.y) / pu.y, 0.0, 1.0) * within(u.x - 0.5, side < 0.5 ? 0.45 : 0.46, pu.x);
          if (side < 0.5 && big < 0.5) glass *= 1.0 - max(within(x + 0.07, 0.008, px.x / s.x), within(x + (s.y > 1.6 ? 0.30 : 0.265), 0.006, px.x / s.x));
          if (big > 0.5 && side > 0.5 && side < 1.5) base = mix(base, vec3(0.02), within(u.y - 0.27, 0.10, pu.y) * within(u.x - 0.5, 0.30, pu.x));
          base = mix(base, vec3(0.016, 0.020, 0.024), glass);
        } else if (part < 2.5) { base = vec3(0.30, 0.285, 0.24) * (1.0 - 0.28 * within(fract(m.x / 0.82) - 0.5, 0.05, px.x / 0.82) * min(0.1 / px.x, 1.0)); matt = 0.8; }
        else base = part < 3.5 ? vec3(0.6) : vec3(0.25, 0.02, 0.015);
        float shine = part < 2.5 ? (1.0 - matt) * (mix(0.05, 0.08, glass) + 0.5 * pow(1.0 - max(dot(-v, n), 0.0), 4.0)) : 0.0;
        vec3 o = base * (vec3(1.0, 0.92, 0.79) * max(dot(n, SUN), 0.0) * 1.6 * (1.0 - murk(w.y)) * (1.0 - 0.85 * smoothstep(0.25, 0.6, dull)) + mix(vec3(0.42, 0.50, 0.60), vec3(0.66, 0.68, 0.70), uFog) * (0.62 + 0.38 * n.y)) + mix(vec3(0.12, 0.11, 0.08), mix(skyColor(vec3(r.x, abs(r.y), r.z)), FOGGY * 0.9, uFog), smoothstep(-0.06, 0.06, r.y)) * shine;
        vec3 lamp = part > 3.5 ? vec3(0.55, 0.02, 0.01) : part > 2.5 ? vec3(2.4, 2.1, 1.6) : vec3(0.0);
        gl_FragColor = vec4(air(o, ray, cameraPosition.y) + veil(lamp, ray, cameraPosition.y) * lit * max(uNight, 0.4 * uRain + 0.5 * uFog), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; // after the ground, to which the light is added
  const wrap = (a: number, middle: number) => { const d = a - middle; return middle + d - Math.round(d / SPAN) * SPAN; };
  return {
    mesh,
    update(eye: Vector3, time: number) {
      mesh.visible = eye.y - groundHeight(eye.x, eye.z) < 600;
      if (!mesh.visible) return;
      const [eu, ev] = local(eye.x, eye.z);
      let n = 0; const head = headAt(time);
      for (const [i, car] of cars.entries()) {
        const far = car.from + (car.parked ? 0 : car.speed * time), due = wrap(far, car.along ? eu : ev);
        // Which street: those that lie in the square now, taken in turn
        const pitch = car.field ? (car.along ? 320 : 200) : car.along ? BLOCK / 4 : BLOCK, rows = Math.round(SPAN / pitch), centre = Math.round((car.along ? ev : eu) / pitch), row = centre + (((car.row - centre) % rows) + rows) % rows - Math.floor(rows / 2);
        const across = car.field || !car.along ? row * pitch : Math.floor(row / 4) * BLOCK + LANES[((row % 4) + 4) % 4], side = (car.field ? 0 : car.parked ? 2.7 : car.along ? 0.98 : 2) * car.way;
        const met = car.field || car.parked ? undefined : crossed.get(street(car.along, across));
        // One that waited is late: it may still be here while the next of its kind has come in behind it.
        for (const late of met ? [0, 1] : [0]) {
        let long = due + late * SPAN * car.way;
        if (met) for (const e of met) {
          const v = Math.abs(car.speed), stop = e.stop[car.way > 0 ? 0 : 1], x = (long - stop) * car.way, t = since(e.s, head), was = x - v * t; if (x < -110) continue;
          long = Math.min((stop + held(x, v, t, 4 + 8.5 * ahead[i].reduce((a, d) => a + (was + d < -25 ? 1 : 0), 0)) * car.way) * car.way, long * car.way) * car.way;
        }
        if (late && Math.abs(long - (car.along ? eu : ev)) > SPAN / 2) continue;
        // Everybody keeps to the right.
        const [u, v] = car.along ? [long, across + side] : [across - side, long], on = car.along ? bridge(u, v) : null, [x, z] = on ? [on.x, on.z] : world(u, v), here = townAt(x, z);
        const off = on ? false : car.field ? here > 0.2 || wet(x, z) || Math.max(Math.abs(x), Math.abs(z)) > 21_000 || Math.abs(groundHeight(x + 30, z) - groundHeight(x, z)) > 1 || (Math.abs(x) < 800 && Math.abs(z) < 2600) : here < 0.36;
        const line = on || car.field ? 1e4 : RAIL.from(x, z); if (off || (car.parked && (toRoad(x, z) < 18 || line < 11)) || (line < 9 && !met?.some((e) => long > e.from && long < e.to)) || n >= count - main) continue;
        const turn = (on ? on.turn : heading(u, v, !car.along)) + (car.way > 0 ? 0 : Math.PI);
        // It lies on its road as steeply as the road does.
        const c = Math.cos(turn) * 2, k = -Math.sin(turn) * 2, a = on ? 0 : drawnHeight(x + c, z + k), b = on ? 0 : drawnHeight(x - c, z - k), near = on ? 0 : ramp(x, z), rise = on ? on.rise * car.way : (a - b) / 4 + (near > 0 ? (ramp(x + c, z + k) - ramp(x - c, z - k)) / 4 : 0);
        size.setXYZW(n, ...car.big, rise + (car.parked ? 0 : 10)); tint.setXYZ(n, ...car.paint); at.setXYZW(n++, x, on ? on.y : (a + b) / 2 + near + (near > 0 ? 0.08 : 0), z, turn);
        }
      }
      for (const car of busy) {
        const s = (((car.from + car.speed * time) % LENGTH) + LENGTH) % LENGTH, p = onRoad(s, car.off); if (Math.abs(p.x - eye.x) > SPAN || Math.abs(p.z - eye.z) > SPAN) continue;
        const turn = p.turn + (car.speed > 0 ? 0 : Math.PI), c = Math.cos(turn) * 2, k = -Math.sin(turn) * 2, a = drawnHeight(p.x + c, p.z + k), b = drawnHeight(p.x - c, p.z - k);
        size.setXYZW(n, ...car.big, (a - b) / 4 + 10); tint.setXYZ(n, ...car.paint); at.setXYZW(n++, p.x, (a + b) / 2 + 0.4, p.z, turn);
      }
      // Only those that are really there are drawn.
      g.instanceCount = n; at.needsUpdate = size.needsUpdate = tint.needsUpdate = true;
    },
  };
}
