import { SIGHT } from './nightsight';
import {
  BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  DataTexture, DoubleSide, LinearFilter, LineBasicMaterial, RGFormat, RedFormat, LinearMipmapLinearFilter, LineSegments, Matrix4, Mesh, MeshLambertMaterial, AdditiveBlending, Points, Quaternion, ShaderMaterial, Sphere, Vector3, Vector4,
} from 'three';
import { WINTER, loadWinter, type Assets } from '../assets';
import { RUN, creek, floor, gorge, middle } from '../sim/gorge';
import { CELLS, INNER, drawnHeight, groundHeight, inGorge, setGorge, type setRelief } from '../sim/terrain-height';
import { AIR, ALOFT, SPILL, SUN_DIR, withAir, WEATHER } from './air';
import { blocked, paved } from '../sim/field';
import { OVERCAST, WIDE, overcast } from './sky';
import { Builder, M } from './solid';
import { villageShade } from './shadows';
import town from './town.json';
import { STEPS, corners, reaches } from './coarser';
import { createTraffic } from './traffic';
import { bridged, createSpans, crossings } from './spans';
import { onLake } from '../sim/lakes';
import { RIVERS } from '../sim/rivers';
import { createRocks } from './rocks';
import { yards } from './yards';
import { createCity, lamps as mainLamps } from './city';
import { gatherer } from './gather';
import { createGates, gates } from './gates';
import { RAIL, createRail } from './rail';
import { BLOCK, COS, SIN, LANES, TURN, GRID, houses, local, straight, world } from './village';

/** Pixels across detail.webp */
const DETAIL = 512;
const NEAR = INNER * 2, MID = 49_152, FAR = WIDE;
/** Side of the map of the towns, land.webp: dots of 48 m, see tools/find_villages.py */
const LAND = 2134 * 48;

/** One square of ground, cut into blocks so that the ones behind the pilot are skipped. */
function ground(span: number, cells: number, blocks: number, hole: number, material: ShaderMaterial) {
  const group = new Group();
  const size = cells / blocks, n = size + 1, step = span / cells;
  const levels = STEPS.map((k) => new BufferAttribute(corners(size, k), 1));
  const v = new Vector3();
  for (let bj = 0; bj < blocks; bj++) {
    for (let bi = 0; bi < blocks; bi++) {
      const x0 = bi * size * step - span / 2, z0 = bj * size * step - span / 2;
      const inside = Math.max(Math.abs(x0), Math.abs(z0), Math.abs(x0 + size * step), Math.abs(z0 + size * step));
      if (inside <= hole - 400) continue;
      const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
      for (let j = 0, k = 0; j < n; j++) {
        for (let i = 0; i < n; i++, k += 3) {
          const x = x0 + i * step, z = z0 + j * step;
          // Under the finer square this one dips away, so the two never fight for a pixel.
          const dip = Math.max(Math.abs(x), Math.abs(z)) < hole - 250 ? 90 : 0;
          pos[k] = x; pos[k + 1] = groundHeight(x, z) - dip; pos[k + 2] = z;
          v.set(groundHeight(x - step, z) - groundHeight(x + step, z), 2 * step,
            groundHeight(x, z - step) - groundHeight(x, z + step)).normalize();
          nor[k] = v.x; nor[k + 1] = v.y; nor[k + 2] = v.z;
        }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3));
      g.setAttribute('normal', new BufferAttribute(nor, 3));
      g.setIndex(levels[0]);
      g.computeBoundingSphere();
      const mesh = new Mesh(g, material);
      mesh.userData.reaches = reaches(pos, nor, size);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  }
  /** Blocks far enough away are drawn with fewer triangles; `fine`: none of them, where another piece of ground is cut into this one. */
  group.userData.update = (eye: Vector3, fine: boolean) => {
    for (const m of group.children as Mesh[]) {
      const ball = m.geometry.boundingSphere!, far = eye.distanceTo(ball.center) - ball.radius, from = m.userData.reaches as number[];
      let k = 0; if (!fine) for (let i = 1; i < from.length; i++) if (far > from[i]) k = i;
      if (m.geometry.index !== levels[k]) m.geometry.setIndex(levels[k]);
    }
  };
  return group;
}

/** How thickly conifers stand, 0 to 1: dense along the foot of the walls, thinner upwards, in stands with snow between them */
function wooded(x: number, z: number, y: number, steep: number) {
  const m = middle(z), d = Math.abs(x - m), up = y - floor(z);
  const stand = 0.5 + 0.28 * Math.sin(x / 190 + 1.3 * Math.sin(z / 370)) + 0.28 * Math.sin(z / 240 + x / 430 + 2 * Math.sin(x / 510)) + 0.16 * Math.sin(x / 57 + z / 71);
  const high = 1 - Math.min(Math.max((up - 260) / 230, 0), 1), rock = 1 - Math.min(Math.max((steep - 1.15) / 0.7, 0), 1), open = Math.min(Math.max((d - 125) / 110, 0), 1);
  const near = Math.min(Math.max((Math.hypot(x - middle(RUN.target), z - RUN.target) - 300) / 220, 0), 1);
  return Math.min(Math.max((stand - 0.10) * 2.0, 0), 1) * high * rock * open * near * Math.min(Math.max((1500 - d) / 300, 0), 1);
}

/** Far from the sun's reach: 1 where a mountain stands between this spot and the sun */
function shaded(p: ReturnType<typeof gorge>, i: number, j: number) {
  const flat = Math.hypot(SUN_DIR.x, SUN_DIR.z), sx = SUN_DIR.x / flat, sz = SUN_DIR.z / flat, rise = SUN_DIR.y / flat * p.step, y = p.h[j * p.nx + i];
  let most = -99;
  for (let k = 1.5; k < 48; k *= 1.13) {
    const u = Math.round(i + sx * k), v = Math.round(j + sz * k);
    if (u < 0 || v < 0 || u >= p.nx || v >= p.nz) break;
    most = Math.max(most, (p.h[v * p.nx + u] - y - rise * k) / (4 + k));
  }
  return Math.min(Math.max(most * 0.5 + 0.5, 0), 1);
}

const ROUND = [[-2, 0], [2, 0], [0, -2], [0, 2], [-3, -3], [3, 3], [-3, 3], [3, -3]];
/** The gorge of the mission, in the same blocks and with the same normals, but finer */
function patchGround(material: ShaderMaterial) {
  const p = gorge(), size = 64, n = size + 1, group = new Group(), v = new Vector3();
  setGorge(p);
  const index = new Uint16Array(size * size * 6);
  for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k += 6) { const a = j * n + i; index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k); }
  const shared = new BufferAttribute(index, 1), high = (i: number, j: number) => p.h[Math.min(Math.max(j, 0), p.nz - 1) * p.nx + Math.min(Math.max(i, 0), p.nx - 1)];
  for (let bj = 0; bj + size < p.nz; bj += size) for (let bi = 0; bi + size < p.nx; bi += size) {
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), lie = new Float32Array(n * n * 4);
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 3) {
      const a = bi + i, b = bj + j;
      pos[k] = p.x0 + a * p.step; pos[k + 1] = high(a, b); pos[k + 2] = p.z0 + b * p.step;
      v.set(high(a - 1, b) - high(a + 1, b), 2 * p.step, high(a, b - 1) - high(a, b + 1)).normalize().toArray(nor, k);
      const x = pos[k], z = pos[k + 2];
      const o = k / 3 * 4;
      lie[o] = shaded(p, Math.min(a, p.nx - 1), Math.min(b, p.nz - 1)); lie[o + 1] = wooded(x, z, pos[k + 1], Math.sqrt(1 - v.y * v.y) / v.y);
      const off = x - middle(z) - creek(z);
      // No water runs over the two saddles.
      lie[o + 2] = Math.abs(z - RUN.ridge) < 950 || Math.abs(z - RUN.wall) < 850 ? (off > 0 ? 3000 : 2) : Math.max(2, 1000 + off);
      // Hollows gather snow, ribs are blown bare: height against the mean of the surroundings
      let mean = 0; for (const [di, dj] of ROUND) mean += high(a + di, b + dj);
      lie[o + 3] = (mean / ROUND.length - pos[k + 1]) / 14;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('lie', new BufferAttribute(lie, 4)); g.setIndex(shared); g.computeBoundingSphere();
    const mesh = new Mesh(g, material); mesh.matrixAutoUpdate = false; group.add(mesh);
  }
  return group;
}

/** The forest of the mission. It is cut into stretches of the gorge, and only the ones around the viewer are drawn. */
function spruces() {
  const rnd = random(51), group = new Group(), long = 1536, list: number[][] = [], reach = 3600;
  for (let tries = 0; tries < 360_000 && list.length < 52_000; tries++) {
    const z = -47_900 + rnd() * 18_200, d = 60 + rnd() ** 1.3 * 1150, x = middle(z) + (rnd() < 0.5 ? -d : d), y = groundHeight(x, z);
    const steep = Math.hypot(groundHeight(x + 12, z) - groundHeight(x - 12, z), groundHeight(x, z + 12) - groundHeight(x, z - 12)) / 24;
    const thick = wooded(x, z, y, steep), lone = d > 80 && steep < 1.2 && Math.hypot(x - middle(RUN.target), z - RUN.target) > 260 ? 0.016 : 0;
    if (rnd() > Math.max(thick ** 1.5, lone)) continue;
    const up = Math.min(Math.max((y - floor(z)) / 400, 0), 1);
    list.push([x, y - 0.6, z, (18 + 24 * rnd() ** 1.4) * (1 - 0.4 * up) * (thick < 0.1 ? 0.75 : 1), rnd()]);
  }
  const p = gorge();
  for (let z0 = -48_128; z0 < -29_000; z0 += long) {
    const part = list.filter((t) => t[2] >= z0 && t[2] < z0 + long);
    if (!part.length) continue;
    const at = new Float32Array(part.length * 4), look = new Float32Array(part.length * 4);
    part.forEach(([x, y, z, size, own], i) => {
      at.set([x, y, z, size], i * 4);
      // Mostly the dark ones; some with snow, a few dead
      const kind = own < 0.62 ? 3 + Math.floor(own / 0.62 * 5) : own < 0.72 ? Math.floor((own - 0.62) * 30) : own < 0.97 ? 8 + Math.floor((own - 0.72) / 0.25 * 6) : 14 + Math.floor((own - 0.97) * 66);
      look.set([0.75 + 0.45 * rnd(), shaded(p, Math.round((x - p.x0) / p.step), Math.round((z - p.z0) / p.step)), Math.min(kind, 15), rnd()], i * 4);
    });
    const m = conifers(at, look, reach, new Vector3(middle(z0 + long / 2), floor(z0 + long / 2) + 150, z0 + long / 2)); m.userData.middle = z0 + long / 2; group.add(m);
  }
  return { group, update(eye: Vector3) { for (const m of group.children) m.visible = Math.abs(eye.z - (m.userData.middle as number)) < reach + long / 2; } };
}

