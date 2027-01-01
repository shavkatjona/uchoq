import { BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, TubeGeometry, Vector3, type Texture } from 'three';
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
  /** Paint of walls and sills: the F-35 is nearly black inside, the others grey like their panels. Tones by judgement. */
  paint: number;
}
const ROOMS: Record<PlaneId, Room> = {
  f16: { half: 0.4, sill: 0.36, front: -1.05, back: 0.95, roof: 0.2, paint: 0x62686b },
  f35: { half: 0.43, sill: 0.3, front: -1.0, back: 0.8, roof: 0.2, paint: 0x34373a },
  f18: { half: 0.42, sill: 0.32, front: -1.05, back: 0.9, roof: 0.22, paint: 0x565b5e },
  f22: { half: 0.44, sill: 0.34, front: -1.05, back: 0.9, roof: 0.3, paint: 0x5d5d58 },
};

/** The canopy bow as the cockpit's picture shows it: how far ahead it stands, and height of the top and radius of its two edges, as tangents from the eye */
const ARCHES: Partial<Record<PlaneId, { z: number; outer: [number, number]; inner: [number, number]; paint: number }>> = {
  f35: { z: 0.77, outer: [0.215, 0.596], inner: [0.128, 0.523], paint: 0x2b2c2d },
  f18: { z: 0.75, outer: [0.328, 0.6], inner: [0.188, 0.513], paint: 0x303336 },
};
/** How far ahead of the jet's zero the model's body has its own */
const ZERO: Record<PlaneId, number> = { f16: 0, f35: 0.8, f18: 2.6, f22: 1.9 };
/** What of the model before the pilot would show above the panel, its thin bow, its hood and its nose, in the body's measures: see CUT in model.ts */
export const ahead = (id: PlaneId, eye: [number, number, number]): [number, number, number] => [eye[1] - ROOMS[id].sill - 0.12, eye[2] + ZERO[id] - 1.1, eye[2] + ZERO[id] - 0.2];

