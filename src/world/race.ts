import { Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3, type MeshStandardMaterial, type Texture } from 'three';
import type { JetFiles } from '../assets';
import { createJet } from '../jet/model';
import type { Plane } from '../planes';
import { Flight } from '../sim/flight';
import { RACE, type Race } from '../sim/race';
import { withAir } from './air';

const NEXT = new Color('#ff8a1f').multiplyScalar(1.7), LATER = new Color('#fff3da').multiplyScalar(0.8), GOOD = new Color('#43e07a'), BAD = new Color('#d8371f');

/** The rings of the race, and the best flight as a jet of glass */
export function createRaceScene() {
  const group = new Group(); group.visible = false;
  const rings = new InstancedMesh(new TorusGeometry(RACE.radius, 1.1, 8, 48), withAir(new MeshBasicMaterial({ color: 0xffffff })), RACE.rings);
  rings.frustumCulled = false; group.add(rings);
  const m = new Matrix4(), q = new Quaternion(), one = new Vector3(), front = new Vector3(0, 0, 1);
  let ghost: ReturnType<typeof createJet> | null = null;
  const pose = new Flight(); pose.startInAir(1000, 230, 0.9); pose.gear = 0; pose.rpm = 0.9;
  return {
    group,
    fit(files: JetFiles, plane: Plane, sky: Texture) {
      if (ghost) return;
      ghost = createJet(files, plane.look);
      ghost.group.traverse((o) => {
        const s = (o as Mesh).material as MeshStandardMaterial | undefined; o.castShadow = false;
        if (s?.isMeshStandardMaterial) { s.envMap = sky; s.transparent = true; s.opacity = 0.34; s.depthWrite = false; s.color.set('#7fc4ff'); s.emissive.set('#2c6fae'); s.emissiveIntensity = 0.6; s.side = DoubleSide; }
      });
      group.add(ghost.group);
    },
    update(dt: number, r: Race, eye: Vector3, clock: number) {
      r.rings.forEach((g, i) => {
        const next = i === r.next && r.phase !== 'done';
        // The next one beats slowly; those that lie behind shrink away.
        one.setScalar((next ? 1 + 0.03 * Math.sin(clock * 5) : 1) * g.wide / RACE.radius);
        rings.setMatrixAt(i, m.compose(g.at, q.setFromUnitVectors(front, g.way), one));
        rings.setColorAt(i, g.state === 1 ? GOOD : g.state === 2 ? BAD : next ? NEXT : LATER);
      });
      rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      if (!ghost) return;
      // Too near, it would fill the view.
      ghost.group.visible = r.ghost.on && r.ghost.pos.distanceTo(eye) > 22;
      if (!ghost.group.visible) return;
      ghost.group.position.copy(r.ghost.pos); ghost.group.quaternion.copy(r.ghost.quat); ghost.update(pose, clock); void dt;
    },
  };
}
