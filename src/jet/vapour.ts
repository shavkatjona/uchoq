import {
  BufferAttribute, BufferGeometry, ConeGeometry, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Texture,
} from 'three';
import type { LookSpec } from '../planes';
import { clamp, type Flight } from '../sim/flight';
import { AIR, WEATHER } from '../world/air';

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
export function createVapour(detail: Texture, clouds: Texture) {
  const group = new Group(), onJet = new Group();
  onJet.name = 'mist';
  const tips = [new Ribbon(0.9, 5, 0.05, 0.12), new Ribbon(0.9, 5, 0.05, 0.12)], trail = new Ribbon(24, 90, 1.2, 0.8);
  const uniforms = { ...WEATHER, grain: { value: detail }, power: { value: 0 }, time: { value: 0 } };
  const sheet = (kind: number) => new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ...uniforms, power: { value: 0 }, kind: { value: kind } },
    vertexShader: 'varying vec2 u; varying vec3 n, v; void main(){ u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); v = -p.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 u; varying vec3 n, v; uniform sampler2D grain; uniform float power, time, kind;
      void main(){
        float a = texture2D(grain, u * vec2(0.9, 0.35) + vec2(0.0, time * 3.1)).g, b = texture2D(grain, u.yx * vec2(0.6, 1.3) - vec2(time * 4.3, 0.0)).r;
        float shape = kind < 0.5 ? smoothstep(0.0, 0.45, u.x) * smoothstep(1.0, 0.6, u.x) * smoothstep(1.0, 0.72, u.y) * smoothstep(0.0, 0.7, u.y)
          : smoothstep(1.0, 0.25, u.y) * smoothstep(0.0, 0.08, u.y) * (1.0 - 0.6 * pow(abs(dot(normalize(n), normalize(v))), 1.5));
        float m = clamp(shape * (0.35 + 1.5 * (a * b * 2.2 - 0.2)), 0.0, 1.0);
        gl_FragColor = vec4(vec3(0.86, 0.89, 0.94), m * power);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const wing = sheet(0), shock = sheet(1), flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), wings: Mesh[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const m = new Mesh(flat, wing); m.userData = { s, i }; m.renderOrder = 6; wings.push(m); onJet.add(m); }
  const cone = new Mesh(new ConeGeometry(4.6, 5, 40, 1, true).rotateX(-Math.PI / 2), shock);
  cone.renderOrder = 6; onJet.add(cone);

  // Tyre smoke: a few puffs that swell and drift where the wheels touched
  const puffs = Array.from({ length: 14 }, () => {
    const m = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { sheet: { value: clouds }, k: { value: 0 }, dark: { value: 0 }, tint: { value: 0.57 } },
      vertexShader: 'uniform float k; varying vec2 u; void main(){ u = vec2((mod(k, 4.0) + uv.x) * 0.25, (floor(k / 4.0) + 1.0 - uv.y) * 0.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D sheet; uniform float dark, tint; varying vec2 u; void main(){ float a = texture2D(sheet, u).a; gl_FragColor = vec4(vec3(0.98, 1.0, 1.05) * tint, a * dark);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    m.visible = false; m.renderOrder = 7; group.add(m);
    return { m, age: 9, life: 2.6, drift: new Vector3() };
  });
  let next = 0, wait = 0;
  group.add(...tips.map((t) => t.mesh), trail.mesh);
  const p = new Vector3();
  let look!: LookSpec;
  return {
    group, onJet,
    fit(l: LookSpec) {
      look = l;
      const [x, y, z] = l.lamps.red, root = 1.1;
      for (const m of wings) { m.scale.set(x - root, 1, 4.6 + m.userData.i * 0.5); m.position.set(m.userData.s * (x + root) / 2, y + 0.16 + m.userData.i * 0.16, z - l.cg - 0.6 + m.userData.i * 0.3); }
      cone.position.set(0, 0.1, 2.2);
      this.clear();
    },
    clear() { for (const r of [...tips, trail]) r.clear(); for (const q of puffs) { q.age = 9; q.m.visible = false; } },
    /** Rolling fast on a wet runway the wheels throw up a low white mist that hangs behind the jet. */
    spray(dt: number, f: Flight) {
      if (!f.wet || !f.onGround || f.speed < 22 || (wait -= dt) > 0) return;
      wait = 0.09; const s = clamp((f.speed - 22) / 45, 0, 1);
      for (const x of [-1.18, 1.18]) {
        const q = puffs[next++ % puffs.length];
        q.m.position.set(x, -1.5, 2.4).applyQuaternion(f.quat).add(f.pos);
        q.m.material.uniforms.k.value = (next * 3) % 8; q.m.material.uniforms.tint.value = 0.8;
        q.life = 0.62; q.age = 0; q.drift.copy(f.vel).multiplyScalar(0.35).setY(1 + 2 * s);
      }
    },
    touch(f: Flight, hard: number) {
      if (f.wet) return;
      const s = Math.min(f.speed / 70, 1.3);
      for (const x of [-1.18, 1.18]) for (let i = 0; i < 4; i++) {
        const q = puffs[next++ % puffs.length];
        q.m.position.set(x, -1.6, 1.6 + i * 1.5).applyQuaternion(f.quat).add(f.pos);
        q.m.material.uniforms.k.value = (next * 3) % 8;
        q.life = 2.6; q.m.material.uniforms.tint.value = 0.57; q.age = -i * 0.03; q.drift.copy(f.vel).multiplyScalar(0.10 * s).setY(0.9 + hard * 0.2);
      }
    },
    update(dt: number, f: Flight, eye: Vector3, time: number) {
      uniforms.time.value = time; this.spray(dt, f);
      // Low down the air is damp enough for mist; cold trails begin near 8 km.
      const damp = clamp(1.2 - f.altitude / 4500, 0, 1), pull = clamp((f.load - 4.2) / 3.2, 0, 1) * damp;
      wing.uniforms.power.value = pull * 0.75;
      for (const m of wings) m.visible = pull > 0.02;
      const near = clamp(1 - Math.abs(f.mach - 0.985) / 0.035, 0, 1) * clamp(damp * 1.4 - 0.2, 0, 1);
      shock.uniforms.power.value = near * 0.95; cone.visible = near > 0.02;
      const [x, y, z] = look.lamps.red;
      const thread = clamp((f.load - 3) / 2.5, 0, 1) * clamp(damp + 0.25, 0, 1) * 0.8;
      tips.forEach((r, i) => r.update(dt, p.set(i ? x : -x, y, z - look.cg + 0.9).applyQuaternion(f.quat).add(f.pos), thread, eye));
      trail.update(dt, p.set(0, 0, 16 - look.cg + 14).applyQuaternion(f.quat).add(f.pos), clamp((f.altitude - 7600) / 900, 0, 1) * clamp(f.rpm * 2, 0, 1) * 0.75, eye);
      for (const q of puffs) {
        if (q.age > q.life) { q.m.visible = false; continue; }
        q.age += dt; const t = Math.max(q.age, 0);
        q.m.visible = q.age > 0;
        q.m.position.addScaledVector(q.drift, dt * Math.exp(-t * 1.5));
        q.m.scale.setScalar(1.2 + 5.5 * (1 - Math.exp(-t * 1.6)));
        q.m.lookAt(eye);
        q.m.material.uniforms.dark.value = 0.8 * clamp(t * 12, 0, 1) * clamp(1 - t / q.life, 0, 1) ** 1.5 * (q.life < 1 ? 0.55 : 1);
      }
    },
  };
}
