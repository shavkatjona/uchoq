import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, Points, RingGeometry, ShaderMaterial, Sprite, SpriteMaterial, Vector3,
} from 'three';
import { BRIDGES, floor, middle } from '../sim/gorge';
import { STRIKE, type Burst, type Missile, type Strike } from '../sim/strike';
import { withAir } from './air';
import type { createSmoke } from './gunfire';

const BITS = 150;
const paint = (color: string) => withAir(new MeshLambertMaterial({ color }));

function bombShape(dark: MeshLambertMaterial, band: MeshLambertMaterial) {
  const m = new Group(), add = (g: BufferGeometry, s = dark) => m.add(new Mesh(g, s));
  add(new CylinderGeometry(0.2, 0.2, 2.2, 12).rotateX(Math.PI / 2));
  add(new ConeGeometry(0.2, 0.8, 12).rotateX(Math.PI / 2).translate(0, 0, 1.5));
  add(new CylinderGeometry(0.205, 0.205, 0.12, 12).rotateX(Math.PI / 2).translate(0, 0, 0.9), band);
  add(new BoxGeometry(1.1, 0.04, 0.5).translate(0, 0, -1)); add(new BoxGeometry(0.04, 1.1, 0.5).translate(0, 0, -1));
  m.visible = false;
  return m;
}

/** A road on two tall legs from rim to rim, with a lattice under the deck */
function viaduct(z: number, stone: MeshLambertMaterial, steel: MeshLambertMaterial) {
  const m = new Group(), { high, legs, long } = BRIDGES;
  const add = (g: BufferGeometry, x: number, y: number, s: MeshLambertMaterial, d = 0) => { const p = new Mesh(g, s); p.position.set(x, y, d); m.add(p); return p; };
  add(new BoxGeometry(long * 2, 2.4, 15), 0, high, stone);
  for (const d of [-7.2, 7.2]) { add(new BoxGeometry(long * 2, 1.1, 0.4), 0, high + 2.4, steel, d); add(new BoxGeometry(long * 2, 1, 0.8), 0, high - 9, steel, d * 0.75); }
  const bars = long * 2 / 16;
  for (let i = 0; i < bars; i++) for (const d of [-5.4, 5.4]) add(new BoxGeometry(0.6, 11.6, 0.6), -long + 8 + i * 16, high - 5, steel, d).rotation.z = i % 2 ? 0.8 : -0.8;
  for (const s of [-1, 1]) {
    add(new CylinderGeometry(5, 10, high + 20, 8), s * legs, high / 2 - 16, stone);
    add(new BoxGeometry(20, 5, 16), s * legs, high - 11, stone);
  }
  m.position.set(middle(z), floor(z), z);
  m.rotation.y = Math.atan((middle(z + 30) - middle(z - 30)) / 60);
  return m;
}

/** Four missiles on a turntable, tilted up, beside a cabin with a dish */
function launcher(green: MeshLambertMaterial, white: MeshLambertMaterial) {
  const m = new Group(), add = (g: BufferGeometry, s: MeshLambertMaterial, x: number, y: number, z: number, tilt = 0) => { const p = new Mesh(g, s); p.position.set(x, y, z); p.rotation.x = tilt; m.add(p); return p; };
  add(new CylinderGeometry(9, 11, 2, 16), white, 0, 0.4, 0);
  add(new CylinderGeometry(1.6, 2.6, 3, 12), green, 0, 2.8, 0);
  for (const x of [-2.7, -0.9, 0.9, 2.7]) {
    add(new BoxGeometry(0.3, 0.4, 8), green, x, 5, 0, -0.7);
    add(new CylinderGeometry(0.42, 0.42, 7, 10).rotateX(Math.PI / 2), white, x, 5.6, 0, -0.7);
    add(new ConeGeometry(0.42, 1.6, 10).rotateX(Math.PI / 2), white, x, 8.4, 3.3, -0.7);
  }
  add(new BoxGeometry(6, 4, 4), green, 15, 3, -4); add(new CylinderGeometry(3, 1, 1.2, 16).rotateX(1.2), white, 15, 7.4, -4);
  m.scale.setScalar(1.5);
  return m;
}

function missileShape(white: MeshLambertMaterial, dark: MeshLambertMaterial, halo: CanvasTexture) {
  const m = new Group(), add = (g: BufferGeometry, s: MeshLambertMaterial) => m.add(new Mesh(g, s));
  add(new CylinderGeometry(0.3, 0.3, 5.4, 12).rotateX(Math.PI / 2), white); add(new ConeGeometry(0.3, 1.2, 12).rotateX(Math.PI / 2).translate(0, 0, 3.3), dark);
  add(new BoxGeometry(2.2, 0.05, 0.9).translate(0, 0, -2.2), dark); add(new BoxGeometry(0.05, 2.2, 0.9).translate(0, 0, -2.2), dark);
  const flame = new Sprite(new SpriteMaterial({ map: halo, color: '#ffb560', blending: AdditiveBlending, depthWrite: false, transparent: true }));
  flame.position.z = -4; flame.scale.setScalar(7); m.add(flame);
  m.visible = false; m.scale.setScalar(1.3);
  return m;
}