/** Photographs of conifers that turn to the viewer, their bright side to the sun, and their shadows on the snow */
function conifers(at: Float32Array, look: Float32Array, reach: number, centre: Vector3) {
  const g = new InstancedBufferGeometry();
  g.boundingSphere = new Sphere(centre, 1800);
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('at', new InstancedBufferAttribute(at, 4)); g.setAttribute('look', new InstancedBufferAttribute(look, 4));
  g.instanceCount = at.length / 4;
  const uniforms = { ...WEATHER, sheet: { value: WINTER.spruces } }, group = new Group(), sun = Math.hypot(SUN_DIR.x, SUN_DIR.z);
  const cell = `vec2 cell(float kind, float x, float y){ return vec2((mod(kind, 8.0) + x * 0.97 + 0.5) / 8.0, (floor(kind / 8.0) + 0.998 - y * 0.99) * 0.5); }`;
  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms,
    vertexShader: `attribute vec4 at, look; varying vec2 u; varying vec4 l; varying vec3 w; ${cell}
      void main(){
        vec2 to = normalize(cameraPosition.xz - at.xz), right = vec2(to.y, -to.x), sun = vec2(${(SUN_DIR.x / sun).toFixed(4)}, ${(SUN_DIR.z / sun).toFixed(4)});
        // The pictures were lit from the left.
        float x = dot(right, sun) > 0.0 ? -position.x : position.x;
        u = cell(look.z, x, position.y);
        float away = distance(cameraPosition, at.xyz), size = at.w * (1.0 - 0.75 * smoothstep(${(reach * 0.75).toFixed(1)}, ${reach.toFixed(1)}, away));
        // How far the sun is behind the viewer, how high on the tree, a number of its own
        l = vec4(look.x, look.y, 0.5 + 0.5 * dot(to, sun) + 0.35 * position.x * 2.0 * dot(right, sun), position.y);
        w = at.xyz + vec3(right.x, 0.0, right.y) * position.x * size * 0.40 + vec3(0.0, position.y * size, 0.0);
        gl_Position = away > ${reach.toFixed(1)} ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying vec4 l; varying vec3 w; uniform sampler2D sheet;
      ${AIR}
      void main(){
        vec4 t = texture2D(sheet, u); float d = distance(w, cameraPosition);
        // Shrunken copies of a tree get thinner; a lower bar far away keeps the crowns full.
        if (t.a < mix(0.45, 0.16, smoothstep(150.0, 1500.0, d))) discard;
        vec3 c = t.rgb; float grey = dot(c, vec3(0.3, 0.6, 0.1)), white = smoothstep(0.02, 0.10, c.b - 0.75 * c.r + 0.02) * smoothstep(0.12, 0.4, grey);
        // Olive instead of yellow at the tips
        c = mix(c, vec3(grey * 0.72, grey * 0.98, grey * 0.62), 0.85 * (1.0 - white));
        float sunny = clamp(l.z, 0.0, 1.0) * (1.0 - l.y * 0.85) * mix(0.55, 1.0, l.w);
        c *= l.x * (vec3(0.38, 0.47, 0.58) + vec3(0.86, 0.84, 0.74) * sunny);
        gl_FragColor = vec4(air(c, w - cameraPosition, cameraPosition.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const far = 2000, dark = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -300, uniforms,
    vertexShader: `attribute vec4 at, look; varying vec2 u; varying float fade; ${cell}
      void main(){
        float away = distance(cameraPosition, at.xyz);
        u = cell(look.z, position.x, position.y); fade = (1.0 - smoothstep(${(far * 0.6).toFixed(1)}, ${far.toFixed(1)}, away)) * (1.0 - look.y);
        vec2 s = vec2(${(-SUN_DIR.x / sun).toFixed(5)}, ${(-SUN_DIR.z / sun).toFixed(5)}), q = at.xz + (vec2(s.y, -s.x) * position.x * 0.40 + s * position.y * ${(sun / SUN_DIR.y * 0.8).toFixed(4)}) * at.w;
        gl_Position = away > ${far.toFixed(1)} || look.y > 0.95 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(q.x, at.y + 0.9, q.y, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying float fade; uniform sampler2D sheet;
      void main(){ gl_FragColor = vec4(0.030, 0.055, 0.095, smoothstep(0.1, 0.7, texture2D(sheet, u).a) * 0.62 * fade); }`,
  }));
  dark.renderOrder = 2;
  group.add(mesh, dark);
  return group;
}

/** 1, and more on a phone that cannot keep up: the ground then drops its fine layers that many times nearer */
export const THRIFT = { value: 1 };

/** Two numbers for each spot: how far inside the gravel of a river it lies (180 is its edge, one step a metre; 0 is far from any), and 255 less the metres to the middle of the river. 32 m to a pixel. */
const RIVER = 1536, riverBed = new Uint8Array(RIVER * RIVER * 2);
function riverMap() {
  const size = MID / RIVER, reach = 180;
  for (const [w0, w1, ...p] of RIVERS) for (let k = 0; k + 3 < p.length; k += 2) {
    const ax = p[k], az = p[k + 1], dx = p[k + 2] - ax, dz = p[k + 3] - az, long = dx * dx + dz * dz || 1, half = w0 + (w1 - w0) * k / p.length, far = half + reach;
    const cell = (v: number) => Math.min(Math.max(Math.floor((v + MID / 2) / size), 0), RIVER - 1);
    for (let j = cell(Math.min(az, az + dz) - far), to = cell(Math.max(az, az + dz) + far); j <= to; j++) for (let i = cell(Math.min(ax, ax + dx) - far), end = cell(Math.max(ax, ax + dx) + far); i <= end; i++) {
      const x = (i + 0.5) * size - MID / 2 - ax, z = (j + 0.5) * size - MID / 2 - az, t = Math.min(Math.max((x * dx + z * dz) / long, 0), 1);
      const off = Math.hypot(x - t * dx, z - t * dz), at = (j * RIVER + i) * 2;
      if (reach + half - off > riverBed[at]) { riverBed[at] = reach + half - off; riverBed[at + 1] = Math.max(255 - off, 0); }
    }
  }
  const t = new DataTexture(riverBed, RIVER, RIVER, RGFormat); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true;
  return t;
}
/** Is this spot in the bed of a river, or within `near` metres of it */
function inRiver(x: number, z: number, near = 0) {
  const i = Math.floor((x / MID + 0.5) * RIVER), j = Math.floor((z / MID + 0.5) * RIVER);
  return i >= 0 && j >= 0 && i < RIVER && j < RIVER && riverBed[(j * RIVER + i) * 2] > 180 - near;
}

function groundMaterial(a: Assets) {
  // Read up to six times for one spot, so each reading has to be cheap.
  WINTER.rock.anisotropy = 2;
  return new ShaderMaterial({
    uniforms: { ...WEATHER, thrift: THRIFT, near: { value: a.near }, mid: { value: a.mid }, far: { value: a.far }, detail: { value: a.detail }, land: { value: null }, town: { value: a.town }, field: { value: a.field }, sheet: { value: a.materials }, cliff: { value: WINTER.rock }, ...overcast(), thrown: { value: null }, river: { value: riverMap() }, cut: { value: new Vector4() }, snow: { value: 0 } },
    // Under a finer piece of ground the coarse one sinks out of sight.
    vertexShader: `attribute vec4 lie; varying vec3 w, nrm; varying vec4 l; uniform vec4 cut;
      void main(){ w = position; nrm = normal; l = lie; if (all(greaterThan(w.xz, cut.xy)) && all(lessThan(w.xz, cut.zw))) w.y -= 1500.0; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `precision highp sampler2DArray;
      varying vec3 w, nrm; varying vec4 l; uniform sampler2DArray sheet;
      uniform float snow, thrift; uniform sampler2D near, mid, far, detail, land, town, field, cliff, thrown, river;
      ${AIR} ${SPILL} ${ALOFT} ${GRID} ${OVERCAST}
      /** Bushes strewn over a slope: x how much of this spot is leaf, y how much is their shadow. Too small to see, they melt into an even tone. */
      // Outside the better pictures every stretch of farms has its own habits: which way the strips run, how narrow they are, what is mostly sown.
      vec3 habit(vec2 cell, float m){ return m < 23000.0 ? vec3(0.0, 1.0, 1.0) : vec3(step(0.5, fract(sin(dot(floor(cell / vec2(9.0, 5.0)), vec2(39.3, 11.1))) * 917.3)), 0.6 + 1.3 * fract(sin(dot(floor((cell + 3.0) / vec2(13.0, 7.0)), vec2(17.9, 53.7))) * 611.7), 0.45 + 1.7 * fract(sin(dot(floor((cell + 5.0) / vec2(11.0, 8.0)), vec2(71.1, 23.9))) * 373.1)); }
      // How much of a pixel a line covers that is this far away and this wide to each side
      // The same whole numbers as in streetLamps: which lamps are dead, which streets have white ones
      float lampOut(float post, float street){ return mod(floor(post / 4.0) * 5.0 + street * 11.0, 13.0) < 2.5 || mod(post * 3.0 + street * 5.0, 11.0) < 0.5 ? 1.0 : 0.0; }
      float lampWhite(float post, float street){ return mod(street * 7.0 + floor(post / 16.0) * 3.0, 5.0) < 0.5 ? 1.0 : 0.0; }
      float line(float away, float wide, float px){ return clamp((wide - away) / max(px, 0.3) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * wide / px); }
      vec2 scrub(vec2 p, float size, float share, float pixel){
        vec2 cell = floor(p / size), q = p / size - cell;
        float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 4375.85), h2 = fract(h * 57.31), h3 = fract(h * 311.7);
        float r = 0.13 + 0.15 * h3, on = step(h2, share), blur = clamp(pixel / size, 0.03, 1.0);
        vec2 at = vec2(0.36 + 0.2 * h, 0.36 + 0.2 * fract(h * 91.7)), away = at - normalize(SUN.xz) * r * 1.1;
        float leaf = on * smoothstep(r + blur, r - blur, length(q - at)), shade = on * smoothstep(r + blur, r - blur, length((q - away) * vec2(1.0, 1.0)));
        float gone = smoothstep(0.25, 0.7, pixel / size);
        return mix(vec2(leaf, shade * (1.0 - leaf)), vec2(share * 0.13, share * 0.11), gone);
      }
      /** The photograph of a snowy cliff, from the side on walls and from above on slopes, at one size */
      vec3 crag(vec3 q, vec3 qx, vec3 qy, vec3 k, float size){
        vec3 c = vec3(0.0); q /= size; qx /= size; qy /= size;
        if (k.x > 0.0) c += k.x * textureGrad(cliff, vec2(q.z, -q.y), vec2(qx.z, -qx.y), vec2(qy.z, -qy.y)).rgb;
        if (k.z > 0.0) c += k.z * textureGrad(cliff, vec2(q.x, -q.y) + 0.37, vec2(qx.x, -qx.y), vec2(qy.x, -qy.y)).rgb;
        if (k.y > 0.0) c += k.y * textureGrad(cliff, q.xz + 0.71, qx.xz, qy.xz).rgb;
        return c;
      }
      /** Winter mountains for the mission: rock where it is steep, snow on ledges and slopes, dark woods, the mountains' own shadows.
          l: in another mountain's shadow, how wooded, 1000 plus the metres to the stream. Outside the gorge all three are 0. */
      vec3 winter(vec3 base, float d){
        vec3 n = normalize(nrm); vec2 p = w.xz;
        vec3 b1 = d < 900.0 ? texture2D(detail, p / 9.0).rgb - 0.5 : vec3(0.0), b2 = texture2D(detail, p.yx / 61.0 + 0.3).rgb - 0.5, b3 = texture2D(detail, p / 430.0).rgb - 0.5, b4 = texture2D(detail, p.yx / 2700.0).rgb - 0.5;
        float f1 = exp(-d / 220.0), f2 = exp(-d / 2600.0);
        vec3 k = pow(abs(n) * vec3(1.0, 0.9, 1.0), vec3(5.0)); k /= k.x + k.y + k.z;
        // Sides that hardly count are not read at all.
        k = max(k - 0.12, 0.0); k /= k.x + k.y + k.z;
        vec3 q = w + b3 * 26.0, qx = dFdx(w), qy = dFdy(w), turned = vec3(1.0, 1.0, -1.0);
        float steep = 1.0 - n.y;
        // On flat snow the rock would not show anyway.
        vec3 r1 = vec3(0.5), r2 = r1;
        if (steep > 0.045) { r2 = crag(q.zyx * turned, qx.zyx * turned, qy.zyx * turned, k.zyx, 530.0); r1 = d < 5000.0 ? crag(q, qx, qy, k, 118.0) : r2; }
        float g1 = dot(r1, vec3(0.33)), g2 = dot(r2, vec3(0.33)), near1 = exp(-d / 3600.0) * smoothstep(5000.0, 3800.0, d), photo = mix(g2, 0.62 * g1 + 0.38 * g2, near1);
        // Within a few hundred metres of a wall the photograph is read once more, seven times smaller: ledges and cracks instead of a smear
        float chip = 0.0;
        if (d < 700.0 && steep > 0.1) { chip = (dot(crag(q.zyx * turned, qx.zyx * turned, qy.zyx * turned, k.zyx, 17.0), vec3(0.33)) - 0.33) * smoothstep(700.0, 250.0, d) * smoothstep(0.1, 0.25, steep); photo += 0.42 * chip; }
        // How much snow the photograph shows here decides, together with the slope, where snow holds.
        float hold = smoothstep(0.40, 0.10, steep + 0.16 * b3.g + 0.08 * b2.g);
        float white = smoothstep(0.26, 0.40, photo + mix(-0.19, 0.62, hold) + 0.30 * b4.r + clamp(l.w, -0.9, 0.9) * 0.20);
        vec3 stone = mix(vec3(0.030, 0.032, 0.035), vec3(0.115, 0.108, 0.102), smoothstep(0.01, 0.17, mix(g2, g1, near1) + 0.16 * chip)) * (1.0 + 0.9 * chip) * (0.85 + 0.9 * b2.r * f2);
        // Snow: drifts of the wind, tracks of slides down the walls, crumbs
        float slide = (texture2D(detail, vec2(w.z / 47.0, w.y / 420.0)).r - 0.5) * smoothstep(0.05, 0.2, steep), drift = texture2D(detail, vec2(p.x / 31.0 + 0.4 * b3.r, p.y / 150.0)).g - 0.5;
        vec3 snowy = vec3(0.80, 0.83, 0.86) * (1.0 + 0.20 * slide + 0.16 * drift * f2 + 0.10 * b3.b + 0.07 * b1.r * f1);
        vec3 c = mix(stone, snowy, white);
        // Small firs and boulders that show through
        float pixel = max(length(dFdx(p)), length(dFdy(p)));
        vec2 dot1 = d > 5000.0 || steep > 0.5 ? vec2(0.0) : max(scrub(p + b2.rg * 5.0 + b1.rg * 3.0, 9.0, 0.03 + 0.9 * max(b3.r, 0.0), pixel), scrub(p.yx + b2.gr * 8.0 + b1.gr * 5.0, 21.0, 0.01 + 0.35 * max(b4.g + b3.g, 0.0), pixel)) * exp(-d / 6000.0) * smoothstep(5000.0, 3500.0, d) * smoothstep(0.5, 0.4, steep);
        c = mix(c, vec3(0.040, 0.046, 0.038), dot1.x * 0.9); c *= 1.0 - 0.45 * dot1.y * vec3(1.0, 0.9, 0.72);
        // The stream: dark water between undercut banks, bridged by snow here and there
        float side = abs(l.z - 1000.0 + 2.0 * b2.r) - 3.0 - 6.0 * b3.r, water = l.z > 0.0 ? (1.0 - smoothstep(-0.8, 0.8 + pixel, side)) * smoothstep(-0.2, -0.08, b3.b) : 0.0;
        c = mix(c, c * vec3(0.55, 0.64, 0.74), l.z > 0.0 ? (1.0 - smoothstep(0.0, 9.0, side)) * 0.5 : 0.0); c = mix(c, vec3(0.018, 0.030, 0.036), water);
        // Light: warm sun, blue sky, relief finer than the mesh
        vec3 fine = normalize(n + vec3(b2.r, 0.0, b2.g) * 0.55 * f2 + vec3(b3.r, 0.0, b3.g) * 0.7 * smoothstep(0.02, 0.2, steep) + vec3(b1.g, 0.0, b1.b) * 0.25 * f1);
        float sunny = clamp(dot(fine, SUN) * 1.25, 0.0, 1.2) * (1.0 - l.x);
        // Woods: under and beyond the trees that are drawn one by one, a dark cover with white gaps
        // From far off the grain of the picture would show as a pattern, so broad patches take over.
        float crown = l.y < 0.05 ? 0.5 : mix(texture2D(detail, p / 74.0).g + 0.6 * texture2D(detail, p.yx / 27.0).r * f2 - 0.3 * f2, 0.5 + 0.9 * b3.r + 0.5 * b4.b, smoothstep(2.0, 9.0, max(length(dFdx(p)), length(dFdy(p))))), cover = smoothstep(0.62, 0.30, crown + 0.55 - l.y * 0.95) * smoothstep(0.05, 0.35, l.y) * mix(0.35, 0.93, smoothstep(700.0, 2800.0, d));
        c = mix(c, vec3(0.034, 0.044, 0.032) * (0.7 + 0.8 * crown), cover);
        if (d < 6000.0 && steep < 0.3 && l.x < 0.95 && cover < 0.95) {
          // The snow on the valley floor is not a tablecloth: waves and hollows the wind left, and close by its sharp ridges, each bright towards the sun and blue behind
          vec2 to = normalize(SUN.xz), q3 = vec2(0.8 * p.x + 0.6 * p.y, 0.8 * p.y - 0.6 * p.x) + 5.0 * b2.rg;
          float wide = max(3.2, log2(max(pixel, 0.01) * ${(DETAIL / 640).toFixed(3)}) + 0.5), lee = textureLod(detail, (q3 - to * 11.0) / vec2(430.0, 900.0), wide).g - textureLod(detail, (q3 + to * 11.0) / vec2(430.0, 900.0), wide).g;
          float ridge = 0.0, fine_ = log2(max(pixel, 0.005) * ${(DETAIL / 13).toFixed(3)});
          if (d < 900.0) ridge = (textureLod(detail, q3 / vec2(13.0, 74.0), fine_).r - textureLod(detail, (q3 + vec2(0.9, 0.5)) / vec2(13.0, 74.0), fine_).r) * smoothstep(900.0, 600.0, d);
          sunny = clamp(sunny * (1.0 - clamp(0.08 + 4.2 * lee * smoothstep(6000.0, 3500.0, d) + 1.3 * ridge * exp(-d / 420.0), -0.05, 0.6) * smoothstep(0.3, 0.12, steep) * (1.0 - cover)), 0.0, 1.25);
        }
        c *= vec3(1.10, 1.03, 0.92) * sunny * 0.98 + vec3(0.16, 0.25, 0.34) * (0.75 + 0.25 * n.y); c *= vec3(0.92, 1.0, 1.01);
        float high = smoothstep(260.0, 560.0, w.y + 300.0 * b4.g + 120.0 * b3.r);
        return mix(base, c, max(high, step(1.0, l.z)));
      }
      void main(){
        vec2 p = w.xz;
        vec3 ray = w - cameraPosition;
        float d = length(ray) * thrift, m = max(abs(p.x), abs(p.y)); // a weak phone sees the fine things only from closer by
        vec3 c = vec3(0.0);
        // Under the rain cloud or the fog, seen from above: no need to work out ground that nobody sees
        if (clearly(cameraPosition.y, w.y, length(ray)) < 0.005) {
          gl_FragColor = vec4(shroud(normalize(ray), cameraPosition.y), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        if (snow < 0.5 || l.z < 1.0) {
        c = texture2D(far, p / ${FAR.toFixed(1)} + 0.5).rgb;
        c = mix(texture2D(mid, p / ${MID.toFixed(1)} + 0.5).rgb, c, smoothstep(20500.0, 24000.0, m));
        c = mix(texture2D(near, p / ${NEAR.toFixed(1)} + 0.5).rgb, c, smoothstep(8600.0, 10100.0, m));
        }

        if (snow > 0.0) {
          c = winter(c * vec3(0.8, 0.82, 0.86), d);
          gl_FragColor = vec4(air(c, ray, cameraPosition.y), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }

        // The satellite sees 10 m per pixel. Closer than that, grain, clumps and soil are added at three scales.
        vec3 a1 = texture2D(detail, p / 7.0).rgb - 0.5;
        vec3 a2 = texture2D(detail, p.yx / 53.0 + 0.3).rgb - 0.5;
        vec3 a3 = texture2D(detail, p / 390.0).rgb - 0.5;
        vec3 a4 = texture2D(detail, p.yx / 3100.0).rgb - 0.5;
        // The four lakes of the picture, known by their colour: green and blue, hardly any red. There are none close to the airfield.
        // Some crops come near to it, so the shores are followed more closely only round the two large ones.
        vec3 lake = c; float known = max(step(length((p - vec2(-9700.0, -22200.0)) / vec2(1400.0, 2900.0)), 1.0), step(length(p - vec2(30200.0, 34700.0)), 4200.0));
        float wet = m > 9300.0 ? smoothstep(1.8, 2.6, c.g / max(c.r, 0.002)) * smoothstep(0.34 - 0.11 * known, 0.44 - 0.11 * known, c.b / max(c.g, 0.002)) * smoothstep(0.014, 0.028, c.g) : 0.0;
        float beach = 0.0;
        if (known > 0.0 && m > 9300.0 && d < 7000.0) {
          // Where the picture a hundred paces round is half water
          vec3 by = m < 23500.0 ? textureLod(mid, p / ${MID.toFixed(1)} + 0.5, 2.6).rgb : textureLod(far, p / ${FAR.toFixed(1)} + 0.5, 1.2).rgb;
          beach = smoothstep(1.16, 1.42, by.g / max(by.r, 0.002) + 0.25 * a2.g + 0.15 * a3.r) * smoothstep(0.25, 0.35, by.b / max(by.g, 0.002)) * smoothstep(7000.0, 3500.0, d);
        }
        if (wet > 0.01) {
          // The picture's blur is ten paces wide. From low down there is a bank: bare pale ground that the falling water has left, a dark wet rim, sand seen through the shallows, then the deep.
          float seen2 = smoothstep(7000.0, 3500.0, d), rim = wet + (0.30 * a2.g + 0.22 * a3.r + 0.10 * a1.g * exp(-d / 300.0)) * (1.0 - wet) * min(wet * 6.0, 1.0), soft2 = clamp(fwidth(rim), 0.02, 0.4);
          lake = mix(vec3(dot(lake, vec3(0.3, 0.6, 0.1))) * vec3(0.72, 1.06, 1.10), lake, 0.62);
          lake = mix(lake, vec3(0.13, 0.175, 0.135), seen2 * 0.6 * smoothstep(0.97, 0.45, rim));
          beach = max(beach, seen2 * smoothstep(0.05, 0.20, rim)); wet = mix(wet, smoothstep(0.45 - soft2, 0.45 + soft2, rim), seen2); beach *= 1.0 - 0.45 * smoothstep(0.30, 0.44, rim);
        }
        // From one to three kilometres up its pixels are stretched into a blur: what differs from the ground around is drawn more strongly.
        if (d < 14000.0 && m < 23000.0) {
          vec3 around = m < 9300.0 ? textureLod(near, p / ${NEAR.toFixed(1)} + 0.5, 3.0).rgb : textureLod(mid, p / ${MID.toFixed(1)} + 0.5, 2.5).rgb;
          c = max(c + (c - around) * 0.7 * smoothstep(14000.0, 6000.0, d) * smoothstep(23000.0, 20000.0, m), c * 0.45);
        } else if (m > 20000.0 && d < 30000.0) c = max(c + (c - textureLod(far, p / ${FAR.toFixed(1)} + 0.5, 2.0).rgb) * 0.9 * smoothstep(20000.0, 23500.0, m) * smoothstep(30000.0, 20000.0, d), c * 0.45);
        float f1 = exp(-d / 160.0), f2 = exp(-d / 2400.0), f3 = exp(-d / 7000.0);

        // Sunlit roofs and bare soil come out of the satellite picture too white.
        c /= 1.0 + 1.5 * max(dot(c, vec3(0.3, 0.6, 0.1)) - 0.16, 0.0);

        // It also sees shaded crops and ponds as navy blue; from the air dark fields are green.
        c.b = min(c.b, 0.72 * c.g + 0.10 * c.r);
        c += vec3(0.022, 0.032, 0.010) * smoothstep(0.11, 0.015, dot(c, vec3(0.3, 0.6, 0.1)));

        // Mown grass around the runway
        vec2 q = max(abs(p) - vec2(330.0, 1750.0), 0.0);
        // Its border is ragged; inside it nothing of the satellite's villages may show through.
        // Under the approach lights nobody builds or ploughs: the grass goes on as a strip.
        float beyond = min(length(q), length(max(vec2(abs(p.x) - 45.0, p.y - ${LIT.toFixed(1)}), 0.0)) + 1e4 * step(p.y, 0.0)), lawn = 1.0 - smoothstep(0.0, 140.0, beyond + (190.0 * a3.g + 90.0 * a2.g) * smoothstep(0.0, 70.0, beyond));
        // Spring: green where the ground keeps its water, last year's straw on the rises between
        float straw = clamp(0.40 + 1.9 * a3.g + 0.5 * a2.b + 1.5 * a4.r + 0.8 * (lawn > 0.0 ? textureLod(detail, p / 1150.0 + 0.2, 2.0).b - 0.5 : 0.0), 0.0, 1.0);
        vec3 grass = mix(vec3(0.078,0.110,0.030), vec3(0.205,0.178,0.084), straw);
        // From close by, real blades of dry steppe grass. Far away the picture would be a flat grey anyway, so it is not read.
        vec2 dx = dFdx(p), dy = dFdy(p); float pixel = max(length(dx), length(dy)), blade = 1.0;
        if (d < 1800.0) {
          vec3 blades = mix(texture(sheet, vec3(p / 4.2, 10.0)).rgb, texture(sheet, vec3(p.yx / 11.7 + 0.3, 10.0)).rgb, 0.45);
          if (d < 80.0) blades = mix(blades, texture(sheet, vec3(p.yx / 1.9 + 0.1, 10.0)).rgb, 0.6 * smoothstep(80.0, 20.0, d));
          blade = mix(1.0, dot(blades, vec3(0.333)) / 0.135, smoothstep(1800.0, 900.0, d));
          grass = mix(grass, blades * mix(vec3(0.50, 0.70, 0.33), vec3(1.05, 0.95, 0.76), straw), 0.75 * exp(-d / 500.0) * smoothstep(1800.0, 900.0, d));
        }
        if (lawn > 0.0) {
          // Higher, darker tufts where the mower does not go; near the runway it is cut short and pale, in bands along it
          float mown = (1.0 - smoothstep(56.0 - pixel, 57.2 + pixel, abs(p.x) + 2.5 * a2.r + 1.5 * a1.g * f1)) * step(abs(p.y), 1720.0), seen = exp(-d / 2500.0);
          grass *= 1.0 - 0.27 * smoothstep(-0.04, 0.20, a2.r + 0.4 * a3.b) * (1.0 - mown) * seen;
          grass = mix(grass, grass * vec3(1.14, 1.12, 1.08) * (1.0 + 0.13 * smoothstep(-0.25, 0.25, sin(p.x / 3.1 + 0.4 * a3.r))), mown * seen);
          // Worn spots of bare earth, and the two ruts of the patrol's road round the field
          float bare = 0.5 * smoothstep(0.15, 0.32, a3.b + 0.45 * a2.g + 0.2 * a1.b * f1) * (1.0 - mown);
          vec2 ring_ = abs(abs(p) - vec2(238.0, 1830.0) - 7.0 * vec2(sin(p.y / 190.0), sin(p.x / 130.0))); float way = p.x < 0.0 && abs(p.y) < 1830.0 ? ring_.x : 1000.0;
          if (abs(p.x) < 238.0) way = min(way, ring_.y);
          if (p.y > 1830.0 && p.y < ${LIT.toFixed(1)}) way = min(way, abs(p.x - 13.0 - 1.5 * sin(p.y / 60.0)));
          bare = max(bare, 0.75 * (1.0 - smoothstep(0.35, 0.60 + pixel, abs(way - 0.95) + 0.5 * a1.g * f1)) * min(1.0, 1.4 / pixel));
          grass = mix(grass, vec3(0.235, 0.190, 0.125) * (0.8 + 0.25 * blade), bare);
          if (p.y > 1840.0 && d < 4000.0) {
            // Ditches drain the strip under the approach lights: one on each side and one across every 110 m, with lush green along the wet
            float side_ = abs(p.x), ditch = abs(side_ - 66.0 - 4.0 * sin(p.y / 47.0) - 2.0 * sin(p.y / 17.0)); if (side_ < 66.0) ditch = min(ditch, abs(mod(p.y + 0.11 * p.x + 3.5 * sin(p.x / 21.0 + floor(p.y / 110.0)) + 5.0 * a2.r, 110.0) - 55.0));
            ditch += 1.6 * a1.g * f1 + 2.0 * max(a2.b, 0.0); float seen2 = smoothstep(4000.0, 2500.0, d);
            grass = mix(grass, vec3(0.066, 0.092, 0.030) * (0.7 + 0.4 * blade), line(ditch, 2.4, max(pixel, 1.4)) * 0.62 * seen2); grass = mix(grass, vec3(0.040, 0.042, 0.030), line(ditch, 0.5, pixel) * 0.7 * seen2);
          }
        }
        c = mix(c, grass, lawn);

        float slope = 1.0 - normalize(nrm).y;

        // Flying low: the satellite's blur gives way to painted streets and roofs, or to crop rows and tracks.
        // Rivers: a wide bed of gravel, and in it two or three threads of water that wander.
        vec2 course = m < 24500.0 ? texture2D(river, p / ${MID.toFixed(1)} + 0.5).rg * 255.0 - vec2(180.0, 255.0) : vec2(-180.0); float inside = course.x, ragged = inside + 34.0 * a3.g + 16.0 * a2.r + 4.0 * a1.g * f1, bed = smoothstep(-3.0 - pixel, 3.0 + pixel, ragged);
        float plain = (1.0 - lawn) * (1.0 - bed), charted = 1.0 - smoothstep(22000.0, 24000.0, m); // the finer picture ends there
        // The shadow of a cloud, torn at the rim as the cloud is; whatever stands in it throws none of its own.
        float dulled = overcast(w); if (dulled > 0.0) dulled = smoothstep(0.25, 0.60, dulled + (0.55 * a3.g + 0.30 * a2.r) * smoothstep(0.02, 0.2, dulled)) * (1.0 - max(uRain, uFog));
        vec2 q2 = gridded(p);
        float lived = texture2D(land, p / ${LAND.toFixed(1)} + 0.5).r * smoothstep(135.0, 165.0, beyond), built = smoothstep(0.25, 0.42, lived * (1.0 + (2.2 * a3.g + 1.6 * a2.g) * smoothstep(700.0, 1800.0, d))) * plain * smoothstep(50600.0, 50000.0, m);
        float close = 0.0, flat_ = 0.0, sunk = 0.0, rut = 0.0, riffle = 0.0;
        // What each of these branches adds fades to nothing at its border, so the coarse pixels there do not show.
        // Beyond 8 km none of this can be made out, and skipping it keeps phones cool.
        // Outside the better pictures the fields go on far beyond the reach of their furrows: plain strips of colour, as long as they are wider than a pixel.
        if (m > 22000.0 && d > 5000.0 && d < 32000.0 && plain > 0.0 && pixel < 320.0) {
          vec2 cell = floor(q2 / vec2(200.0, 320.0)); float pick = fract(sin(dot(cell, vec2(12.7, 78.2))) * 437.5), strips, strip, sown; vec3 own = habit(cell, m); vec2 in2 = q2 / vec2(200.0, 320.0) - cell;
          strips = 1.0 + floor(pick * 3.99 * own.y); strip = floor(mix(in2.x, in2.y, own.x) * strips); sown = pow(fract(pick * 31.0 + strip * 0.37), own.z);
          vec2 mid2 = (cell + mix(vec2((strip + 0.5) / strips, 0.5), vec2(0.5, (strip + 0.5) / strips), own.x)) * vec2(200.0, 320.0);
          vec3 soft = textureLod(far, mapped(mid2) / ${FAR.toFixed(1)} + 0.5, 0.5).rgb;
          soft /= 1.0 + 2.2 * max(dot(soft, vec3(0.3, 0.6, 0.1)) - 0.12, 0.0);
          soft = mix(soft * (0.8 + 0.4 * fract(sown * 9.0)), sown < 0.3 ? vec3(0.085, 0.135, 0.035) : sown < 0.5 ? vec3(0.14, 0.17, 0.05) : sown < 0.72 ? vec3(0.172, 0.136, 0.098) : sown < 0.88 ? vec3(0.30, 0.24, 0.13) : vec3(0.045, 0.075, 0.025), mix(0.6, 0.4, smoothstep(6000.0, 14000.0, d)));
          c = mix(c, soft, 0.82 * plain * (1.0 - built) * smoothstep(22000.0, 23500.0, m) * (1.0 - smoothstep(0.006, 0.03, slope)) * smoothstep(5000.0, 6500.0, d) * smoothstep(32000.0, 20000.0, d) * smoothstep(320.0, 110.0, pixel));
        }
        if (d < 8000.0 && plain > 0.0) {
        close = exp(-d / 3600.0);
        float light = dot(c, vec3(0.3, 0.6, 0.1));
        vec3 street = texture2D(town, q2 / ${BLOCK.toFixed(1)}).rgb * clamp(0.55 + light * 2.2, 0.6, 1.25);
        // The painted noon shadows go, those of the present sun come; under a closed sky there are none.
        vec3 cast2 = texture2D(thrown, q2 / ${BLOCK.toFixed(1)}).rgb;
        // Close by, real trees stand there or nothing: a painted crown gives way to the ground of its yard.
        float bare2 = smoothstep(900.0, 450.0, d), blot = smoothstep(0.42, 0.85, cast2.b) * bare2; if (blot > 0.0) street = mix(street, textureLod(town, q2 / ${BLOCK.toFixed(1)}, 4.0).rgb * clamp(0.55 + light * 2.2, 0.6, 1.25) * (1.0 + 0.7 * a1.r + 0.5 * a2.g), blot);
        cast2.g = max(cast2.g, smoothstep(0.1, 0.32, cast2.b) * (1.0 - bare2));
        street *= mix(1.0, 4.2, cast2.r * (1.0 - blot)) * mix(vec3(1.0), mix(vec3(0.24, 0.27, 0.32), vec3(0.50, 0.55, 0.64), uDawn), cast2.g * (1.0 - 0.9 * max(dulled, max(uRain, uFog))));
        if (built > 0.0 && d < 900.0) {
          // Bare yards close by: trodden earth, paler where one walks, weeds and litter along the rest
          float earth = smoothstep(1.08, 1.22, street.r / max(street.g, 0.01)) * smoothstep(0.10, 0.20, street.g) * smoothstep(900.0, 350.0, d);
          street *= 1.0 + earth * (0.55 * a2.g + 0.75 * a1.r * f1 + 0.35 * a1.b * f1);
          street = mix(street, vec3(0.105, 0.135, 0.050) * (0.8 + 1.2 * a1.g), earth * 0.75 * smoothstep(0.03, 0.14, a2.b + 0.35 * a1.g));
        }
        if (built < 0.985) { // in the middle of a town no field shows
        // Fields of 200 by 320 m, some sown across the others, with a dirt track between them
        vec2 cell = floor(q2 / vec2(200.0, 320.0)), in2 = q2 - cell * vec2(200.0, 320.0);
        float pick = fract(sin(dot(cell, vec2(12.7, 78.2))) * 437.5);
        // Every strip of a field has one crop: the colour the satellite saw in its middle, with a clean border.
        vec3 own = habit(cell, m); float strips = 1.0 + floor(pick * 3.99 * own.y), strip = floor(mix(in2.x / 200.0, in2.y / 320.0, own.x) * strips);
        vec2 mid2 = (cell + mix(vec2((strip + 0.5) / strips, 0.5), vec2(0.5, (strip + 0.5) / strips), own.x)) * vec2(200.0, 320.0);
        vec2 at = mapped(mid2);
        vec3 soft = mix(textureLod(near, at / ${NEAR.toFixed(1)} + 0.5, 2.5).rgb, textureLod(mid, at / ${MID.toFixed(1)} + 0.5, 1.5).rgb, step(9800.0, max(abs(at.x), abs(at.y))));
        if (m > 22000.0) soft = mix(soft, textureLod(far, at / ${FAR.toFixed(1)} + 0.5, 0.5).rgb, smoothstep(22000.0, 23500.0, m));
        soft /= 1.0 + 2.2 * max(dot(soft, vec3(0.3, 0.6, 0.1)) - 0.12, 0.0);
        float sown = pow(fract(pick * 31.0 + strip * 0.37), own.z);
        vec3 kind = sown < 0.3 ? vec3(0.085, 0.135, 0.035) : sown < 0.5 ? vec3(0.14, 0.17, 0.05) : sown < 0.72 ? vec3(0.172, 0.136, 0.098) : sown < 0.88 ? vec3(0.30, 0.24, 0.13) : vec3(0.045, 0.075, 0.025);
        soft = mix(soft * (0.8 + 0.4 * fract(sown * 9.0)), kind, sown > 0.5 && sown < 0.72 ? 0.80 : 0.6);
        // Drawn out four times along the furrows, as the plough and the drill leave it: round spots crossed with the rows would look like a net.
        vec3 crop = texture2D(field, (pick < 0.5 ? q2 : q2.yx) * vec2(1.0, 0.23) / 128.0).rgb;
        // Cotton and ploughed land lie in rows. Corn stands close like a fur, and only the tractor's two wheels leave lines in it, every 16 m.
        // A field is sown in a day and grows evenly: from higher up it is one tone with a clean border, and the broad soft spots would only smear it.
        float high = smoothstep(350.0, 1100.0, d);
        bool corn = sown < 0.5 || (sown > 0.72 && sown < 0.88);
        float rows = (crop.r - 0.45) * (0.25 + 0.5 * fract(pick * 7.0)) * (corn ? 0.13 : 0.36) * exp(-d / 420.0) + ((crop.g - 0.5) * mix(1.3, 0.45, high) + mix(1.1, 0.30, high) * a3.b * smoothstep(150.0, 900.0, d)) * smoothstep(-200.0, 900.0, d);
        if (corn && d < 3000.0) { float u = pick < 0.5 ? q2.x : q2.y; rows -= 0.42 * line(abs(abs(mod(u + 0.5 * a2.g, 16.0) - 8.0) - 0.9), 0.28, fwidth(u)) * smoothstep(3000.0, 1200.0, d); }
        float dug = 0.0; sunk = (0.45 - crop.r) * (corn ? 0.10 : 0.26) * exp(-d / 420.0);
        if (d < 1100.0) {
          // Close by, what rushes past: uneven growth with thin spots, and the earth ditches that bring the water across the rows, every 40 m.
          float v = pick < 0.5 ? q2.y : q2.x, near_ = smoothstep(1100.0, 250.0, d), ditch = abs(mod(v + 1.6 * a2.b + 0.5 * a1.g, 40.0) - 20.0), wv = fwidth(v);
          dug = line(ditch, 0.45 + 0.3 * a1.r, wv) * near_;
          rows += near_ * (0.60 * a2.b + 0.55 * a1.b * f1 + 0.20 * line(abs(ditch - 1.5), 0.8, wv) - 0.22 * smoothstep(0.08, 0.24, a2.r * 0.8 + 0.6 * a1.r * f1)); rows = max(rows, -0.55);
        }
        vec2 rim = min(in2, vec2(200.0, 320.0) - in2);
        float edge = min(rim.x, rim.y) + a2.r * 1.5;
        float track = (1.0 - smoothstep(1.8, 2.6, edge)) * (1.0 - 0.6 * smoothstep(0.45, 0.3, edge)), verge = smoothstep(2.4, 3.2, edge) * (1.0 - smoothstep(4.5, 7.0, edge));
        flat_ = plain * (1.0 - built) * (1.0 - smoothstep(0.004, 0.02, slope));
        rut = max(line(abs(edge - 0.95), 0.24, pixel) * smoothstep(900.0, 300.0, d), dug) * flat_;
        vec3 farm = mix(c, mix(soft, c, 0.18), flat_) * (1.0 + rows * (0.4 + 0.6 * flat_));
        // The satellite's camera made dry fields orange: from low down the soil here is a pale greyish brown.
        farm = mix(farm, dot(farm, vec3(0.3, 0.6, 0.1)) * vec3(1.20, 0.98, 0.70), 0.75 * smoothstep(1.16, 1.45, farm.r / max(farm.g, 0.002)) * smoothstep(3000.0, 1200.0, d));
        farm = mix(farm, vec3(0.150, 0.118, 0.080), dug * flat_ * 0.8);
        farm = mix(farm, vec3(0.30, 0.245, 0.165) * (0.8 + crop.g * 0.4), track * flat_ * 0.8 * min(1.0, 4.0 / pixel));
        farm = mix(farm, vec3(0.075, 0.095, 0.035) * (0.6 + crop.g), verge * flat_ * 0.7);
        c = mix(c, farm, (1.0 - built) * plain * mix(smoothstep(8000.0, 5200.0, d), smoothstep(-0.03, 0.03, exp(-d / 5200.0) - 0.25 - 0.26 * clamp(0.5 + 1.6 * (textureLod(detail, cell / 31.0, 4.0).g - 0.5), 0.0, 1.0) - 0.04 * fract(pick * 53.0)), charted)); // whole fields at a time, district by district: two patterns half seen through each other look like a net
        }
        c = mix(c, street, built * smoothstep(0.12, 0.5, close));
        } else flat_ = plain * (1.0 - built) * (1.0 - smoothstep(0.004, 0.02, slope));
        // Villages from high up: the satellite's sharpened pixels are specks larger than any house. Its broad tone stays, the grain comes from the painted town,
        // and every quarter between two lanes has its own share of trees, as some are old gardens and some were built last year.
        if (built > 0.01 && d > 1800.0 && d < 26000.0) {
          // Main roads, squares and parks are wider than a yard: they stay from a finer look at the picture.
          vec3 broad = m < 9300.0 ? textureLod(near, p / ${NEAR.toFixed(1)} + 0.5, 3.4).rgb : m < 23000.0 ? textureLod(mid, p / ${MID.toFixed(1)} + 0.5, 2.4).rgb : textureLod(far, p / ${FAR.toFixed(1)} + 0.5, 1.0).rgb;
          if (m < 23000.0) { vec3 fine2 = m < 9300.0 ? textureLod(near, p / ${NEAR.toFixed(1)} + 0.5, 1.8).rgb : textureLod(mid, p / ${MID.toFixed(1)} + 0.5, 0.8).rgb; broad = max(broad + (fine2 - broad) * 1.05, broad * 0.3); }
          broad /= 1.0 + 1.5 * max(dot(broad, vec3(0.3, 0.6, 0.1)) - 0.16, 0.0);
          vec3 homes = texture2D(town, q2 / ${BLOCK.toFixed(1)}).rgb / max(textureLod(town, q2 / ${BLOCK.toFixed(1)}, 10.0).rgb, 0.02);
          vec2 part = vec2(floor(q2.x / 128.0), floor(q2.y / 66.0)); float leafy2 = fract(sin(dot(part, vec2(27.1, 61.7))) * 517.3);
          broad = mix(broad, vec3(0.060, 0.088, 0.034), clamp(0.62 * leafy2 * leafy2 * leafy2 + 0.5 * a3.g, 0.0, 0.7) * smoothstep(120.0, 40.0, pixel));
          c = mix(c, broad * mix(vec3(1.0), clamp(homes * homes, 0.30, 2.4), mix(0.8, 0.5, smoothstep(7.0, 16.0, pixel))) * vec3(1.0, 0.97, 0.93), built * 0.86 * smoothstep(1800.0, 4200.0, d) * smoothstep(26000.0, 15000.0, d));
        }
        // Roads with rows of trees and small streams with green banks wind through the farms out there, made up.
        if (m > 23000.0 && d < 32000.0 && plain > 0.0) {
          vec2 r1 = mat2(0.82, -0.57, 0.57, 0.82) * p + 380.0 * vec2(sin(p.y / 2300.0) + 0.5 * sin(p.y / 870.0 + 1.0), sin(p.x / 2700.0 + 2.0) + 0.5 * sin(p.x / 990.0)), px = max(fwidth(r1), 0.3), G = vec2(2100.0, 2900.0), id = floor(r1 / G), e = abs(r1 - (id + 0.5) * G);
          float here = plain * (1.0 - built) * smoothstep(23000.0, 24500.0, m) * (1.0 - smoothstep(0.01, 0.05, slope)) * smoothstep(32000.0, 18000.0, d);
          for (int i = 0; i < 2; i++) {
            float along = i == 0 ? r1.y : r1.x, off = i == 0 ? e.x : e.y, w1 = i == 0 ? px.x : px.y, n1 = i == 0 ? id.x : id.y + 40.0;
            if (off > 60.0 + 2.0 * w1) continue;
            // Single crowns from close by, a broken dark line from far off; here and there on one side only
            float lot = fract(sin(floor(along / 310.0) * 12.99 + n1 * 7.7) * 437.5), part = (i == 0 ? r1.x - (id.x + 0.5) * G.x : r1.y - (id.y + 0.5) * G.y) > 0.0 ? step(0.30, lot) : step(lot, 0.62);
            float gap = floor(along / 9.0), tall = 2.6 + 1.9 * fract(sin(gap * 3.7 + n1) * 91.7), rows = part * mix(smoothstep(tall + 0.6, tall - 0.6, length(vec2(off - 13.5, along - (gap + 0.5) * 9.0))), 0.62 * line(abs(off - 13.5), 4.5, w1), smoothstep(1.5, 5.0, pixel));
            c = mix(c, vec3(0.045, 0.070, 0.026) * (0.8 + 0.8 * a1.g), rows * here * 0.85 * smoothstep(400.0, 1000.0, d));
            c = mix(c, vec3(0.19, 0.175, 0.155), line(off, 2.8 + 0.8 * a2.r, w1) * here * 0.8);
          }
          float bend = sin(p.x / 2300.0 + 1.3 * sin(p.y / 1900.0)) + sin(p.y / 2000.0 + 1.1 * sin(p.x / 1500.0 + 2.0)) + 0.10 * sin(p.x / 310.0 + p.y / 430.0), wet = abs(bend) * 1300.0 + 40.0 * a3.r, w2 = max(fwidth(bend) * 1300.0, 0.3);
          if (wet < 160.0 + 2.0 * w2) {
            c = mix(c, vec3(0.055, 0.085, 0.030) * (0.75 + 0.9 * a2.g + 0.9 * a1.r + 0.5 * a3.b), line(wet, 60.0 + 90.0 * a3.g, max(w2, 14.0)) * here * 0.9);
            c = mix(c, vec3(0.070, 0.095, 0.090), line(wet, 6.0, w2) * here);
          }
        }
        // Orchards and gardens: thick round a village, so that it has no cut edge, and between its houses
        float garden = smoothstep(0.02, 0.14, textureLod(land, p / ${LAND.toFixed(1)} + 0.5, 2.5).r + 0.22 * a3.g + 0.12 * a2.g) * plain * smoothstep(50600.0, 50000.0, m) * smoothstep(9000.0, 6000.0, d);
        if (garden > 0.01) {
          // Close by real trees stand there; from far off only the tone of many crowns is left.
          float dense = mix(0.75 + 1.2 * a3.r, 0.45, built), far_ = smoothstep(500.0, 1100.0, d);
          vec2 tree = max(scrub(p + a2.rg * 4.0, 9.0, dense, pixel), scrub(p.yx + a2.gr * 6.0, 15.0, dense * 0.7, pixel));
          float tone = mix(tree.x, clamp(dense * 0.8 + 0.5 * a2.g + 0.9 * a3.b, 0.1, 0.8), smoothstep(0.8, 2.2, pixel)) * garden * far_;
          // Each family has its own plot: an orchard ends at a straight line, and the next one is a bed of vegetables or bare. From higher up their edges show.
          float share_ = smoothstep(350.0, 1100.0, d) * smoothstep(60.0, 25.0, pixel) * (1.0 - built); vec2 plot = floor(q2 / vec2(50.0, 80.0)); float whose = fract(sin(dot(plot, vec2(41.3, 17.9))) * 733.1);
          tone = mix(tone, (0.35 * tone + 0.42 * garden * far_) * (whose < 0.25 + 0.45 * garden ? 1.35 : 0.22), share_);
          c = mix(c, vec3(0.045, 0.078, 0.024) * (0.9 + mix(0.7 * a2.b + 0.4 * a3.g, 0.25 * a2.b + 0.6 * (fract(whose * 17.0) - 0.4), share_)), min(tone, 0.85));
          c *= 1.0 - 0.45 * tree.y * garden * far_ * smoothstep(2.2, 0.8, pixel);
        }
        // Unfarmed slopes: tufts of dry grass, thorn bushes and lone trees, sharp enough to judge height and speed by
        float wild = (1.0 - flat_) * (1.0 - lawn) * (1.0 - built) * (1.0 - bed);
        c *= mix(1.0, clamp(blade, 0.45, 1.7), 0.55 * wild * exp(-d / 900.0));
        // Stubble and clods on the fields, close by
        c *= mix(1.0, clamp(blade, 0.4, 1.8), 0.75 * flat_ * exp(-d / 420.0));
        if (wild > 0.02 && d < 16000.0) {
          float thick = clamp(0.32 + 1.6 * a3.r + 0.8 * a4.g, 0.04, 0.85), seen = smoothstep(16000.0, 9000.0, d) * wild;
          vec2 bush = max(scrub(p + a2.rg * 3.0, 11.0, thick, pixel), scrub(p.yx + a3.rg * 9.0, 34.0, thick * 0.6, pixel)) * seen * exp(-d / 9000.0);
          c = mix(c, vec3(0.055, 0.068, 0.028) * (0.8 + 0.5 * blade), bush.x * 0.85);
          c *= 1.0 - 0.55 * bush.y;
          // Gullies and stony ribs, borrowed from the same photograph at a larger size
          float ribs = dot(texture(sheet, vec3(p / 63.0, 10.0)).rgb, vec3(0.333)) / 0.135;
          c *= mix(1.0, clamp(ribs, 0.5, 1.6), 0.6 * seen * exp(-d / 9000.0));
          // Herds have trodden every grassy slope into small steps along its height lines, and here and there a worn path runs along it.
          if (d < 2200.0 && slope > 0.008) {
            float fall = sqrt(slope * (2.0 - slope)) / (1.0 - slope), h = w.y + 0.55 * a2.g + 0.18 * a1.r * f1 + 3.0 * a3.r, wide = max(fwidth(w.y), 0.02);
            float stair = abs(fract(h / 1.1) - 0.5) * 1.1, herd = smoothstep(0.12, 0.26, fall) * smoothstep(0.95, 0.6, fall) * clamp(0.65 + 1.8 * a3.b + 0.8 * a2.r, 0.0, 1.0) * wild;
            c *= 1.0 + herd * 0.80 * clamp(0.75 + 1.9 * a2.b + 0.8 * a1.b * f1, 0.0, 1.0) * (0.26 - smoothstep(0.10 + 0.5 * wide, 0.34 + 0.8 * wide, stair)) * smoothstep(0.75, 0.25, wide) * exp(-d / 900.0);
            float path = abs(fract((w.y + 7.0 * a3.g + 0.8 * a2.b) / 17.0) - 0.5) * 17.0 / fall, w3 = wide / fall;
            c = mix(c, vec3(0.30, 0.25, 0.175), herd * 0.62 * line(path, 0.55, w3) * smoothstep(-0.06, 0.10, a3.r + 0.5 * a4.b));
          }
        }
        if (beach > 0.0) c = mix(c, mix(vec3(0.33, 0.295, 0.235), c, 0.25) * (0.9 + 0.5 * a2.b + 0.4 * a1.r * f1), min(beach * 1.3, 1.0) * (1.0 - wet) * 0.9);
        if (inside > -90.0) {
          float stones = dot(texture(sheet, vec3(p / 31.0, 11.0)).rgb, vec3(0.333)) / 0.246, bars = clamp(0.5 + 1.3 * a3.b + 0.9 * a2.g, 0.0, 1.0);
          c = mix(c, vec3(0.085, 0.115, 0.045) * (0.7 + 0.6 * blade), 0.75 * smoothstep(-55.0, -6.0, ragged) * (1.0 - bed) * smoothstep(0.0, 0.25, a2.b + 0.16) * (1.0 - lawn)); // willows and reeds along the banks
          c = mix(c, mix(mix(vec3(0.20, 0.175, 0.135), vec3(0.42, 0.385, 0.32), bars), c, 0.3) * mix(1.0, clamp(stones, 0.55, 1.5), exp(-d / 2500.0)), bed);
          // Only the broad forms of the picture steer the water, so that a thread is never torn: two swing out from the middle and meet again.
          float swing = 1.8 * (textureLod(detail, p / 1900.0, 4.5).b - 0.5) + 0.7 * (textureLod(detail, p.yx / 600.0, 4.5).r - 0.5), room = max(inside - course.y - 18.0, 0.0);
          float thread = abs(-course.y - 10.0 - room * smoothstep(-0.25, 0.35, swing)) - 5.0 - 5.0 * a3.r - 3.0 * a2.b;
          // The edge: stones the water has just wetted, the bed seen through the shallows, and where it runs fast over them broken white water.
          float deep = -thread + 1.2 * a1.b * f1; thread = (1.0 - smoothstep(-0.8 - pixel, 0.8 + pixel, thread)) * bed;
          c *= 1.0 - 0.42 * bed * smoothstep(-4.5 - pixel, -0.5, deep) * (1.0 - thread);
          lake = mix(lake, mix(vec3(0.185, 0.235, 0.150) * clamp(stones, 0.7, 1.3), vec3(0.070, 0.158, 0.118), smoothstep(0.0, 6.5, deep)), step(wet, thread)); wet = max(wet, thread);
          riffle = thread * smoothstep(7.0, 2.0, deep) * smoothstep(0.02, 0.22, a3.b + 0.5 * a2.r) * smoothstep(0.05, 0.28, a1.r * f1 + 0.5 * a2.g) * smoothstep(1500.0, 500.0, d);
        }
        // Hills: the satellite blurs away what makes them hills. Gullies and spurs of two sizes are cut into every slope and lit by the sun.
        float hilly = smoothstep(0.004, 0.035, slope) * (1.0 - lawn) * (1.0 - built) * smoothstep(34000.0, 16000.0, d), carve = 0.0, edge = 0.0;
        if (hilly > 0.01) {
          vec2 q3 = p + (textureLod(detail, p / 390.0, 4.0).rg - 0.5) * 34.0 + a3.rg * 48.0 + (textureLod(detail, p.yx / 3100.0, 5.0).gb - 0.5) * 300.0, to = normalize(SUN.xz); float cut = 0.0;
          #define SPUR(t, uv, lod) (1.0 - abs(2.6 * (textureLod(detail, uv, lod).t - 0.5)))
          vec2 u1 = q3 / 5200.0, u2 = q3.yx / 1900.0 + 0.4;
          // Only the broad forms of the picture are wanted, never finer than a pixel of the screen.
          float fine = log2(max(pixel, 0.01) * ${DETAIL.toFixed(1)}), l1 = max(3.6, fine - 12.34), l2 = max(3.2, fine - 10.89), s1 = SPUR(g, u1, l1), s2 = SPUR(r, u2, l2);
          cut += (s1 - SPUR(g, u1 + to / 5200.0 * 110.0, l1)) * 1.3;
          cut += (s2 - SPUR(r, u2 + to.yx / 1900.0 * 45.0, l2)) * 1.0;
          // Small ribs, where neither the picture nor the grass close by has anything to show
          float ribbed = (0.42 + 0.58 * smoothstep(900.0, 2600.0, d)) * clamp(0.75 + 1.3 * a4.b + 0.9 * a3.b, 0.15, 1.0) * smoothstep(13000.0, 8000.0, d) * smoothstep(0.02, 0.09, slope), s3 = 0.6;
          if (ribbed > 0.01) { vec2 u3 = q3 / 640.0 + 0.7; float l3 = max(2.4, fine - 9.32); s3 = SPUR(g, u3, l3); cut += (s3 - SPUR(g, u3 + to / 640.0 * 16.0, l3)) * 0.55 * ribbed; }
          float rill = 0.0;
          if (d < 3500.0) {
            // Rain has washed rills between the ribs: narrow, dark on the side away from the sun and bright on the other
            vec2 u4 = (p + a2.rg * 7.0) / 235.0 + 0.2; float l4 = max(1.6, fine - 7.88), s4 = SPUR(b, u4, l4), s5 = SPUR(b, u4 + to / 235.0 * 5.0, l4);
            rill = clamp((s4 - s5) * 0.9, -0.20, 0.20) * smoothstep(-0.22, 0.22, a3.g + 0.7 * a4.r) * smoothstep(0.02, 0.07, slope) * smoothstep(3500.0, 1500.0, d);
          }
          // From close by the soft light and dark would be blots: their edges are broken up by scrub and stones, and they are paler.
          float by = smoothstep(5000.0, 1200.0, d); edge = cut + by * (0.30 * a2.g + 0.16 * a2.r + 0.14 * a1.g * f1);
          cut = mix(cut, 0.15 * sin(clamp(edge / 0.13, -1.57, 1.57)), by); edge *= by;
          // Grass grows in the hollows, the backs are bleached; both paler than the satellite's stretched green
          float back = 0.45 * s1 + 0.4 * s2 + 0.15 * s3, tone = dot(c, vec3(0.3, 0.6, 0.1));
          // Stretched over a slope, the picture's dark spots are blots far larger than any bush: they are drawn together towards the middle tone.
          float calm = 0.75 * hilly * smoothstep(26000.0, 11000.0, d); tone = mix(tone, 0.125 * pow(max(tone, 0.004) / 0.125, mix(0.5, 0.06, by)), mix(calm, hilly, by));
          c = mix(c, mix(vec3(0.80, 0.98, 0.50), vec3(1.22, 0.98, 0.62), mix(0.62, smoothstep(0.45, 0.85, back), mix(1.0, smoothstep(0.006, 0.075, slope), by))) * tone, mix(0.55 * hilly, 0.85, calm));
          carve = (cut * mix(1.0, 0.7, by) * mix(1.0, smoothstep(0.006, 0.075, slope), by) + rill) * hilly; c *= clamp(1.0 + mix(2.0, 1.65, by) * carve, 0.45, 1.6);
        }
        // Out here one satellite pixel covers 50 m, and its colours turn into gaudy blots close by.
        c = mix(c, dot(c, vec3(0.3, 0.6, 0.1)) * vec3(1.12, 1.0, 0.74), 0.55 * smoothstep(24000.0, 27000.0, m) * smoothstep(12000.0, 3000.0, d) * (1.0 - 0.7 * max(flat_, built)));
        // Too steep for soil: bare rock in tilted layers, projected from the side so that it does not smear
        float rock = smoothstep(0.24, 0.44, slope + 0.25 * a3.g);
        // Ledges and boulders come through the grass of steeper hills too
        rock = max(rock, 0.85 * smoothstep(0.045, 0.14, slope) * smoothstep(0.20, 0.30, edge + 0.35 * a3.b) * wild);
        // High up the turf is thin: crags with sharp edges stand out of it, and below them lies what the frost has broken off.
        float alpine = smoothstep(1150.0, 1900.0, w.y + 500.0 * a4.g) * wild * smoothstep(14000.0, 9000.0, d), scree = 0.0, rim2 = 0.0;
        if (alpine > 0.01) {
          float crest = 1.35 * a3.b + 0.70 * a3.r + 0.34 * a2.g + 0.16 * a1.r * f1 + 0.9 * clamp(carve, -0.25, 0.25) + 1.15 * min(slope, 0.4) - 0.36 + 0.16 * (1.0 - alpine), soft3 = clamp(0.02 + pixel / 160.0, 0.02, 0.2);
          rock = max(rock, alpine * smoothstep(-soft3, soft3, crest)); rim2 = alpine * smoothstep(-0.07, -0.01, crest) * smoothstep(0.05, 0.0, crest);
          scree = alpine * smoothstep(-0.20, -0.04, crest + 0.20 * a2.b + 0.10 * a1.g * f1) * smoothstep(0.03, 0.10, slope);
          c = mix(c, vec3(0.235, 0.215, 0.190) * (1.0 + 0.8 * a2.r + 1.1 * a1.b * f1), scree * 0.5);
        }
        if (rock > 0.03 && d < 14000.0) {
          vec3 up = abs(normalize(nrm)); float side = up.x / (up.x + up.z);
          vec3 s1, s2;
          // Crags on a slope change so quickly from one side to the other that one look at the picture is enough.
          if (alpine > 0.5) { vec2 on = (side > 0.5 ? w.zy : w.xy) + vec2(0.0, 0.3 * p.x), ox = (side > 0.5 ? dFdx(w).zy : dFdx(w).xy), oy = (side > 0.5 ? dFdy(w).zy : dFdy(w).xy); s1 = textureGrad(sheet, vec3(on / 23.0, 11.0), ox / 23.0, oy / 23.0).rgb; s2 = vec3(0.246 * (1.0 + 1.4 * a2.b + 0.9 * a3.g)); }
          else { s1 = mix(texture(sheet, vec3(w.xy / 23.0, 11.0)).rgb, texture(sheet, vec3(w.zy / 23.0, 11.0)).rgb, side); s2 = mix(texture(sheet, vec3(w.xy / 130.0, 11.0)).rgb, texture(sheet, vec3(w.zy / 130.0, 11.0)).rgb, side); }
          float tilt = w.y + 0.16 * w.z + 0.1 * w.x + 26.0 * a3.r, bed = alpine > 0.5 ? 0.9 * a3.g + 0.8 * a2.r : texture2D(detail, vec2(tilt / 310.0, 0.37)).g + 0.6 * texture2D(detail, vec2(tilt / 83.0, 0.71)).r - 0.8;
          float g1 = dot(s1, vec3(0.333)), g2 = dot(s2, vec3(0.333));
          vec3 stone = mix(vec3(0.150, 0.118, 0.088), vec3(0.345, 0.270, 0.195), clamp(0.5 + 1.5 * bed, 0.0, 1.0));
          stone *= clamp(0.35 + 0.65 * g1 / 0.246, 0.4, 1.7) * clamp(0.3 + 0.7 * g2 / 0.246, 0.4, 1.7);
          stone = mix(stone, dot(stone, vec3(0.3, 0.6, 0.1)) * vec3(1.02, 1.0, 0.97), 0.7 * alpine);
          c = mix(c, stone, rock * 0.88 * smoothstep(14000.0, 8000.0, d));
          c *= 1.0 - 0.42 * rim2; // the foot of a crag lies in its own shade
        }
        f2 *= 1.0 - 0.6 * wild;
        float grain = (a1.r * 1.3 * f1 + (a1.g * 0.5) * f1 + (a2.g + a2.r) * mix(0.95, 0.22, exp(-d / 500.0)) * f2) * (1.0 - 0.45 * lawn) + a3.b * 0.55 * f3 * (1.0 - 0.4 * lawn);
        grain *= 1.0 - 0.70 * flat_ * smoothstep(350.0, 1100.0, d);
        grain += a4.b * 0.35 * smoothstep(0.02, 0.2, slope);
        // Seen from low down on a slope the broad soft noises are blots as well: there scrub with real edges takes their place.
        float low_ = smoothstep(3200.0, 900.0, d) * smoothstep(0.012, 0.05, slope) * wild;
        grain -= low_ * 0.8 * (a3.b * 0.55 * f3 + a4.b * 0.35 * smoothstep(0.02, 0.2, slope));
        // Scrub on the slopes: patches with soft edges, greener than the dry grass and a little darker, never black
        float scrubby = smoothstep(0.03, 0.2, slope) * exp(-d / 20000.0), brake = 0.9 * (textureLod(detail, p / 390.0, max(3.6, log2(max(pixel, 0.01) * ${(DETAIL / 390).toFixed(3)}))).b - 0.5) + 0.5 * a2.r + 0.35 * a1.g * f1, thicket = smoothstep(0.16, -0.36, brake);
        if (low_ > 0.0) {
          // Single bushes crowd together into thickets and stand apart at their rim
          vec2 crowd = scrub(p + a2.rg * 2.0, 5.5, clamp(0.34 - 2.4 * (brake + 0.16), 0.02, 0.92), pixel);
          c = mix(c, vec3(0.060, 0.078, 0.032) * (0.75 + 0.5 * blade), crowd.x * 0.8 * low_); c *= 1.0 - 0.45 * crowd.y * low_;
          thicket = mix(thicket, smoothstep(0.02, -0.06, brake + 0.5 * a1.b * f1 + 0.10), low_);
        }
        c *= mix(vec3(1.0), mix(vec3(0.97, 0.93, 0.82), vec3(0.62, 0.73, 0.50), thicket), scrubby);
        c *= clamp(1.0 + grain * (1.0 - 0.75 * built * smoothstep(0.12, 0.5, close)), 0.3, 2.0);
        c = mix(c, c * vec3(0.93, 1.05, 0.86), clamp(a2.b * 2.0 * f2, -0.5, 0.5) * (1.0 - 0.7 * flat_ * smoothstep(350.0, 1100.0, d)));

        // No leaf or grass is as green as a billiard table: some red and blue is always in it. Nor is the soil here pink. The light stays as it was.
        vec3 leafy = vec3(max(c.r, 0.82 * c.g), max(c.g, 0.79 * c.r), max(c.b, 0.42 * c.g)); c = mix(c, leafy * dot(c, vec3(0.3, 0.6, 0.1)) / max(dot(leafy, vec3(0.3, 0.6, 0.1)), 0.001), smoothstep(6500.0, 2000.0, d));

        if (d > 1500.0) c = aloft(c, d, cameraPosition.y);

        // Spring: the high ranges still carry snow. It lasts longest on the sides away from the sun and in the gullies; ribs and walls come out of it first.
        if (w.y > 1500.0) {
          vec3 up = normalize(nrm); vec2 q4 = p + a3.rg * 120.0;
          float gully = textureLod(detail, q4 / 2300.0, max(3.0, log2(max(pixel, 0.01) * ${DETAIL.toFixed(1)}) - 11.17)).g - 0.5;
          float over = w.y - 2150.0 - 900.0 * dot(up.xz, vec2(-0.30, 0.95)) + 1500.0 * gully + 260.0 * a3.b + 420.0 * a4.r, sharp = smoothstep(9000.0, 1500.0, d);
          // From close by its edge is thin and ragged: tongues in the hollows, single patches, stones that have melted free
          over += sharp * (420.0 * a2.g + 260.0 * a1.g * f1); float white = smoothstep(mix(-90.0, 30.0, sharp), mix(260.0, 110.0, sharp), over) * (1.0 - 0.92 * rock * alpine * smoothstep(900.0, 200.0, over - 500.0 * a2.b)) * (1.0 - 0.9 * smoothstep(0.26, 0.46, slope + 0.34 * a3.g + 0.12 * a2.g + 0.35 * max(carve, 0.0) - 0.00005 * max(over, 0.0)));
          c = mix(c, mix(vec3(0.40, 0.47, 0.58), vec3(0.66, 0.69, 0.73), 0.62 + 0.38 * sin(clamp(2.0 * carve + 0.7 * a3.b, -1.5, 1.5))), white * 0.94);
        }

        // Most of the shading is in the picture already, so the sun only adds a little shape.
        // The low sun of the dawn grazes the plain and picks out every slope that faces it.
        float sunny = mix(clamp(dot(normalize(nrm), SUN) * (1.0 + 1.9 * uDawn), 0.0, 1.0), 0.5, max(murk(w.y), 0.18 * uDawn));
        c *= vec3(1.0,0.93,0.82) * 0.98 * mix(0.6, 1.34, sunny * 1.05) + vec3(0.060,0.084,0.092);
        // No warm sun comes down through fog, and dew darkens the earth.
        if (uFog > 0.0) { float dim = murk(w.y); c = mix(c, mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(0.95, 1.0, 0.97), 0.34) * vec3(0.76, 0.81, 0.86), dim); }
        c *= mix(vec3(1.0), vec3(0.45, 0.52, 0.65), dulled * (1.0 - 0.45 * uDawn));
        if (uRain > 0.0) {
          // Rain soaks in: bare earth and dirt tracks turn dark, dry grass loses its straw yellow. Water stands in the ruts and hollows and shows the sky.
          float bare = smoothstep(0.98, 1.20, c.r / max(c.g, 0.002)) * (1.0 - wet), grey = dot(c, vec3(0.3, 0.6, 0.1));
          c = mix(c, vec3(grey) * vec3(0.96, 1.02, 0.86), 0.28 * uRain) * mix(vec3(1.0), mix(vec3(0.84, 0.88, 0.90), vec3(0.60, 0.57, 0.56), bare), uRain);
          // It fills the wheel ruts and ditches first, then the furrows of the low places, and turns the mud round it dark. It is brown itself: only
          // at a flat angle, and where it lies open, does it show the sky.
          float low = 0.36 * a2.b + 0.42 * a3.g + 0.40 * a1.b * f1 + sunk, level = (1.0 - rock) * smoothstep(0.03, 0.008, slope) * smoothstep(2600.0, 900.0, d) * uRain * (1.0 - lawn);
          float stand = level * max(bare * smoothstep(0.165, 0.235, low), rut * smoothstep(-0.10, 0.10, a2.b + 0.5 * a3.g));
          c *= 1.0 - 0.42 * level * bare * smoothstep(0.03, 0.17, low);
          if (stand > 0.0) {
            vec3 look = normalize(ray); look.y = abs(look.y); float flat3 = pow(1.0 - look.y, 4.0);
            c = mix(c, mix(vec3(0.082, 0.070, 0.054), skyColor(look) / max(uLit, 0.004), 0.06 + 0.66 * flat3), stand * (0.55 + 0.35 * smoothstep(0.2, 0.9, stand)));
          }
          float village = built * smoothstep(0.12, 0.5, close) * uRain * smoothstep(4500.0, 2200.0, d);
          if (village > 0.0) {
            // Trodden yards turn to dark mud with puddles. The streets shine: a film of water on the asphalt, more of it along the kerbs and in the worn places.
            vec2 in2 = mod(q2 + vec2(${(BLOCK / 2).toFixed(1)}, 0.0), ${BLOCK.toFixed(1)}) - vec2(${(BLOCK / 2).toFixed(1)}, 0.0); vec4 off = abs(in2.y - vec4(${LANES.map((l) => l.toFixed(1)).join(', ')}));
            float lane = min(min(off.x, off.y), min(off.z, min(off.w, ${BLOCK.toFixed(1)} - in2.y))), paved = max(smoothstep(5.4, 4.2, abs(in2.x)), smoothstep(3.8, 2.8, lane));
            float mud = smoothstep(0.88, 1.18, c.r / max(c.g, 0.002)) * (1.0 - paved), hollow = 0.80 * a2.b + 0.30 * a2.r + 0.10 * a1.b * f1 + 0.30 * a3.g, pale = smoothstep(0.07, 0.20, dot(c, vec3(0.3, 0.6, 0.1))) * (1.0 - paved);
            c *= mix(vec3(1.0), vec3(0.54, 0.50, 0.49), mud * village) * (1.0 - 0.45 * pale * village); c *= 1.0 - 0.30 * paved * village;
            vec3 look = normalize(ray); look.y = abs(look.y); float flat3 = pow(1.0 - look.y, 3.0), lies = max(mud * smoothstep(0.115, 0.150, hollow) * 0.9, paved * (0.45 + 0.55 * smoothstep(0.03, 0.10, hollow + 0.03 * lane)));
            c = mix(c, mix(vec3(0.10, 0.09, 0.075) * (1.0 - 0.55 * paved), skyColor(look) / max(uLit, 0.004), 0.10 - 0.05 * paved + 0.66 * flat3), lies * village * 0.85);
          }
        }
        vec3 pool = vec3(0.0);
        if (uNight > 0.0 && built > 0.0 && d < 6000.0) {
          // What the street lamps light: a warm round on the road under each
          float v = mod(q2.y, ${BLOCK.toFixed(1)}), row = floor(q2.y / ${BLOCK.toFixed(1)}) * 4.0, lane = 1e3; vec4 gaps = abs(v - vec4(${LANES.map((l) => (l + 3.6).toFixed(1)).join(', ')}));
          for (int i = 0; i < 4; i++) if (gaps[i] < lane) { lane = gaps[i]; v = row + float(i); }
          float post = floor(q2.x / 64.0), u = q2.x - (post + 0.5) * 64.0, r2 = u * u + lane * lane; vec2 lamp = vec2(lampOut(post, v), lampWhite(post, v));
          pool = c * mix(vec3(1.0, 0.60, 0.25), vec3(0.98, 0.91, 0.80), lamp.y) * (1.0 - lamp.x) * 34.0 / (r2 + 60.0) * exp(-r2 / 420.0) * built;
          // White lamps stand closer along the main streets.
          u = mod(q2.x + ${(BLOCK / 2).toFixed(1)}, ${BLOCK.toFixed(1)}) - ${(BLOCK / 2).toFixed(1)}; lane = mod(q2.y, 32.0) - 16.0; r2 = u * u + lane * lane;
          pool += c * vec3(0.98, 0.91, 0.80) * 40.0 / (r2 + 70.0) * exp(-r2 / 420.0) * built;
        }
        if (uNight > 0.0 && abs(p.x) < 200.0 && abs(p.y) < 2400.0) pool += c * spill(p);
        if (wet > 0.0) {
          // Ripples turn the mirror a little; seen flat it shows the sky, from above the colour of the water, and towards the sun it glitters.
          vec3 wave = normalize(vec3((a2.r + 0.7 * a1.g * f1 + 0.5 * a3.g) * 0.10, 1.0, (a2.b + 0.7 * a1.r * f1 + 0.5 * a3.b) * 0.10)), look = normalize(ray), up = reflect(look, wave); up.y = abs(up.y);
          float flat2 = 0.02 + 0.98 * pow(1.0 - clamp(-dot(look, wave), 0.0, 1.0), 5.0);
          vec3 water = mix(lake * vec3(1.0, 0.72, 0.85) * mix(0.9, 0.55, max(uRain, uDawn)), skyColor(up) / max(uLit, 0.004), min(flat2, 0.75)) + vec3(1.0, 0.86, 0.66) * (1.0 - uRain) * (1.0 - uNight)
            // The sun in running water is a swarm of sparks, not a white sheet; from far off they melt into a shine
            * 1.3 * pow(max(dot(up, SUN), 0.0), 110.0) * mix(0.30, 2.6 * smoothstep(0.12, 0.30, a1.r * 0.9 + 0.5 * a2.b), f1 * smoothstep(900.0, 200.0, d));
          water = mix(water, vec3(0.50, 0.53, 0.53), 0.55 * riffle);
          c = mix(c, water, wet);
        }
        c = air(c, ray, cameraPosition.y) + veil(pool, ray, cameraPosition.y) * uNight;
        if (uDawn > 0.0 && d < 30000.0) {
          // At dawn a thin white mist lies in the low meadows and along the rivers, a few metres deep: trees and roofs stand out of it. Seen flat it is dense, from above hardly there.
          float lies = smoothstep(-0.02, 0.42, 1.3 * (textureLod(detail, p / 2600.0 + 0.3, 4.5).g - 0.5) + 0.7 * (textureLod(detail, p.yx / 830.0, 4.0).b - 0.5) + 0.35 * a3.g + 0.20 * smoothstep(-170.0, 20.0, inside)) * (1.0 - lawn) * smoothstep(0.035, 0.0, slope);
          vec3 look = normalize(ray); float thick = 9.0 / max(abs(look.y), 0.004);
          c = mix(c, skyColor(normalize(vec3(look.x, 0.05, look.z))) * 0.92, uDawn * 0.74 * (1.0 - exp(-lies * min(thick, 0.7 * d) / 330.0)) * smoothstep(30000.0, 15000.0, d));
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function random(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Lone trees round the viewer. Flying low, they are what rushes past. */
function bushes(a: Assets, townAt: (x: number, z: number) => number, bridge: (u: number, v: number) => boolean) {
  // Whole numbers of fields fit in the box, so that rows of poplars always stand along a track.
  const count = 6000, reach = 2300, wide = 23 * 200, long = 14 * 320;
  let group = [0, 0, 0, 0];
  const rnd = random(17), home = Array.from({ length: count }, (_, i) => {
    if (i % 5 > 2) {
      // No farmer leaves a tree in the middle of his corn: most stand in ragged groups along the edge of a field, and the free ones grow only where nothing is sown.
      const n = (Math.floor(i / 5) * 2 + i % 5 - 3) % 16;
      if (n > 9) return [rnd() * wide, rnd() * long, 0];
      if (!n) group = [rnd(), 12 + rnd() * 130, Math.floor(rnd() * 23) * 200, Math.floor(rnd() * 14) * 320];
      group[1] += 3 + rnd() * rnd() * 34;
      const off = (rnd() < 0.8 ? 6 : -6) + (rnd() - 0.5) * 3.5;
      return group[0] < 0.6 ? [group[2] + off, group[3] + group[1], 2] : [group[2] + group[1] * 0.62, group[3] + off, 2];
    }
    const row = Math.floor(i / 5 / 13), step = (Math.floor(i / 5) % 13) * 3 + i % 5;
    return row % 2 ? [(row * 5 % 23) * 200 + 5, (row * 3 % 14) * 320 + 20 + step * 7.4 + (rnd() - 0.5) * 4, 1] : [(row * 7 % 23) * 200 + 8 + step * 4.9 + (rnd() - 0.5) * 3, (row * 5 % 14) * 320 + 5 + (rnd() - 0.5) * 1.2, 1];
  });
  return scattered(a, home, wide, long, reach, reach, (i) => (home[i][2] === 1 ? (i % 4 ? 3 : 5) : [0, 1, 4, 6, 2][(i * 7 >> 2) % 5]), (x, z, i) => {
    const poplar = home[i][2] === 1, steep = Math.hypot(groundHeight(x + 40, z) - groundHeight(x, z), groundHeight(x, z + 40) - groundHeight(x, z)), bare = (Math.abs(x) < 640 && Math.abs(z) < 2600) || onLake(x, z, 15) || inRiver(x, z) || townAt(x, z) > 0.35 || (!home[i][2] && steep < 5.5 && i % 16) || groundHeight(x, z) > 2050 || (poplar && inGorge(x, z)) || bridge(...local(x, z)) || (poplar && Math.abs(groundHeight(x + 40, z) - groundHeight(x, z)) > 2.5);
    return bare ? 0 : (poplar ? (i % 11 ? 9 : 5) : 4) + (i * 7919 % 100) / 100 * (poplar ? (i % 11 ? 11 : 3) : 6);
  });
}

/** Trees in the yards and gardens of a village and in the orchards round it, never on a roof or in a street */
function gardens(a: Assets, townAt: (x: number, z: number) => number, grows: (x: number, z: number) => boolean) {
  const side = 7, wide = side * BLOCK, list: number[] = [], home: number[][] = [];
  // Only the bigger crowns get a tree.
  for (let i = 0; i < town.crowns.length; i += 3) if (town.crowns[i + 2] > 1.7) list.push(town.crowns[i], town.crowns[i + 1]);
  // They stand on the crowns painted in town.webp, about two in five of them; a poplar where one is painted beside the main street.
  const spots = list.length / 2 * side * side;
  for (let n = 0; n < 5200; n++) {
    // Steps of a prime number visit every painted crown at most once.
    const s = (n * 4801 + 7) % spots, k = s % (list.length / 2) * 2, b = Math.floor(s / (list.length / 2)), u = list[k], v = list[k + 1];
    home.push([(b % side) * BLOCK + u, Math.floor(b / side) * BLOCK + v, u < 7 || u > BLOCK - 7 ? 1 : 0]);
  }
  return scattered(a, home, wide, wide, wide / 2, 1100, (i) => (home[i][2] ? 5 : [0, 1, 4, 2, 6, 1, 4][i % 7]), (x, z, i) => {
    // The way in to the runway stays clear.
    if (underLights(x, z, 110) || (Math.abs(x) < 280 && Math.abs(z) < 2150) || (Math.abs(x) < 500 && Math.abs(z) < 1750) || inGorge(x, z) || onLake(x, z, 20) || inRiver(x, z, 10)) return 0;
    if (!grows(x, z)) return 0;
    const lived = townAt(x, z); if (lived < 0.34 && (lived + townAt(x + 110, z) + townAt(x - 110, z) + townAt(x, z + 110) + townAt(x, z - 110)) / 5 < 0.08 + 0.1 * (i % 7) / 7) return 0;
    return (home[i][2] ? 9 : 3.5) + (i * 7919 % 100) / 100 * (home[i][2] ? 6 : 4);
  });
}

/** Thorn bushes on the slopes, and knee-high grass beside the runway */
function scrub(a: Assets, townAt: (x: number, z: number) => number) {
  const rnd = random(29), spread = (n: number, size: number) => Array.from({ length: n }, () => [rnd() * size, rnd() * size]);
  const slopes = scattered(a, spread(4200, 1800), 1800, 1800, 900, 900, (i) => (i % 4 ? 6 : 1), (x, z, i) =>
    // Willows and tamarisk stand along the rivers, thick where the ground stays damp
    inRiver(x, z, 34) && !inRiver(x, z, -3) && townAt(x, z) < 0.2 && Math.sin(x / 140) + Math.sin(z / 95) > -0.9 ? 1.8 + (i * 7919 % 100) / 100 * (i % 4 ? 1.9 : 4.6) :
    rough(x, z) && townAt(x, z) < 0.2 ? 1.1 + (i * 7919 % 100) / 100 * 2.2 : (Math.abs(groundHeight(x + 40, z) - groundHeight(x, z)) + Math.abs(groundHeight(x, z + 40) - groundHeight(x, z)) < 4.2 || groundHeight(x, z) > 2050 || onLake(x, z, 10) || inRiver(x, z) || townAt(x, z) > 0.2 ? 0 : 1.6 + (i * 7919 % 100) / 100 * 2.6));
  const tufts = scattered(a, spread(9000, 110), 110, 110, 55, 40, () => 7, (x, z, i) =>
    (Math.abs(x) > 700 || Math.abs(z) > 2200 || paved(x, z, 3) || blocked(x, z, 0.5) ? 0 : 0.10 + (i * 7919 % 100) / 100 * 0.20), false, 1.3);
  return [slopes, tufts];
}

/** Plants that stand still in the world while those left behind come back in front. Seen from higher than `top` they are not drawn. */
function scattered(a: Assets, home: number[][], wide: number, long: number, reach: number, top: number, kind: (i: number) => number, size: (x: number, z: number, i: number) => number, shade = true, pale = 1) {
  const count = home.length, rnd = random(5);
  const at = new Float32Array(count * 4).fill(1e6), look = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const k = 0.8 + 0.35 * rnd();
    look.set([k * (0.95 + 0.12 * rnd()) * pale * (pale > 1 ? 1.12 : 1), k * pale, k * 0.88 * pale, kind(i) + (rnd() < 0.5 ? 0 : 10)], i * 4);
  }
  const mesh = plants(a, at, look, reach, shade);
  const spot = new Float64Array(count).fill(NaN);
  return {
    mesh,
    update(eye: Vector3, to?: Vector3) {
      mesh.visible = eye.y - groundHeight(eye.x, eye.z) < top;
      if (!mesh.visible) return;
      const [eu, ev] = local(eye.x, eye.z);
      for (let i = 0; i < count; i++) {
        const hu = home[i][0], hv = home[i][1];
        const nu = Math.round((eu - hu) / wide), nv = Math.round((ev - hv) / long), key = nu * 1000 + nv;
        if (spot[i] === key) continue;
        spot[i] = key;
        const [x, z] = world(hu + nu * wide, hv + nv * long);
        at[i * 4] = x; at[i * 4 + 2] = z; at[i * 4 + 3] = size(x, z, i);
        at[i * 4 + 1] = drawnHeight(x, z) - 0.02 * at[i * 4 + 3];
      }
      mesh.userData.gather(eye, to);
    },
  };
}

/** Lines of steel masts with wires, 300 m apart: at the speed of sound more than one goes by every second. */
function powerLines(townAt: (x: number, z: number) => number) {
  const b = new Builder(), steel = { layer: M.PLAIN, tint: [0.30, 0.31, 0.32] as [number, number, number] };
  const w = (y: number) => 3.4 - 2.6 * Math.min(y / 24, 1);
  for (const s of [-1, 1]) for (const t of [-1, 1]) { b.bar([s * w(0), 0, t * w(0)], [s * w(24), 24, t * w(24)], 0.3, steel); b.bar([s * w(24), 24, t * w(24)], [s * 0.2, 36, t * 0.2], 0.24, steel); }
  for (let y = 0; y < 34; y += 6) for (const s of [-1, 1]) {
    const c = w(y), d = w(y + 6);
    b.bar([s * c, y, -c], [s * d, y + 6, d], 0.14, steel); b.bar([-c, y, s * c], [d, y + 6, s * d], 0.14, steel);
  }
  for (const [y, r] of ARMS) for (const s of [-1, 1]) { b.bar([0, y + 1.2, 0], [0, y, s * r], 0.22, steel); b.bar([0, y, 0], [0, y, s * r], 0.22, steel); b.bar([0, y, s * r], [0, y - 1.8, s * r], 0.16, { ...steel, tint: [0.1, 0.16, 0.15] }); }
  const g = b.geometry();
  g.setAttribute('color', g.getAttribute('tint'));
  const near = 13, rows = 1, count = (near * 2 + 1) * (rows * 2 + 1);
  const mesh = new InstancedMesh(g, withAir(new MeshLambertMaterial({ vertexColors: true }), (s) => {
    // They stand in the clouds' shadows like all the rest.
    Object.assign(s.uniforms, overcast());
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uSun; flat varying float dull; ${OVERCAST}`).replace('#include <project_vertex>', '#include <project_vertex>\ndull = overcast(instanceMatrix[3].xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float dull;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 1.0 - 0.85 * smoothstep(0.25, 0.6, dull);');
  }), count);
  mesh.frustumCulled = false;
  const parts = 6, wire = new Float32Array(count * ARMS.length * 2 * parts * 6), wg = new BufferGeometry(), wa = new BufferAttribute(wire, 3);
  wg.setAttribute('position', wa);
  const wires = new LineSegments(wg, withAir(new LineBasicMaterial({ color: 0x24282b, transparent: true, opacity: 0.8 }), (s) => {
    // Two fingers thick: from far off a wire covers only a little of a pixel, and dozens in a row must not add up to a black band.
    s.fragmentShader = s.fragmentShader.replace('gl_FragColor.rgb = veil(', 'gl_FragColor.a *= clamp(60.0 / length(vAir), 0.0, 1.0);\n        gl_FragColor.rgb = veil(');
  }));
  wires.frustumCulled = false;
  const group = new Group(); group.add(mesh, wires);
  const m = new Matrix4(), q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), TURN), p = new Vector3(), one = new Vector3(1, 1, 1);
  const STEP = 300, ROW = 2560;
  let last = NaN;
  const spot = (i: number, j: number) => {
    const [x, z] = straight.world(i * STEP + 40, j * ROW + 1290);
    // None near the airfield, and none under the way in to the runway
    return Math.abs(x) < 1100 && Math.abs(z) < 9000 || inGorge(x, z) || onLake(x, z, 30) || inRiver(x, z, 10) || townAt(x, z) > 0.5 || RAIL.from(x, z) < 14 || groundHeight(x, z) > 1500 ? null : [x, drawnHeight(x, z), z];
  };
  return {
    group,
    update(eye: Vector3) {
      group.visible = eye.y - groundHeight(eye.x, eye.z) < 2200;
      if (!group.visible) return;
      const [u, v] = straight.local(eye.x, eye.z), ci = Math.round(u / STEP), cj = Math.round((v - 1290) / ROW);
      if (last === ci * 10_000 + cj) return;
      last = ci * 10_000 + cj;
      let n = 0, k = 0;
      for (let j = cj - rows; j <= cj + rows; j++) for (let i = ci - near; i <= ci + near; i++) {
        const a = spot(i, j); if (!a) continue;
        mesh.setMatrixAt(n++, m.compose(p.set(a[0], a[1], a[2]), q, one));
        const c = i < ci + near ? spot(i + 1, j) : null; if (!c) continue;
        for (const [y, r] of ARMS) for (const s of [-1, 1]) for (let e = 0; e < parts; e++) for (const t of [e / parts, (e + 1) / parts]) {
          wire[k++] = a[0] + (c[0] - a[0]) * t + SIN * s * r; wire[k++] = a[1] + (c[1] - a[1]) * t + y - 1.8 - 26 * t * (1 - t); wire[k++] = a[2] + (c[2] - a[2]) * t + COS * s * r;
        }
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
      wg.setDrawRange(0, k / 3); wa.needsUpdate = true;
    },
  };
}
const ARMS = [[22, 5], [27, 6], [32, 4]];

