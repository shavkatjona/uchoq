import {
  AdditiveBlending, BufferAttribute, CanvasTexture, RepeatWrapping, SRGBColorSpace, BufferGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Shape, ShapeGeometry, TorusGeometry, type Material,
} from 'three';
import { clamp, type Flight } from '../sim/flight';

/** z, half width, half height, centre height, squareness (2 = ellipse) */
type Section = [number, number, number, number, number];

/** Rounds a row of sections into a smooth curve (Catmull-Rom). */
function refine(s: Section[], steps: number): Section[] {
  const out: Section[] = [];
  for (let i = 0; i < s.length - 1; i++) {
    const [a, b, c, d] = [s[Math.max(i - 1, 0)], s[i], s[i + 1], s[Math.min(i + 2, s.length - 1)]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push(b.map((_, j) => {
        const v = 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
        return j === 0 ? b[0] + (c[0] - b[0]) * t : j === 3 ? v : Math.max(v, 0.01);
      }) as Section);
    }
  }
  out.push(s[s.length - 1]);
  return out;
}

/** Aluminium skin: two greys, panel lines, rivets, stains and exhaust soot. */
function skinTexture(tone: [number, number, number], size: number) {
  let seed = 5;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const [r, gr, b] = tone;
  g.fillStyle = `rgb(${tone})`;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size, y = rnd() * size, q = (0.03 + rnd() * 0.13) * size;
    const s = g.createRadialGradient(x, y, 0, x, y, q);
    const v = rnd() < 0.5 ? -9 : 9;
    s.addColorStop(0, `rgba(${r + v},${gr + v},${b + v},.35)`); s.addColorStop(1, `rgba(${r + v},${gr + v},${b + v},0)`);
    g.fillStyle = s; g.fillRect(x - q, y - q, q * 2, q * 2);
  }
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    g.strokeStyle = 'rgba(24,28,32,.34)'; g.lineWidth = size / 700;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.12)';
    g.beginPath(); g.moveTo(x0 + 1.5, y0 + 1.5); g.lineTo(x1 + 1.5, y1 + 1.5); g.stroke();
    const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / (size / 90));
    g.fillStyle = 'rgba(30,34,38,.4)';
    for (let i = 0; i < n; i++) g.fillRect(x0 + (x1 - x0) * i / n + size / 260, y0 + (y1 - y0) * i / n + size / 260, size / 700, size / 700);
  };
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    if (depth === 0 || Math.min(w, h) < size / 26) return;
    if (w > h) { const k = w * (0.3 + rnd() * 0.4); line(x + k, y, x + k, y + h); split(x, y, k, h, depth - 1); split(x + k, y, w - k, h, depth - 1); }
    else { const k = h * (0.3 + rnd() * 0.4); line(x, y + k, x + w, y + k); split(x, y, w, k, depth - 1); split(x, y + k, w, h - k, depth - 1); }
  };
  split(0, 0, size, size, 5);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * size, y = rnd() * size, l = (0.02 + rnd() * 0.1) * size;
    const s = g.createLinearGradient(x, y, x, y + l);
    s.addColorStop(0, 'rgba(30,28,24,.28)'); s.addColorStop(1, 'rgba(30,28,24,0)');
    g.fillStyle = s; g.fillRect(x, y, size / 400 + rnd() * size / 250, l);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Skins a row of cross sections, nose to tail. */
