import { ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type Color, type Texture } from 'three';
import type { JetFiles } from '../assets';
import { createArm, createArms } from '../jet/arms';
import { createJet } from '../jet/model';
import { PLANES } from '../planes';
import type { Duel, Event, Foe } from '../sim/duel';
import { Flight } from '../sim/flight';
import { createBlast } from './blast';
import { createLiner } from './liner';
import type { createFlareScene } from './flares';
import { haloPicture, missileShape, paint } from './strike';

/** As many at once as the last fight has, and all missiles that can be in the air */
const JETS = 2, MISSILES = 8, CHUTES = 3;

/** The other jets, the missiles and what is left of those that were hit. They are F-16s in dark paint, as the squadrons fly them that play the enemy in training. */
export function createDuelScene(ribbons: ReturnType<typeof createFlareScene>) {
  const group = new Group(), blast = createBlast(); group.add(blast.group); group.visible = false;
  const halo = haloPicture(), white = paint('#e9e5da'), dark = paint('#3b3f42'), missiles = Array.from({ length: MISSILES }, () => missileShape(white, dark, halo));
  // Those of jets are slimmer than those from the ground.
  for (const m of missiles) { m.scale.setScalar(0.72); m.children[m.children.length - 1].scale.setScalar(5.5); }
  group.add(...missiles);
  const own = (['radar', 'heat'] as const).map((kind) => Array.from({ length: 3 }, () => { const m = createArm(kind, halo); m.visible = false; group.add(m); return m; }));
  const chutes = Array.from({ length: CHUTES }, () => { const c = parachute(); c.visible = false; group.add(c); return c; });
  let mate: ReturnType<typeof createJet> | null = null, liner: Group | null = null, arms: ReturnType<typeof createArms> | null = null;
  const friend = new Flight(); friend.startInAir(3000, 240, 1); friend.gear = 0; friend.rpm = 0.85;
  const wing = new Vector3(), smoke = {};
  let jets: ReturnType<typeof createJet>[] = [];
  const skins: MeshStandardMaterial[][] = [], coats: string[] = [];
  const pose = new Flight(); pose.startInAir(3000, 240, 1); pose.gear = 0; pose.rpm = 0.95;
  const forward = new Vector3(0, 0, 1);
  return {
    group,
    get ready() { return jets.length > 0; },
    /** `files`: the other side's jet, `ours`: the player's kind, which the partner flies too */
    prepare(files: JetFiles, ours: JetFiles, sky: Texture) {
      if (jets.length) return;
      mate = createJet(ours, PLANES.f35.look); liner = createLiner(sky); group.add(mate.group, liner);
      mate.group.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMap = sky; m.envMapIntensity = 0.8; } });
      jets = Array.from({ length: JETS }, () => createJet(files, PLANES.f16.look));
      for (const [i, j] of jets.entries()) {
        skins[i] = [];
        j.group.traverse((o) => {
          const m = (o as Mesh).material as MeshStandardMaterial | undefined;
          if (!m?.isMeshStandardMaterial) return;
          m.envMap = sky; m.envMapIntensity = 0.7; if (m.map && !skins[i].includes(m)) skins[i].push(m);
        });
        j.group.visible = false; group.add(j.group);
      }
    },
    clear() { blast.clear(); },
    /** Puts bays and rails on the player's jet, the first time it goes into this fight. Elsewhere they are out of sight. */
    fit(jet: Group, sky: Texture) { arms ??= createArms(jet, halo, sky); arms.group.visible = true; },
    strip() { if (arms) arms.group.visible = false; },
    show(what: Event, at: Vector3) {
      if (what === 'kill') blast.burst(at, 'jet'); else if (what === 'wreck') blast.burst(at, 'wreck'); else if (what === 'air') blast.burst(at, 'air');
    },
    update(dt: number, d: Duel, clock: number, high: number) {
      jets.forEach((j, i) => {
        const e: Foe | undefined = d.foes[i];
        j.group.visible = !!e && !e.gone;
        if (!e || e.gone) return;
        j.group.position.copy(e.pos); j.group.quaternion.copy(e.quat);
        // The ace wears black; the others of his squadron are brown and blue-grey.
        const coat = e.ace ? '#23211f' : i ? '#4a3f3a' : '#6f7f93';
        if (coats[i] !== coat) { coats[i] = coat; for (const m of skins[i]) (m.color as Color).set(coat); }
        // The burner while it pulls hard, and wing flaps that follow the pull
        pose.rpm = e.life > 0 && e.load > 2.5 ? 1 : 0.7; pose.surfaces.elevator = -0.05 * Math.min(e.load, 6);
        j.update(pose, clock);
        // Hit, it leaves a thin white line of fuel; falling, a thick black one.
        if (e.life > 0 && e.life < 0.6) ribbons.ribbon(e, e.pos, dt, 3, 1.6);
        if (e.life <= 0) ribbons.ribbon(e.quat, e.pos, dt, 1.8, 7, true);
      });
      if (mate) {
        const m = d.mate; mate.group.visible = !m.gone;
        if (!m.gone) {
          mate.group.position.copy(m.pos); mate.group.quaternion.copy(m.quat); friend.rpm = m.load > 3 ? 1 : 0.8; friend.surfaces.elevator = -0.04 * Math.min(m.load, 6); mate.update(friend, clock);
          if (m.life <= 0) ribbons.ribbon(m.quat, m.pos, dt, 1.8, 7, true); else if (d.peril > 0.55) ribbons.ribbon(m, m.pos, dt, 3, 1.8);
        }
      }
      if (liner) {
        liner.position.copy(d.plane.pos); liner.quaternion.copy(d.plane.quat);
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
          const flame = m.children[m.children.length - 1], burnt = b.age - (b.kind === 'radar' ? 0.45 : 0), on = b.lit && b.age < 4.2;
          // The motor lights with a flash.
          flame.visible = on; flame.scale.setScalar(2.4 + 9 * Math.exp(-burnt * 9) + Math.random() * 0.5);
        }
        // Its motor smokes only while it burns.
        if (b.foe ? b.lit && b.age < 4.2 : true) ribbons.ribbon(b, b.foe ? wing.copy(b.at).addScaledVector(b.way, -2.6) : b.at, dt, b.own && b.age < 1.3 ? 0.5 : 1.4, 4);
      }
      arms?.update(d.bays, d.left, d.missiles.find((m) => m.own && m.kind === 'radar' && m.age < 0)?.side ?? 0);
      blast.update(dt, high);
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
