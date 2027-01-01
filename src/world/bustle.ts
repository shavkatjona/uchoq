import { SIGHT } from './nightsight';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, Mesh, MinEquation, OneFactor, ShaderMaterial, Vector4, type DataArrayTexture, type Vector3 } from 'three';
import { PARKING, STAND, STANDS } from '../sim/field';
import { WEATHER, lampBy } from './air';
import { HALL, Builder, M, solidMaterial, type Skin } from './solid';

type Point = [number, number];
/** A closed way round: straight legs with half circles between them would be too neat, so the corners are only cut */
interface Way { q: Point[]; at: number[]; long: number }
function way(q: Point[]): Way {
  const at = [0]; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); });
  return { q, at, long: at[q.length] };
}
function place({ q, at, long }: Way, s: number): Point {
  s = ((s % long) + long) % long;
  let i = 0; while (at[i + 1] < s) i++;
  const a = q[i], b = q[(i + 1) % q.length], k = (s - at[i]) / (at[i + 1] - at[i]);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}
/** Up one side of a road and back on the other */
const road = (x: number, half: number, z0: number, z1: number) => way([[x + half, z0], [x + half, z1], [x + half * 0.6, z1 + 3], [x, z1 + 4], [x - half * 0.6, z1 + 3], [x - half, z1], [x - half, z0], [x - half * 0.6, z0 - 3], [x, z0 - 4], [x + half * 0.6, z0 - 3]]);

/** One that moves along a way at a speed in m/s, stands for a while (`rest` seconds in every round), or never leaves its place */
interface One { way?: Way; speed?: number; from?: number; rest?: number; at?: [number, number, number]; spin?: number; walks?: boolean }

const plain = (r: number, g: number, b: number, gloss = 0): Skin => ({ layer: M.PLAIN, tint: [r, g, b], gloss });
const skin = plain(0.36, 0.22, 0.15), boot = plain(0.03, 0.028, 0.025);

const band = plain(0.62, 0.64, 0.6, 0.35), muffs = plain(0.05, 0.05, 0.055, 0.2);

