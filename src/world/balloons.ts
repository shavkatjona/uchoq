import {
  AdditiveBlending, BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector2, Vector3,
} from 'three';
import { RANGE, type Range, type Rocket } from '../sim/range';

const COLOURS = ['#e2551b', '#f2b01e', '#d42f4f', '#2f8fd4', '#f2f2ee', '#2fa56b'];
const BALLS = 40, SCRAPS = 90, PUFFS = 320;

/** A firework on a scale that can be seen from the jet: white tube, red nose and fins, a bright flame. It points along +z. */
function partyRocket() {
  const m = new Group(), red = new MeshStandardMaterial({ color: '#d8321f', roughness: 0.4 }), white = new MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.4 });
  const add = (g: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial) => m.add(new Mesh(g, material));
  add(new CylinderGeometry(0.34, 0.34, 3.4, 14).rotateX(Math.PI / 2), white);
  add(new CylinderGeometry(0.35, 0.35, 0.5, 14).rotateX(Math.PI / 2).translate(0, 0, 0.7), red);
  add(new ConeGeometry(0.34, 1.1, 14).rotateX(Math.PI / 2).translate(0, 0, 2.25), red);
  add(new BoxGeometry(1.9, 0.07, 0.8).translate(0, 0, -1.3), red);
  add(new BoxGeometry(0.07, 1.9, 0.8).translate(0, 0, -1.3), red);
  add(new ConeGeometry(0.3, 3, 10).rotateX(-Math.PI / 2).translate(0, 0, -3.2), new MeshBasicMaterial({ color: '#ffc860', transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }));
  m.visible = false;
  return m;
}