function loft(rough: Section[], segments = 48) {
  const sections = refine(rough, 5);
  const pos: number[] = [], index: number[] = [], uv: number[] = [];
  const n = segments + 1;
  const z0 = sections[0][0], length = sections[sections.length - 1][0] - z0;
  for (const [z, w, h, y, e] of sections) {
    for (let i = 0; i < n; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      pos.push(Math.sign(c) * Math.abs(c) ** (2 / e) * w, y + Math.sign(s) * Math.abs(s) ** (2 / e) * h, z);
      uv.push((i / segments) * 2, ((z - z0) / length) * Math.max(1, length / 7));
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
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Close the shading seam along the side.
  const nor = g.getAttribute('normal');
  for (let j = 0; j < sections.length; j++) {
    const a = j * n, b = a + segments;
    const x = nor.getX(a) + nor.getX(b), y = nor.getY(a) + nor.getY(b), z = nor.getZ(a) + nor.getZ(b), l = Math.hypot(x, y, z) || 1;
    nor.setXYZ(a, x / l, y / l, z / l); nor.setXYZ(b, x / l, y / l, z / l);
  }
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
  const body = skinTexture([146, 154, 161], 1024);
  // Flat parts are mapped in metres, so their panels need a smaller scale.
  const flat = body.clone();
  flat.repeat.set(0.19, 0.19);
  const metalLook = { roughness: 0.46, metalness: 0.35, side: DoubleSide, bumpScale: 0.25 } as const;
  const skin = new MeshStandardMaterial({ map: body, bumpMap: body, ...metalLook });
  const panel = new MeshStandardMaterial({ map: flat, bumpMap: flat, ...metalLook });
  const darker = new MeshStandardMaterial({ map: flat, bumpMap: flat, color: 0xb9c0c6, ...metalLook });
  const radome = new MeshStandardMaterial({ color: 0x5c6369, roughness: 0.6, metalness: 0.05 });
  const black = new MeshStandardMaterial({ color: 0x15171a, roughness: 0.7, side: DoubleSide });
  const metal = new MeshStandardMaterial({ color: 0x4a4540, roughness: 0.35, metalness: 0.85, side: DoubleSide });
  const canopyGlass = new MeshStandardMaterial({ color: 0x4b4a38, roughness: 0.06, metalness: 0.92 });
  const white = new MeshStandardMaterial({ color: 0xd8dadb, roughness: 0.5 });

  group.add(new Mesh(loft([
    [-7.6, 0.015, 0.015, 0.0, 2], [-7.1, 0.16, 0.145, 0.01, 2], [-6.2, 0.35, 0.325, 0.04, 2],
  ]), radome));
  group.add(new Mesh(loft([
    [-6.2, 0.35, 0.325, 0.04, 2], [-5.0, 0.52, 0.5, 0.08, 2.1], [-3.8, 0.62, 0.62, 0.1, 2.2], [-2.4, 0.78, 0.7, 0.1, 2.4],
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
    const wing = plate([[0.8, 1.7], [4.75, -1.15], [4.75, -2.15], [0.8, -2.5]], 0.17, panel);
    wing.rotation.x = -Math.PI / 2; wing.scale.x = s;
    const root = plate([[0.45, 4.1], [0.72, 3.6], [1.0, 1.6], [0.8, -1], [0.4, -1]], 0.12, panel);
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
  // Turbine face deep in the pipe: hot ring, dark hub, thin guide vanes.
  const face = document.createElement('canvas');
  face.width = face.height = 128;
  const fc = face.getContext('2d')!;
  const hot = fc.createRadialGradient(64, 64, 0, 64, 64, 64);
  hot.addColorStop(0, '#0c0706'); hot.addColorStop(0.24, '#1d0e08'); hot.addColorStop(0.42, '#b98a62');
  hot.addColorStop(0.62, '#ffffff'); hot.addColorStop(0.84, '#5a3522'); hot.addColorStop(1, '#0a0605');
  fc.fillStyle = hot;
  fc.fillRect(0, 0, 128, 128);
  fc.strokeStyle = 'rgba(10,5,3,.5)';
  fc.lineWidth = 1.6;
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    fc.beginPath(); fc.moveTo(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16);
    fc.lineTo(64 + Math.cos(a) * 64, 64 + Math.sin(a) * 64); fc.stroke();
  }
  const core = new Mesh(new CircleGeometry(0.46, 28), new MeshBasicMaterial({ color: 0x331a0c, map: new CanvasTexture(face) }));
  core.position.set(0, 0.05, 6.9);
  const ring = new Mesh(new TorusGeometry(0.42, 0.03, 6, 24), metal);
  ring.position.set(0, 0.05, 7.5);
  const throat = new Mesh(new CylinderGeometry(0.47, 0.41, 0.62, 28, 1, true).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: 0x120e0c, roughness: 0.9, side: DoubleSide }));
  throat.position.set(0, 0.05, 7.18);
  group.add(nozzle, core, ring, throat);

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

  group.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && m.parent !== flame) m.castShadow = m.receiveShadow = true;
  });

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
