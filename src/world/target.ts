import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry, Path, type Material } from 'three';
import { RUNWAY } from '../sim/terrain-height';

/** So much longer than wide: from the pilot's low path it looks round. The outer ring ends where the full marks end, 120 m from the middle. */
const LONG = 7.5;

/** The round target painted on the runway for the landing mode, and a mark where the wheels of each try came down */
export function createTarget() {
  const group = new Group(); group.visible = false;
  const paint = (color: string, opacity: number, order: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -5 - order, polygonOffsetUnits: -200 - 40 * order });
  const lay = (g: BufferGeometry, m: Material, order: number) => { const mesh = new Mesh(g, m); mesh.renderOrder = 3.2 + order * 0.1; group.add(mesh); return mesh; };
  const ring = (from: number, to: number, color: string, order: number) => {
    const s = new Shape(); s.absarc(0, 0, to, 0, Math.PI * 2);
    if (from) { const hole = new Path(); hole.absarc(0, 0, from, 0, Math.PI * 2, true); s.holes.push(hole); }
    const m = lay(new ShapeGeometry(s, 40).rotateX(-Math.PI / 2), paint(color, 0.62, order), order);
    m.scale.z = LONG; m.position.set(0, 0.035, RUNWAY.aimZ);
  };
  ring(12.6, 16, '#e9e4d6', 0); ring(6.4, 9.8, '#c4351c', 1); ring(0, 3.2, '#c4351c', 1);
  const strips = new BufferGeometry(), at: number[] = [], index: number[] = [];
  // Two black tracks, and a bright bar across them where they begin
  for (const [x, z, w, l] of [[-2, -9, 0.5, 18], [2, -9, 0.5, 18], [0, 0, 7, 0.9]]) { const i = at.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) at.push(x + a * w / 2, 0, z + b * l / 2); index.push(i, i + 2, i + 1, i, i + 3, i + 2); }
  strips.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); strips.setIndex(index); strips.addGroup(0, 12, 0); strips.addGroup(12, 6, 1);
  const rubber = paint('#0b0b0c', 0.8, 2), old = paint('#5fb6ff', 0.75, 2), last = paint('#ffc561', 0.95, 2);
  const marks = Array.from({ length: 6 }, () => { const m = new Mesh(strips, [rubber, old]); m.visible = false; m.renderOrder = 3.5; group.add(m); return m; });
  let next = 0;
  return {
    group,
    /** One more try came down here */
    mark(x: number, z: number) {
      for (const m of marks) m.material = [rubber, old];
      const m = marks[next++ % marks.length]; m.visible = true; m.position.set(x, 0.04, z); m.material = [rubber, last];
    },
  };
}
