import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Points, ShaderMaterial, Vector3, Vector4, type Texture,
} from 'three';
import type { LookSpec } from '../planes';
import { clamp, type Flight } from '../sim/flight';
import { drawnHeight } from '../sim/terrain-height';
import { AIR, FOG_TOP, WEATHER } from '../world/air';

const POINTS = 56;

/** A band of mist left behind in the air. It turns its face to the viewer and thins out with age. */
class Ribbon {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly at: Vector3[] = []; private readonly age: number[] = []; private readonly power: number[] = [];
  private readonly p = new Float32Array(POINTS * 6); private readonly a = new Float32Array(POINTS * 4);
  private readonly side = new Vector3(); private readonly to = new Vector3(); private readonly along = new Vector3();
  private count = 0;

  constructor(private readonly life: number, private readonly gap: number, private readonly width: number, private readonly grow: number) {
    for (let i = 0; i < POINTS; i++) { this.at.push(new Vector3()); this.age.push(0); this.power.push(0); }
    const g = new BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new BufferAttribute(this.p, 3)); g.setAttribute('mist', new BufferAttribute(this.a, 2));
    for (let i = 0; i + 1 < POINTS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(index);
    this.mesh = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ...WEATHER },
      vertexShader: 'attribute vec2 mist; varying vec2 m; varying vec3 w; void main(){ m = mist; w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 m; varying vec3 w;
        ${AIR}
        void main(){ float q = 1.0 - m.x * m.x; gl_FragColor = vec4(air(vec3(0.92, 0.94, 0.98), w - cameraPosition, cameraPosition.y), clamp(q * q * m.y, 0.0, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }

  clear() { this.count = 0; this.mesh.visible = false; }

  update(dt: number, tip: Vector3, power: number, eye: Vector3) {
    for (let i = 0; i < this.count; i++) this.age[i] += dt;
    // The newest point rides on the wing; a fresh one starts whenever it has moved far enough.
    if (this.count < 2 || this.at[1].distanceToSquared(tip) > this.gap ** 2) {
      this.at.unshift(this.at.pop()!); this.age.unshift(this.age.pop()!); this.power.unshift(this.power.pop()!);
      this.count = Math.min(POINTS, this.count + 1);
    }
    this.at[0].copy(tip); this.age[0] = 0; this.power[0] = power;
    let seen = false;
    for (let i = 0; i < POINTS; i++) {
      const k = Math.min(i, this.count - 1), here = this.at[k];
      this.along.copy(this.at[Math.max(0, k - 1)]).sub(this.at[Math.min(this.count - 1, k + 1)]);
      this.side.crossVectors(this.along, this.to.copy(eye).sub(here)).normalize().multiplyScalar(this.width + this.grow * this.age[k]);
      const live = i < this.count ? this.power[k] * clamp(1 - this.age[k] / this.life, 0, 1) * (i === this.count - 1 ? 0 : 1) : 0;
      seen ||= live > 0.01;
      for (const [j, s] of [[0, 1], [1, -1]]) {
        const o = (i * 2 + j) * 3;
        this.p[o] = here.x + this.side.x * s; this.p[o + 1] = here.y + this.side.y * s; this.p[o + 2] = here.z + this.side.z * s;
        this.a[(i * 2 + j) * 2] = s; this.a[(i * 2 + j) * 2 + 1] = live;
      }
    }
    this.mesh.visible = seen;
    if (seen) { this.mesh.geometry.getAttribute('position').needsUpdate = true; this.mesh.geometry.getAttribute('mist').needsUpdate = true; }
  }
}

/**
 * Water in the air made visible by the jet: mist over the wings in a hard turn, threads from the wing tips,
 * a cone near the speed of sound, a white trail in the cold high up. And the smoke of tyres that touch the runway.
 */
export function createVapour(detail: Texture) {
  const group = new Group(), onJet = new Group();
  onJet.name = 'mist';
  const tips = [new Ribbon(0.9, 5, 0.05, 0.12), new Ribbon(0.9, 5, 0.05, 0.12)], trail = new Ribbon(24, 90, 1.2, 0.8);
  // Water thrown up by the wheels on a wet runway: low, white, and gone in a second
  const spray = [new Ribbon(0.9, 2.5, 0.2, 2.4), new Ribbon(0.9, 2.5, 0.2, 2.4)];
  const uniforms = { ...WEATHER, grain: { value: detail }, power: { value: 0 }, time: { value: 0 } };
  const LAYERS = 6;
  const sheet = (kind: number) => new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, defines: { LAST: (LAYERS - 1).toFixed(1) }, uniforms: { ...uniforms, power: { value: 0 }, kind: { value: kind }, flex: { value: 0 } },
    vertexShader: 'uniform float kind, flex; varying vec2 u, q; varying vec3 n, v; varying float tall; varying vec3 axis; void main(){ u = uv; axis = normalMatrix * vec3(0.0, 0.0, 1.0); tall = 0.0; if (kind < 0.5) { tall = floor(uv.x * 0.5 + 0.01); u.x -= tall * 2.0; tall /= LAST; } q = position.xz + position.y * vec2(1.7, 2.3); vec4 p = modelViewMatrix * vec4(position + vec3(0.0, kind < 0.5 ? flex * u.x * u.x * (1.5 - 0.5 * u.x) : 0.0, 0.0), 1.0); v = -p.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 u, q; varying vec3 n, v; varying float tall; varying vec3 axis; uniform sampler2D grain; uniform float power, time, kind; uniform vec3 uLit;
      void main(){
        float m, shade = 1.0, slant = abs(dot(normalize(n), normalize(v)));
        if (kind < 0.5) {
          // The mist appears a little behind the front edge, is thickest over the middle and tears off behind the wing. Billows of a few
          // metres, drawn out the way the air goes, run back through it; u.x goes from root to tip, u.y from the front edge backwards in
          // chords. Only the thick billows reach the upper sheets, so the heap has a top that is uneven, bright, and dark in its hollows.
          vec2 g = vec2(q.x * 0.085, q.y * 0.032 - time * 3.1);
          float a = texture2D(grain, g, 3.5).g, b = texture2D(grain, g * 2.7 + vec2(tall * 0.06, -time * 1.9), 3.0).r, c = texture2D(grain, g * 7.0 - vec2(0.0, time * 4.0), 2.0).g;
          float lump = smoothstep(0.30, 0.66, a * 0.5 + b * 0.38 + c * 0.12);
          float front = smoothstep(0.02, 0.34, u.y + (lump - 0.5) * 0.25), end = 1.0 - smoothstep(0.80, 1.65, u.y - (lump - 0.5) * 0.9);
          float side = 1.0 - smoothstep(0.55, 1.0, u.x - (lump - 0.5) * 0.45);
          float body = front * end * side;
          m = smoothstep(tall * 0.75 - 0.05, tall * 0.75 + 0.50, body * (0.40 + 0.85 * lump)) * body * mix(0.35, 0.62, slant) * 1.15;
          shade = mix(0.66, 1.06, clamp(tall * 0.55 + lump * 0.5, 0.0, 1.0));
        } else if (kind < 1.5) {
          // A bell that opens backwards and ends as if cut with a knife: the shock there dries the air at once. u.y runs from the front
          // edge over the bell (to 0.5) and then down the cut face to the body; the face is round, so its lumps are laid out flat.
          float face = step(0.5, u.y), rim = face > 0.5 ? 2.0 - u.y * 2.0 : u.y * 2.0;
          // The air there is smooth: soft streaks along its way, and an edge that fades. A sheet seen along its edge is not there.
          float a = texture2D(grain, vec2(u.x * 2.0, rim * 0.10 - time * 1.1), 3.5).g, b = texture2D(grain, vec2(u.x * 5.0, rim * 0.22 - time * 1.7), 2.5).r;
          // From the side it is cut off sharply at the back; from behind no rim shows.
          float aft = smoothstep(0.45, 0.85, abs(dot(normalize(axis), normalize(v))));
          float lump = smoothstep(0.28, 0.68, a * 0.62 + b * 0.38), edge = rim + (a - 0.5) * 0.22;
          shade = 0.84 + 0.16 * lump + 0.10 * sin(u.x * 6.2832) * rim;
          m = (face > 0.5 ? smoothstep(0.10, 0.30, rim) * (1.0 - smoothstep(0.58, 1.0, edge)) : smoothstep(0.0, 0.5, rim) * (1.0 - smoothstep(mix(0.90, 0.55, aft), 1.0, mix(rim, edge, aft)))) * mix(0.55, 1.0, lump) * smoothstep(0.04, 0.45, slant);
        } else {
          // A whirl from the root of the wing: a firm core that swells and frays towards the tail
          float w = abs(u.x * 2.0 - 1.0), a = texture2D(grain, vec2(u.x * 0.2, u.y * 0.9 - time * 2.6)).g;
          m = (1.0 - smoothstep(0.15, 1.0, w + (a - 0.5) * 0.7 * u.y)) * smoothstep(0.0, 0.07, u.y) * (1.0 - smoothstep(0.35, 1.0, u.y + (a - 0.5) * 0.6)) * smoothstep(0.05, 0.4, slant);
        }
        gl_FragColor = vec4(vec3(0.86, 0.89, 0.94) * uLit * shade, clamp(m, 0.0, 1.0) * power);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const wing = sheet(0), shock = sheet(1), whirl = sheet(2);
  const wings = new Mesh(new BufferGeometry(), wing), whirls = new Mesh(new BufferGeometry(), whirl); wings.renderOrder = whirls.renderOrder = 6; onJet.add(wings, whirls);
  /** Grids of points: `at` gives the place of (a, b), both 0 to 1, on each of so many sheets */
  const grid = (sheets: number, na: number, nb: number, at: (k: number, a: number, b: number, to: Vector3) => [number, number]) => {
    const g = new BufferGeometry(), xyz: number[] = [], uv: number[] = [], index: number[] = [], to = new Vector3();
    for (let k = 0; k < sheets; k++) {
      const first = xyz.length / 3;
      for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) { uv.push(...at(k, i / na, j / nb, to)); xyz.push(to.x, to.y, to.z); }
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const o = first + i * (nb + 1) + j; index.push(o, o + 1, o + nb + 1, o + 1, o + nb + 2, o + nb + 1); }
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(xyz), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index); g.computeVertexNormals();
    return g;
  };
  // Radius 1, as long as it is wide at the end, half across; the cut face lies at z = 0. The small one stands where the air runs over the canopy.
  const bell = grid(1, 40, 14, (_, a, b, to) => {
    const out = b < 0.5, k = out ? b * 2 : 2 - b * 2, wide = out ? 0.42 + 0.58 * Math.sqrt(k) : Math.max(0.06, k), turn = a * Math.PI * 2;
    to.set(Math.cos(turn) * wide, Math.sin(turn) * wide, out ? (k - 1) * 1.05 : 0); return [a, b];
  });
  const cone = new Mesh(bell, shock), cap = new Mesh(bell, shock);
  cone.renderOrder = cap.renderOrder = 6; onJet.add(cone, cap);

  // Tyre smoke. The wheels hit the concrete standing still and are dragged along it until they turn as fast as the jet goes: for about a third of
  // a second, by judgement, they leave a bank of smoke behind them, twenty metres long, that swells and drifts away.
  const SMOKE = 72, smokeAt = new Float32Array(SMOKE * 3), smokeLook = new Float32Array(SMOKE * 4), bank = new BufferGeometry();
  bank.setAttribute('position', new BufferAttribute(smokeAt, 3)); bank.setAttribute('look', new BufferAttribute(smokeLook, 4));
  const rubber = new Points(bank, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...WEATHER, high: { value: 800 } },
    // look: size in metres, how dense, a number of its own, and how high its middle is above the ground
    vertexShader: `attribute vec4 look; uniform float high; varying vec4 l;
      void main(){ l = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
        gl_PointSize = min(look.x * projectionMatrix[1][1] * high / max(-p.z, 0.1), 400.0); l.y *= smoothstep(1.5, 6.0, -p.z); }`,
    // It thins out towards the ground instead of being cut off by it.
    fragmentShader: `varying vec4 l; uniform float uNight;
      void main(){ vec2 c = gl_PointCoord * 2.0 - 1.0; float a = atan(c.y, c.x), r = length(c);
        r *= 1.0 + 0.15 * sin(a * 3.0 + l.z * 40.0) + 0.09 * sin(a * 7.0 - l.z * 90.0);
        float m = smoothstep(1.0, 0.15, r), up = l.w - c.y * l.x * 0.5;
        gl_FragColor = vec4(vec3(0.60, 0.61, 0.64) * (0.8 - 0.2 * c.y) * (1.0 - 0.9 * uNight), m * l.y * smoothstep(0.0, 0.22 * l.x, up));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const port = new Vector4(); rubber.onBeforeRender = (r) => { rubber.material.uniforms.high.value = r.getCurrentViewport(port).w / 2; };
  rubber.visible = rubber.frustumCulled = false; rubber.renderOrder = 7; group.add(rubber);
  const puffs: { at: Vector3; drift: Vector3; floor: number; age: number; own: number }[] = [];
  let spin = 0, owed = 0, force = 1;
  group.add(...[...tips, ...spray, trail].map((t) => t.mesh));
  const p = new Vector3();
  let look!: LookSpec, behind = 0;
  return {
    group, onJet,
    fit(l: LookSpec) {
      look = l;
      const y = l.lamps.red[1], [x0, f0, b0, x1, f1, b1] = l.wing;
      wings.geometry.dispose(); whirls.geometry.dispose();
      // Over each wing a low heap of sheets that follows its outline, arched along the way the air goes
      wings.geometry = grid(LAYERS * 2, 6, 10, (k, a, b, to) => {
        const h = Math.floor(k / 2), c = b * 2, front = f0 + (f1 - f0) * a, back = b0 + (b1 - b0) * a;
        to.set((k % 2 ? 1 : -1) * (x0 * 0.8 + (x1 - x0 * 0.8) * a), y + 0.09 + (0.05 + 0.2 * h) * Math.sin(Math.min(c / 1.1, 1) * 1.57) * (1.15 - 0.75 * a), front + (back - front) * c - l.cg); return [a + h * 2, c];
      });
      whirls.geometry = grid(4, 1, 10, (k, a, b, to) => {
        const w = (a - 0.5) * (0.22 + 1.0 * b), up = k > 1;
        to.set((k % 2 ? 1 : -1) * (x0 * 0.92 + 0.25 * b) + (up ? 0 : w), y + 0.42 + 0.75 * b + (up ? w : 0), f0 - 1.3 + 9 * b - l.cg); return [a, b];
      });
      cone.scale.setScalar(x1 * 0.92); cap.scale.setScalar(0.62); cap.position.set(0, l.eye[1] - 0.2, l.eye[2] + 1.5); behind = f0 + (b0 - f0) * 0.62 - l.cg;
      this.clear();
    },
    clear() { for (const r of [...tips, ...spray, trail]) r.clear(); puffs.length = spin = 0; rubber.visible = false; },
    touch(f: Flight, hard: number) {
      if (f.wet) return;
      spin = 0.34 * Math.min(f.speed / 70, 1.3); owed = 1; force = clamp(0.75 + hard * 0.12, 0.75, 1.2);
    },
    /** `flex`: how far the wing tips have risen. `big`: how much larger than life a jet far away is drawn */
    update(dt: number, f: Flight, eye: Vector3, time: number, flex = 0, big = 1) {
      uniforms.time.value = time;
      // Low down the air is damp enough for mist; cold trails begin near 8 km.
      const damp = clamp(1.2 - f.altitude / 4500, 0, 1), 
        // Under rain and in fog the air holds almost all the water it can: a gentle turn is enough. How gentle is a guess.
        full = Math.max(WEATHER.uRain.value * clamp((3000 - f.altitude) / 500, 0, 1), WEATHER.uFog.value * clamp((FOG_TOP + 150 - f.altitude) / 150, 0, 1)),
        pull = clamp((f.load - 4.2 + 1.9 * full) / 3.2, 0, 1) * damp;
      wing.uniforms.flex.value = flex;
      wing.uniforms.power.value = pull * 0.85;
      wings.visible = pull > 0.02;
      // The whirls need a steep angle more than a heavy load.
      whirl.uniforms.power.value = clamp((f.alpha - 0.13) / 0.12, 0, 1) * clamp((f.load - 2.5 + 1.5 * full) / 3, 0, 1) * damp * 0.8; whirls.visible = whirl.uniforms.power.value > 0.02;
      // A cloud of the last moments before the speed of sound and just past it. Damp air is patchy, so it comes and goes in the wink of an
      // eye, and the shock that cuts it off moves back along the jet as the speed grows.
      const M = f.mach, patchy = clamp(0.95 + 0.9 * Math.sin(time * 5.3) * Math.sin(time * 3.1 + 1) + 0.35 * Math.sin(time * 17), 0, 1);
      const near = clamp((M - 0.935) / 0.035, 0, 1) * clamp((1.03 - M) / 0.025, 0, 1) * clamp(damp * 1.4 - 0.2, 0, 1) * patchy;
      shock.uniforms.power.value = near * 0.82; cone.visible = cap.visible = near > 0.02;
      cone.position.set(0, 0.1, behind + 3.4 * clamp((M - 0.935) / 0.08, 0, 1));
      const [x, y, z] = look.lamps.red;
      const thread = (f.onGround ? 0 : clamp(Math.max((f.load - 3 + 1.8 * full) / (2.5 - 0.9 * full), full * (f.alpha - 0.10) / 0.08), 0, 1)) * clamp(damp + 0.25, 0, 1) * 0.8;
      tips.forEach((r, i) => r.update(dt, p.set(i ? x : -x, y + flex, z - look.cg + 0.9).multiplyScalar(big).applyQuaternion(f.quat).add(f.pos), thread, eye));
      if (f.wet) {
        const s = f.onGround ? clamp((f.speed - 20) / 45, 0, 1) * 0.42 : 0;
        spray.forEach((r, i) => r.update(dt, p.set(i ? 1.7 : -1.7, -1.35, 2.6).applyQuaternion(f.quat).add(f.pos), s, eye));
      }
      trail.update(dt, p.set(0, 0, 16 - look.cg + 14).applyQuaternion(f.quat).add(f.pos), clamp((f.altitude - 7600) / 900, 0, 1) * clamp(f.rpm * 2, 0, 1) * 0.75, eye);
      if (spin > 0 && dt > 0) {
        // One puff from each wheel every metre and a half, wherever in this moment it was
        const { main, side } = f.spec.feet; owed += Math.min(dt, spin) * f.speed / 1.5; spin -= dt;
        for (const many = Math.floor(owed); owed >= 1; owed--) for (const s of [-1, 1]) {
          if (puffs.length >= SMOKE) puffs.shift();
          const late = (owed - 1) / many * Math.min(dt, 0.1), at = p.set(s * side, -1.6, main).applyQuaternion(f.quat).add(f.pos).addScaledVector(f.vel, -late).clone();
          at.y = drawnHeight(at.x, at.z);
          puffs.push({ at, floor: at.y, drift: f.vel.clone().multiplyScalar(0.1 + 0.08 * Math.random()).setY(0.5 + 0.7 * Math.random()).addScaledVector(f.breeze, 0.5), age: late, own: Math.random() });
        }
      }
      while (puffs.length && puffs[0].age > 2.8) puffs.shift();
      if (rubber.visible = puffs.length > 0) {
        puffs.forEach((q, i) => {
          q.age += dt; q.at.addScaledVector(q.drift, dt * Math.exp(-q.age * 1.5));
          const size = 0.9 + (3.6 + 2 * q.own) * (1 - Math.exp(-q.age * 1.7)), high = size * 0.3 + q.at.y - q.floor;
          smokeAt[i * 3] = q.at.x; smokeAt[i * 3 + 1] = q.at.y + size * 0.3; smokeAt[i * 3 + 2] = q.at.z;
          smokeLook[i * 4] = size; smokeLook[i * 4 + 1] = force * 0.5 * Math.min(1, 0.4 + q.age * 12) * clamp(1 - q.age / 2.8, 0, 1) ** 1.6; smokeLook[i * 4 + 2] = q.own; smokeLook[i * 4 + 3] = high;
        });
        bank.setDrawRange(0, puffs.length); bank.getAttribute('position').needsUpdate = bank.getAttribute('look').needsUpdate = true;
      }
    },
  };
}
