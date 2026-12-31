import { BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3, type Texture } from 'three';
import type { PlaneId } from '../planes';

/** The dim green flood lamps over the consoles at night. They hang beside the pilot's head, so what is near and faces the eye is the brightest. Strength by judgement. */
export const FLOOD = { value: 0 };
export const floodlit = (shader: string, part = 1) => `uniform float uFlood;\n${shader}`.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if (uFlood > 0.0) { float far2 = dot(vViewPosition, vViewPosition); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.55, 1.0, 0.68) * uFlood * ${part.toFixed(2)} * (0.15 + 0.85 * abs(dot(normal, normalize(vViewPosition)))) / (0.6 + 2.0 * far2) * (1.0 - smoothstep(1.2, 2.2, far2)); }`);

/**
 * What the pilot sees when the head turns away from the instruments: consoles, sills, the seat's headrest and the frame behind it.
 * The picture of the panel covers the front; from its edges on these shapes take over. Metres from the pilot's eyes, nose at -z.
 */
interface Room {
  /** Half the width between the sills, how far they lie below the eyes, and where they begin and end */
  half: number; sill: number; front: number; back: number;
  /** Height of the glass over the eyes at the frame behind the seat */
  roof: number;
}
const ROOMS: Record<PlaneId, Room> = {
  f16: { half: 0.4, sill: 0.36, front: -1.05, back: 0.95, roof: 0.2 },
  f35: { half: 0.43, sill: 0.3, front: -1.0, back: 0.8, roof: 0.2 },
  f18: { half: 0.42, sill: 0.32, front: -1.05, back: 0.9, roof: 0.22 },
  f22: { half: 0.44, sill: 0.34, front: -1.05, back: 0.9, roof: 0.3 },
};

export function createInside(id: PlaneId, eye: [number, number, number], mirror: Texture) {
  const { half, sill, front, back, roof } = ROOMS[id], group = new Group();
  const paint = (color: number, roughness = 0.75, metalness = 0.1) => {
    const m = new MeshStandardMaterial({ color, roughness, metalness, envMap: mirror, envMapIntensity: 0.25 });
    m.onBeforeCompile = (s) => { s.uniforms.uFlood = FLOOD; s.fragmentShader = floodlit(s.fragmentShader); };
    return m;
  };
  const dark = paint(0x1a1916), wall = paint(0x292723), metal = paint(0x3d3a34, 0.5, 0.4), cloth = paint(0x23261f, 0.95, 0), knob = paint(0x8c9398, 0.5, 0.3), stripe = paint(0xc99a12, 0.7), black = paint(0x060708);
  const put = (g: BufferGeometry, m: MeshStandardMaterial, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  const box = (w: number, h: number, l: number, m: MeshStandardMaterial, x: number, y: number, z: number) => put(new BoxGeometry(w, h, l), m, x, y, z);

  /** A strip of given outline drawn along the cockpit; it narrows towards the nose as the fuselage does. */
  const run = (outline: [number, number][], m: MeshStandardMaterial, side: number) => {
    const p: number[] = [], index: number[] = [], n = 12;
    for (let i = 0; i <= n; i++) {
      const t = i / n, z = front + (back - front) * t, narrow = 1 - 0.2 * Math.max(0, 0.45 - t) - 0.22 * Math.max(0, t - 0.6);
      for (const [x, y] of outline) p.push(side * x * narrow, y, z);
    }
    const w = outline.length;
    for (let i = 0; i < n; i++) for (let k = 0; k + 1 < w; k++) {
      const a = i * w + k, q = [a, a + w, a + 1, a + 1, a + w, a + w + 1];
      index.push(...(side < 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]));
    }
    // Every face its own normals: metal is bent sharply here.
    const g0 = new BufferGeometry(); g0.setAttribute('position', new Float32BufferAttribute(p, 3)); g0.setIndex(index);
    const g = g0.toNonIndexed(); g.computeVertexNormals(); put(g, m, 0, 0, 0);
  };
  for (const side of [1, -1]) {
    // From the outside in: over the sill, down the wall, over the console
    run([[half + 0.085, -sill - 0.05], [half + 0.075, -sill + 0.004], [half + 0.02, -sill + 0.018], [half - 0.02, -sill], [half - 0.03, -sill - 0.05]], metal, side);
    run([[half - 0.03, -sill - 0.05], [half - 0.055, -sill - 0.26]], wall, side);
    run([[half - 0.055, -sill - 0.26], [half - 0.2, -sill - 0.28], [half - 0.205, -sill - 0.75]], dark, side);
    // Panels on the console with their switches
    for (let i = 0; i < 6; i++) {
      const z = -0.62 + i * 0.17, x = side * (half - 0.135), y = -sill - 0.266;
      box(0.125, 0.01, 0.155, wall, x, y, z);
      for (let k = 0; k < 5; k++) {
        const u = (((i * 7 + k * 3) % 5) / 4 - 0.5) * 0.08, v = ((k + 0.5) / 5 - 0.5) * 0.12;
        if ((i + k) % 3) put(new CylinderGeometry(0.004, 0.005, 0.022, 6), knob, x + u, y + 0.014, z + v);
        else put(new CylinderGeometry(0.012, 0.013, 0.014, 12), black, x + u, y + 0.011, z + v);
      }
    }
    // Hooks that hold the canopy down
    for (const z of [-0.45, 0.05, 0.5]) box(0.02, 0.022, 0.06, dark, side * (half - 0.015), -sill - 0.012, z);
  }
  // The seat: back, headrest with its cushion, and the box of the parachute
  box(0.4, 0.8, 0.1, cloth, 0, -0.62, 0.3);
  box(0.3, 0.24, 0.16, dark, 0, -0.02, 0.36); box(0.19, 0.17, 0.05, cloth, 0, -0.01, 0.262);
  box(0.36, 0.3, 0.13, wall, 0, -0.24, 0.4);
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) box(0.03, 0.014, 0.012, stripe, side * 0.075 + i * 0.012 * side, 0.106, 0.29);
  }
  // Deck behind the seat, and the frame of the canopy over it
  box(half * 1.7, 0.03, back - 0.42, dark, 0, -sill - 0.03, (back + 0.42) / 2 + 0.02);
  const bow = (z: number, thick: number, w: number, top: number, from = 0, to = Math.PI, m = dark, lean = 0.1) => {
    const points = Array.from({ length: 15 }, (_, i) => { const a = from + i / 14 * (to - from); return new Vector3(-Math.cos(a) * w, -sill + Math.sin(a) ** 0.85 * (sill + top), z + lean * (1 - Math.sin(a))); });
    put(new TubeGeometry(new CatmullRomCurve3(points), 28, thick, 8), m);
  };
  // The F-22's glass is one piece without any frame. The F-16's stands upright and covers the inner side of the frame on the jet's model; its feet are held on the sill.
  if (id === 'f16') {
    bow(0.57, 0.024, 0.44, 0.235, 0, Math.PI, wall, 0);
    for (const side of [1, -1]) box(0.05, 0.05, 0.11, dark, side * 0.442, -sill + 0.03, 0.57);
  } else if (id !== 'f22') bow(back - 0.12, 0.018, half * 0.94, roof);
  // The F-35's bow is in the picture down to its edge; here its feet go on to the sill.
  if (id === 'f35') for (const from of [0, Math.PI - 0.56]) bow(-0.77, 0.021, 0.45, 0.135, from, from + 0.56, wall);
  group.position.fromArray(eye);
  group.visible = false;
  return group;
}
