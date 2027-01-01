import {
  AdditiveBlending, CylinderGeometry, DoubleSide, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Sprite, SpriteMaterial, Vector3, type PerspectiveCamera, type Texture, BufferGeometry, Color, Float32BufferAttribute, LineBasicMaterial, LineSegments, BoxGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { JetFiles } from '../assets';
import { createArm, createArms } from '../jet/arms';
import { createJet } from '../jet/model';
import { createVapour } from '../jet/vapour';
import { PLANES } from '../planes';
import { CHUTE, type Duel, type Event, type Foe } from '../sim/duel';
import { Flight, clamp } from '../sim/flight';
import { drawnHeight } from '../sim/terrain-height';
import { larger } from './apart';
import { createBlast } from './blast';
import { createLiner } from './liner';
import type { createFlareScene } from './flares';
import { haloPicture, missileShape, paint } from './strike';

/** As many at once as the last fight has, and all missiles that can be in the air */
const JETS = 3, MISSILES = 8, CHUTES = 3;
/** How long a missile's motor burns, s */
const BURNS = 4.2;

/** The other jets, the missiles and what is left of those that were hit. They are F-16s in dark paint, as the squadrons fly them that play the enemy in training. */
export function createDuelScene(ribbons: ReturnType<typeof createFlareScene>, detail: Texture) {
  const group = new Group(), blast = createBlast(); group.add(blast.group); group.visible = false;
  const halo = haloPicture(), white = paint('#e9e5da'), dark = paint('#3b3f42'), missiles = Array.from({ length: MISSILES }, () => missileShape(white, dark, halo));
  // Those of jets are slimmer than those from the ground.
  for (const m of missiles) { m.scale.setScalar(0.72); m.children[m.children.length - 1].scale.setScalar(5.5); }
  group.add(...missiles);
  const own = (['radar', 'heat'] as const).map((kind) => Array.from({ length: 3 }, () => { const m = createArm(kind, halo); m.visible = false; group.add(m); return m; }));
  const chutes = Array.from({ length: CHUTES }, () => { const c = parachute(); c.group.visible = false; group.add(c.group); return c; });
  let mate: ReturnType<typeof createJet> | null = null, liner: Group | null = null, arms: ReturnType<typeof createArms> | null = null;
  const friend = new Flight(); friend.startInAir(3000, 240, 1); friend.gear = 0; friend.rpm = 0.85; friend.spec = PLANES.f35.flight;
  const UPWARD = new Vector3(0, 1, 0), air = new Vector3(), wing = new Vector3(), smoke = {}, trail = {};
  let jets: ReturnType<typeof createJet>[] = [];
  const coatOf = new WeakMap<Foe, string>();
  const skins: MeshStandardMaterial[][] = [], coats: string[] = [];
  const poses = Array.from({ length: JETS }, () => { const p = new Flight(); p.startInAir(3000, 240, 1); p.gear = 0; p.rpm = 0.95; return p; });
  // White mist over the wings in a hard turn. The threads from the tips are drawn below, so only the part on the jet is used.
  const mists = poses.map(() => createVapour(detail)), haze = createVapour(detail);
  const forward = new Vector3(0, 0, 1);
  // Fire where the rounds struck: a small one beside the wing's root, which every hit makes larger, and a flash with each hit
  const fires = Array.from({ length: JETS + 1 }, () => ({ parts: Array.from({ length: 3 }, (_, i) => { const s = new Sprite(new SpriteMaterial({ map: halo, color: i ? '#ff8a35' : '#ffd08a', blending: AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; group.add(s); return s; }), life: 1, flash: 0, side: 1, tips: [{}, {}], foe: null as Foe | null }));
  /** One of the three flames of a fire on `e` */
  const blaze = (s: Sprite, n: number, k: { side: number; flash: number }, e: Foe, big: number) => {
    const hurt = 1 - e.life, size = (0.9 + 2.6 * hurt) * (1 - n * 0.16) * (0.8 + 0.4 * Math.random()) + (n ? 0 : 7 * k.flash);
    s.scale.setScalar(size * 2.1 * big); s.material.opacity = clamp(0.45 + hurt, 0, 1) * (1 - n * 0.2);
    s.position.set(k.side * 1.5, 0.35, 1.6 + n * (0.8 + 2.6 * hurt)).multiplyScalar(big).applyQuaternion(e.quat).add(e.pos);
  };
  const scraps = createScraps(); group.add(scraps.mesh);
  // Wings that broke off fall on their own, turning over and over and trailing smoke
  const ownWing = new WeakMap<object, ReturnType<ReturnType<typeof createJet>['looseWing']>>();
  const wings: { piece: ReturnType<ReturnType<typeof createJet>['looseWing']>; way: Vector3; axis: Vector3; age: number }[] = [], turning = new Quaternion();
  const lose = (jet: ReturnType<typeof createJet>, e: Foe, big: number, w = wings.reduce((a, b) => b.age > a.age ? b : a)) => {
    const side = e.shorn, { group: g } = w.piece;
    w.piece.from(side, g.position).multiplyScalar(big).applyQuaternion(e.quat).add(e.pos); g.quaternion.copy(e.quat); w.piece.show(side);
    // Thrown outwards and up, over the back of the jet. Speeds by judgement.
    w.way.set(side * 9, 14, 0).applyQuaternion(e.quat).addScaledVector(e.vel, 0.94); w.axis.set(0.35 * (Math.random() - 0.5), 0.3 * side, side).normalize(); w.age = 0; ribbons.cut(w);
  };
  return {
    group,
    get ready() { return jets.length > 0; },
    /** `files`: the other side's jet, `ours`: the player's kind, which the partner flies too */
    prepare(files: JetFiles, ours: JetFiles, sky: Texture) {
      if (jets.length) return;
      mate = createJet(ours, PLANES.f35.look); liner = createLiner(sky); group.add(mate.group, liner); haze.fit(PLANES.f35.look);
      mate.group.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMap = sky; m.envMapIntensity = 0.8; } });
      mate.group.add(haze.onJet);
      jets = Array.from({ length: JETS }, () => createJet(files, PLANES.f16.look));
      for (const [i, j] of jets.entries()) {
        skins[i] = [];
        j.group.traverse((o) => {
          const m = (o as Mesh).material as MeshStandardMaterial | undefined;
          if (!m?.isMeshStandardMaterial) return;
          m.envMap = sky; m.envMapIntensity = 0.7; if (m.map && !skins[i].includes(m)) skins[i].push(m);
        });
        j.group.visible = false; group.add(j.group);
        mists[i].fit(PLANES.f16.look); j.group.add(mists[i].onJet);
        j.brittle();
      }
      for (let i = 0; i < 2; i++) { const piece = jets[0].looseWing(); group.add(piece.group); wings.push({ piece, way: new Vector3(), axis: new Vector3(), age: Infinity }); }
    },
    clear() { blast.clear(); scraps.clear(); for (const w of wings) { w.age = Infinity; w.piece.group.visible = false; ribbons.cut(w); } for (const k of fires) k.foe = null; },
    /** Puts bays and rails on the player's jet, the first time it goes into this fight. Elsewhere they are out of sight. */
    fit(jet: Group, sky: Texture) { arms ??= createArms(jet, halo, sky); arms.group.visible = true; },
    strip() { if (arms) arms.group.visible = false; },
    /** The player's own jet is lost: it breaks up like the others */
    wreck(jet: ReturnType<typeof createJet>, e: Foe) {
      let piece = ownWing.get(jet); if (!piece) { piece = jet.looseWing(); ownWing.set(jet, piece); group.add(piece.group); }
      const w = wings.find((o) => o.piece === piece) ?? { piece, way: new Vector3(), axis: new Vector3(), age: Infinity }; if (!wings.includes(w)) wings.push(w);
      blast.burst(e.pos, 'jet'); scraps.scatter(e.pos, e.vel, 20); jet.shear(e.shorn); fires[JETS].side = e.shorn; lose(jet, e, 1, w);
    },
    show(what: Event, at: Vector3) {
      if (what === 'kill') blast.burst(at, 'jet'); else if (what === 'wreck') blast.burst(at, 'wreck'); else if (what === 'air') blast.burst(at, 'air');
    },
    /** `high`: half the picture's height in dots. `own`: the player's jet, which smokes once it is badly hurt */
    update(dt: number, d: Duel, clock: number, high: number, eye: PerspectiveCamera, own_?: Flight) {
      const sharp = eye.projectionMatrix.elements[5] * high, size_ = (at: Vector3) => larger(at.distanceTo(eye.position), sharp);
      if (own_ && d.health < 0.7 && d.phase === 'fight') ribbons.ribbon(trail, wing.set(0.8, 0.3, 7.5).applyQuaternion(own_.quat).add(own_.pos), dt, 2.6, 2 + 4 * (1 - d.health), d.health < 0.4); else ribbons.cut(trail);
      jets.forEach((j, i) => {
        // The last place is for one that still falls while the next ones come.
        const e: Foe | undefined = i < JETS - 1 ? d.foes[i] : d.wrecks[d.wrecks.length - 1];
        j.group.visible = !!e && !e.gone;
        if (!e || e.gone) return;
        const big = size_(e.pos);
        j.group.position.copy(e.pos); j.group.quaternion.copy(e.quat); j.group.scale.setScalar(big);
        // The ace wears black; the others of his squadron are brown and blue-grey.
        const coat = coatOf.get(e) ?? (e.ace ? '#23211f' : i ? '#4a3f3a' : '#6f7f93'); coatOf.set(e, coat);
        if (coats[i] !== coat) { coats[i] = coat; for (const m of skins[i]) (m.color as Color).set(coat); }
        // The burner while it pulls hard; tail, ailerons and wings work as its turn asks
        const pose = poses[i]; pose.rpm += clamp((e.life > 0 && e.load > 2.5 ? 1 : 0.7) - pose.rpm, -0.5 * dt, 0.5 * dt); pose.mime(e.quat, e.load, e.tilt, e.vel.length(), dt);
        j.shear(e.shorn); j.update(pose, clock); pose.pos.copy(e.pos); mists[i].update(dt, pose, eye.position, clock, j.flex());
        const k = fires[i], hurt = 1 - e.life;
        if (k.foe !== e) { Object.assign(k, { foe: e, life: e.life, flash: 0, side: Math.random() < 0.5 ? -1 : 1 }); for (const t of k.tips) ribbons.cut(t); }
        if (e.life < k.life) { k.flash = 1; if (e.life <= 0) { scraps.scatter(e.pos, e.vel, 16); if (e.shorn) { k.side = e.shorn; lose(j, e, big); } } else scraps.scatter(e.pos, e.vel, 2); }
        k.life = e.life; k.flash = Math.max(0, k.flash - dt * 4);
        // Torn back along the jet, and longer the more it has taken
        k.parts.forEach((s, n) => {
          s.visible = (hurt > 0.01 || k.flash > 0) && e.falling < 40;
          if (s.visible) blaze(s, n, k, e, big);
        });
        // Damp air turns white at the wing's tips while it pulls hard: a thread that shows which way it went.
        for (const [n, side] of [-1, 1].entries()) {
          if (e.life > 0 && e.load > 4.6) ribbons.ribbon(k.tips[n], wing.set(side * 4.7, 0, 2).multiplyScalar(big).applyQuaternion(e.quat).add(e.pos), dt, 3.5, 4.6, false, true); else ribbons.cut(k.tips[n]);
        }
        // Hit, it leaves a line of fuel, dark once it burns well; falling, a thick black one.
        if (e.life > 0 && e.life < 0.9) ribbons.ribbon(e, e.pos, dt, 3, e.life < 0.6 ? 2.6 : 1.4, e.life < 0.6);
        if (e.life <= 0) ribbons.ribbon(e.quat, e.pos, dt, 1.8, 7, true);
      });
      const fate = d.fate, mine = fires[JETS];
      if (fate && !fate.gone) { ribbons.ribbon(fate, fate.pos, dt, 1.8, 7, true); mine.parts.forEach((s, n) => { s.visible = true; blaze(s, n, mine, fate, 1); }); }
      else for (const s of mine.parts) s.visible = false;
      fires.forEach((k, i) => { if (i < JETS && !jets[i]?.group.visible) for (const s of k.parts) s.visible = false; });
      scraps.update(dt);
      for (const w of wings) {
        const g = w.piece.group; if (!g.visible) continue;
        // Flat and light, the air stops it soon; then it comes down at about 45 m/s, spinning like a maple seed. By judgement.
        w.age += dt; w.way.multiplyScalar(Math.exp(-dt * 0.22 * Math.max(1, w.way.length() / 90))); w.way.y -= 9.81 * dt; g.position.addScaledVector(w.way, dt);
        g.quaternion.multiply(turning.setFromAxisAngle(w.axis, dt * (5 + 3 * Math.exp(-w.age)))); g.scale.setScalar(size_(g.position));
        if (w.age < 7) ribbons.ribbon(w, g.position, dt, 1.6, 2.2, true); else ribbons.cut(w);
        if (w.age > 40 || g.position.y < drawnHeight(g.position.x, g.position.z)) { w.age = Infinity; g.visible = false; ribbons.cut(w); }
      }
      if (mate) mate.group.visible = false;
      if (mate && !d.solo) {
        const m = d.mate; mate.group.visible = !m.gone;
        if (!m.gone) {
          mate.group.position.copy(m.pos); mate.group.quaternion.copy(m.quat); mate.group.scale.setScalar(size_(m.pos)); friend.rpm += clamp((m.load > 3 ? 1 : 0.8) - friend.rpm, -0.5 * dt, 0.5 * dt); friend.mime(m.quat, m.load, m.tilt, m.vel.length(), dt); mate.update(friend, clock); friend.pos.copy(m.pos); haze.update(dt, friend, eye.position, clock, mate.flex());
          if (m.life <= 0) ribbons.ribbon(m.quat, m.pos, dt, 1.8, 7, true); else if (d.peril > 0.55) ribbons.ribbon(m, m.pos, dt, 3, 1.8);
        }
      }
      if (liner) liner.visible = !d.solo;
      if (liner && !d.solo) {
        liner.position.copy(d.plane.pos); liner.quaternion.copy(d.plane.quat); liner.userData.flash(clock);
        // Hit, one of its engines smokes, darker the worse it is.
        if (d.plane.health < 0.8) ribbons.ribbon(smoke, wing.set(-5.75, -2, -1).applyQuaternion(d.plane.quat).add(d.plane.pos), dt, 2.2, 3 + 4 * (1 - d.plane.health), d.plane.health < 0.55);
      }
      chutes.forEach(({ group: c, pose: unfold }, i) => {
        const e = d.chutes[d.chutes.length - 1 - i]; c.visible = !!e && e.age > 0;
        if (!c.visible) return;
        unfold(e.age); c.position.copy(e.at);
        // The seat's rocket lifts him clear of the jet. The canopy streams out behind him, against the way he flies, and swings upright as that
        // way bends down; afterwards he sways to and fro.
        if (e.age < 0.4) ribbons.ribbon(e, e.at, dt, 1, 2.2);
        const aft = clamp((e.age - 0.5) / 1, 0, 1), sway = 0.05 + 0.2 * clamp((e.age - 2) / 2, 0, 1) * Math.exp(-Math.max(0, e.age - 4) * 0.15);
        wing.copy(e.move).multiplyScalar(-aft / Math.max(e.move.length(), 1)).add(air.set(Math.sin(e.age * 1.1) * sway, 1.02 - aft, Math.cos(e.age * 0.9) * sway)).normalize();
        c.quaternion.setFromUnitVectors(UPWARD, wing).multiply(turning.setFromAxisAngle(UPWARD, e.age * 0.12));
      });
      const used = [0, 0]; let near = 0;
      for (const m of missiles) m.visible = false;
      for (const k of own) for (const m of k) m.visible = false;
      for (const b of d.missiles) {
        // Those of our side are drawn as they are; those that come at the player a little larger, so that they can be seen.
        const k = b.kind === 'radar' ? 0 : 1, m = b.foe ? own[k][used[k]++] : missiles[near++];
        if (!m || b.age < 0) continue;
        m.visible = true; m.position.copy(b.at); m.quaternion.setFromUnitVectors(forward, b.way);
        if (b.foe) {
          const flame = m.children[m.children.length - 1], burnt = b.age - (b.kind === 'radar' ? 0.45 : 0), on = b.lit && b.age < BURNS;
          // The motor lights with a flash.
          flame.visible = on; flame.scale.setScalar(2.4 + 9 * Math.exp(-burnt * 9) + Math.random() * 0.5);
        } else {
          // One that comes at the player: a flash as it leaves, then a hard bright point that the eye finds from kilometres away, until the motor
          // has burnt out. From then on it comes on in silence, without smoke, as real ones do. Size of the point by judgement.
          const flame = m.children[m.children.length - 1];
          flame.visible = b.age < BURNS; flame.scale.setScalar((5.5 + 16 * Math.exp(-b.age * 6) + Math.random()) * Math.max(1, b.at.distanceTo(eye.position) * 9 / sharp / 5.5));
        }
        // Its motor smokes only while it burns.
        if (b.lit && b.age < BURNS) ribbons.ribbon(b, b.foe ? wing.copy(b.at).addScaledVector(b.way, -2.6) : b.at, dt, b.own && b.age < 1.3 ? 0.5 : 1.4, 4);
      }
      arms?.update(d.bays, d.left, d.missiles.find((m) => m.own && m.kind === 'radar' && m.age < 0)?.side ?? 0);
      blast.update(dt, high);
    },
  };
}

/** What a jet breaks up into: bent plates of its skin, thrown along with it, that turn over as they fall */
function createScraps() {
  // Torn skin has no straight edges: a flat piece with seven corners, each at its own distance, a little bent
  const shape = new CylinderGeometry(0.5, 0.5, 0.05, 7), spots = shape.getAttribute('position'), reach = [1, 0.62, 1.15, 0.8, 0.55, 1.1, 0.7];
  for (let i = 0; i < spots.count; i++) {
    const x = spots.getX(i), z = spots.getZ(i), k = reach[(Math.round(Math.atan2(x, z) / (Math.PI * 2) * 7) + 7) % 7];
    spots.setXYZ(i, x * k, spots.getY(i) + 0.25 * x * k * x * k, z * k);
  }
  shape.computeVertexNormals();
  const COUNT = 48, mesh = new InstancedMesh(shape, new MeshStandardMaterial({ color: '#2b2c2d', roughness: 0.7, metalness: 0.4 }), COUNT);
  mesh.frustumCulled = false; mesh.count = 0;
  const all: { at: Vector3; way: Vector3; spin: Vector3; size: Vector3; age: number }[] = [], m = new Matrix4(), q = new Quaternion(), e = new Euler(), R = () => Math.random() - 0.5;
  return {
    mesh,
    clear() { all.length = 0; mesh.count = 0; },
    scatter(at: Vector3, way: Vector3, count: number) {
      for (let i = 0; i < count; i++) {
        if (all.length >= COUNT) all.shift();
        const big = 0.3 + Math.random() ** 2 * 1.5;
        all.push({ at: at.clone().add(new Vector3(R() * 5, R() * 2, R() * 8)), way: way.clone().multiplyScalar(0.72 + Math.random() * 0.25).add(new Vector3(R() * 60, R() * 46 + 10, R() * 60)), spin: new Vector3(R() * 26, R() * 12, R() * 26), size: new Vector3(big, 1 + Math.random(), big * (0.4 + Math.random())), age: 0 });
      }
    },
    update(dt: number) {
      for (let i = all.length - 1; i >= 0; i--) if ((all[i].age += dt) > 9) all.splice(i, 1);
      all.forEach((p, i) => {
        // The air stops a light plate much sooner than the jet.
        p.way.multiplyScalar(Math.exp(-dt * 0.55)); p.way.y -= 9.81 * dt; p.at.addScaledVector(p.way, dt);
        mesh.setMatrixAt(i, m.compose(p.at, q.setFromEuler(e.set(p.spin.x * p.age, p.spin.y * p.age, p.spin.z * p.age)), p.size));
      });
      mesh.count = all.length; mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A pilot, first in his seat, then under a round canopy about eight metres wide in the four colours of the real ones: white, orange, olive and sand */
function parachute() {
  const g = new Group(), paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: DoubleSide });
  const GORES = 24, ROWS = 7, R = 3.9, HIGH = 2.7, FOOT = 5.0, cloth = ['#f3efe6', '#e8641b', '#8d8f63', '#cdb78c'].map((c) => new Color(c));
  // The cloth bulges between its seams, and the hem is drawn up there
  const at = (gore: number, row: number, out: Vector3) => {
    const t = row / ROWS, seam = gore * 2 * Math.PI / GORES, mid = 0.5 - 0.5 * Math.cos(gore * 2 * Math.PI), wide = R * Math.sin(t * 1.72) / Math.sin(1.72) * (1 + 0.06 * mid * t);
    return out.set(Math.cos(seam) * wide, FOOT + HIGH * Math.cos(t * 1.5) + 0.22 * mid * t ** 6, Math.sin(seam) * wide);
  };
  const spots: number[] = [], tints: number[] = [], out: number[] = [], p = new Vector3();
  for (let i = 0; i < GORES; i++) for (const half of [0, 0.5]) for (let r = 0; r < ROWS; r++) {
    const c = cloth[Math.floor(i / 6) % 4];
    for (const [a, b] of [[0, 0], [0.5, 0], [0.5, 1], [0, 0], [0.5, 1], [0, 1]]) { at(i + half + a, r + b, p); spots.push(p.x, p.y, p.z); tints.push(c.r, c.g, c.b); p.y -= FOOT - 1.2; p.normalize(); out.push(p.x, p.y, p.z); }
  }
  const dome = new BufferGeometry(); dome.setAttribute('position', new Float32BufferAttribute(spots, 3)); dome.setAttribute('color', new Float32BufferAttribute(tints, 3)); dome.setAttribute('normal', new Float32BufferAttribute(out, 3));
  // Lines from every second seam to the two straps over his shoulders
  const lines: number[] = [];
  for (let i = 0; i < GORES; i += 2) { at(i, ROWS, p); lines.push(p.x, p.y, p.z, Math.sign(p.x || 1) * 0.22, 0.35, 0); }
  const cords = new BufferGeometry(); cords.setAttribute('position', new Float32BufferAttribute(lines, 3));
  const canopy = new Group(); canopy.add(new Mesh(dome, paint), new LineSegments(cords, new LineBasicMaterial({ color: '#b9b7ae', transparent: true, opacity: 0.6 })));
  // The pilot hangs in the straps, arms up, knees a little bent, the box with his kit on a line below him
  const limbs: BufferGeometry[] = [], limb = (shape: BufferGeometry, color: string, x: number, y: number, z: number, tilt = 0, lean = 0) => {
    const q = (shape.index ? shape.toNonIndexed() : shape).rotateX(tilt).rotateZ(lean).translate(x, y, z), c = new Color(color), n = q.getAttribute('position').count;
    q.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); limbs.push(q);
  };
  const SUIT = '#4b5a45';
  limb(new CylinderGeometry(0.2, 0.17, 0.62, 8), SUIT, 0, -0.32, 0); limb(new SphereGeometry(0.16, 10, 8), '#d9d8d2', 0, 0.15, 0);
  for (const side of [-1, 1]) {
    limb(new CylinderGeometry(0.05, 0.06, 0.6, 6), SUIT, side * 0.24, 0.2, 0, 0, side * 0.1); limb(new CylinderGeometry(0.018, 0.018, 0.6, 4), '#77786f', side * 0.2, 0.15, 0);
    limb(new CylinderGeometry(0.075, 0.09, 0.5, 6), SUIT, side * 0.1, -0.8, -0.1, 0.45); limb(new CylinderGeometry(0.055, 0.07, 0.5, 6), SUIT, side * 0.1, -1.24, -0.13, -0.3); limb(new BoxGeometry(0.1, 0.1, 0.28), '#1d1d1c', side * 0.1, -1.5, -0.1);
  }
  const man = new Mesh(mergeGeometries(limbs.splice(0)), paint);
  limb(new CylinderGeometry(0.008, 0.008, 3, 3), '#77786f', 0, -2.4, 0.12); limb(new BoxGeometry(0.36, 0.2, 0.4), '#6b6a4c', 0, -4, 0.12);
  const kit = new Mesh(mergeGeometries(limbs), paint), seat = new Group(), iron = new MeshStandardMaterial({ color: '#2a2c2e', roughness: 0.6, metalness: 0.3 });
  const back = new Mesh(new BoxGeometry(0.55, 1.25, 0.28), iron), pan = new Mesh(new BoxGeometry(0.55, 0.25, 0.6), iron); back.position.set(0, 0, 0.3); pan.position.set(0, -0.55, 0); seat.add(back, pan);
  g.add(canopy, man, kit, seat);
  /** `age` in seconds since the handle was pulled */
  const pose = (age: number) => {
    const t = age - CHUTE, fill = clamp(t / 1.1, 0, 1), wide = t < 0 ? 0 : 0.1 + 0.9 * fill * fill * (3 - 2 * fill) + 0.12 * Math.sin(Math.min(Math.max(t - 1.1, 0), 2) * 4) * Math.exp(-Math.max(t - 1.1, 0) * 2) * +(t > 1.1);
    kit.visible = t > 4; canopy.visible = t > 0; canopy.scale.set(wide, 1.25 - 0.25 * fill, wide); seat.visible = t < 0.25; if (t > 0) seat.position.set(0, -6 * t, 2 * t); else seat.position.set(0, 0, 0);
  };
  return { group: g, pose };
}