function trees(a: Assets, list: Trees) {
  const count = list.length;
  const at = new Float32Array(count * 4), look = new Float32Array(count * 4);
  const rnd = random(3);
  const c = new Color();
  for (let i = 0; i < count; i++) {
    const [x, z, rgb] = list[i];
    const kind = [0, 1, 4, 3, 0, 5, 2, 1][Math.floor(rnd() * 8)];
    const h = kind === 3 || kind === 5 ? 14 + rnd() * 9 : 7 + rnd() * 7;
    at.set([x, drawnHeight(x, z) - 0.3, z, h], i * 4);
    c.setHex(rgb);
    const lum = (c.r + c.g + c.b) / 3 + 0.004;
    const k = (0.75 + 0.45 * rnd()) / lum;
    look.set([0.75 + 0.25 * c.r * k, 0.75 + 0.25 * c.g * k, 0.7 + 0.25 * c.b * k, kind + (rnd() < 0.5 ? 0 : 10)], i * 4);
  }
  return plants(a, at, look, 5200, true);
}

/** No two trees from one picture: each is broader or slimmer, leans a little and carries its crown another way (`own` comes of the place it stands at). */
const GROWN = `
  float grown(vec2 at){ return fract(sin(dot(floor(at * 2.0), vec2(12.99, 78.23))) * 437.58); }
  float slim(float kind){ return step(2.5, kind) * step(kind, 5.5) * step(0.5, abs(kind - 4.0)); } // the two poplars stand straight
  float across(vec2 p, float own, float straight, float grass){ return p.x * mix(mix(0.80, 1.26, own), 1.0, grass) + (1.0 - grass) * (fract(own * 7.3) - 0.5) * mix(0.13, 0.03, straight) * p.y; }`;

