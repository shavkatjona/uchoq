import { SIGHT } from './nightsight';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, Mesh, MinEquation, OneFactor, ShaderMaterial, Vector4, type DataArrayTexture, type Vector3 } from 'three';
import { STANDS } from '../sim/field';
import { WEATHER } from './air';
import { Builder, M, solidMaterial, type Skin } from './solid';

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

/** A person 1.78 m tall who looks towards -x, in few triangles: at the distances they are seen from, stance and walk are what counts. */
function person(b: Builder, suit: Skin, vest: Skin | null, pose: 'walk' | 'stand' | 'hold' | 'kneel', cap: Skin) {
  const low = pose === 'kneel' ? 0.42 : 0;
  for (const s of [-1, 1]) {
    b.box(low && s > 0 ? -0.2 : 0, 0.09, s * 0.1, 0.16, 0.8 - low, 0.15, suit); b.box(-0.05 + (low && s < 0 ? 0.25 : 0), 0, s * 0.1, 0.28, 0.09, 0.11, boot);
    // Arms hang, or reach forward to the work
    if (pose === 'hold' || pose === 'kneel') { b.bar([-0.02, 1.4 - low, s * 0.24], [-0.24, 1.14 - low, s * 0.22], 0.10, suit); b.bar([-0.24, 1.14 - low, s * 0.22], [-0.5, 1.22 - low, s * 0.13], 0.085, suit); b.box(-0.54, 1.17 - low, s * 0.13, 0.1, 0.1, 0.08, skin); }
    else { b.bar([0, 1.42, s * 0.25], [-0.03, 0.88, s * 0.28], 0.10, suit); b.box(-0.04, 0.78, s * 0.28, 0.1, 0.12, 0.07, skin); }
  }
  b.box(0, 0.86 - low, 0, 0.23, 0.6, 0.40, vest ?? suit);
  b.box(0, 1.44 - low, 0, 0.11, 0.1, 0.12, skin);
  b.lathe(0, 0, [[0.06, 1.51 - low], [0.105, 1.6 - low], [0.10, 1.7 - low]], skin, 7);
  b.lathe(0, 0, [[0.118, 1.68 - low], [0.10, 1.77 - low], [0, 1.8 - low]], cap, 7);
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

  // Two or three at every jet, some of them busy with something
  STANDS.forEach((z, i) => {
    if (i === 2) return;
    add({ at: [327.5 + (i % 2), z + 2.6, 0.5 + i] }, () => person(b, sage, i % 2 ? yellow : null, 'hold', olive));
    add({ at: [330.6, z - 3.4 - (i % 2) * 0.6, 2.2 + i * 0.4] }, () => person(b, blue, null, i % 3 ? 'stand' : 'kneel', white));
    if (i % 2) add({ at: [322.5, z + 0.9, Math.PI + 0.2] }, () => person(b, olive, orange, 'stand', orange));
  });
  // Others on their way between the jets, the hangars and the headquarters
  const paths = [way([[352, -230], [330, -190], [329, -120], [354, -96]]), way([[386, 20], [360, 34], [340, 92], [358, 128], [384, 100]]), way([[389, -222], [368, -206], [345, -150], [370, -100], [388, -120]])];
  paths.forEach((p, k) => { for (let i = 0; i < 2; i++) add({ way: p, speed: 1.35, from: k * 31 + i * (k === 1 ? 1.4 : 47), walks: true }, () => person(b, i ? sage : olive, k === 2 && i ? yellow : null, 'walk', i ? white : olive)); });

  // The surveillance radar: a bent grid on a short mast, one turn in five seconds
  const mast: One = { at: [447, 14, 0] };
  add(mast, () => { for (const s of [-1, 1]) for (const t of [-1, 1]) b.bar([s * 2, 0, t * 2], [s * 1.1, 12, t * 1.1], 0.22, plain(0.5, 0.12, 0.05)); for (const y of [4, 8]) b.box(0, y, 0, 3.1, 0.14, 3.1, white); b.box(0, 12, 0, 3, 0.3, 3, white); b.lathe(0, 0, [[0.5, 12.3], [0.4, 13.4]], white, 8); });
  add({ at: [447, 14, 0], spin: 1.26 }, () => {
    const n = 8; for (let i = 0; i < n; i++) { const at = (k: number): [number, number] => { const t = (k / n - 0.5) * 2; return [0.9 * t * t - 0.5, t * 4.2]; }, [x0, z0] = at(i), [x1, z1] = at(i + 1); b.quad([x0, 13.7, z0], [x1, 13.7, z1], [x1 + 0.35, 16.1, z1], [x0 + 0.35, 16.1, z0], orange); b.quad([x1 + 0.02, 13.7, z1], [x0 + 0.02, 13.7, z0], [x0 + 0.37, 16.1, z0], [x1 + 0.37, 16.1, z1], plain(0.4, 0.4, 0.4)); }
    b.bar([0.2, 13.4, 0], [-1.9, 13.9, 0], 0.16, white); b.box(-2, 13.75, 0, 0.35, 0.4, 0.8, white);
  });

  const g = b.geometry(), who = new Float32Array(b.size), poses = ones.map(() => new Vector4()), swing = new Float32Array(ones.length);
  for (let i = 0, k = 0; i < who.length; i++) { if (i >= ends[k]) k++; who[i] = k; }
  g.setAttribute('who', new BufferAttribute(who, 1));
  // x and z of each one, and the cosine and sine of the way it faces; the legs and arms of those who walk swing
  const move = `attribute float who; uniform vec4 pose[${ones.length}]; uniform float swing[${ones.length}];
    vec3 stand(vec3 p){ int i = int(who + 0.5); vec4 o = pose[i]; float s = swing[i];
      if (s != 0.0) { float leg = step(p.y, 0.9), arm = step(0.2, abs(p.z)) * step(p.y, 1.42) * (1.0 - leg * step(abs(p.z), 0.2)); p.x += sign(p.z) * s * (abs(p.z) > 0.2 ? -0.55 * (1.42 - p.y) * arm : 0.62 * max(0.9 - p.y, 0.0)); }
      return vec3(o.x + o.z * p.x + o.w * p.z, p.y, o.y - o.w * p.x + o.z * p.z); }`;
  const moving = { pose: { value: poses }, swing: { value: swing } };
  const solid = solidMaterial(materials, shade); Object.assign(solid.uniforms, moving);
  solid.vertexShader = solid.vertexShader.replace('void main(){', `${move}\nvoid main(){`).replace('vec4 p = modelMatrix * vec4(position, 1.0);', 'vec4 p = vec4(stand(position), 1.0);').replace('nrm = mat3(modelMatrix) * normal;', 'vec4 o = pose[int(who + 0.5)]; nrm = vec3(o.z * normal.x + o.w * normal.z, normal.y, -o.w * normal.x + o.z * normal.z);');
  // Laid flat along the sun's rays. The darker of ground and shade is kept, so parts of one shadow that overlap do not add up.
  const dark = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -240, uniforms: { ...WEATHER, ...moving },
    blending: CustomBlending, blendEquation: MinEquation, blendSrc: OneFactor, blendDst: OneFactor,
    vertexShader: `uniform vec3 uSun; varying vec3 w; ${move} void main(){ w = stand(position); w.xz -= uSun.xz / max(uSun.y, 0.16) * w.y; w.y = 0.05; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: 'varying vec3 w; uniform float uDawn; void main(){ gl_FragColor = vec4(mix(vec3(0.40, 0.385, 0.375) * (1.0 - 0.38 * uDawn), vec3(1.0), 1.0 - exp(-distance(w, cameraPosition) / 6000.0)), 1.0); }',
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
    update(eye: Vector3, time: number) {
      // From four kilometres a truck is about a pixel.
      group.visible = Math.hypot(eye.x - 400, eye.z - 200) < 4000 && eye.y < 3000;
      if (!group.visible) return;
      cast.visible = !WEATHER.uRain.value && !WEATHER.uFog.value && !WEATHER.uNight.value;
      lamps.visible = !!(WEATHER.uNight.value || WEATHER.uRain.value || WEATHER.uFog.value || WEATHER.uDawn.value); lamps.material.uniforms.time.value = time;
      ones.forEach((o, i) => {
        if (o.way) {
          const s = (o.from ?? 0) + time * o.speed!, half = o.walks ? 0.4 : 2.4, [x0, z0] = place(o.way, s - half), [x1, z1] = place(o.way, s + half), l = Math.hypot(x1 - x0, z1 - z0) || 1;
          poses[i].set((x0 + x1) / 2, (z0 + z1) / 2, (x0 - x1) / l, (z1 - z0) / l);
          if (o.walks) swing[i] = 0.75 * Math.sin(s * 4.3) || 1e-4;
        } else { const [x, z, turn] = o.at!, a = turn + (o.spin ?? 0) * time; poses[i].set(x, z, Math.cos(a), Math.sin(a)); }
      });
    },
  };
}
