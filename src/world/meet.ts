import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type PerspectiveCamera, type Texture } from 'three';
import type { Flight } from '../sim/flight';
import { FILLER, ROOM, type Meet } from '../sim/meet';
import { largerBig } from './apart';
import { createDirector, fields } from './director';
import { createLiner } from './liner';

/** Where the boom hangs from, under the tail, and where its end rests when nobody is there */
const ROOT = new Vector3(0, 0.6, 15), REST = new Vector3(0, -8.4, 33);

/** The silent airliner, or the tanker with its boom, which reaches for the jet's filler */
export function createMeetScene() {
  const group = new Group(); group.visible = false;
  let plain: Group | null = null, tanker: Group | null = null, boom: Group | null = null, thin: Mesh | null = null, lights: ReturnType<typeof createDirector> | null = null;
  const tip = REST.clone(), want = new Vector3(), down = new Vector3(0, 0, 1), way = new Vector3();
  return {
    group,
    show(kind: Meet['kind'], sky: Texture) {
      if (kind === 'escort') { if (!plain) group.add(plain = createLiner(sky, 'plain')); } else if (!tanker) {
        tanker = createLiner(sky, 'tanker'); group.add(tanker); lights = createDirector(); tanker.add(lights.group);
        const grey = new MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.4, metalness: 0.3, envMap: sky }), light = new MeshStandardMaterial({ color: 0xe8b23a, roughness: 0.5 });
        boom = new Group(); boom.position.copy(ROOT); tanker.add(boom);
        const tube = new Mesh(new CylinderGeometry(0.17, 0.22, 13, 12).rotateX(Math.PI / 2).translate(0, 0, 6.5), grey); boom.add(tube);
        thin = new Mesh(new CylinderGeometry(0.1, 0.1, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), light); boom.add(thin);
        // Two little wings steer it.
        for (const s of [1, -1]) { const fin = new Mesh(new CylinderGeometry(0.5, 0.5, 0.05, 4, 1).scale(1.9, 1, 0.9), grey); fin.position.set(s * 0.95, 0.1, 11.2); fin.rotation.z = s * 0.5; boom.add(fin); }
        tip.copy(REST);
      }
      if (plain) plain.visible = kind === 'escort'; if (tanker) tanker.visible = kind === 'refuel';
    },
    /** `high`: half the picture's height in dots */
    update(dt: number, m: Meet, f: Flight, high: number, eye: PerspectiveCamera) {
      group.scale.setScalar(largerBig(m.big.pos.distanceTo(eye.position), eye.projectionMatrix.elements[5] * high));
      group.position.copy(m.big.pos); group.quaternion.copy(m.big.quat); group.updateMatrixWorld();
      (m.kind === 'refuel' ? tanker : plain)?.userData.flash(m.time);
      if (m.kind !== 'refuel' || !boom || !thin) return;
      lights?.light(m.phase === 'hold' && m.missing.length() < 90 ? fields(m.missing, ROOM.refuel) : null);
      want.fromArray(FILLER).applyQuaternion(f.quat).add(f.pos); group.worldToLocal(want);
      if (!(m.good && m.phase === 'hold')) want.copy(REST);
      tip.lerp(want, 1 - Math.exp(-dt * (m.good ? 7 : 2)));
      way.copy(tip).sub(ROOT); const long = way.length();
      boom.quaternion.setFromUnitVectors(down, way.normalize()); thin.position.z = 12.5; thin.scale.z = Math.max(0.5, long - 12.5);
    },
  };
}
