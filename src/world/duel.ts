import { Group, Vector3, type Color, type Mesh, type MeshStandardMaterial, type Texture } from 'three';
import type { JetFiles } from '../assets';
import { createJet } from '../jet/model';
import { PLANES } from '../planes';
import type { Duel, Event, Foe } from '../sim/duel';
import { Flight } from '../sim/flight';
import { createBlast } from './blast';
import type { createFlareScene } from './flares';
import { haloPicture, missileShape, paint } from './strike';

/** As many at once as the last fight has, and all missiles that can be in the air */
const JETS = 2, MISSILES = 8;

/** The other jets, the missiles and what is left of those that were hit. They are F-16s in dark paint, as the squadrons fly them that play the enemy in training. */
export function createDuelScene(ribbons: ReturnType<typeof createFlareScene>) {
  const group = new Group(), blast = createBlast(); group.add(blast.group); group.visible = false;
  const white = paint('#e9e5da'), dark = paint('#3b3f42'), missiles = Array.from({ length: MISSILES }, () => missileShape(white, dark, haloPicture()));
  // Those of jets are slimmer than those from the ground.
  for (const m of missiles) { m.scale.setScalar(0.72); m.children[m.children.length - 1].scale.setScalar(5.5); }
  group.add(...missiles);
  let jets: ReturnType<typeof createJet>[] = [];
  const pose = new Flight(); pose.startInAir(3000, 240, 1); pose.gear = 0; pose.rpm = 0.95;
  const forward = new Vector3(0, 0, 1);
  return {
    group,
    get ready() { return jets.length > 0; },
    prepare(files: JetFiles, sky: Texture) {
      if (jets.length) return;
      jets = Array.from({ length: JETS }, () => createJet(files, PLANES.f16.look));
      for (const j of jets) {
        j.group.traverse((o) => {
          const m = (o as Mesh).material as MeshStandardMaterial | undefined;
          if (!m?.isMeshStandardMaterial) return;
          m.envMap = sky; m.envMapIntensity = 0.7; if (m.map) (m.color as Color).set('#6f7f93');
        });
        j.group.visible = false; group.add(j.group);
      }
    },
    clear() { blast.clear(); },
    show(what: Event, at: Vector3) {
      if (what === 'kill') blast.burst(at, 'jet'); else if (what === 'wreck') blast.burst(at, 'wreck'); else if (what === 'air') blast.burst(at, 'air');
    },
    update(dt: number, d: Duel, clock: number, high: number) {
      jets.forEach((j, i) => {
        const e: Foe | undefined = d.foes[i];
        j.group.visible = !!e && !e.gone;
        if (!e || e.gone) return;
        j.group.position.copy(e.pos); j.group.quaternion.copy(e.quat);
        // The burner while it pulls hard, and wing flaps that follow the pull
        pose.rpm = e.life > 0 && e.load > 2.5 ? 1 : 0.7; pose.surfaces.elevator = -0.05 * Math.min(e.load, 6);
        j.update(pose, clock);
        // Hit, it leaves a thin white line of fuel; falling, a thick black one.
        if (e.life > 0 && e.life < 0.6) ribbons.ribbon(e, e.pos, dt, 3, 1.6);
        if (e.life <= 0) ribbons.ribbon(e.quat, e.pos, dt, 1.8, 7, true);
      });
      missiles.forEach((m, i) => {
        const b = d.missiles[i];
        m.visible = !!b;
        if (!b) return;
        m.position.copy(b.at); m.quaternion.setFromUnitVectors(forward, b.way);
        // Its motor smokes only while it burns.
        if (!b.foe || b.age < 4.5) ribbons.ribbon(b, b.at, dt, 1.4, 4);
      });
      blast.update(dt, high);
    },
  };
}