/** Striped balloons, the glowing balls and party rockets that fly at them, and the scraps of a burst one. */
export function createBalloons() {
  const group = new Group();
  const skins = COLOURS.map((c) => {
    const outline = Array.from({ length: 25 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 24) * Math.PI, y = Math.sin(a);
      return new Vector2(Math.cos(a) * (y < 0 ? 1 - 0.18 * y * y : 1), y * (y < 0 ? 1.25 : 1)).multiplyScalar(RANGE.radius);
    });
    const g = new LatheGeometry(outline, 32), n = g.getAttribute('position').count, paint: number[] = [];
    const a = new Color(c), b = new Color(c === '#f2f2ee' ? '#e2551b' : '#f2f2ee');
    const around = 25;
    for (let i = 0; i < n; i++) { const s = Math.floor(Math.floor(i / around) / 4) % 2 ? a : b; paint.push(s.r, s.g, s.b); }
    g.setAttribute('color', new Float32BufferAttribute(paint, 3));
    const m = new Mesh(g as BufferGeometry, new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
    const rope = new Mesh(new CylinderGeometry(0.12, 0.12, 26, 5).translate(0, -RANGE.radius * 1.25 - 13, 0), new MeshStandardMaterial({ color: '#d8d2c2' }));
    m.add(rope); m.frustumCulled = true; group.add(m);
    return m;
  });
  const balls = new InstancedMesh(new CylinderGeometry(0.14, 0.14, 1, 6).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#ffd27a', transparent: true, blending: AdditiveBlending, depthWrite: false }), BALLS);
  const scraps = new InstancedMesh(new PlaneGeometry(2.4, 1.7), new MeshStandardMaterial({ side: 2, roughness: 0.6 }), SCRAPS);
  const puffs = new InstancedMesh(new SphereGeometry(1, 8, 6), new MeshBasicMaterial({ color: '#f3f1ec', transparent: true, opacity: 0.45, depthWrite: false }), PUFFS);
  const rockets = Array.from({ length: RANGE.rockets }, partyRocket);
  group.add(...rockets);
  const trail: { at: Vector3; age: number }[] = [], tails = new WeakMap<Rocket, Vector3>();
  for (const m of [balls, scraps, puffs]) { m.frustumCulled = false; m.count = 0; group.add(m); }
  const bits: { at: Vector3; move: Vector3; spin: Vector3; age: number; colour: Color }[] = [];
  const matrix = new Matrix4(), q = new Quaternion(), size = new Vector3(), forward = new Vector3(0, 0, 1), way = new Vector3();
  group.visible = false;
  return {
    group,
    clear() { bits.length = trail.length = 0; },
    burst(at: Vector3, colour: number) {
      for (let i = 0; i < 28; i++) {
        way.set(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).normalize();
        bits.push({
          at: at.clone().addScaledVector(way, RANGE.radius * 0.8), move: way.clone().multiplyScalar(18 + Math.random() * 30),
          spin: new Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(9), age: 0,
          colour: new Color(i % 2 ? COLOURS[colour] : '#f2f2ee'),
        });
      }
      if (bits.length > SCRAPS) bits.splice(0, bits.length - SCRAPS);
    },
    update(dt: number, range: Range, time: number, eye: Vector3) {
      range.balloons.forEach((b, i) => {
        const m = skins[i];
        m.position.copy(b.at); m.position.y += Math.sin(time * 0.8 + i) * 1.5; m.rotation.y = time * 0.15 + i;
      });
      // Right in front of the glass a ball would cover the view, so it lights up a little further out.
      const lit = range.balls.filter((b) => b.age > 0.05).slice(-BALLS);
      balls.count = lit.length;
      for (let i = 0; i < balls.count; i++) {
        const b = lit[i];
        q.setFromUnitVectors(forward, way.copy(b.move).normalize());
        balls.setMatrixAt(i, matrix.compose(b.at, q, size.set(1 + b.age * 5, 1 + b.age * 5, 12)));
      }
      balls.instanceMatrix.needsUpdate = true;
      rockets.forEach((m, i) => {
        const r = range.flying[i];
        m.visible = !!r;
        if (!r) return;
        m.position.copy(r.at); m.quaternion.setFromUnitVectors(forward, r.way);
        // A puff every six metres, however long the frame was
        const tail = tails.get(r) ?? r.at.clone(), gap = tail.distanceTo(r.at), n = Math.min(60, Math.floor(gap / 6));
        for (let k = 1; k <= n; k++) trail.push({ at: tail.clone().lerp(r.at, k * 6 / gap), age: 0 });
        tails.set(r, n ? r.at.clone() : tail);
        m.scale.setScalar(1 + Math.min(1.4, r.age));
      });
      for (const t of trail) t.age += dt;
      while (trail.length > PUFFS || (trail.length && trail[0].age > 1.8)) trail.shift();
      puffs.count = trail.length;
      trail.forEach((t, i) => {
        // The jet flies through its own smoke: what is close to the eye must not cover the view.
        const fade = Math.min(1, (1.8 - t.age) / 0.7) * Math.min(1, Math.max(0, (t.at.distanceTo(eye) - 45) / 60));
        puffs.setMatrixAt(i, matrix.compose(t.at, q.identity(), size.setScalar(Math.max(0.01, (0.5 + t.age * 1.5) * fade))));
      });
      puffs.instanceMatrix.needsUpdate = true;
      for (let i = bits.length - 1; i >= 0; i--) if ((bits[i].age += dt) > 3) bits.splice(i, 1);
      scraps.count = bits.length;
      bits.forEach((b, i) => {
        b.move.multiplyScalar(Math.exp(-dt * 1.4)); b.move.y -= 7 * dt;
        b.at.addScaledVector(b.move, dt);
        q.setFromAxisAngle(way.copy(b.spin).normalize(), b.spin.length() * b.age);
        scraps.setMatrixAt(i, matrix.compose(b.at, q, size.setScalar(1 - b.age / 3.2)));
        scraps.setColorAt(i, b.colour);
      });
      scraps.instanceMatrix.needsUpdate = true;
      if (scraps.instanceColor) scraps.instanceColor.needsUpdate = true;
    },
  };
}
