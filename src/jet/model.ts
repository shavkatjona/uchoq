import {
  AdditiveBlending, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, ShapeGeometry, TorusGeometry, type Material,
} from 'three';
import { clamp, type Flight } from '../sim/flight';

/** z, half width, half height, centre height, squareness (2 = ellipse) */
type Section = [number, number, number, number, number];

/** Skins a row of cross sections, nose to tail. */
function loft(sections: Section[], segments = 28) {
  const pos: number[] = [], index: number[] = [];
  const n = segments + 1;
  for (const [z, w, h, y, e] of sections) {
    for (let i = 0; i < n; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      pos.push(Math.sign(c) * Math.abs(c) ** (2 / e) * w, y + Math.sign(s) * Math.abs(s) ** (2 / e) * h, z);
    }
  }
  for (let j = 0; j < sections.length - 1; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * n + i, b = a + n;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function plate(points: [number, number][], thickness: number, material: Material) {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const g = new ExtrudeGeometry(shape, {
    depth: thickness * 0.3, bevelEnabled: true, bevelThickness: thickness * 0.35, bevelSize: 0.05, bevelSegments: 1,
  });
  g.translate(0, 0, -thickness * 0.15);
  return new Mesh(g, material);
}

export function createJet() {
  const group = new Group();
  const skin = new MeshStandardMaterial({ color: 0x8b959d, roughness: 0.52, metalness: 0.25, side: DoubleSide });
  const darker = new MeshStandardMaterial({ color: 0x666f77, roughness: 0.55, metalness: 0.3, side: DoubleSide });
  const black = new MeshStandardMaterial({ color: 0x15171a, roughness: 0.7, side: DoubleSide });
  const metal = new MeshStandardMaterial({ color: 0x4a4540, roughness: 0.35, metalness: 0.85, side: DoubleSide });
  const canopyGlass = new MeshStandardMaterial({ color: 0x2a3128, roughness: 0.08, metalness: 0.75 });
  const white = new MeshStandardMaterial({ color: 0xd8dadb, roughness: 0.5 });

  group.add(new Mesh(loft([
    [-7.6, 0.02, 0.02, 0.0, 2], [-7.1, 0.17, 0.15, 0.01, 2], [-6.2, 0.36, 0.33, 0.04, 2],
    [-5.0, 0.52, 0.5, 0.08, 2.1], [-3.8, 0.62, 0.62, 0.1, 2.2], [-2.4, 0.78, 0.7, 0.1, 2.4],
    [-0.5, 0.98, 0.76, 0.06, 2.6], [1.8, 1.02, 0.74, 0.04, 2.6], [4.0, 0.86, 0.68, 0.04, 2.3],
    [5.8, 0.66, 0.6, 0.05, 2.1], [6.5, 0.55, 0.53, 0.05, 2],
  ]), skin));
  group.add(new Mesh(loft([
    [-5.0, 0.05, 0.05, 0.5, 2], [-4.4, 0.36, 0.36, 0.56, 2], [-3.5, 0.46, 0.56, 0.6, 2],
    [-2.6, 0.45, 0.52, 0.62, 2], [-1.4, 0.34, 0.32, 0.6, 2], [-0.3, 0.1, 0.12, 0.62, 2],
  ]), canopyGlass));
  group.add(new Mesh(loft([
    [-0.9, 0.2, 0.16, 0.72, 2], [1.5, 0.34, 0.22, 0.66, 2], [4.5, 0.3, 0.2, 0.6, 2], [6.4, 0.18, 0.16, 0.5, 2],
  ]), skin));

  // Intake under the belly
  group.add(new Mesh(loft([
    [-2.9, 0.62, 0.36, -0.78, 3], [-1.6, 0.7, 0.42, -0.72, 3], [0.8, 0.78, 0.46, -0.56, 2.6], [3.4, 0.6, 0.4, -0.3, 2.3],
  ]), skin));
  const mouth = new Mesh(loft([[-2.88, 0.55, 0.3, -0.78, 3], [-2.8, 0.01, 0.01, -0.78, 3]]), black);
  group.add(mouth);

  // Shapes are drawn in x/-z and laid flat.
  for (const s of [1, -1]) {
    const wing = plate([[0.8, 1.7], [4.75, -1.15], [4.75, -2.15], [0.8, -2.5]], 0.17, skin);
    wing.rotation.x = -Math.PI / 2; wing.scale.x = s;
    const root = plate([[0.45, 4.1], [0.72, 3.6], [1.0, 1.6], [0.8, -1], [0.4, -1]], 0.12, skin);
    root.rotation.x = -Math.PI / 2; root.scale.x = s;
    const tail = plate([[0.6, -3.7], [2.75, -5.25], [2.75, -6.1], [0.6, -6.25]], 0.1, darker);
    tail.rotation.x = -Math.PI / 2; tail.scale.x = s;
    const rail = new Mesh(new CylinderGeometry(0.075, 0.075, 2.9, 8).rotateX(Math.PI / 2), white);
    rail.position.set(s * 4.86, 0, 1.4);
    const tip = new Mesh(new ConeGeometry(0.075, 0.35, 8).rotateX(-Math.PI / 2), darker);
    tip.position.set(s * 4.86, 0, -0.2);
    const fin = plate([[-4.4, -0.5], [-5.6, -1.25], [-6.1, -1.25], [-5.9, -0.5]], 0.07, darker);
    fin.rotation.y = -Math.PI / 2; fin.position.x = s * 0.55;
    fin.scale.x = -1;
    group.add(wing, root, tail, rail, tip);
  }
  const finShape = plate([[2.3, 0.6], [4.7, 3.2], [5.9, 3.2], [5.95, 2.5], [6.3, 0.5]], 0.12, darker);
  finShape.rotation.y = -Math.PI / 2;
  group.add(finShape);

  const nozzle = new Mesh(loft([[6.4, 0.55, 0.55, 0.05, 2], [7.0, 0.52, 0.52, 0.05, 2], [7.5, 0.42, 0.42, 0.05, 2]]), metal);
  const core = new Mesh(new CylinderGeometry(0.4, 0.4, 0.05, 20).rotateX(Math.PI / 2),
    new MeshBasicMaterial({ color: 0x1a0c06 }));
  core.position.set(0, 0.05, 6.9);
  const ring = new Mesh(new TorusGeometry(0.42, 0.03, 6, 24), metal);
  ring.position.set(0, 0.05, 7.5);
  group.add(nozzle, core, ring);

  const flame = new Group();
  for (const [r, l, color, o] of [[0.36, 5.5, 0xff7a2a, 0.35], [0.26, 3.8, 0xffb46a, 0.5], [0.16, 2.2, 0xbcd6ff, 0.85]]) {
    const cone = new Mesh(new ConeGeometry(r, l, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, l / 2),
      new MeshBasicMaterial({ color, transparent: true, opacity: o, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    flame.add(cone);
  }
  flame.position.set(0, 0.05, 7.4);
  group.add(flame);

  // Landing gear
  const gear = new Group();
  const wheel = (x: number, z: number, r: number, top: number) => {
    const leg = new Mesh(new CylinderGeometry(0.06, 0.075, 2 - r + top, 8), white);
    leg.position.set(x * 0.92, (top - 2 + r) / 2, z);
    leg.rotation.z = x * 0.08;
    const tyre = new Mesh(new CylinderGeometry(r, r, r * 0.55, 18).rotateZ(Math.PI / 2), black);
    tyre.position.set(x, -2 + r, z);
    const hub = new Mesh(new CylinderGeometry(r * 0.5, r * 0.5, r * 0.6, 12).rotateZ(Math.PI / 2), white);
    hub.position.copy(tyre.position);
    gear.add(leg, tyre, hub);
  };
  wheel(0, -2.6, 0.27, -0.6);
  wheel(1.2, 1.1, 0.36, -0.4);
  wheel(-1.2, 1.1, 0.36, -0.4);
  group.add(gear);

  // Shadow on the ground
  const outline = new Shape();
  const half: [number, number][] = [[0, 7.6], [0.5, 5], [0.9, 2.4], [4.8, -1.1], [4.8, -2.1], [0.9, -2.5], [0.8, -3.8], [2.7, -5.3], [2.7, -6.1], [0.5, -6.6]];
  half.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  [...half].reverse().forEach(([x, y]) => outline.lineTo(-x, y));
  const shadow = new Mesh(new ShapeGeometry(outline).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -400 }));
  shadow.renderOrder = 6;

  return {
    group, shadow,
    update(f: Flight, time: number) {
      const ab = f.afterburner;
      flame.visible = ab > 0.03;
      flame.scale.set(0.8 + ab * 0.3, 0.8 + ab * 0.3, ab * (0.9 + 0.1 * Math.sin(time * 71)));
      (core.material as MeshBasicMaterial).color.setRGB(0.1 + f.rpm * 0.7 + ab * 2, 0.05 + f.rpm * 0.2 + ab, 0.02 + ab * 0.5);
      gear.visible = f.gear > 0.02;
      gear.scale.y = Math.max(f.gear, 0.02);
      gear.position.y = -0.4 * (1 - f.gear);
      shadow.visible = f.heightAboveGround < 500;
      (shadow.material as MeshBasicMaterial).opacity = 0.42 * clamp(1 - f.heightAboveGround / 500, 0, 1);
    },
  };
}
