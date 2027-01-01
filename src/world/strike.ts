import {
  AdditiveBlending, BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, Sprite, SpriteMaterial, Vector3, type BufferGeometry, LatheGeometry, Vector2, Shape, ExtrudeGeometry, CircleGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SAM, STRIKE, type Burst, type Missile, type Strike } from '../sim/strike';
import { withAir } from './air';
import { createBlast } from './blast';
import { concreteSkin, createBridges } from './bridges';
import { createBunker } from './bunker';
import type { createSmoke } from './gunfire';

export const paint = (color: string) => withAir(new MeshLambertMaterial({ color }));

function bombShape(dark: MeshLambertMaterial, band: MeshLambertMaterial) {
  const m = new Group(), add = (g: BufferGeometry, s = dark) => m.add(new Mesh(g, s));
  add(new CylinderGeometry(0.2, 0.2, 2.2, 12).rotateX(Math.PI / 2));
  add(new ConeGeometry(0.2, 0.8, 12).rotateX(Math.PI / 2).translate(0, 0, 1.5));
  add(new CylinderGeometry(0.205, 0.205, 0.12, 12).rotateX(Math.PI / 2).translate(0, 0, 0.9), band);
  add(new BoxGeometry(1.1, 0.04, 0.5).translate(0, 0, -1)); add(new BoxGeometry(0.04, 1.1, 0.5).translate(0, 0, -1));
  m.visible = false;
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

export function missileShape(white: MeshLambertMaterial, dark: MeshLambertMaterial, halo: CanvasTexture) {
  const m = new Group(), parts = new Map<MeshLambertMaterial, BufferGeometry[]>([[white, []], [dark, []]]), add = (g: BufferGeometry, s: MeshLambertMaterial) => parts.get(s)!.push(g.index ? g.toNonIndexed() : g);
  // A slim body with a drawn-out nose, a dark seeker at its tip and a dark ring where the motor begins
  const line = [[0.15, -2.75], [0.19, -2.7], [0.2, -2.4], [0.2, 2.1], [0.185, 2.5], [0.15, 2.95], [0.1, 3.3]].map(([x, y]) => new Vector2(x, y));
  add(new LatheGeometry(line, 14).rotateX(Math.PI / 2), white);
  add(new LatheGeometry([[0.1, 3.3], [0.07, 3.5], [0.03, 3.66], [0, 3.7]].map(([x, y]) => new Vector2(x, y)), 10).rotateX(Math.PI / 2), dark);
  add(new CylinderGeometry(0.206, 0.206, 0.16, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.9), dark); add(new CircleGeometry(0.17, 12).rotateY(Math.PI).translate(0, 0, -2.73), dark);
  // Four swept fins at the tail and four small ones behind the nose, thin and with raked tips
  for (let i = 0; i < 4; i++) for (const [root, tip, reach, back, at] of [[1.05, 0.5, 0.72, 0.45, -1.6], [0.5, 0.18, 0.42, 0.3, 2.0]]) {
    const plan = new Shape([new Vector2(0.15, at), new Vector2(0.2 + reach, at - back), new Vector2(0.2 + reach, at - back - tip), new Vector2(0.15, at - root)]);
    add(new ExtrudeGeometry(plan, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015).rotateX(Math.PI / 2).rotateZ(Math.PI / 4 + i * Math.PI / 2), at < 0 ? white : dark);
  }
  for (const [s, g] of parts) m.add(new Mesh(mergeGeometries(g), s)); // two draws for the whole missile
  const flame = new Sprite(new SpriteMaterial({ map: halo, color: '#ffb560', blending: AdditiveBlending, depthWrite: false, transparent: true }));
  flame.position.z = -4; flame.scale.setScalar(7); m.add(flame);
  m.visible = false; m.scale.setScalar(1.3);
  return m;
}

export function haloPicture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.18, 'rgba(255,255,255,.95)'); r.addColorStop(0.4, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** The bridges, the vent in the snowfield, the launchers, everything that flies, and the bursts */
export function createStrikeScene(smoke: ReturnType<typeof createSmoke>) {
  const group = new Group(), bunker = createBunker(), blast = createBlast(), dark = paint('#3b3f42'), white = paint('#e9e5da'), red = paint('#c8401f');
  group.add(bunker.group, blast.group);
  const halo = haloPicture(), green = paint('#4d5540');
  let bridges: Group | null = null;
  const sites: Group[] = [], missiles = Array.from({ length: STRIKE.missiles }, () => missileShape(white, dark, halo));
  const trails = new WeakMap<object, Vector3>();
  /** Puffs along the way since the last frame, evenly, however long the frame was */
  const trail = (key: object, now: Vector3, step: number, puff: (p: Vector3) => void) => {
    const from = trails.get(key) ?? now.clone(), gap = from.distanceTo(now), n = Math.min(80, Math.floor(gap / step));
    for (let k = 1; k <= n; k++) puff(way.copy(from).lerp(now, k * step / gap));
    if (n || !trails.has(key)) trails.set(key, now.clone());
  };
  const still = new Vector3();
  group.add(...missiles);
  const bombs = Array.from({ length: STRIKE.bombs + 1 }, () => bombShape(dark, red));
  group.add(...bombs);
  const forward = new Vector3(0, 0, 1), way = new Vector3();
  group.visible = false;
  return {
    group,
    clear(s: Strike) {
      blast.clear(); bunker.place(s.target);
      // The bridges stand on the ground of the mission, so they are built when it is first there.
      if (!bridges) group.add(bridges = createBridges(concreteSkin()));
      if (!sites.length) for (const at of s.sites) { const m = launcher(green, white); m.position.copy(at); m.rotation.y = Math.atan2(s.target.x - at.x, s.target.z - at.z); sites.push(m); group.add(m); }
    },
    burst(from: Vector3, what: Burst) {
      if (what === 'hit') bunker.destroy();
      if (what === 'open') bunker.open();
      blast.burst(from, what);
    },
    update(dt: number, s: Strike, high: number) {
      blast.update(dt, high); bunker.update(dt);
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
        // No flame and no smoke once the motor has burnt out
        m.children[m.children.length - 1].visible = b.age < SAM.burn; if (b.age < SAM.burn) trail(b, b.at, 13, (p) => smoke.puff(p, still, 3.4, 3.6, 4.6, 0.9));
      });
    },
  };
}
