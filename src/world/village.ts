import { BufferAttribute, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Vector3 } from 'three';
import { drawnHeight, groundHeight } from '../sim/terrain-height';
import { AIR, WEATHER } from './air';
import { OVERCAST, overcast } from './sky';
import town from './town.json';

/** Streets and field tracks run along the real fields, which lie askew to the runway. */
export const TURN = 0.42, BLOCK = 256, COS = Math.cos(TURN), SIN = Math.sin(TURN);
/** Middle of the streets painted in town.webp, in metres across a block; the wide street runs the other way at its edge. */
export const LANES = [0, 66, 130, 194];
/** The same turn without the bends: for what runs dead straight across the land, like a power line. */
export const straight = { local: (x: number, z: number) => [COS * x - SIN * z, SIN * x + COS * z] as const, world: (u: number, v: number) => [COS * u + SIN * v, -SIN * u + COS * v] as const };
/** Nobody laid the streets out with a ruler: they swing to and fro by some sixty metres, and the fields with them (how much is a guess). */
const swing = (u: number) => 60 * Math.sin(u / 265) + 10 * Math.sin(u / 97 + 1), lean = (v: number) => 46 * Math.sin(v / 285 + 0.6);
/** From the map to the grid of streets and fields, and back */
export const local = (x: number, z: number) => { const [u, v] = straight.local(x, z), b = v + swing(u); return [u + lean(b), b] as const; };
export const world = (u: number, v: number) => { const a = u - lean(v); return straight.world(a, v - swing(a)); };
/** How a thing that looks along the streets here (or across them) is turned about the vertical */
export const heading = (u: number, v: number, across = false) => { const [x0, z0] = world(u, v), [x1, z1] = world(u + (across ? 0 : 1), v + (across ? 1 : 0)); return Math.atan2(z0 - z1, x1 - x0); };
/** The same for the shaders: `gridded` from the map to the grid, `mapped` back */
export const GRID = `
  vec2 gridded(vec2 p){ vec2 q = vec2(${COS.toFixed(6)} * p.x - ${SIN.toFixed(6)} * p.y, ${SIN.toFixed(6)} * p.x + ${COS.toFixed(6)} * p.y); q.y += 60.0 * sin(q.x / 265.0) + 10.0 * sin(q.x / 97.0 + 1.0); q.x += 46.0 * sin(q.y / 285.0 + 0.6); return q; }
  vec2 mapped(vec2 q){ q.x -= 46.0 * sin(q.y / 285.0 + 0.6); q.y -= 60.0 * sin(q.x / 265.0) + 10.0 * sin(q.x / 97.0 + 1.0); return vec2(${COS.toFixed(6)} * q.x + ${SIN.toFixed(6)} * q.y, ${COS.toFixed(6)} * q.y - ${SIN.toFixed(6)} * q.x); }`;

type TownAt = (x: number, z: number) => number;

/** What stands where: `at` is the middle and a number of its own from 0 to 1, `size` its extent and which way the street lies. */
/** For the vertex shader of whatever is lit by `lit` */
export const DULL = `uniform vec3 uSun; flat varying float dull; ${OVERCAST}`;
const PLACE = `${DULL} attribute vec4 at, size; varying vec3 q, w; flat varying vec3 half_; flat varying float part, own, street;
  // Yard walls lean as the grid does, so that they stay on their plots; a house keeps its square corners and only turns with the street.
  vec3 stand(vec3 p, bool house){
    float a = ${COS.toFixed(6)} * at.x - ${SIN.toFixed(6)} * at.z, b = ${SIN.toFixed(6)} * at.x + ${COS.toFixed(6)} * at.z + 60.0 * sin(a / 265.0) + 10.0 * sin(a / 97.0 + 1.0);
    float bend = -(60.0 / 265.0 * cos(a / 265.0) + 10.0 / 97.0 * cos(a / 97.0 + 1.0)), u, v;
    if (house) { vec2 t = vec2(1.0, bend) / sqrt(1.0 + bend * bend); u = t.x * p.x - t.y * p.z; v = t.y * p.x + t.x * p.z; }
    else { u = p.x - 46.0 / 285.0 * cos(b / 285.0 + 0.6) * p.z; v = p.z + bend * u; }
    return at.xyz + vec3(${COS.toFixed(6)} * u + ${SIN.toFixed(6)} * v, p.y, ${COS.toFixed(6)} * v - ${SIN.toFixed(6)} * u);
  }`;

