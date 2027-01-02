import {
  AdditiveBlending, Box3, BoxGeometry, BufferAttribute, type BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial,
  type MeshStandardMaterial, type PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SRGBColorSpace, type Texture, Vector3, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The hangar in which the jet stands while the menu is open. Its lamps are worked out once, corner by corner, and painted into the walls and the
 * floor, so that the whole room is three plain sheets to the phone; only the jet itself is really lit. The floor is polished: under it hangs
 * the same room upside down, and a dark twin of the jet.
 */
const WIDE = 17, LONG = 26, HIGH = 12.5;
const srgb = (hex: number) => new Color(hex);
interface Lamp { at: Vector3; color: Color; power: number; reach: number }
const lamp = (x: number, y: number, z: number, hex: number, power: number, reach = 60): Lamp => ({ at: new Vector3(x, y, z), color: srgb(hex), power, reach });
const LAMPS: Lamp[] = [
  lamp(-3, HIGH - 2.5, -4, 0xfff6ea, 330), lamp(12, 8, 14, 0xb4cdf0, 120), lamp(-8, 3.2, -19, 0xffffff, 40),
  ...[-12, -4, 4, 12].map((x) => lamp(x, 8.5, LONG - 4, 0xcfe0f2, 46, 16)),
  ...[-1, 1].flatMap((k) => [-10, 2, 14].map((z) => lamp(k * (WIDE - 3), 8.5, z, 0xe8e2d6, 26, 14))),
];
const ABOVE = srgb(0x9aa8b8), BELOW = srgb(0x3a332c);

const to = new Vector3(), sum = new Color();
/** What a matt surface sends back at one point */
function lit(at: Vector3, normal: Vector3, paint: Color, out: Color) {
  const up = normal.y / 2 + 0.5;
  sum.setRGB(BELOW.r + (ABOVE.r - BELOW.r) * up, BELOW.g + (ABOVE.g - BELOW.g) * up, BELOW.b + (ABOVE.b - BELOW.b) * up).multiplyScalar(0.85);
  for (const l of LAMPS) {
    const far = to.copy(l.at).sub(at).length(), face = to.dot(normal) / far;
    if (face <= 0 || far > l.reach) continue;
    const k = face * l.power / Math.max(far, 1) ** 1.65 * (1 - (far / l.reach) ** 4) ** 2;
    sum.r += l.color.r * k; sum.g += l.color.g * k; sum.b += l.color.b * k;
  }
  return out.copy(paint).multiply(sum).multiplyScalar(1 / Math.PI);
}
/** Paints the light into the corners of a sheet that already stands in its place */
function paint(g: BufferGeometry, color: Color, glows = false) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = new Float32Array(p.count * 3), at = new Vector3(), up = new Vector3(), out = new Color();
  for (let i = 0; i < p.count; i++) { if (glows) out.copy(color); else lit(at.fromBufferAttribute(p, i), up.fromBufferAttribute(n, i), color, out); out.toArray(c, i * 3); }
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

/** All of the room but its floor, as one sheet */
function walls() {
  const all: BufferGeometry[] = [], sheet = srgb(0x4a5054), rib = srgb(0x2c3134), pale = new Color(5, 5.2, 5.4), warm = new Color(3.4, 2.5, 1.5), day = new Color(3.2, 3.6, 4.2);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: Color, glows = false, turn = 0) => {
    const cut = (s: number) => (glows ? 1 : Math.max(1, Math.round(s / 1.5))), g = new BoxGeometry(w, h, d, cut(w), cut(h), cut(d));
    if (turn) g.rotateZ(turn);
    all.push(paint(g.translate(x, y, z).deleteAttribute('uv'), color, glows));
  };
  for (const k of [-1, 1]) {
    box(0.3, HIGH, 2 * LONG, k * WIDE, HIGH / 2, 0, sheet);
    for (let z = -LONG; z <= LONG; z += 5.2) box(0.7, HIGH, 0.45, k * WIDE * 0.985, HIGH / 2, z, rib);
    box(0.5, 0.35, 2 * LONG, k * WIDE * 0.985, 4.2, 0, rib);
    for (let z = 2.6 - LONG; z < LONG; z += 10.4) box(0.1, 0.3, 1.1, k * (WIDE - 0.35), 5.2, z, warm, true);
    // The doors at the back: four leaves on each side, a hand's breadth open
    for (let i = 0; i < 4; i++) {
      const w = WIDE / 4, x = k * (0.4 + w * (i + 0.5));
      box(w - 0.12, HIGH, 0.3, x, HIGH / 2, LONG - 0.2 - i * 0.12, sheet);
      for (let y = 1.5; y < HIGH; y += 2.75) box(w - 0.12, 0.16, 0.42, x, y, LONG - 0.3 - i * 0.12, rib);
    }
  }
  box(0.9, HIGH, 0.1, 0, HIGH / 2, LONG + 0.3, day, true);
  box(2 * WIDE, 0.3, 2 * LONG, 0, HIGH, 0, srgb(0x14171a));
  for (let z = -LONG; z <= LONG; z += 5.2) {
    box(2 * WIDE, 0.35, 0.3, 0, HIGH - 0.6, z, rib); box(2 * WIDE, 0.18, 0.2, 0, HIGH - 1.9, z, rib);
    for (let i = 0; i < 13; i++) box(0.1, 1.75, 0.1, 1.3 - WIDE + i * 2.6, HIGH - 1.25, z, rib, false, i % 2 ? 0.75 : -0.75);
  }
  for (const x of [-9, -3, 3, 9]) for (const z of [-14, -4, 6, 16]) box(0.42, 0.08, 5.6, x, HIGH - 2.2, z, pale, true);
  return mergeGeometries(all);
}