/** Every tree is a picture that turns to the viewer; all of them are one draw call, and their shadows another. */
function plants(a: Assets, at: Float32Array, look: Float32Array, reach: number, shade: boolean) {
  const count = at.length / 4;
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  // Of all those that stand about only the ones that can be seen are handed over: near enough and not well behind the camera.
  const shown = new InstancedBufferAttribute(new Float32Array(count * 4), 4), looks = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
  g.setAttribute('at', shown); g.setAttribute('look', looks); g.instanceCount = 0;
  const m = new ShaderMaterial({
    uniforms: { ...WEATHER, sheet: { value: a.trees }, reach: { value: reach }, ...overcast() },
    vertexShader: `attribute vec4 at, look; uniform float reach; varying vec2 u; varying vec3 tint, w, side; varying vec2 tuft; flat varying vec2 self; flat varying float dull; uniform vec3 uSun; ${GROWN} ${OVERCAST}
      void main(){
        vec2 to = normalize(cameraPosition.xz - at.xz);
        side = vec3(position.x * 2.0, dot(to, uSun.xz), dot(vec2(to.y, -to.x), uSun.xz));
        float kind = mod(look.w, 10.0), x = look.w >= 10.0 ? -position.x : position.x;
        u = vec2((mod(kind, 4.0) + x * 0.985 + 0.5) * 0.25, (floor(kind / 4.0) + 0.995 - position.y * 0.985) * 0.5);
        tint = look.rgb; tuft = vec2(step(6.5, kind) * step(kind, 7.5), position.y); self = vec2(grown(at.xz), slim(kind)); dull = smoothstep(0.25, 0.6, overcast(at.xyz));
        float away = distance(cameraPosition, at.xyz), size = at.w * (1.0 - smoothstep(reach * 0.8, reach, away));
        w = at.xyz + vec3(to.y, 0.0, -to.x) * across(position.xy, self.x, self.y, tuft.x) * size + vec3(0.0, position.y * size, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        if (away > reach) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying vec3 tint, w, side; varying vec2 tuft; flat varying vec2 self; flat varying float dull; uniform sampler2D sheet;
      ${AIR} ${SPILL}
      void main(){
        // Boughs reach out elsewhere on every tree; at the sides of the picture nothing moves, lest its neighbour shows.
        float stir = mix(0.010, 0.0012, self.y) * (1.0 - side.x * side.x) * (1.0 - tuft.x) * smoothstep(0.1, 0.45, tuft.y) * (sin(tuft.y * 11.0 + self.x * 50.0) + 0.6 * sin(tuft.y * 23.0 + side.x * 4.0 + self.x * 90.0));
        vec4 t = texture2D(sheet, u + vec2(stir, 0.0)); float dry = tuft.x, from = distance(w, cameraPosition);
        // A tuft of a few pixels is a small round clump, not a square one.
        if (dry > 0.5 && tuft.y > mix(1.0, 0.95 - 0.8 * side.x * side.x, smoothstep(8.0, 30.0, from))) discard;
        // Shrunken copies of a tree get thinner; a lower bar far away keeps the crowns full.
        if (t.a < mix(0.45, 0.22, smoothstep(150.0, 1500.0, distance(w, cameraPosition)))) discard;
        vec3 c = t.rgb * tint * 0.80 * vec3(0.90, 1.0, 0.78); float lit = dot(c, vec3(0.3, 0.6, 0.1));
        // The pictures' lime green and white stems turn to the duller green of leaves in the sun.
        c = mix(c, lit * vec3(0.88, 1.10, 0.52), 0.35) / (1.0 + 2.2 * max(lit - 0.10, 0.0));
        // Mulberry, elm, apricot, willow: dark, fresh, yellowish, silvery
        float sort = mix(1.0, 0.59, self.y) * fract(self.x * 13.7); c *= mix(sort < 0.35 ? vec3(0.78, 0.86, 0.74) : sort < 0.6 ? vec3(0.98, 1.06, 0.80) : sort < 0.85 ? vec3(1.14, 1.10, 0.80) : vec3(1.06, 1.10, 1.16), vec3(1.0), dry);
        // The crown shades its own lower half and the stem
        c *= mix(mix(0.62, 1.10, smoothstep(0.08, 0.80, tuft.y + 0.10 * side.x * side.x)), 1.0, dry);
        // Grass beside the runway is as dry as the ground it grows from.
        c = mix(c, mix(0.35 + 6.0 * dot(t.rgb, vec3(0.3, 0.6, 0.1)), 0.85 + 0.35 * tuft.y, smoothstep(10.0, 50.0, from)) * mix(vec3(0.125, 0.128, 0.040), vec3(0.200, 0.170, 0.080), fract(tint.r * 37.0)), dry);
        c = mix(c, vec3(0.075, 0.095, 0.045), smoothstep(1500.0, 4500.0, distance(w, cameraPosition)) * 0.8);
        // A crown is round: the half towards the sun is bright, and against a low sun it stands dark.
        float facing = clamp(side.y * sqrt(max(1.0 - side.x * side.x, 0.0)) + side.z * side.x + 0.55 * SUN.y, 0.0, 1.0);
        c *= mix(vec3(1.0), vec3(0.58, 0.62, 0.68), max(uRain, 0.6 * murk(w.y))); // wet leaves, no sun on them
        c *= mix(vec3(1.0), mix(vec3(0.42, 0.45, 0.50), vec3(1.34, 1.30, 1.20), facing * (1.0 - dull)) * (1.0 - vec3(0.34, 0.30, 0.18) * dull), (0.75 + 0.25 * uDawn) * (1.0 - uRain) * (1.0 - uNight) * (1.0 - uFog) * (1.0 - 0.6 * dry));
        vec3 near = uNight > 0.0 && abs(w.x) < 200.0 && abs(w.z) < 2400.0 ? veil(c * spill(w.xz), w - cameraPosition, cameraPosition.y) * uNight : vec3(0.0);
        gl_FragColor = vec4(air(c, w - cameraPosition, cameraPosition.y) + near, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(g, m), group = new Group();
  mesh.frustumCulled = false;
  group.add(mesh);
  group.userData.gather = gatherer(at, look, reach, shown, looks, (n) => { g.instanceCount = n; });
  if (!shade) return group;
  // The same picture laid flat along the sun's rays. At dawn they are drawn out, though not quite to their true six and a half lengths.
  const far = Math.min(reach, 1800);
  const dark = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -300,
    uniforms: { ...WEATHER, ...overcast(), sheet: { value: a.trees } },
    vertexShader: `attribute vec4 at, look; varying vec2 u; varying float fade; uniform vec3 uSun; ${GROWN} ${OVERCAST}
      void main(){
        float kind = mod(look.w, 10.0), x = look.w >= 10.0 ? -position.x : position.x, away = distance(cameraPosition, at.xyz);
        u = vec2((mod(kind, 4.0) + x * 0.985 + 0.5) * 0.25, (floor(kind / 4.0) + 0.995 - position.y * 0.985) * 0.5);
        fade = (1.0 - smoothstep(${(far * 0.6).toFixed(1)}, ${far.toFixed(1)}, away)) * (1.0 - 0.85 * smoothstep(0.25, 0.6, overcast(at.xyz)));
        float lean = length(uSun.xz); vec2 s = -uSun.xz / lean;
        vec2 q = at.xz + (vec2(s.y, -s.x) * across(position.xy, grown(at.xz), slim(kind), 0.0) + s * position.y * min(lean / uSun.y, 5.0)) * at.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(q.x, at.y + 0.03 * at.w + 0.05, q.y, 1.0);
        if (away > ${far.toFixed(1)} || at.w < 0.1) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying vec2 u; varying float fade; uniform sampler2D sheet; uniform float uRain, uFog, uDawn;
      void main(){ gl_FragColor = vec4(0.012, 0.018, 0.030, smoothstep(0.1, 0.7, texture2D(sheet, u).a) * mix(0.6, 0.42, uDawn) * fade * (1.0 - 0.85 * uRain) * (1.0 - uFog)); }`,
  }));
  dark.frustumCulled = false; dark.renderOrder = 2;
  group.add(dark);
  return group;
}

/** The strip under the approach lights, which stand before one end of the runway only */
const LIT = 2390, underLights = (x: number, z: number, near: number) => z > 0 && Math.hypot(Math.max(Math.abs(x) - 45, 0), Math.max(z - LIT, 0)) < near;

/** Where bushes grow wild on final: round the approach lights and beyond them, but not among the lamps */
const rough = (x: number, z: number) => z > 1950 && z < 3250 && Math.abs(x) < 210 && (Math.abs(x) > 22 || z > LIT + 15);

/** Reads the map of towns, so that houses stand where the ground shows streets. */
function townMap(a: Assets) {
  const image = a.land.image as HTMLImageElement, n = image.width;
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(image, 0, 0);
  // One byte for a dot, in memory and on the graphics chip: as a picture it would take four.
  const data = new Uint8Array(n * n), rows = 256;
  for (let j = 0; j < n; j += rows) { const part = g.getImageData(0, j, n, Math.min(rows, n - j)).data; for (let k = 0; k < part.length; k += 4) data[j * n + k / 4] = part[k]; }
  const texture = new DataTexture(data, n, n, RedFormat);
  texture.unpackAlignment = 1; texture.generateMipmaps = true; texture.minFilter = LinearMipmapLinearFilter; texture.magFilter = LinearFilter; texture.anisotropy = a.land.anisotropy; texture.needsUpdate = true;
  c.width = c.height = 0;
  // Squares of 384 m with anything in them or beside them, so that empty country is passed over at once
  const wide = Math.ceil(n / 8), some = new Uint8Array(wide * wide);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (data[j * n + i] > 10) some[(j >> 3) * wide + (i >> 3)] = 1;
  const near = (x: number, z: number) => {
    const i = Math.floor((x / LAND + 0.5) * n / 8), j = Math.floor((z / LAND + 0.5) * n / 8);
    for (let b = Math.max(j - 1, 0); b <= Math.min(j + 1, wide - 1); b++) for (let a = Math.max(i - 1, 0); a <= Math.min(i + 1, wide - 1); a++) if (some[b * wide + a]) return true;
    return false;
  };
  return { texture, near, at: (x: number, z: number) => {
    const i = Math.floor((x / LAND + 0.5) * n), j = Math.floor((z / LAND + 0.5) * n);
    if (i < 0 || j < 0 || i >= n || j >= n) return 0;
    const here = data[j * n + i]; if (!here) return 0;
    return Math.hypot(Math.max(Math.abs(x) - 330, 0), Math.max(Math.abs(z) - 1750, 0)) < 150 || underLights(x, z, 150) ? 0 : here / 255;
  } };
}

/** Every lamp of the towns as one point: rows along the streets, windows between them, and lone farms out in the fields */
function streetLamps(townAt: (x: number, z: number) => number, near: (x: number, z: number) => boolean) {
  const at: number[] = [], tint: number[] = [], rnd = random(11), half = LAND / 2;
  const put = (x: number, z: number, high: number, r: number, g: number, b: number) => { at.push(x, groundHeight(x, z) + high, z); tint.push(r, g, b); };
  // One lamp every 64 m beside each street, where the ground shows its pool of light; lit windows and yards between them
  const STREET = 64, far = Math.ceil(half * 1.4 / BLOCK) * BLOCK, mod = (a: number, n: number) => ((a % n) + n) % n;
  const farm = (x: number, z: number, wide: number) => { x += (rnd() - 0.5) * wide; z += (rnd() - 0.5) * wide; if (groundHeight(x, z) < 900 && !(Math.abs(x) < 800 && Math.abs(z) < 3500)) put(x, z, 4, 0.75, 0.5, 0.24); };
  for (let u0 = -far; u0 < far; u0 += BLOCK) for (let v0 = -far; v0 < far; v0 += BLOCK) {
    const [mx, mz] = world(u0 + BLOCK / 2, v0 + BLOCK / 2); if (Math.abs(mx) > half || Math.abs(mz) > half) continue;
    if (!near(mx, mz)) { if (rnd() < 0.03) farm(mx, mz, BLOCK); continue; }
    // The main street, which runs the other way, white lamps every 32 m
    for (let v = v0 + 16; v < v0 + BLOCK; v += 32) { const [x, z] = world(u0, v); if (townAt(x, z) > 0.3) put(x, z, 9, 0.84, 0.78, 0.68); }
    for (let u = u0 + 32; u < u0 + BLOCK; u += STREET) for (let k = v0; k < v0 + BLOCK; k += STREET) {
    const lane = Math.round(mod(k, BLOCK) / STREET) % 4, block = Math.floor(k / BLOCK), v = block * BLOCK + LANES[lane] + 3.6, [x, z] = world(u, v), here = townAt(x, z);
    if (here > 0.3) {
      // Some lamps are dead and some streets dark, others have got white ones, as the pools on the ground show.
      const post = Math.floor(u / STREET), street = block * 4 + lane, own = 0.7 + 0.5 * rnd();
      const dead = mod(Math.floor(post / 4) * 5 + street * 11, 13) < 2.5 || mod(post * 3 + street * 5, 11) < 0.5, pale = mod(street * 7 + Math.floor(post / 16) * 3, 5) < 0.5;
      if (!dead) put(x, z, 7, ...(pale ? [0.90 * own, 0.84 * own, 0.74 * own] : [own, 0.60 * own, 0.23 * own]) as [number, number, number]);
      for (let i = 0; i < 2; i++) if (rnd() < 0.42) { const a = x + (rnd() - 0.5) * 62, b = z + (rnd() - 0.5) * 62, white = rnd() < 0.3, dim = 0.15 + 0.6 * rnd() * rnd(); put(a, b, 2.5, dim, (white ? 1.05 : 0.66) * dim, (white ? 1.2 : 0.32) * dim); }
    } else if (rnd() < (here > 0.04 ? 0.05 : 0.002)) farm(x, z, 60);
    }
  }
  for (const [x, z] of mainLamps()) put(x, z, 9, 0.95, 0.88, 0.76);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('tint', new BufferAttribute(new Float32Array(tint), 3));
  const p = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { scale: { value: 1 } },
    vertexShader: `attribute vec3 tint; varying vec3 c; uniform float scale;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz);
        // Beyond some kilometres a lamp is smaller than a pixel: it keeps its size and loses light. The warm air makes it twinkle.
        gl_PointSize = clamp(6500.0 / d, 1.7, 12.0) * scale; c = tint * clamp(6500.0 / d, 0.34, 1.6) * exp(-d / 34000.0) * (0.85 + 0.15 * sin(position.x * 3.1 + cameraPosition.x * 0.05 + cameraPosition.z * 0.07));
        gl_Position = projectionMatrix * mv; gl_Position.z -= 0.0004 * gl_Position.w; }`,
    fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * (0.35 * smoothstep(1.0, 0.0, r) + smoothstep(0.45, 0.1, r)), 1.0);' + SIGHT + '}',
  }));
  p.frustumCulled = false; p.renderOrder = 7;
  return p;
}

type Trees = ReturnType<typeof setRelief>;

export function createTerrain(a: Assets, lone: Trees) {
  const group = new Group();
  const material = groundMaterial(a), cast = villageShade(); material.uniforms.thrown.value = cast.texture;
  const mapped = townMap(a); material.uniforms.land.value = mapped.texture;
  const townAt = (x: number, z: number) => { const t = mapped.at(x, z); return t && (onLake(x, z, 70) || inRiver(x, z, 25)) ? 0 : t; }, city = createCity(townAt), rail = createRail(townAt), met = gates(townAt), barriers = createGates(met, rail.head), yardsAt = (x: number, z: number) => { const t = townAt(x, z); return t > 0 && city.inCity(x, z) ? 0 : t; }, crossed = crossings(townAt, (x, z) => inRiver(x, z, 20)), road = bridged(crossed), close = bushes(a, townAt, road.near), homes = houses(yardsAt), kept = yards(yardsAt), rocks = createRocks((x, z) => !onLake(x, z, 10) && !inRiver(x, z) && !inGorge(x, z)), low = [...scrub(a, townAt), gardens(a, townAt, city.grows)], masts = powerLines(townAt), cars = createTraffic(townAt, (x, z) => inRiver(x, z, 10) || onLake(x, z, 15), road.at, met), spans = createSpans(crossed);
  const land = [ground(FAR, FAR / CELLS.outer, 16, NEAR / 2, material), ground(NEAR, NEAR / CELLS.inner, 8, 0, material)];
  const wild = trees(a, lone.filter(([x, z]) => !inRiver(x, z) && !onLake(x, z, 10)));
  group.add(cars.mesh, ...land, wild, ...homes.meshes, ...kept.meshes, city.group, rail.group, ...barriers.meshes, rocks.group, close.mesh, ...low.map((l) => l.mesh), masts.group, spans.group);
  let lamps: Points | null = null;
  const finer = material.clone(); let patch: Group | null = null, wood: ReturnType<typeof spruces> | null = null, winter = false;
  // The clone reads the same pictures, not copies of them.
  for (const k of Object.keys(material.uniforms)) if (k !== 'cut') finer.uniforms[k] = material.uniforms[k];
  return {
    group,
    /** Lays the gorge over the mountains for the mission, and takes it away again. */
    gorge(on: boolean) {
      if (on && !patch) group.add(patch = patchGround(finer));
      if (patch) patch.visible = on;
      winter = on; material.uniforms.snow.value = on ? 1 : 0;
      const p = on ? gorge() : null;
      setGorge(p);
      if (on) loadWinter().catch((e) => console.error(e));
      if (on && !wood) group.add((wood = spruces()).group);
      if (wood) wood.group.visible = on;
      if (p) material.uniforms.cut.value.set(p.x0 + 100, p.z0 + 100, p.x0 + (p.nx - 1) * p.step - 100, p.z0 + (p.nz - 1) * p.step - 100); else material.uniforms.cut.value.set(0, 0, 0, 0);
    },
    /** Lamps in the streets and windows, made when the first night falls */
    night(on: boolean) { if (on && !lamps) group.add(lamps = streetLamps(yardsAt, mapped.near)); if (lamps) lamps.visible = on; },
    /** `scale`: pixels of the picture for a point of the screen */
    update(eye: Vector3, scale = 1, time = 0, to?: Vector3) { for (const g of land) g.userData.update(eye, winter); cast.update(); cars.update(eye, time); spans.update(eye); spans.group.visible = !winter; if (winter) cars.mesh.visible = false; if (lamps) (lamps.material as ShaderMaterial).uniforms.scale.value = scale; kept.update(eye, THRIFT.value, time); homes.update(eye, to); city.update(eye); city.group.visible = !winter; rail.update(eye, time); rail.group.visible = !winter; const line = winter ? 1e9 : RAIL.nearest(eye.x, eye.z)[0] < 1e4 ? 0 : Math.hypot(eye.x + 300, eye.z - 8500); const high = eye.y - groundHeight(eye.x, eye.z); barriers.road.visible = line < 9000 && high < 1500; barriers.things.visible = line < 7000 && high < 500; wild.userData.gather(eye, to); for (const l of [rocks, masts]) l.update(eye); for (const l of [close, ...low]) l.update(eye, to); if (winter) rocks.group.visible = false; // the gorge has crags of its own
      if (winter) wood?.update(eye); if (winter) { for (const l of [close, ...low]) l.mesh.visible = false; } },
  };
}