/** Whitewash, clay, yellow brick, grey blocks: the walls of the valley's villages (tones by judgement, not measured) */
export const WALLS = `
  flat varying float dull;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 4375.85); }
  vec3 plaster(float n){ return n < 0.34 ? vec3(0.62, 0.59, 0.52) : n < 0.60 ? vec3(0.40, 0.315, 0.215) : n < 0.82 ? vec3(0.47, 0.36, 0.22) : n < 0.93 ? vec3(0.36, 0.35, 0.33) : vec3(0.42, 0.50, 0.50); }
  float puffs(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
  /** One where a is inside from..to, with an edge as soft as a pixel */
  float within(float a, float from, float to, float px){ return smoothstep(from - px, from + px, a) * smoothstep(to + px, to - px, a); }
  vec3 lit(vec3 c, vec3 n, float open){
    float sun = max(dot(n, SUN), 0.0) * open * (1.0 - 0.85 * smoothstep(0.25, 0.6, dull)) * (1.0 - murk(w.y)) * mix(1.0, 0.8, uDawn);
    return c * (vec3(1.0, 0.92, 0.79) * sun * 1.75 + mix(vec3(0.42, 0.50, 0.60), vec3(0.70, 0.715, 0.73), murk(w.y)) * (0.62 + 0.38 * n.y) * (0.75 + 0.25 * open) + vec3(0.10, 0.085, 0.06) * max(0.3 - n.y, 0.0));
  }
  /** Rain: clay, plaster and slate drink it and turn dark; on a roof a film of water shows the sky, the more the flatter it is seen. */
  vec3 soaked(vec3 c, float much){ return c * mix(1.0, much, uRain); }
  vec3 film(vec3 ray, vec3 n, float much){ if (uRain <= 0.0) return vec3(0.0); vec3 v = normalize(ray), r = reflect(v, n); return skyColor(vec3(r.x, abs(r.y), r.z)) * uRain * much * (0.05 + 0.75 * pow(1.0 - max(dot(-v, n), 0.0), 3.0)); }`;

