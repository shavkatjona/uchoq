import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three';

/** Fresh rubber on the runway where the wheels of each try came down. The place to aim for is the runway's own pair of broad white blocks. */
export function createTarget() {
  const group = new Group(); group.visible = false;
  const paint = (color: string, opacity: number, order: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -5 - order, polygonOffsetUnits: -200 - 40 * order });
  const strips = new BufferGeometry(), at: number[] = [], index: number[] = [];
  for (const [x, z, w, l] of [[-2, -9, 0.45, 18], [2, -9, 0.45, 18]]) { const i = at.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) at.push(x + a * w / 2, 0, z + b * l / 2); index.push(i, i + 2, i + 1, i, i + 3, i + 2); }
  strips.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); strips.setIndex(index);
  const rubber = paint('#0b0b0c', 0.7, 2);
  const marks = Array.from({ length: 6 }, () => { const m = new Mesh(strips, rubber); m.visible = false; m.renderOrder = 3.5; group.add(m); return m; });
  let next = 0;
  return {
    group,
    /** One more try came down here */
    mark(x: number, z: number) {
      const m = marks[next++ % marks.length]; m.visible = true; m.position.set(x, 0.04, z);
    },
  };
}
