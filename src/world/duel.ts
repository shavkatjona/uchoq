import {
  AdditiveBlending, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Sprite, SpriteMaterial, Vector3, type Color, type PerspectiveCamera, type Texture,
} from 'three';
import type { JetFiles } from '../assets';
import { createArm, createArms } from '../jet/arms';
import { createJet } from '../jet/model';
import { createVapour } from '../jet/vapour';
import { PLANES } from '../planes';
import type { Duel, Event, Foe } from '../sim/duel';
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
  const chutes = Array.from({ length: CHUTES }, () => { const c = parachute(); c.visible = false; group.add(c); return c; });
  let mate: ReturnType<typeof createJet> | null = null, liner: Group | null = null, arms: ReturnType<typeof createArms> | null = null;
  const friend = new Flight(); friend.startInAir(3000, 240, 1); friend.gear = 0; friend.rpm = 0.85; friend.spec = PLANES.f35.flight;
  const wing = new Vector3(), smoke = {}, trail = {};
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
      chutes.forEach((c, i) => {
        const e = d.chutes[d.chutes.length - 1 - i]; c.visible = !!e && e.age > 0.7;
        if (c.visible) { c.position.copy(e.at); const open = Math.min(1, (e.age - 0.7) / 0.9); c.scale.set(open, 0.6 + 0.4 * open, open); c.rotation.set(Math.sin(e.age * 1.1) * 0.12, e.age * 0.1, Math.cos(e.age * 0.9) * 0.12); }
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

/** A pilot under a round canopy of white and orange, about eight metres wide */
function parachute() {
  const g = new Group(), k = (color: string) => new MeshStandardMaterial({ color, roughness: 0.8, side: DoubleSide });
  const white = k('#f3efe6'), orange = k('#e8641b'), man = k('#4b5a45'), cord = k('#cfcfcf');
  for (let i = 0; i < 12; i++) {
    g.add(new Mesh(new SphereGeometry(4.2, 4, 8, i * Math.PI / 6, Math.PI / 6, 0, Math.PI * 0.42).scale(1, 0.75, 1).translate(0, 5.2, 0), i % 2 ? white : orange));
    if (i % 2) { const a = i * Math.PI / 6, c = new Mesh(new CylinderGeometry(0.018, 0.018, 7.2, 4), cord); c.position.set(Math.cos(a) * 2, 2.6, Math.sin(a) * 2); c.rotation.set(Math.sin(a) * 0.56, 0, -Math.cos(a) * 0.56); g.add(c); }
  }
  const body = new Mesh(new CylinderGeometry(0.24, 0.2, 1.1, 8), man), head = new Mesh(new SphereGeometry(0.2, 10, 8), white), legs = new Mesh(new ConeGeometry(0.2, 0.9, 8).rotateX(Math.PI), man);
  body.position.y = -1.2; head.position.y = -0.5; legs.position.y = -2.1; g.add(body, head, legs);
  return g;
}