/** A person 1.78 m tall who looks towards -x. Legs stay within 0.2 m of the middle and arms outside it: the walk below tells them apart by that. */
function person(b: Builder, suit: Skin, vest: Skin | null, pose: 'walk' | 'stand' | 'hold' | 'kneel', cap: Skin) {
  const kneel = pose === 'kneel', low = kneel ? 0.42 : 0, busy = kneel || pose === 'hold';
  const worn: Skin = { ...suit, tint: suit.tint!.map((k) => k * 0.8) as [number, number, number] };
  for (const s of [-1, 1]) {
    const z = s * 0.095;
    if (!kneel) { b.limb([[0, 0.93, s * 0.085, 0.1, 0.085], [-0.012, 0.52, z, 0.072, 0.068], [0.012, 0.08, z, 0.062, 0.056]], [suit, worn]); b.box(-0.045, 0, z, 0.27, 0.09, 0.095, boot); }
    else if (s > 0) { b.limb([[0.02, 0.5, z, 0.1, 0.085], [-0.4, 0.52, z, 0.075, 0.07], [-0.37, 0.08, z, 0.06, 0.055]], [suit, worn]); b.box(-0.43, 0, z, 0.27, 0.09, 0.095, boot); }
    else { b.limb([[0.02, 0.52, z, 0.1, 0.085], [0.0, 0.08, z, 0.075, 0.07], [0.42, 0.08, z, 0.055, 0.055]], [suit, worn]); b.box(0.5, 0, z, 0.1, 0.24, 0.095, boot); }
    // Arms hang, or reach forward to the work
    const top = 1.46 - low;
    if (busy) { b.limb([[0, top, s * 0.17, 0.05, 0.05], [-0.01, top - 0.06, s * 0.245, 0.06, 0.055], [-0.09, top - 0.29, s * 0.25, 0.046, 0.045], [-0.33, top - 0.24, s * 0.15, 0.035, 0.035]], suit, 5); b.limb([[-0.33, top - 0.24, s * 0.15, 0.036, 0.04], [-0.43, top - 0.21, s * 0.12, 0.02, 0.025]], skin, 4); }
    else { b.limb([[0, top, s * 0.17, 0.05, 0.05], [0, top - 0.06, s * 0.262, 0.06, 0.055], [0.018, top - 0.32, s * 0.268, 0.048, 0.045], [-0.03, top - 0.57, s * 0.262, 0.037, 0.035]], suit, 5); b.limb([[-0.03, 0.89, s * 0.262, 0.04, 0.026], [-0.05, 0.74, s * 0.262, 0.03, 0.02]], skin, 4); }
    b.box(0.0, 1.6 - low, s * 0.083, 0.07, 0.085, 0.035, muffs);
  }
  // Hips, waist, chest, shoulders; a vest carries two bright bands
  const v = vest ?? suit;
  b.limb([[0.005, 0.84, 0, 0.09, 0.13], [0.005, 0.93, 0, 0.115, 0.165], [0, 1.06, 0, 0.1, 0.15], [0, 1.11, 0, 0.105, 0.155], [-0.005, 1.23, 0, 0.12, 0.175], [-0.005, 1.28, 0, 0.122, 0.182], [0, 1.4, 0, 0.11, 0.185], [0.01, 1.48, 0, 0.065, 0.11]].map(([x, y, z, d, w]) => [x, y - low, z, d, w]), vest ? [suit, v, band, v, band, v, v] : [worn, suit, worn, v, v, v, v], 8);
  b.limb([[0.01, 1.45, 0, 0.055, 0.055], [0, 1.55, 0, 0.055, 0.05], [-0.01, 1.585, 0, 0.085, 0.062], [-0.005, 1.66, 0, 0.098, 0.075], [0, 1.73, 0, 0.098, 0.075]].map(([x, y, z, d, w]) => [x, y - low, z, d, w]), skin, 8);
  b.limb([[0, 1.69, 0, 0.108, 0.085], [0.005, 1.755, 0, 0.1, 0.08], [0.01, 1.79, 0, 0.03, 0.025]].map(([x, y, z, d, w]) => [x, y - low, z, d, w]), cap, 8);
  b.box(-0.125, 1.695 - low, 0, 0.09, 0.014, 0.13, cap);
}

/** Where the crew chief waits before a parked jet, and where he goes when it rolls: to the side away from its turn */
export const CHIEF = { ahead: [250, PARKING.z - 2.6], aside: [248, PARKING.z - 11.5] };
/** x, z, the way he faces and the swing of his legs: he walks as the jet comes on, so that it never reaches him */
export function chiefAt(jet?: { x: number; z: number }): [number, number, number, number] {
  const near = jet && Math.abs(jet.z - PARKING.z) < 30 && jet.x > 215 && jet.x < 275, k = near ? Math.min(Math.max((jet.x - PARKING.x - 0.6) / 5, 0), 1) : jet ? 1 : 0;
  const [x0, z0] = CHIEF.ahead, [x1, z1] = CHIEF.aside, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k, far = Math.hypot(x1 - x0, z1 - z0), going = k > 0 && k < 1;
  const [dx, dz] = going ? [x1 - x0, z1 - z0] : near ? [jet.x - x, jet.z - z] : [PARKING.x - x, PARKING.z - z];
  return [x, z, Math.atan2(dz, -dx), going ? 0.6 * Math.sin(k * far * 4.3) || 1e-4 : 0];
}

