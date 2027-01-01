import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Sprite, SpriteMaterial, Vector2, type Texture } from 'three';
import { haloPicture } from './strike';

let halo: CanvasTexture | null = null;

/** An airliner of the common twin-engined kind, about 37 m long and 34 m wide, in colours of no real airline. Nose towards -z. `plain`: no name on it; `tanker`: grey all over. */
export function createLiner(sky: Texture, look: 'humo' | 'plain' | 'tanker' = 'humo') {
  const g = new Group(), m = (color: number, rough = 0.35, metal = 0.1) => new MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: sky, envMapIntensity: 0.7, side: DoubleSide });
  const white = m(look === 'tanker' ? 0x8f989f : 0xf1f3f4), blue = m(look === 'humo' ? 0x0f5fa8 : look === 'plain' ? 0xd7dadc : 0x7d868d), grey = m(0xb4bbc1, 0.4, 0.3), dark = m(0x14181d, 0.3, 0.4), steel = m(0x8d949b, 0.3, 0.7);
  const add = (s: BufferGeometry, k: MeshStandardMaterial | MeshBasicMaterial) => { const o = new Mesh(s, k); o.castShadow = true; g.add(o); return o; };
  // Body: radius along the length, from the nose back; the tail sweeps up.
  const line = [[0, 0], [0.55, 0.35], [1.05, 1.1], [1.55, 2.4], [1.86, 4.2], [1.98, 6.5], [1.98, 24], [1.8, 28], [1.35, 32], [0.75, 35.4], [0.22, 37.4], [0, 37.5]].map(([r, z]) => new Vector2(r, z));
  const body = new LatheGeometry(line, 28).rotateX(Math.PI / 2).translate(0, 0, -18), p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const back = Math.max(0, p.getZ(i) - 6); p.setY(i, p.getY(i) + back * back * 0.0085); }
  body.computeVertexNormals(); add(body, white);
  /** A flat surface with a leading edge that sweeps back: root and tip chord, span, sweep, and a little thickness */
  const wing = (root: number, tip: number, span: number, sweep: number, thick: number) => {
    const at: number[] = [], idx: number[] = [], ring = [[0, 0], [0.12, 1], [0.4, 1.1], [1, 0], [0.4, -0.5], [0.12, -0.6]];
    for (const [x, chord, off, t] of [[0, root, 0, thick], [span, tip, sweep, thick * 0.4]]) for (const [z, y] of ring) at.push(x, y * t, off + z * chord);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; idx.push(i, j, i + 6, j, j + 6, i + 6); } idx.push(6, 7, 8, 6, 8, 9, 6, 9, 10, 6, 10, 11);
    const s = new BufferGeometry(); s.setAttribute('position', new Float32BufferAttribute(at, 3)); s.setIndex(idx); const flat = s.toNonIndexed(); flat.computeVertexNormals(); return flat;
  };
  for (const side of [1, -1]) {
    const w = add(wing(7.2, 1.7, 16.2, 8.2, 0.42), grey); w.position.set(side * 0.9, -1.05, -5.2); w.scale.x = side; w.rotation.z = side * 0.09;
    const tip = add(wing(1.6, 0.6, 2.1, 1.2, 0.08), blue); tip.position.set(side * 17, 0.45, 3.1); tip.rotation.z = side > 0 ? 1.45 : Math.PI - 1.45;
    const t = add(wing(3.9, 1.4, 6.1, 3.5, 0.2), grey); t.position.set(side * 0.4, 2.6, 13.6); t.scale.x = side; t.rotation.z = side * 0.1;
    const e = [[1.02, 0], [1.15, 0.35], [1.12, 2.4], [0.72, 4.1]].map(([r, z]) => new Vector2(r, z));
    const pod = add(new LatheGeometry(e, 20).rotateX(Math.PI / 2), white); pod.position.set(side * 5.75, -1.95, -6.8);
    const fan = add(new CylinderGeometry(1, 1, 0.05, 20).rotateX(Math.PI / 2), dark); fan.position.set(side * 5.75, -1.95, -6.45);
    const pipe = add(new CylinderGeometry(0.45, 0.62, 1.6, 16).rotateX(-Math.PI / 2), steel); pipe.position.set(side * 5.75, -1.95, -2.4);
    const strut = add(new BoxGeometry(0.22, 1, 3.4), grey); strut.position.set(side * 5.75, -0.85, -4.2);
  }
  const fin = add(wing(5.6, 2.1, 6.3, 4.6, 0.24), blue); fin.rotation.z = Math.PI / 2; fin.position.set(0, 2.7, 11.6);
  // Windows, name and stripe, on a strip bent round each side
  const c = document.createElement('canvas'); c.width = 2048; c.height = 256; const x = c.getContext('2d')!;
  x.fillStyle = look === 'humo' ? '#0f5fa8' : '#5d666d'; if (look !== 'plain') x.fillRect(0, 196, 2048, 14); x.fillStyle = '#28313b'; for (let i = 0; i < (look === 'tanker' ? 0 : 46); i++) { x.beginPath(); x.roundRect(150 + i * 38, 118, 15, 24, 7); x.fill(); }
  x.fillStyle = '#0f5fa8'; x.font = '700 78px Arial, sans-serif'; if (look === 'humo') x.fillText('HUMO', 330, 84);
  const picture = new CanvasTexture(c); picture.colorSpace = SRGBColorSpace; picture.anisotropy = 4;
  for (const side of [1, -1]) {
    const s = new PlaneGeometry(26, 3.25, 1, 10), q = s.getAttribute('position');
    for (let i = 0; i < q.count; i++) { const a = q.getY(i) / 2; q.setXYZ(i, side * 2.0 * Math.cos(a), 2.0 * Math.sin(a) + 0.1, -q.getX(i) * side - 0.5); }
    s.computeVertexNormals();
    // On both sides the words run from left to right.
    const k = new MeshStandardMaterial({ map: picture, transparent: true, roughness: 0.4, envMap: sky, envMapIntensity: 0.5, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), o = new Mesh(s, k); g.add(o);
  }
  // The cockpit's windows lie on the skin, bent round the nose.
  const front = new PlaneGeometry(2, 1, 14, 3), f = front.getAttribute('position');
  for (let i = 0; i < f.count; i++) {
    const a = f.getX(i) * 1.12, t = 2.0 + (1 - Math.cos(a)) * 1.5 + (f.getY(i) + 0.5) * 0.75, k = line.findIndex((q) => q.y >= t), r = 1.015 * (line[k - 1].x + (line[k].x - line[k - 1].x) * (t - line[k - 1].y) / (line[k].y - line[k - 1].y));
    f.setXYZ(i, r * Math.sin(a), r * Math.cos(a), t - 18);
  }
  front.computeVertexNormals(); add(front, dark);
  // The lamps every big aircraft carries: red on the left wing tip, green on the right, white at the tail. A red one on the back and one under
  // the belly flash once a second, white ones at the tips twice in quick succession; the law allows 40 to 100 flashes a minute (14 CFR 25.1401).
  const lamp = (color: number, size: number, at: [number, number, number]) => {
    const s = new Sprite(new SpriteMaterial({ map: halo ??= haloPicture() as CanvasTexture, color, blending: AdditiveBlending, transparent: true, depthWrite: false }));
    s.scale.setScalar(size); s.position.set(...at); g.add(s); return s;
  };
  lamp(0xff2a1c, 1.1, [-17.3, 0.5, 3]); lamp(0x2bff7a, 1.1, [17.3, 0.5, 3]); lamp(0xffffff, 0.9, [0, 1.7, 19.8]);
  const beacons = [lamp(0xff3020, 2.4, [0, 2.25, -3]), lamp(0xff3020, 2.4, [0, -2.25, -1])], strobes = [-17.3, 17.3].map((x) => lamp(0xffffff, 3, [x, 0.5, 4.3]));
  g.userData.flash = (time: number) => {
    const t = ((time % 1.1) + 1.1) % 1.1;
    for (const s of beacons) s.visible = t < 0.12; for (const s of strobes) s.visible = (t > 0.5 && t < 0.56) || (t > 0.66 && t < 0.72);
  };
  g.userData.flash(0);
  return g;
}