const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
};
/** Concrete with its joints */
const concrete = () => drawn(512, 512, (g) => {
  g.fillStyle = '#e4e4e0'; g.fillRect(0, 0, 512, 512);
  let seed = 7; const any = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${any() < 0.5 ? '40,44,48' : '255,255,255'},${any() * 0.05})`; const s = any() * 11; g.fillRect(any() * 512, any() * 512, s, s * any()); }
  g.strokeStyle = '#4a5055b0'; g.lineWidth = 1.5; g.beginPath();
  for (let i = 0; i <= 8; i++) g.moveTo(i * 64, 0), g.lineTo(i * 64, 512), g.moveTo(0, i * 64), g.lineTo(512, i * 64);
  g.stroke();
});
/** The darkness under the jet */
const shade = (long: number, span: number) => drawn(256, 256, (g) => {
  const m = 10, l = long / 2, s = span / 2, spot = (rx: number, rz: number, a: number, z = 0) => {
    g.save(); g.translate(128, 128 + z * m); g.scale(rx * m, rz * m);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(0,0,0,${a})`); f.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`); f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
  };
  spot(2.7, l * 1.02, 0.9); spot(s * 1.02, l * 0.42, 0.72, l * 0.3);
});

/** The place for one jet: whoever comes in, the one before goes out of the picture, also when the game has already taken up another. */
export function berth(scene: Scene) {
  let jet: Group | null = null;
  return {
    get jet() { return jet; },
    put(g: Group) { if (jet !== g) this.clear(); jet = g; scene.add(g); },
    /** One that has been moved into the world already stays there. */
    clear() { if (jet?.parent === scene) scene.remove(jet); jet = null; },
  };
}

export function createHangar(renderer: WebGLRenderer) {
  const scene = new Scene(), room = new Group(), below = new Group(), place = new Group();
  scene.background = srgb(0x0a0d10); scene.fog = new FogExp2(0x11161b, 0.012);
  const plain = new MeshBasicMaterial({ vertexColors: true }), shell = walls();
  room.add(new Mesh(shell, plain)); below.add(new Mesh(shell, plain)); below.scale.y = -1;

  // What the metal mirrors is the room itself.
  const bare = new Scene(); bare.background = scene.background; bare.add(new Mesh(shell, plain));
  const ground = new PlaneGeometry(2 * WIDE, 2 * LONG, 34, 52).rotateX(-Math.PI / 2); paint(ground, srgb(0x4c4c4a));
  bare.add(new Mesh(ground, plain));
  const shine = () => { const maker = new PMREMGenerator(renderer), { texture } = maker.fromScene(bare, 0.02, 0.1, 100, { position: new Vector3(0, 2, 0) }); maker.dispose(); return texture; };
  let mirror = shine();

  const sheets: Mesh[] = [];
  const sheet = (g: BufferGeometry, m: MeshBasicMaterial, y: number, order: number) => { const o = new Mesh(g, m); o.position.y = y; o.renderOrder = order; sheets.push(o); room.add(o); return o; };
  sheet(ground, new MeshBasicMaterial({ map: concrete(), vertexColors: true, transparent: true, opacity: 0.74 }), 0, -3);
  // The yellow line the jets are towed along, and two at its sides
  const lines = mergeGeometries([-9.6, 0, 9.6].map((x) => { const g = new PlaneGeometry(x ? 0.16 : 0.22, 2 * LONG, 1, 40).rotateX(-Math.PI / 2).translate(x, 0, 0); return paint(g, srgb(0xb08a20)); }));
  sheet(lines, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), 0.012, -2);
  const under = sheet(new PlaneGeometry(25.6, 25.6).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, depthWrite: false, color: 0xffffff }), 0.02, -1);

  // Dust in the light of the lamps
  const beam = drawn(32, 128, (g) => { const f = g.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, 'rgba(220,232,245,.5)'); f.addColorStop(1, 'rgba(220,232,245,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(12, 0); g.lineTo(20, 0); g.lineTo(32, 128); g.lineTo(0, 128); g.fill(); });
  const dust = new Mesh(mergeGeometries([[-9, 6], [9, 6], [-3, 16], [3, 16], [-9, 16], [9, 16]].map(([x, z]) => new PlaneGeometry(7, 10).rotateY(Math.PI + 0.3).translate(x, HIGH - 7.2, z))),
    new MeshBasicMaterial({ map: beam, transparent: true, opacity: 0.14, blending: AdditiveBlending, depthWrite: false, fog: false, side: DoubleSide }));
  room.add(dust);

  // The lamps as the jet feels them
  const key = new DirectionalLight(0xfff6ea, 7.2), back = new DirectionalLight(0xb4cdf0, 3.3), front = new DirectionalLight(0xffffff, 0.9);
  key.position.set(-9, 30, -12); back.position.set(12, 8, 14); front.position.set(-8, 3.2, -19);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.normalBias = 0.04; key.shadow.autoUpdate = false;
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 10, far: 50 });
  for (const l of [key, back, front]) place.add(l, l.target);
  place.add(room, below);
  scene.add(place, new HemisphereLight(0x9aa8b8, 0x3a332c, 0.9));

  const stand = berth(scene); let twin: Group | null = null;
  const shades = new Map<Group, { map: Texture; size: { long: number; mid: number } }>(), black = new MeshBasicMaterial({ color: 0x0b0e11 }), had = new Map<MeshStandardMaterial, Texture | null>();
  const paints = (g: Group, each: (m: MeshStandardMaterial) => void) => g.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) each(m); });
  /** The jet's shape once more, all black, for the floor to mirror */
  function mirrored(g: Group) {
    const out = new Group(), back_ = new Matrix4().copy(g.matrixWorld).invert();
    const walk = (o: Group['children'][number]) => {
      if (!o.visible) return;
      const m = o as Mesh, paint_ = m.material as MeshStandardMaterial | undefined;
      if (m.isMesh && paint_?.isMeshStandardMaterial && paint_.opacity > 0.9) { const c = new Mesh(m.geometry, black); c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(back_, m.matrixWorld); out.add(c); }
      o.children.forEach(walk);
    };
    walk(g); return out;
  }
  return {
    scene,
    /** Rolls the jet in; again and again is no harm. True when it was not here before. */
    take(g: Group, at: Vector3): boolean {
      if (stand.jet === g && g.parent === scene) return false;
      this.give();
      stand.put(g); place.position.set(at.x, 0, at.z); g.updateMatrixWorld(true);
      paints(g, (m) => { if (!had.has(m)) had.set(m, m.envMap); m.envMap = mirror; });
      let s = shades.get(g);
      if (!s) {
        const box = new Box3(), part = new Box3();
        for (const c of mirrored(g).children as Mesh[]) { c.geometry.boundingBox ?? c.geometry.computeBoundingBox(); part.copy(c.geometry.boundingBox!).applyMatrix4(c.matrix); if (Number.isFinite(part.min.z + part.max.z + part.min.x + part.max.x) && !part.isEmpty()) box.union(part); }
        const long = box.max.z - box.min.z;
        s = { map: shade(long, box.max.x - box.min.x), size: { long, mid: (box.max.z + box.min.z) / 2 } }; shades.set(g, s);
      }
      under.position.z = s.size.mid; const m = under.material as MeshBasicMaterial; m.map = s.map; m.needsUpdate = true;
      if (twin) below.remove(twin);
      twin = mirrored(g); twin.position.y = g.position.y; below.add(twin);
      key.shadow.needsUpdate = true;
      return true;
    },
    /** The mirrored room once more, after the phone had taken all pictures away */
    renew() { const old = mirror; mirror = shine(); if (stand.jet) paints(stand.jet, (m) => { if (m.envMap === old) m.envMap = mirror; }); key.shadow.needsUpdate = true; },
    /** Lets it go: `sky` is what its metal mirrors outside */
    give(sky?: Texture) {
      if (!stand.jet) return;
      paints(stand.jet, (m) => { if (m.envMap === mirror) m.envMap = sky ?? had.get(m) ?? null; });
      had.clear(); stand.clear();
    },
    /** Length of the jet and where its middle is, seen from the point it stands on */
    get size() { return (stand.jet && shades.get(stand.jet)?.size) ?? { long: 17, mid: 0 }; },
    draw(eye: PerspectiveCamera) { renderer.render(scene, eye); },
  };
}