/** The life of the airfield: people at the jets and on their way, vehicles on their rounds, the turning radar. All of it is one draw call, its shadows another. */
export function createBustle(materials: DataArrayTexture, shade: Parameters<typeof solidMaterial>[1], build: { wheels: (b: Builder, xs: number[], half: number, r: number, mid?: number, thick?: number) => void; truck: (b: Builder, x: number, z: number, turn: number, paint: Skin, load: 'tank' | 'box' | 'fire') => void; car: (b: Builder, x: number, z: number, turn: number, paint: Skin) => void }) {
  const b = new Builder(), ones: One[] = [], ends: number[] = [];
  const add = (one: One, draw: () => void) => { b.at(0, 0); draw(); ones.push(one); ends.push(b.size); };
  const sand = plain(0.24, 0.23, 0.14), olive = plain(0.10, 0.115, 0.055), blue = plain(0.055, 0.085, 0.16), sage = plain(0.13, 0.15, 0.10);
  const yellow = plain(0.62, 0.62, 0.05), orange = plain(0.72, 0.22, 0.03), white = plain(0.6, 0.6, 0.57), amber = plain(0.62, 0.42, 0.04, 0.3);

  // The road behind the apron, and the one between the stores
  const near = road(371.5, 1.7, -330, 330), back = road(500, 1.9, -395, 1030);
  add({ way: near, speed: 8.5, from: 60 }, () => { build.car(b, 0, 0, 0, amber); b.box(0.2, 1.5, 0, 0.3, 0.16, 1.1, plain(1.1, 0.5, 0.03)); b.box(1.6, 1.0, 0, 0.1, 0.55, 1.5, plain(0.05, 0.05, 0.05)); });
  add({ way: near, speed: 6, from: 560 }, () => build.truck(b, 0, 0, 0, sand, 'tank'));
  add({ way: back, speed: 11, from: 300 }, () => build.truck(b, 0, 0, 0, sand, 'box'));
  add({ way: back, speed: 12.5, from: 1500 }, () => build.car(b, 0, 0, 0, plain(0.5, 0.5, 0.48, 0.4)));
  add({ way: back, speed: 10, from: 2300 }, () => {
    // A bus that takes the crews round
    b.box(0, 0.55, 0, 10.4, 1.15, 2.45, white, white); b.box(0, 1.7, 0, 10.2, 0.85, 2.4, plain(0.03, 0.04, 0.05, 0.8), white, plain(0.03, 0.04, 0.05, 0.8)); b.box(0, 2.55, 0, 10.4, 0.35, 2.45, white, white); b.box(0, 0.5, 0, 10.45, 0.22, 2.5, blue);
    build.wheels(b, [-3.2, 3.1], 1.1, 0.48, 0, 0.16);
  });

  // The surveillance radar: a bent grid on a short mast, one turn in five seconds
  const mast: One = { at: [447, 14, 0] };
  add(mast, () => { for (const s of [-1, 1]) for (const t of [-1, 1]) b.bar([s * 2, 0, t * 2], [s * 1.1, 12, t * 1.1], 0.22, plain(0.5, 0.12, 0.05)); for (const y of [4, 8]) b.box(0, y, 0, 3.1, 0.14, 3.1, white); b.box(0, 12, 0, 3, 0.3, 3, white); b.lathe(0, 0, [[0.5, 12.3], [0.4, 13.4]], white, 8); });
  add({ at: [447, 14, 0], spin: 1.26 }, () => {
    const n = 8; for (let i = 0; i < n; i++) { const at = (k: number): [number, number] => { const t = (k / n - 0.5) * 2; return [0.9 * t * t - 0.5, t * 4.2]; }, [x0, z0] = at(i), [x1, z1] = at(i + 1); b.quad([x0, 13.7, z0], [x1, 13.7, z1], [x1 + 0.35, 16.1, z1], [x0 + 0.35, 16.1, z0], orange); b.quad([x1 + 0.02, 13.7, z1], [x0 + 0.02, 13.7, z0], [x0 + 0.37, 16.1, z0], [x1 + 0.37, 16.1, z1], plain(0.4, 0.4, 0.4)); }
    b.bar([0.2, 13.4, 0], [-1.9, 13.9, 0], 0.16, white); b.box(-2, 13.75, 0, 0.35, 0.4, 0.8, white);
  });

  // From here on people only: from afar they are not drawn
  const machines = b.corners;
  // Two or three at every jet, some of them busy with something
  STANDS.forEach((z, i) => {
    if (i === 2) return;
    add({ at: [327.5 + (i % 2), z + 2.6, 0.5 + i] }, () => person(b, sage, i % 2 ? yellow : null, 'hold', olive));
    add({ at: [330.6, z - 3.4 - (i % 2) * 0.6, 2.2 + i * 0.4] }, () => person(b, blue, null, i % 3 ? 'stand' : 'kneel', white));
    if (i % 2) add({ at: [322.5, z + 0.9, Math.PI + 0.2] }, () => person(b, olive, orange, 'stand', orange));
  });
  // One waits before the free stand, arms up, for the jet that comes home to it
  add({ at: [STAND.x + 20, STAND.z - 2.6, 0] }, () => person(b, sage, yellow, 'hold', olive));
  // The crew chief before the player's jet, arms up, and a man with the fire bottle beside the shelter
  const chief: One = { at: [CHIEF.ahead[0], CHIEF.ahead[1], 0] }; add(chief, () => person(b, sage, yellow, 'hold', olive));
  add({ at: [228.5, PARKING.z - 9.6, Math.PI / 2 - 0.5] }, () => { person(b, olive, orange, 'stand', orange); b.lathe(0.5, 0.9, [[0.16, 0.05], [0.16, 0.85], [0.05, 1.0]], plain(0.5, 0.03, 0.02, 0.3), 7); });
  // Three at work in the open hangar
  b.indoors = true;
  add({ at: [HALL[0] + 12, HALL[1] - 6.2, 2.1] }, () => person(b, blue, null, 'hold', white)); add({ at: [HALL[0] + 16.5, HALL[1] + 13.6, 0.4] }, () => person(b, sage, yellow, 'kneel', olive)); add({ at: [HALL[0] + 7.5, HALL[1] + 5.5, 2.7] }, () => person(b, olive, null, 'stand', olive));
  b.indoors = false;
  // Others on their way between the jets, the hangars and the headquarters
  const paths = [way([[352, -230], [330, -190], [329, -120], [354, -96]]), way([[386, 20], [360, 34], [340, 92], [358, 128], [384, 100]]), way([[389, -222], [368, -206], [345, -150], [370, -100], [388, -120]])];
  paths.forEach((p, k) => { for (let i = 0; i < 2; i++) add({ way: p, speed: 1.35, from: k * 31 + i * (k === 1 ? 1.4 : 47), walks: true }, () => person(b, i ? sage : olive, k === 2 && i ? yellow : null, 'walk', i ? white : olive)); });

  const g = b.geometry(), who = new Float32Array(b.size), poses = ones.map(() => new Vector4()), swing = new Float32Array(ones.length);
  for (let i = 0, k = 0; i < who.length; i++) { if (i >= ends[k]) k++; who[i] = k; }
  g.setAttribute('who', new BufferAttribute(who, 1));
  // x and z of each one, and the cosine and sine of the way it faces; the legs and arms of those who walk swing
  const move = `attribute float who; uniform vec4 pose[${ones.length}]; uniform float swing[${ones.length}];
    vec3 stand(vec3 p){ int i = int(who + 0.5); vec4 o = pose[i]; float s = swing[i];
      if (s != 0.0) { float leg = step(p.y, 0.9), arm = step(0.2, abs(p.z)) * step(p.y, 1.42) * (1.0 - leg * step(abs(p.z), 0.2)); p.x += sign(p.z) * s * (abs(p.z) > 0.2 ? -0.55 * (1.42 - p.y) * arm : 0.62 * max(0.9 - p.y, 0.0)); }
      return vec3(o.x + o.z * p.x + o.w * p.z, p.y, o.y - o.w * p.x + o.z * p.z); }`;
  const moving = { pose: { value: poses }, swing: { value: swing } }, by = ones.map(() => new Vector4());
  const solid = solidMaterial(materials, shade); Object.assign(solid.uniforms, moving);
  solid.vertexShader = solid.vertexShader.replace('void main(){', `${move}\nvoid main(){`).replace('vec4 p = modelMatrix * vec4(position, 1.0);', 'vec4 p = vec4(stand(position), 1.0);').replace('nrm = mat3(modelMatrix) * normal;', 'vec4 o = pose[int(who + 0.5)]; nrm = vec3(o.z * normal.x + o.w * normal.z, normal.y, -o.w * normal.x + o.z * normal.z);');
  // Laid flat along the sun's rays. The darker of ground and shade is kept, so parts of one shadow that overlap do not add up.
  const dark = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -240, uniforms: { ...WEATHER, ...moving, by: { value: by } },
    blending: CustomBlending, blendEquation: MinEquation, blendSrc: OneFactor, blendDst: OneFactor,
    // At night the nearest lamp of the airfield throws them.
    vertexShader: `uniform vec3 uSun; uniform float uNight; uniform vec4 by[${ones.length}]; varying vec3 w; flat varying float lamp; ${move} void main(){ w = stand(position); lamp = 1.0;
      if (uNight > 0.0) { vec4 l = by[int(who + 0.5)]; lamp = l.w; w.xz = l.xz + (w.xz - l.xz) * l.y / (l.y - clamp(w.y, 0.0, l.y * 0.8)); if (lamp < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } }
      else w.xz -= uSun.xz / max(uSun.y, 0.16) * w.y;
      w.y = 0.05; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: 'varying vec3 w; flat varying float lamp; uniform float uDawn, uNight; void main(){ if (uNight > 0.0) { gl_FragColor = vec4(mix(vec3(0.5), vec3(0.11, 0.10, 0.09), min(lamp * 1.6, 1.0)), 1.0); return; } gl_FragColor = vec4(mix(mix(vec3(0.40, 0.385, 0.375), vec3(0.235, 0.202, 0.178), uDawn), vec3(1.0), 1.0 - exp(-distance(w, cameraPosition) / 6000.0)), 1.0); }',
  });
  const bodies = new Mesh(g, solid), cast = new Mesh(g, dark), group = new Group();
  bodies.frustumCulled = cast.frustumCulled = false; cast.renderOrder = 4.1;
  // After dark whatever drives has its lamps on: two white ones and their light on the road before it, two red ones behind. The follow-me car flashes.
  const spot: number[] = [], corner: number[] = [], tint: number[] = [], whose: number[] = [];
  const lamp = (k: number, at: [number, number, number], kind: number, c: [number, number, number]) => { for (const q of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { spot.push(...at); corner.push(q[0], q[1], kind); tint.push(...c); whose.push(k); } };
  ones.forEach((o, k) => {
    if (!o.way || o.walks) return;
    let front = 0, rear = 0; const p = g.getAttribute('position'); for (let i = k ? ends[k - 1] : 0; i < ends[k]; i++) { front = Math.min(front, p.getX(i)); rear = Math.max(rear, p.getX(i)); }
    for (const s of [-0.75, 0.75]) { lamp(k, [front - 0.05, 0.8, s], 0, [1.0, 0.9, 0.7]); lamp(k, [rear + 0.05, 0.9, s], 1, [0.6, 0.03, 0.01]); }
    lamp(k, [front, 0.07, 0], 2, [0.30, 0.27, 0.20]);
    if (k === 0) lamp(k, [0.2, 1.75, 0], 3, [1.0, 0.5, 0.05]);
  });
  const lg = new BufferGeometry(); for (const [name, a, n] of [['position', spot, 3], ['corner', corner, 3], ['tint', tint, 3], ['who', whose, 1]] as const) lg.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
  const lamps = new Mesh(lg, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { ...WEATHER, ...moving, time: { value: 0 } },
    vertexShader: `attribute vec3 corner, tint; uniform float time, uNight; varying vec3 c; varying vec3 q; ${move}
      void main(){
        q = corner; vec3 at = stand(position), ahead = normalize(stand(position - vec3(1.0, 0.0, 0.0)) - at), to = cameraPosition - at; float d = length(to), face = dot(ahead, to / d);
        c = tint; vec4 v;
        if (corner.z > 1.5 && corner.z < 2.5) { vec3 side = vec3(-ahead.z, 0.0, ahead.x); c *= uNight; v = viewMatrix * vec4(at + ahead * (corner.x + 1.0) * 11.0 + side * corner.y * (1.6 + 1.3 * (corner.x + 1.0)), 1.0); }
        else {
          // A lamp shines the way it points; from far off it is smaller than a pixel and keeps its size, but loses light.
          float r = max(0.16 + 0.22 * uNight, d * 0.0022);
          c *= corner.z < 0.5 ? smoothstep(-0.05, 0.8, face) * 1.6 : corner.z < 1.5 ? smoothstep(0.1, 0.5, -face) : pow(max(sin(time * 7.5), 0.0), 6.0) * 1.5;
          c *= mix(0.45, 1.0, uNight) * min(1.0, 500.0 / d + 0.25);
          v = viewMatrix * vec4(at, 1.0); v.xy += corner.xy * r; v.z += 0.3;
        }
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `varying vec3 c, q; void main(){ float a, r = length(q.xy);
      if (q.z > 1.5 && q.z < 2.5) { float x = (q.x + 1.0) * 0.5; a = smoothstep(0.0, 0.16, x) * (1.0 - x) * (1.0 - x) * (1.0 - q.y * q.y) * 1.3; }
      else a = 0.35 * smoothstep(1.0, 0.0, r) + smoothstep(0.5, 0.15, r);
      gl_FragColor = vec4(c * a, 1.0); ${SIGHT} }`,
  }));
  lamps.frustumCulled = false; lamps.renderOrder = 7;
  group.add(bodies, cast, lamps);
  return {
    group,
    update(eye: Vector3, time: number, jet?: Vector3) {
      // From four kilometres a truck is about a pixel.
      group.visible = Math.hypot(eye.x - 400, eye.z - 200) < 4000 && eye.y < 3000;
      if (!group.visible) return;
      // From 1.2 km a person is two or three pixels tall on a phone.
      g.setDrawRange(0, Math.hypot(eye.x - 350, eye.z) < 1200 ? Infinity : machines);
      cast.visible = !WEATHER.uRain.value && !WEATHER.uFog.value;
      lamps.visible = !!(WEATHER.uNight.value || WEATHER.uRain.value || WEATHER.uFog.value || WEATHER.uDawn.value); lamps.material.uniforms.time.value = time;
      ones.forEach((o, i) => {
        if (o === chief) { const [x, z, a, s] = chiefAt(jet); poses[i].set(x, z, Math.cos(a), Math.sin(a)); swing[i] = s; return; }
        if (o.way) {
          const s = (o.from ?? 0) + time * o.speed!, half = o.walks ? 0.4 : 2.4, [x0, z0] = place(o.way, s - half), [x1, z1] = place(o.way, s + half), l = Math.hypot(x1 - x0, z1 - z0) || 1;
          poses[i].set((x0 + x1) / 2, (z0 + z1) / 2, (x0 - x1) / l, (z1 - z0) / l);
          if (o.walks) swing[i] = 0.75 * Math.sin(s * 4.3) || 1e-4;
        } else { const [x, z, turn] = o.at!, a = turn + (o.spin ?? 0) * time; poses[i].set(x, z, Math.cos(a), Math.sin(a)); }
      });
      if (WEATHER.uNight.value) ones.forEach((_, i) => by[i].set(...lampBy(poses[i].x, poses[i].y)));
    },
  };
}