export function createInside(id: PlaneId, eye: [number, number, number], mirror: Texture) {
  const { half, sill, front, back, roof, paint: tone } = ROOMS[id], group = new Group();
  const paint = (color: number, roughness = 0.75, metalness = 0.1, dim = 1) => {
    const m = new MeshStandardMaterial({ color, roughness, metalness, envMap: mirror, envMapIntensity: 0.25 });
    m.onBeforeCompile = (s) => { s.uniforms.uFlood = FLOOD; s.fragmentShader = floodlit(s.fragmentShader, dim); };
    // three.js would give all of them the first one's shader
    m.customProgramCacheKey = () => `inside${dim}`;
    return m;
  };
  const dark = paint(0x1a1916), grey = 0.022 / Math.max(0.022, ((tone & 255) / 255) ** 2.2), wall = paint(tone, 0.8, 0.1, grey), metal = paint(tone, 0.55, 0.15, grey), rubber = paint(0x101112, 0.9, 0), worn = paint(tone + 0x1c1c1b, 0.5, 0.35, grey), cloth = paint(0x23261f, 0.95, 0), knob = paint(0x8c9398, 0.5, 0.3), stripe = paint(0xc99a12, 0.7), black = paint(0x060708);
  const put = (g: BufferGeometry, m: MeshStandardMaterial, x = 0, y = 0, z = 0) => { const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  const box = (w: number, h: number, l: number, m: MeshStandardMaterial, x: number, y: number, z: number) => put(new BoxGeometry(w, h, l), m, x, y, z);

  /** A strip of given outline drawn along the cockpit; it narrows towards the nose as the fuselage does. */
  const narrowed = (z: number) => { const t = (z - front) / (back - front); return 1 - 0.2 * Math.max(0, 0.45 - t) - 0.22 * Math.max(0, t - 0.6); };
  const screw = new CylinderGeometry(0.0034, 0.0036, 0.0016, 10);
  const run = (outline: [number, number][], m: MeshStandardMaterial, side: number) => {
    const p: number[] = [], index: number[] = [], n = 12;
    for (let i = 0; i <= n; i++) {
      const t = i / n, z = front + (back - front) * t, narrow = narrowed(z);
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
    // The rubber the glass is pressed on, the edge where sleeves have rubbed the paint off, and the screws between them
    run([[half + 0.066, -sill + 0.006], [half + 0.06, -sill + 0.016], [half + 0.045, -sill + 0.019], [half + 0.038, -sill + 0.012]], rubber, side);
    run([[half - 0.0195, -sill + 0.0015], [half - 0.0225, -sill - 0.003]], worn, side);
    for (let z = front + 0.08; z < back - 0.1; z += 0.115) put(screw, worn, side * (half + 0.012) * narrowed(z), -sill + 0.0175, z);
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
    return put(new TubeGeometry(new CatmullRomCurve3(points), 28, thick, 8), m);
  };
  // The F-22's glass is one piece without any frame. The F-16's stands upright and covers the inner side of the frame on the jet's model; its feet are held on the sill.
  if (id === 'f16') {
    bow(0.57, 0.024, 0.44, 0.235, 0, Math.PI, wall, 0);
    for (const side of [1, -1]) box(0.05, 0.05, 0.11, dark, side * 0.442, -sill + 0.03, 0.57);
  } else if (id !== 'f22') bow(back - 0.12, 0.018, half * 0.94, roof);
  // The F-35's seat goes out through the glass: a cord that cuts it open lies embedded in it, seen as a thin wavy line over the pilot's head
  // (jalopnik.com/2004646, slashgear.com/1951659; tyndall.af.mil names the cord). Its exact course is by judgement: once round the edge, and in waves along the middle.
  if (id === 'f35') {
    const m = paint(0x7c807e, 0.6, 0.2, 0.08); m.transparent = true; group.userData.cord = m;
    const over = (a: number, z: number) => { const top = roof + 0.05 * (1 - (z / 0.75) ** 2), w = half * 1.08 * (1 - 0.06 * z * z); return new Vector3(-Math.cos(a) * w, -sill + Math.sin(a) ** 0.85 * (sill + top), z); };
    const from = -0.7, to = 0.6, low = 0.14, along = (a: number, back: boolean) => Array.from({ length: 12 }, (_, i) => over(a, back ? from + (i + 0.5) / 12 * (to - from) : to - (i + 0.5) / 12 * (to - from)));
    const across = (z: number, turned: boolean) => Array.from({ length: 9 }, (_, i) => over(turned ? Math.PI - low - (i + 1) / 10 * (Math.PI - 2 * low) : low + (i + 1) / 10 * (Math.PI - 2 * low), z));
    const wave = Array.from({ length: 73 }, (_, i) => { const z = from + i / 72 * (to - from); return over(Math.PI / 2 + 0.085 * Math.sin(i * Math.PI / 8), z); });
    for (const line of [new CatmullRomCurve3([...across(from, false), ...along(Math.PI - low, true), ...across(to, true), ...along(low, false)], true), new CatmullRomCurve3(wave)]) {
      const o = put(new TubeGeometry(line, 220, 0.0016, 5, line.closed), m); o.castShadow = o.receiveShadow = false;
    }
  }
  // The F-35's and F/A-18E's bow is in the picture down to its edge. Here it stands once more, measured from the picture, so that it goes on to the sill while the head turns.
  // On a wide screen the picture has none, so it stays away there.
  const feet = new Group(); feet.name = 'feet'; group.add(feet);
  const arch = ARCHES[id];
  if (arch) {
    const { z, outer, inner } = arch, n = 40, p: number[] = [], index: number[] = [], low = -sill + 0.005;
    for (let i = 0; i <= n; i++) for (const [[top, r], deep] of [[outer, 0], [inner, 0], [inner, 0.05], [outer, 0.05]] as const) {
      // From sill to sill along a circle; both edges reach it at their own angle.
      const from = Math.asin(Math.max(-1, (low / z - (top - r)) / r)), a = from + i / n * (Math.PI - 2 * from);
      p.push(-Math.cos(a) * r * z, (top - r + Math.sin(a) * r) * z, -z - deep);
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; index.push(a, a + 4, b, b, a + 4, b + 4); }
    const g0 = new BufferGeometry(); g0.setAttribute('position', new Float32BufferAttribute(p, 3)); g0.setIndex(index);
    const g = g0.toNonIndexed(), m = paint(arch.paint, 0.7, 0.1, 0.5); m.side = DoubleSide; g.computeVertexNormals();
    // The world behind the picture is seen through a wider lens than the picture itself, wider still at speed. Towards its top the bow grows by as much; its feet stay on the sill.
    const at = g.getAttribute('position'), grow = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) { const k = Math.min(1, Math.max(0, (at.getY(i) + sill) / 0.22)); grow[i * 3] = at.getX(i) * k; grow[i * 3 + 1] = at.getY(i) * k; }
    g.morphAttributes.position = [new Float32BufferAttribute(grow, 3)]; g.morphTargetsRelative = true;
    const bow = put(g, m); bow.updateMorphTargets(); feet.add(bow);
  }
  group.position.fromArray(eye);
  group.visible = false;
  return group;
}
