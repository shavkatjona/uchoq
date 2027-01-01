import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

/**
 * The tanker's director lights: two rows under its belly that the pilot flies by. The left one tells the height, the right one how far forward
 * (patents.google.com/patent/US5904729, on the KC-135's and KC-10's). The lit field is the jet's own place: behind the middle it is too high, or too
 * far back; green right, yellow near, red off (forum.dcs.world/topic/161993). In truth they sit before the wing; here further back, where the
 * pilot of a phone's upright picture sees them. Sizes, and which letter stands at which end, are by judgement.
 */
const FIELDS = 5, LONG = 2, STEP = 2.35, FRONT = 0.9, LEAN = 0.46;
const COLORS = [0xff3a28, 0xffc53a, 0x3dff7a, 0xffc53a, 0xff3a28];

/** The skin's radius and how far its middle has risen, as createLiner bends the tail */
const skin = (z: number): [number, number] => [0.03 + (z < 6 ? 1.98 : z < 10 ? 1.98 - (z - 6) * 0.045 : 1.8 - (z - 10) * 0.1125), Math.max(0, z - 6) ** 2 * 0.0085];

/** Which field of each row is lit, 0 in front to 4 behind. `up` and `back`: metres still missing, `room`: what the boom can reach */
export function fields(missing: { y: number; z: number }, room: { y: number; z: number }): [number, number] {
  const at = (n: number) => Math.round(Math.min(2, Math.max(-2, n * 1.4))) + 2;
  return [at(-missing.y / room.y), at(-missing.z / room.z)];
}

export function createDirector() {
  const group = new Group(), rows: MeshBasicMaterial[][] = [];
  /** Bent onto the skin: `a` radians from the lowest line, towards the right */
  const put = (mesh: Mesh, a: number, z: number) => {
    const [round, risen] = skin(z), [next, higher] = skin(z + 0.5); mesh.position.set(round * Math.sin(a), risen - round * Math.cos(a), z);
    mesh.rotation.set(Math.PI / 2 - Math.atan2(higher - risen + round - next, 0.5), 0, a, 'ZXY'); group.add(mesh);
  };
  const yellow = new MeshStandardMaterial({ color: 0xe0aa20, emissive: 0x6a4a00, roughness: 0.6, side: DoubleSide }), black = new MeshStandardMaterial({ color: 0x15191c, roughness: 0.8, side: DoubleSide });
  for (let z = -4; z < 13; z += 2) put(new Mesh(new PlaneGeometry(0.2, 2), yellow), 0, z);
  for (const side of [-1, 1]) {
    const row: MeshBasicMaterial[] = []; rows.push(row);
    for (let i = -1; i <= FIELDS; i++) put(new Mesh(new PlaneGeometry(1.06, STEP + 0.05), black), side * LEAN, FRONT + i * STEP);
    for (let i = 0; i < FIELDS; i++) {
      const m = new MeshBasicMaterial({ color: 0x20262a, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }); row.push(m);
      put(new Mesh(new PlaneGeometry(0.86, LONG), m), side * LEAN, FRONT + i * STEP);
    }
    for (const [word, i] of (side < 0 ? [['U', -1], ['D', FIELDS]] : [['A', -1], ['F', FIELDS]]) as [string, number][]) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
      g.fillStyle = '#15191c'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#e8f4ff'; g.font = '800 60px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 32, 35);
      const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
      put(new Mesh(new PlaneGeometry(0.95, 1.3), new MeshBasicMaterial({ map, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })), side * LEAN, FRONT + i * STEP + (i < 0 ? 0.4 : -0.4));
    }
  }
  return {
    group,
    /** null: dark, nobody is near */
    light(lit: [number, number] | null) { rows.forEach((row, r) => row.forEach((m, i) => m.color.set(lit?.[r] === i ? COLORS[i] : 0x20262a))); },
  };
}