/** A house of one unit: four walls, two slopes of roof and the triangles at its ends, which a hipped roof bends inwards. */
function shape() {
  const p: number[] = [], k: number[] = [];
  const face = (q: number[][], part: number) => { for (const i of q.length > 3 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { p.push(...q[i]); k.push(part); } };
  const h = 0.62, s = 0.5, o = 0.56, e = h - 0.04;
  for (const a of [1, -1]) {
    face([[-s * a, 0, s * a], [s * a, 0, s * a], [s * a, h, s * a], [-s * a, h, s * a]], 0);
    face([[s * a, 0, s * a], [s * a, 0, -s * a], [s * a, h, -s * a], [s * a, h, s * a]], 1);
    face([[-o * a, e, o * a], [o * a, e, o * a], [o * a, 1, 0], [-o * a, 1, 0]], 2);
    face([[s * a, h, s * a], [s * a, h, -s * a], [s * a, 1, 0]], 3);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('kind', new BufferAttribute(new Float32Array(k), 1));
  return g;
}

function houseMaterial() {
  return new ShaderMaterial({
    side: DoubleSide, uniforms: { ...WEATHER, ...overcast() },
    vertexShader: `${PLACE} attribute float kind; attribute vec3 roof; flat varying vec3 top;
      void main(){
        // Half of the larger houses have a hipped roof: the ridge is shorter and the ends slope as well.
        bool hipped = fract(at.w * 7.3) < 0.5 && size.z > 5.0; float inset = hipped ? min(size.z * 0.46 / size.x, 0.4) : 0.0;
        vec3 p = position; part = kind;
        if (hipped && kind > 2.5) { part = 4.0; if (p.y < 0.9) p = vec3(sign(p.x) * 0.56, 0.58, sign(p.z) * 0.56); }
        if (roof.x < 0.0 && p.y > 0.9) p = vec3(p.x, 0.80, p.z); // a vine on its frame is only a little arched
        if (p.y > 0.9) p.x -= sign(p.x) * (inset + (hipped ? abs(p.x) - 0.5 : 0.0));
        q = p * size.xyz; half_ = size.xyz * vec3(0.5, 0.62, 0.5); own = at.w; street = size.w; top = roof;
        dull = overcast(at.xyz); w = stand(q, true); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec3 q, w; flat varying vec3 half_, top; flat varying float part, own, street;
      ${AIR}${WALLS}
      void main(){
        vec3 ray = w - cameraPosition, n = normalize(cross(dFdx(ray), dFdy(ray))); if (dot(n, ray) > 0.0) n = -n;
        vec3 c, glow = vec3(0.0); float open = 1.0, shine = 0.0, wall = 0.0;
        if (top.x < 0.0) {
          // No shed but a vine on a frame of pipes, as it shades nearly every yard here: leaves above, posts and deep shade below
          bool above = part > 1.5 && part < 2.5; vec2 s = above ? q.xz : vec2(q.x + q.z, q.y * 1.3); float px = max(length(dFdx(s)), length(dFdy(s)));
          float leaf = mix(0.5, puffs(s * 2.1 + own * 50.0), smoothstep(0.9, 0.2, px)) * 0.6 + mix(0.5, puffs(s * 6.3 + own * 20.0), smoothstep(0.35, 0.08, px)) * 0.4;
          // Shoots hang over the edge and leave gaps: no vine ends in a straight line.
          vec2 rim = half_.xz * 1.12 - abs(q.xz); if (above ? min(rim.x, rim.y) < 0.75 * (1.0 - leaf) * (1.0 - leaf) * 1.6 || leaf < 0.16 : q.y > half_.y - 0.5 && q.y < half_.y - 0.5 + 0.9 * (0.62 - leaf)) discard;
          c = mix(vec3(0.040, 0.062, 0.020), vec3(0.135, 0.175, 0.058), smoothstep(0.22, 0.80, leaf)) * (0.85 + 0.3 * own);
          if (!above) {
            float a = part < 0.5 ? q.x + half_.x : q.z + half_.z, wide = 2.0 * (part < 0.5 ? half_.x : half_.z), step_ = wide / max(floor(wide / 2.4), 1.0), post = abs(mod(a + 0.5 * step_, step_) - 0.5 * step_);
            c = mix(vec3(0.050, 0.048, 0.034), c, smoothstep(0.15, 0.30, q.y - half_.y + 0.45 + 0.6 * (leaf - 0.5))); c = mix(c, vec3(0.20, 0.22, 0.24), within(post, -1.0, 0.05, 0.7 * px) * 0.8);
            open = 0.6;
          } else if (!gl_FrontFacing) c *= 0.35;
        } else if (part > 1.5 && part < 2.5 || part > 3.5) {
          // Sheets of slate or painted steel, 1.1 by 1.7 m, no two weathered alike; from closer still their waves
          float along = part > 3.5 ? q.z : q.x, up = (q.y - half_.y) * 2.2; vec2 s = vec2(along / 1.1, up / 1.75), cell = floor(s), in_ = s - cell;
          float px = max(length(dFdx(s)), length(dFdy(s))), near = smoothstep(0.7, 0.15, px), tone = hash(cell + own * 91.0);
          c = mix(top, vec3(dot(top, vec3(0.33))) * vec3(1.04, 1.0, 0.94), 0.30);
          c *= 1.0 + near * (0.30 * (tone - 0.5) - 0.28 * within(in_.y, -0.1, 0.06, px) - 0.12 * within(in_.x, -0.1, 0.05, px));
          c *= 1.0 + 0.16 * sin(along * 41.9) * smoothstep(0.10, 0.02, length(vec2(dFdx(along), dFdy(along))));
          c = mix(c, vec3(0.16, 0.10, 0.065), 0.4 * near * step(0.93, hash(cell + own * 17.0)));
          c *= mix(0.86, 1.0, smoothstep(0.0, 0.8, q.y - half_.y));
          c = soaked(c, 0.62); shine = gl_FrontFacing ? 0.55 + 0.45 * tone * near : 0.0;
          if (!gl_FrontFacing) c *= 0.35;
        } else {
          wall = 1.0;
          bool end = part > 0.5; float a = end ? q.z + half_.z : q.x + half_.x, wide = 2.0 * (end ? half_.z : half_.x), y = q.y, px = 0.5 * max(length(vec2(dFdx(a), dFdy(a))), length(vec2(dFdx(y), dFdy(y))));
          bool home = half_.z > 2.6, yard = !end && q.z * street < 0.0;
          vec3 wash = plaster(home ? own : 0.34 + 0.6 * own); c = wash * (0.97 + 0.06 * hash(floor(vec2(a, y) * 1.3) + own));
          // Splashed earth at the foot, a grey plinth, and the shade under the eaves
          c = mix(c, vec3(0.24, 0.20, 0.155), 0.55 * smoothstep(0.75, 0.1, y)); if (home) c = mix(c, vec3(0.27, 0.26, 0.25), within(y, -2.0, 0.42, px));
          open = part < 2.5 ? smoothstep(half_.y - 0.15 - 0.8 * SUN.y, half_.y - 0.75 * SUN.y - 0.5, y) : 1.0;
          // The low sun of the dawn reaches a wall only above the shadow of what stands before it.
          if (part < 2.5) open *= mix(1.0, smoothstep(-0.25, 0.25, y - 0.9 - 1.9 * own), uDawn);
          if (home && part < 2.5) {
            // A window every 2.6 m or so; the yard side has the door and a glazed veranda in a third of the houses
            float count = max(floor(wide / 2.6), 1.0), step_ = wide / count, i = floor(a / step_), x = a - (i + 0.5) * step_, h = hash(vec2(i, own * 53.0 + part + (yard ? 7.0 : 0.0)));
            float sill = 0.95, head = min(2.35, half_.y - 0.35), window_ = end ? step(0.45, h) : 1.0, door = yard ? step(abs(i - floor(count * 0.5)), 0.1) : 0.0, low = mix(sill, 0.1, door), wide_ = mix(0.62, 0.48, door);
            float veranda = yard && fract(own * 13.7) < 0.36 ? 1.0 : 0.0; if (veranda > 0.0) { x = mod(a, 0.9) - 0.45; low = 0.8; wide_ = 0.41; window_ = 1.0; door = 0.0; head = half_.y - 0.3; }
            float frame = within(abs(x), -1.0, wide_ + 0.10, px) * within(y, low - 0.10, head + 0.10, px) * window_, pane = within(abs(x), veranda > 0.0 ? -1.0 : 0.03, wide_, px) * within(y, low, head, px) * window_;
            c = mix(c, h < 0.45 ? vec3(0.62, 0.62, 0.60) : h < 0.75 ? vec3(0.13, 0.26, 0.36) : vec3(0.25, 0.15, 0.08), frame);
            // Glass shows the sky it faces, dark rooms behind it
            vec3 glass = mix(vec3(0.030, 0.034, 0.038), vec3(0.16, 0.20, 0.25), 0.25 + 0.5 * hash(vec2(i, own * 31.0)));
            c = mix(c, door > 0.5 ? vec3(0.20, 0.12, 0.065) : glass, pane);
            glow = vec3(1.0, 0.62, 0.27) * 0.32 * pane * (1.0 - door) * step(0.62, hash(vec2(i, own * 77.0))) * uNight;
          } else if (part < 2.5) c = mix(c, vec3(0.085, 0.07, 0.055), within(a, wide * 0.5 - 0.55, wide * 0.5 + 0.55, px) * within(y, -1.0, 1.85, px) * (yard ? 1.0 : 0.0));
        }
        if (wall > 0.0) c = soaked(c, 0.80 - 0.18 * puffs(vec2((q.x + q.z) * 1.1, q.y * 0.35) + own * 30.0));
        gl_FragColor = vec4(air(lit(c, n, open) + (shine > 0.0 ? film(ray, n, shine) : vec3(0.0)), ray, cameraPosition.y) + veil(glow, ray, cameraPosition.y) * uNight, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The walls round one yard: along the street, down one side, and between it and the yard behind */
function fence() {
  const p: number[] = [], k: number[] = [], t = 0.14;
  // Each corner is a share of the yard's size plus a part of the wall's thickness.
  for (const [part, ax, az, bx, bz] of [[0, 0, 0, 1, 0], [1, 0, 0, 0, 1], [2, 0, 1, 1, 1]]) {
    const nx = bz - az ? t : 0, nz = bx - ax ? t : 0, at = (e: number, side: number, y: number) => [e ? bx : ax, y, e ? bz : az, nx * side, nz * side];
    for (const q of [[at(0, -1, 0), at(1, -1, 0), at(1, -1, 1), at(0, -1, 1)], [at(0, 1, 0), at(1, 1, 0), at(1, 1, 1), at(0, 1, 1)], [at(0, -1, 1), at(1, -1, 1), at(1, 1, 1), at(0, 1, 1)]])
      for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...q[i].slice(0, 3)); k.push(part, q[i][3], q[i][4]); }
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('kind', new BufferAttribute(new Float32Array(k), 3));
  return g;
}

function fenceMaterial() {
  return new ShaderMaterial({
    side: DoubleSide, uniforms: { ...WEATHER, ...overcast() },
    vertexShader: `${PLACE} attribute vec3 kind;
      void main(){
        part = kind.x; own = at.w; street = size.w; half_ = size.xyz * 0.5;
        // Beyond some hundred metres a wall two metres high is less than a pixel: it sinks into its painted line.
        float away = distance(cameraPosition.xz, at.xz), high = (part < 0.5 ? 2.1 + 0.5 * fract(own * 5.1) : 1.75) * smoothstep(620.0, 480.0, away);
        q = vec3((position.x - 0.5) * size.x + kind.y, position.y * (high + 1.0) - 1.0, ((position.z - 0.5) * size.z + kind.z) * -street);
        dull = overcast(at.xyz); w = stand(q, false); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        if (away > 620.0 || (part > 1.5 && street > 0.0)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec3 q, w; flat varying vec3 half_; flat varying float part, own, street;
      ${AIR}${WALLS}
      void main(){
        vec3 ray = w - cameraPosition, n = normalize(cross(dFdx(ray), dFdy(ray))); if (dot(n, ray) > 0.0) n = -n;
        float a = part > 0.5 && part < 1.5 ? q.z : q.x, px = 0.5 * max(length(vec2(dFdx(a), dFdy(a))), length(vec2(dFdx(q.y), dFdy(q.y))));
        vec3 c = plaster(part < 0.5 ? 0.2 + 0.75 * fract(own * 3.7) : 0.36 + 0.5 * fract(own * 9.1)) * (0.93 + 0.10 * hash(floor(vec2(a, q.y) * vec2(0.7, 2.0)) + own));
        // Rain has washed it in streaks, here and there the plaster is gone down to the clay, and a row of bricks lies on top.
        float fine = smoothstep(0.25, 0.05, px), stain = puffs(vec2(a * 0.55, q.y * 0.8) + own * 40.0), run = mix(0.5, puffs(vec2(a * 5.0, q.y * 0.5) + own * 17.0), fine);
        c *= 0.66 + 0.42 * stain + 0.30 * run * smoothstep(0.4, 2.2, q.y); c = mix(c, vec3(0.30, 0.225, 0.15), 0.7 * smoothstep(0.62, 0.72, mix(0.5, puffs(vec2(a * 1.3, q.y * 1.7) + own * 90.0), fine)) * step(0.45, fract(own * 6.7)));
        c = mix(c, vec3(0.24, 0.20, 0.155), 0.6 * smoothstep(0.8, 0.0, q.y));
        if (part < 0.5) {
          // The gate for a car, two leaves of painted steel
          float x = a - (fract(own * 23.0) - 0.5) * (half_.x * 2.0 - 5.0), hue = fract(own * 41.0), gate = within(abs(x), -1.0, 1.6, px) * step(q.y, 2.05);
          vec3 paint = hue < 0.35 ? vec3(0.085, 0.14, 0.19) : hue < 0.6 ? vec3(0.07, 0.17, 0.12) : hue < 0.85 ? vec3(0.17, 0.085, 0.05) : vec3(0.30, 0.30, 0.30);
          c = mix(c, paint * (1.0 - 0.5 * within(abs(x), -1.0, 0.03, px)), gate);
        }
        c = soaked(c, 0.72 - 0.26 * run * smoothstep(0.3, 2.0, q.y));
        gl_FragColor = vec4(air(lit(c, n, 1.0 - 0.75 * uDawn * smoothstep(1.7, 1.1, q.y)), ray, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** So many houses stand at most, 14 triangles each. */
const MOST = 8000;
/** Within so many blocks the sheds and vines stand as well */
const SHEDS = 2.5;

/** The houses painted in town.webp, standing on their painted roofs in the blocks round the viewer, each in its walled yard. */
export function houses(townAt: TownAt) {
  // The widest roofs first, so that from further off the sheds and vines can be left out: there the paint on the ground is enough for them.
  const sorted: number[][] = []; for (let k = 0; k < town.houses.length; k += 6) sorted.push(town.houses.slice(k, k + 6));
  const homes = sorted.sort((a, b) => b[2] * b[3] - a[2] * a[3]).flat(), yards = town.yards, reach = 4;
  const make = (g: InstancedBufferGeometry, m: ShaderMaterial, most: number, roofs: boolean) => {
    const a = (name: string, n: number) => { const b = new InstancedBufferAttribute(new Float32Array(most * n), n); g.setAttribute(name, b); return b; };
    const at = a('at', 4), size = a('size', 4), roof = roofs ? a('roof', 3) : null, mesh = new Mesh(g, m);
    g.instanceCount = 0; mesh.frustumCulled = false;
    return { mesh, at, size, roof, g };
  };
  const built = make(shape(), houseMaterial(), MOST, true), walls = make(fence(), fenceMaterial(), yards.length / 5 * 16, false);
  const c = new Color(), own = (x: number, z: number) => { const s = Math.sin(x * 12.99 + z * 78.23) * 43758.55; return s - Math.floor(s); };
  // What stands in one block is worked out once; flying on, only the row of blocks that comes into reach is new.
  interface Built { homes: number; at: number[]; size: number[]; roof: number[]; wallAt: number[]; wallSize: number[] }
  let last = NaN, ready = NaN, fx = 0, fz = 0, known = new Map<number, Built>();
  const block = (i: number, j: number) => {
    const b: Built = { homes: 0, at: [], size: [], roof: [], wallAt: [], wallSize: [] }, [mx, mz] = world((i + 0.5) * BLOCK, (j + 0.5) * BLOCK);
    if (townAt(mx, mz) + townAt(mx + 90, mz) + townAt(mx - 90, mz) + townAt(mx, mz + 90) + townAt(mx, mz - 90) < 0.3) return b;
    for (let k = 0; k < homes.length; k += 6) {
      const [x, z] = world(i * BLOCK + homes[k], j * BLOCK + homes[k + 1]);
      if (townAt(x, z) < 0.28) continue;
      // Six in ten of the small roofs are vines, which reach further over the yard.
      const vine = homes[k + 3] < 5 && own(x + 3, z) < 0.6, far = vine ? 1.3 : 1;
      b.homes++; b.at.push(x, drawnHeight(x, z) - 0.3, z, own(x, z)); b.size.push(homes[k + 2] * far, homes[k + 4] + 0.3, homes[k + 3] * far, homes[k + 1] % 65 < 32 ? -1 : 1);
      c.setHex(homes[k + 5]); b.roof.push(vine ? -1 : c.r, c.g, c.b);
    }
    for (let k = 0; k < yards.length; k += 5) {
      const [x, z] = world(i * BLOCK + yards[k] + yards[k + 2] / 2, j * BLOCK + yards[k + 1] + yards[k + 3] / 2);
      if (townAt(x, z) < 0.28) continue;
      b.wallAt.push(x, drawnHeight(x, z), z, own(x, z)); b.wallSize.push(yards[k + 2], 1, yards[k + 3], yards[k + 4]);
    }
    return b;
  };
  return {
    meshes: [built.mesh, walls.mesh],
    show(on: boolean) { built.mesh.visible = walls.mesh.visible = on; },
    /** `to`: where the camera looks. What lies well behind it is not drawn. */
    update(eye: Vector3, to?: Vector3) {
      const high = eye.y - groundHeight(eye.x, eye.z);
      built.mesh.visible = high < 700; walls.mesh.visible = high < 450;
      if (high > 1800) return;
      const [u, v] = local(eye.x, eye.z), ci = Math.round(u / BLOCK), cj = Math.round(v / BLOCK);
      // Two blocks a frame are worked out ahead: on the way down, and the next row before it comes into reach. So no single frame has to wait.
      if (ready !== ci * 10_000 + cj) {
        let left = 2;
        ahead: for (let i = ci - reach - 2; i <= ci + reach + 1; i++) for (let j = cj - reach - 2; j <= cj + reach + 1; j++) {
          const id = i * 10_000 + j; if (known.has(id)) continue;
          if (!left--) break ahead;
          known.set(id, block(i, j));
        }
        if (left >= 0) ready = ci * 10_000 + cj;
      }
      if (!built.mesh.visible) return;
      const flat = to ? Math.hypot(to.x, to.z) : 0, tx = flat > 0.85 ? to!.x / flat : 0, tz = flat > 0.85 ? to!.z / flat : 0;
      // Gathered anew in the next block, and when the camera has turned by some 15 degrees or begins to look steeply down
      if (last === ci * 10_000 + cj && (tx || tz ? tx * fx + tz * fz > 0.966 : !fx && !fz)) return;
      last = ci * 10_000 + cj; fx = tx; fz = tz;
      // The nearest blocks first, until the houses run out
      const near: [number, number, number][] = [];
      for (let i = ci - reach - 1; i <= ci + reach; i++) for (let j = cj - reach - 1; j <= cj + reach; j++) near.push([(i + 0.5 - ci) ** 2 + (j + 0.5 - cj) ** 2, i, j]);
      near.sort((a, b) => a[0] - b[0]);
      let n = 0, f = 0; const kept = new Map<number, Built>();
      for (const [away, i, j] of near) {
        const id = i * 10_000 + j, b = known.get(id) ?? block(i, j), m = away < SHEDS * SHEDS ? b.homes : Math.ceil(b.homes * 0.625), [mx, mz] = world((i + 0.5) * BLOCK, (j + 0.5) * BLOCK); kept.set(id, b);
        if ((mx - eye.x) * fx + (mz - eye.z) * fz < -260) continue;
        if (n + m < MOST) { built.at.array.set(m < b.homes ? b.at.slice(0, m * 4) : b.at, n * 4); built.size.array.set(m < b.homes ? b.size.slice(0, m * 4) : b.size, n * 4); built.roof!.array.set(m < b.homes ? b.roof.slice(0, m * 3) : b.roof, n * 3); n += m; }
        if (Math.abs(i + 0.5 - ci) > 2 || Math.abs(j + 0.5 - cj) > 2) continue;
        walls.at.array.set(b.wallAt, f * 4); walls.size.array.set(b.wallSize, f * 4); f += b.wallAt.length / 4;
      }
      // Those just out of reach stay known as well.
      for (const [id, b] of known) { const j = ((id % 10_000) + 15_000) % 10_000 - 5000, i = (id - j) / 10_000; if (Math.abs(i + 0.5 - ci) < reach + 3 && Math.abs(j + 0.5 - cj) < reach + 3) kept.set(id, b); }
      known = kept;
      built.g.instanceCount = n; walls.g.instanceCount = f;
      for (const b of [built, walls]) for (const a of [b.at, b.size, b.roof]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, (b === built ? n : f) * a.itemSize); a.needsUpdate = true; }
    },
  };
}