function haloPicture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.18, 'rgba(255,255,255,.95)'); r.addColorStop(0.4, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** The practice ground in the bowl, the falling bombs, and the burst: a flash, a fireball, then a tall column of dust. */
export function createStrikeScene(smoke: ReturnType<typeof createSmoke>) {
  const group = new Group(), place = new Group(), bunker = new Group(), scar = new Group();
  const concrete = paint('#9c978a'), dark = paint('#3b3f42'), white = paint('#e9e5da'), red = paint('#c8401f'), soot = paint('#1d1a17');
  const flat = (r0: number, r1: number, s: MeshLambertMaterial, y: number, to = place) => {
    const m = new Mesh((r0 ? new RingGeometry(r0, r1, 56) : new CircleGeometry(r1, 56)).rotateX(-Math.PI / 2), s); m.position.y = y; to.add(m);
  };
  // Rings painted on a raised pad, big enough to be seen from the top of the ridge
  const pad = new Mesh(new CylinderGeometry(76, 92, 14, 56), concrete); pad.position.y = -5.6; place.add(pad);
  flat(56, 70, white, 1.7); flat(28, 42, red, 1.7);
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, s: MeshLambertMaterial) => { const m = new Mesh(new BoxGeometry(w, h, d), s); m.position.set(x, y + h / 2 + 1.4, z); bunker.add(m); };
  box(0, 0, 0, 26, 7, 18, concrete); box(0, 7, 0, 28, 1.2, 20, white); box(0, 8.2, 0, 7, 3, 7, concrete); box(0, 0, -9.2, 8, 5, 0.6, dark); box(-9, 4, -9.2, 4, 1.2, 0.5, dark); box(9, 4, -9.2, 4, 1.2, 0.5, dark); box(0, 11.2, 0, 0.3, 9, 0.3, dark);
  flat(0, 34, soot, 1.9, scar);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 3 + (i * 7 % 20), s = 1.5 + (i * 5 % 4), m = new Mesh(new BoxGeometry(s * 1.6, s, s * 1.2), i % 3 ? concrete : soot);
    m.position.set(Math.cos(a) * r, 1.8 + s * 0.3, Math.sin(a) * r); m.rotation.set(a, a * 2, a * 3); scar.add(m);
  }
  place.add(bunker, scar);
  // The roof as the leader's bomb leaves it: a black hole with its rim bent up
  const hole = new Group(), pit = new Mesh(new CircleGeometry(6.5, 20).rotateX(-Math.PI / 2), soot); pit.position.y = 9.75; hole.add(pit); place.add(hole);
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, m = new Mesh(new BoxGeometry(3.4, 2.6, 0.5), i % 2 ? concrete : dark); m.position.set(Math.cos(a) * 6.6, 10.6, Math.sin(a) * 6.6); m.rotation.set(0.5, -a + Math.PI / 2, 0); hole.add(m); }
  const halo = haloPicture(), green = paint('#4d5540');
  const bridges = BRIDGES.at.map((z) => viaduct(z, concrete, dark)); group.add(...bridges);
  const sites: Group[] = [], missiles = Array.from({ length: STRIKE.missiles }, () => missileShape(white, dark, halo));
  const flares = Array.from({ length: STRIKE.flares * 2 }, () => { const s = new Sprite(new SpriteMaterial({ map: halo, color: '#ffe2a8', blending: AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; s.renderOrder = 8; return s; });
  const trails = new WeakMap<object, Vector3>();
  /** Puffs along the way since the last frame, evenly, however long the frame was */
  const trail = (key: object, now: Vector3, step: number, puff: (p: Vector3) => void) => {
    const from = trails.get(key) ?? now.clone(), gap = from.distanceTo(now), n = Math.min(80, Math.floor(gap / step));
    for (let k = 1; k <= n; k++) puff(way.copy(from).lerp(now, k * step / gap));
    if (n || !trails.has(key)) trails.set(key, now.clone());
  };
  const still = new Vector3();
  group.add(...missiles, ...flares);
  const bombs = Array.from({ length: STRIKE.bombs + 1 }, () => bombShape(dark, red));
  group.add(place, ...bombs);

  const at = new Float32Array(BITS * 3), look = new Float32Array(BITS * 4), g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('look', new BufferAttribute(look, 4));
  const uniforms = { high: { value: 800 } };
  const vertexShader = `attribute vec4 look; varying vec4 l; uniform float high;
    void main(){ l = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
      gl_PointSize = min(look.x * projectionMatrix[1][1] * high / max(-p.z, 1.0), 512.0); if (look.z <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`;
  // look: size, heat 0..1, how dense, a number of its own
  const blob = `vec2 c = gl_PointCoord * 2.0 - 1.0; float a = atan(c.y, c.x), r = length(c);
      r *= 1.0 + 0.14 * sin(a * 3.0 + l.w * 6.3) + 0.09 * sin(a * 7.0 - l.w * 17.0) + 0.05 * sin(a * 13.0 + l.w * 40.0); float m = smoothstep(1.0, 0.25, r);`;
  const dust = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms, vertexShader,
    fragmentShader: `varying vec4 l; void main(){ ${blob}
      vec3 lit = mix(vec3(0.17, 0.14, 0.11), vec3(0.50, 0.43, 0.34), clamp(0.5 - c.y * 0.45 + 0.15 * sin(l.w * 50.0), 0.0, 1.0));
      gl_FragColor = vec4(mix(lit, vec3(1.0, 0.42, 0.09), l.y * smoothstep(0.9, 0.2, r)), m * l.z);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  const glow = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms, vertexShader,
    fragmentShader: `varying vec4 l; void main(){ ${blob} gl_FragColor = vec4(vec3(1.0, 0.55, 0.18) * m * l.y * l.y * 0.9, 1.0); }`,
  }));
  dust.frustumCulled = glow.frustumCulled = false; dust.renderOrder = 6; glow.renderOrder = 7;
  group.add(dust, glow);
  const bits: { at: Vector3; move: Vector3; age: number; life: number; size: number; hot: number; own: number }[] = [];
  const forward = new Vector3(0, 0, 1), way = new Vector3();
  group.visible = false;
  return {
    group,
    clear(s: Strike) { bits.length = 0; place.position.copy(s.target); bunker.visible = true; scar.visible = hole.visible = false;
      if (!sites.length) for (const at of s.sites) { const m = launcher(green, white); m.position.copy(at); m.rotation.y = Math.atan2(s.target.x - at.x, s.target.z - at.z); sites.push(m); group.add(m); }
    },
    burst(from: Vector3, what: Burst) {
      const hit = what === 'hit';
      if (hit) { bunker.visible = hole.visible = false; scar.visible = true; }
      if (what === 'open') hole.visible = true;
      const n = hit ? BITS : what === 'air' ? 26 : 60, k = hit ? 1 : what === 'air' ? 0.35 : 0.6;
      bits.length = Math.min(bits.length, BITS - n);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, out = Math.random(), up = i % 3 ? Math.random() * 120 : Math.random() * 14;
        bits.push({
          at: from.clone(), move: new Vector3(Math.cos(a) * out * (i % 3 ? 34 : 110), up + 4, Math.sin(a) * out * (i % 3 ? 34 : 110)).multiplyScalar(k),
          age: 0, life: 9 + Math.random() * 9, size: (14 + Math.random() * 14) * k, hot: hit ? 1.1 + Math.random() * 1.5 : what === 'ground' ? 0.3 : 0.5 + Math.random() * 0.5, own: Math.random(),
        });
      }
    },
    update(dt: number, s: Strike, high: number) {
      uniforms.high.value = high;
      bombs.forEach((m, i) => {
        const b = s.bombs[i];
        m.visible = !!b;
        if (b) { m.position.copy(b.at); m.quaternion.setFromUnitVectors(forward, way.copy(b.way).normalize()); }
      });
      missiles.forEach((m, i) => {
        const b: Missile | undefined = s.missiles[i];
        m.visible = !!b;
        if (!b) return;
        m.position.copy(b.at); m.quaternion.setFromUnitVectors(forward, b.way);
        trail(b, b.at, 13, (p) => smoke.puff(p, still, 3.4, 3.6, 4.6, 0.9));
      });
      flares.forEach((m, i) => {
        const b = s.flares[i];
        m.visible = !!b;
        if (!b) return;
        m.position.copy(b.at); m.scale.setScalar((5 + Math.random() * 2.5) * Math.min(1, (4 - b.age) * 0.8));
        trail(b, b.at, 9, (p) => smoke.puff(p, still, 2, 1.4, 2.6, 0.6));
      });
      for (let i = bits.length - 1; i >= 0; i--) if ((bits[i].age += dt) > bits[i].life) bits.splice(i, 1);
      bits.forEach((b, i) => {
        // Thrown out hard, soon held by the air, then slowly rising and leaning with the wind
        b.move.multiplyScalar(Math.exp(-dt * 0.95)); b.at.addScaledVector(b.move, dt); b.at.y += dt * 5; b.at.x += dt * 2.5;
        b.at.toArray(at, i * 3);
        look.set([b.size + 34 * (1 - Math.exp(-b.age * 0.5)), Math.max(0, 1 - b.age / b.hot), 0.85 * Math.min(1, b.age * 12) * (1 - b.age / b.life) ** 1.2, b.own], i * 4);
      });
      g.setDrawRange(0, bits.length);
      g.getAttribute('position').needsUpdate = true; g.getAttribute('look').needsUpdate = true;
    },
  };
}
